import React, { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneOff,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { AgentRecord, NextGenEconomyPolicy, SupportedLanguage } from '../shared/types';
import { detectInputLanguage, getSpeechBcp47ForLanguage } from '../shared/languageDetector';
import { apiFetch, getPlatformSessionToken, getSupabaseBrowserClient } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';

interface LiveVoiceCallModalProps {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  agent?: AgentRecord | null;
  initialTab?: 'duplex' | 'twilio';
  currency?: SupportedCurrency;
  language?: SupportedLanguage;
}

const VOICES = ['Zephyr', 'Puck', 'Kore', 'Charon', 'Fenrir'] as const;

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function float32ToPcm16(input: Float32Array, inputSampleRate: number, targetRate = 16000): Int16Array {
  if (inputSampleRate === targetRate) {
    const res = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      res[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return res;
  }
  const ratio = inputSampleRate / targetRate;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const res = new Int16Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const idx = Math.min(input.length - 1, Math.round(i * ratio));
    const s = Math.max(-1, Math.min(1, input[idx]));
    res[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return res;
}

export const LiveVoiceCallModal: React.FC<LiveVoiceCallModalProps> = ({
  open,
  onClose,
  organizationId,
  agent,
  initialTab = 'duplex',
  currency = 'XOF',
  language = 'fr',
}) => {
  const zeroCostLabel = formatCurrencyAmount(0, currency, language);
  const [tab, setTab] = useState<'eco_browser' | 'duplex' | 'twilio'>(
    initialTab === 'twilio' ? 'twilio' : 'eco_browser',
  );
  const [policy, setPolicy] = useState<NextGenEconomyPolicy | null>(null);
  const [loadingPolicy, setLoadingPolicy] = useState(false);

  // Eco 0 € browser voice state
  const [ecoListening, setEcoListening] = useState(false);
  const [ecoBusy, setEcoBusy] = useState(false);
  const [ecoInput, setEcoInput] = useState('');
  const recognitionRef = useRef<any>(null);

  // Gemini Live state
  const [voiceName, setVoiceName] = useState<(typeof VOICES)[number]>('Zephyr');
  const [mode, setMode] = useState<'duplex' | 'translate' | 'transcribe'>('duplex');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [muted, setMuted] = useState(false);
  const [transcripts, setTranscripts] = useState<Array<{ speaker: string; text: string }>>([]);
  const [textInput, setTextInput] = useState('');

  // Twilio PSTN Outbound state
  const [phoneNumber, setPhoneNumber] = useState('');
  const [openingMsg, setOpeningMsg] = useState(
    'Bonjour, ici votre collaborateur Geniis. Je vous appelle pour faire le point sur votre dossier.',
  );
  const [callingTwilio, setCallingTwilio] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const mutedRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    if (!open || !organizationId) return;
    setLoadingPolicy(true);
    apiFetch<{ policy: NextGenEconomyPolicy }>(
      `/api/nextgen/economy-policy?organizationId=${encodeURIComponent(organizationId)}`,
    )
      .then((res) => {
        setPolicy(res.policy);
        if (initialTab === 'twilio') {
          setTab('twilio');
        } else if (res.policy.liveVoiceDefaultMode === 'eco_browser') {
          setTab('eco_browser');
        } else {
          setTab('duplex');
        }
      })
      .catch(() => {
        // default safely to eco_browser when policy lookup fails
        if (initialTab !== 'twilio') setTab('eco_browser');
      })
      .finally(() => setLoadingPolicy(false));
  }, [open, organizationId, initialTab]);

  const stopPlaybackQueue = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current.clear();
    if (playbackCtxRef.current) {
      nextStartTimeRef.current = playbackCtxRef.current.currentTime;
    }
  };

  const enqueuePcm24kAudio = (base64Pcm: string) => {
    const ctx = playbackCtxRef.current;
    if (!ctx) return;
    const rawBytes = base64ToUint8Array(base64Pcm);
    const sampleCount = Math.floor(rawBytes.byteLength / 2);
    if (sampleCount <= 0) return;

    const view = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
    const audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
    const channelData = audioBuffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      channelData[i] = view.getInt16(i * 2, true) / 32768;
    }

    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + audioBuffer.duration;
    activeSourcesRef.current.add(src);
    src.onended = () => {
      activeSourcesRef.current.delete(src);
    };
    src.start(startAt);
  };

  const disconnectCall = () => {
    stopPlaybackQueue();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setEcoListening(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'end_call' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (captureCtxRef.current) {
      void captureCtxRef.current.close().catch(() => undefined);
      captureCtxRef.current = null;
    }
    if (playbackCtxRef.current) {
      void playbackCtxRef.current.close().catch(() => undefined);
      playbackCtxRef.current = null;
    }
    setStatus('idle');
  };

  useEffect(() => {
    if (!open) {
      disconnectCall();
    }
    return () => {
      disconnectCall();
    };
  }, [open]);

  const speakLocallyFree = (text: string, spokenLang?: SupportedLanguage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    try {
      window.speechSynthesis.cancel();
      const targetLang = spokenLang || detectInputLanguage(text, language);
      const bcp47 = getSpeechBcp47ForLanguage(targetLang);
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = bcp47;
      utter.rate = 1.02;
      const voices = window.speechSynthesis.getVoices();
      const langPrefix = bcp47.split('-')[0].toLowerCase();
      const matched =
        voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
      if (matched) utter.voice = matched;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  };

  const sendEcoVoiceTurn = async (spokenText: string) => {
    const clean = spokenText.trim();
    if (!clean) return;
    setErrorMsg('');
    setEcoBusy(true);
    const detected = detectInputLanguage(clean, language);
    setTranscripts((prev) => [...prev.slice(-18), { speaker: 'Vous', text: clean }]);
    try {
      const res = await apiFetch<{
        replyText: string;
        detectedLanguage?: SupportedLanguage;
        modelDisplayName: string;
        billingMode: string;
        creditsCharged: number;
      }>('/api/nextgen/voice/eco-turn', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: agent?.id,
          transcript: clean,
          preferredLanguage: detected,
        }),
      });
      setTranscripts((prev) => [
        ...prev.slice(-18),
        { speaker: `${agent?.name || 'Agent'} (${zeroCostLabel} · ${res.modelDisplayName})`, text: res.replyText },
      ]);
      speakLocallyFree(res.replyText, res.detectedLanguage || detected);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur pendant le tour vocal économique.');
    } finally {
      setEcoBusy(false);
    }
  };

  const toggleEcoBrowserMic = () => {
    if (ecoListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setEcoListening(false);
      return;
    }

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg(
        `Votre navigateur ne supporte pas la dictée vocale. Utilisez le champ texte ci-dessous (toujours à ${zeroCostLabel} avec réponse vocale navigateur).`,
      );
      return;
    }

    setErrorMsg('');
    const rec = new SpeechRec();
    rec.lang = getSpeechBcp47ForLanguage(language);
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      const spoken = event?.results?.[0]?.[0]?.transcript || '';
      setEcoListening(false);
      if (spoken.trim()) {
        void sendEcoVoiceTurn(spoken);
      }
    };
    rec.onerror = (ev: any) => {
      setEcoListening(false);
      if (ev?.error && ev.error !== 'aborted') {
        setErrorMsg(`Micro navigateur (${ev.error}). Vous pouvez aussi taper ci-dessous.`);
      }
    };
    rec.onend = () => {
      setEcoListening(false);
    };
    recognitionRef.current = rec;
    setEcoListening(true);
    rec.start();
  };

  const startDuplexCall = async () => {
    setErrorMsg('');
    setStatus('connecting');
    setTranscripts([]);

    try {
      let token = getPlatformSessionToken() || '';
      if (!token) {
        const supa = getSupabaseBrowserClient();
        if (supa) {
          const { data } = await supa.auth.getSession();
          token = data.session?.access_token || '';
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const captureCtx = new AudioContext({ sampleRate: 16000 });
      captureCtxRef.current = captureCtx;
      const playbackCtx = new AudioContext({ sampleRate: 24000 });
      playbackCtxRef.current = playbackCtx;
      nextStartTimeRef.current = playbackCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        token,
        organizationId,
        agentId: agent?.id || '',
        voiceName,
        mode,
      });
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live-voice?${qs.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'ready') {
            setStatus('connected');
          } else if (msg.type === 'audio_out' && msg.dataBase64) {
            enqueuePcm24kAudio(msg.dataBase64);
          } else if (msg.type === 'interrupted') {
            stopPlaybackQueue();
          } else if (msg.type === 'input_transcript' && msg.text) {
            setTranscripts((prev) => [...prev.slice(-18), { speaker: 'Vous', text: msg.text }]);
          } else if ((msg.type === 'output_transcript' || msg.type === 'text_out') && msg.text) {
            setTranscripts((prev) => [
              ...prev.slice(-18),
              { speaker: agent?.name || 'Agent Geniis', text: msg.text },
            ]);
          } else if (msg.type === 'error') {
            setErrorMsg(msg.message || 'Erreur session vocale.');
            setStatus('error');
            if (msg.code === 'ECO_BROWSER_REQUIRED') {
              setTab('eco_browser');
            }
          } else if (msg.type === 'session_closed') {
            setStatus('idle');
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        setErrorMsg('Connexion WebSocket vocale impossible.');
        setStatus('error');
      };

      ws.onclose = () => {
        setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
      };

      const source = captureCtx.createMediaStreamSource(stream);
      const processor = captureCtx.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (e) => {
        if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
        const floatSamples = e.inputBuffer.getChannelData(0);
        const pcm16 = float32ToPcm16(floatSamples, captureCtx.sampleRate, 16000);
        ws.send(
          JSON.stringify({
            type: 'audio_pcm',
            dataBase64: arrayBufferToBase64(pcm16.buffer as ArrayBuffer),
          }),
        );
      };
      source.connect(processor);
      processor.connect(captureCtx.destination);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Accès microphone ou WebSocket refusé.');
      setStatus('error');
    }
  };

  const handleSendTextToLive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const txt = textInput.trim();
    setTranscripts((prev) => [...prev.slice(-18), { speaker: 'Vous', text: txt }]);
    wsRef.current.send(JSON.stringify({ type: 'text', text: txt }));
    setTextInput('');
  };

  const handleLaunchTwilioCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setCallingTwilio(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/nextgen/voice/twilio-outbound', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: agent?.id,
          toPhoneNumber: phoneNumber,
          openingMessage: openingMsg,
        }),
      });
      emitGlobalToast({
        type: res.ok ? 'success' : 'error',
        title: 'Appel Téléphonique',
        message: res.message,
      });
      if (res.ok) onClose();
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Erreur appel téléphonique',
        message: err?.message || 'Impossible de lancer l’appel téléphonique.',
      });
    } finally {
      setCallingTwilio(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400">
              <Radio className="w-3.5 h-3.5" />
              <span>Moteur Vocal Temps Réel Full-Duplex & Téléphonie</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              Appeler {agent?.name || 'votre Collaborateur IA'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              disconnectCall();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode switch */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('eco_browser')}
            className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors flex flex-col items-center ${
              tab === 'eco_browser'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <span>Mode Éco ({zeroCostLabel})</span>
            <span className="text-[10px] opacity-85 font-normal">Micro + Voix Navigateur</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('duplex')}
            className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors flex flex-col items-center ${
              tab === 'duplex'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <span>Voix Live HD (&lt;400ms)</span>
            <span className="text-[10px] opacity-80 font-normal">
              {policy?.hasPersonalGeminiByomKey
                ? '0 cr. (Votre BYOM)'
                : `${policy?.liveVoiceCreditsPerMinute ?? 2} cr./min`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('twilio')}
            className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors flex flex-col items-center ${
              tab === 'twilio'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <span>Téléphone Direct</span>
            <span className="text-[10px] opacity-80 font-normal">Appel réseau réel</span>
          </button>
        </div>

        {/* Clear transparency banner */}
        {!loadingPolicy && policy && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
              tab === 'eco_browser' || policy.hasPersonalGeminiByomKey
                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                : 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900 text-sky-900 dark:text-sky-200'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              {tab === 'eco_browser' ? (
                <>
                  <div className="font-bold">Mode Économie Activé : 0 crédit · {zeroCostLabel} de coût audio</div>
                  <div className="text-[11px] opacity-90">
                    Utilise le micro et la synthèse vocale de votre navigateur + le Pool IA Gratuit (ou votre BYOM). Idéal pour économiser à 100 %.
                  </div>
                </>
              ) : policy.hasPersonalGeminiByomKey ? (
                <>
                  <div className="font-bold">Votre clé IA personnelle (BYOM) est active : 0 crédit plateforme</div>
                  <div className="text-[11px] opacity-90">
                    Le streaming audio temps réel HD passe par votre propre clé chiffrée (max {Math.round(policy.liveVoiceMaxSeconds / 60)} min/appel).
                  </div>
                </>
              ) : policy.liveVoiceGeminiAllowed ? (
                <>
                  <div className="font-bold">
                    Streaming Voix Live HD : {policy.liveVoiceCreditsPerMinute} crédits / minute
                  </div>
                  <div className="text-[11px] opacity-90">
                    Solde actuel : <strong>{policy.availableCredits} cr.</strong> · Plafond de sécurité : {Math.round(policy.liveVoiceMaxSeconds / 60)} min max. Pour ne rien payer, basculez sur « Mode Éco ({zeroCostLabel}) ».
                  </div>
                </>
              ) : (
                <>
                  <div className="font-bold">Voix Live HD verrouillée sur le forfait {policy.planName}</div>
                  <div className="text-[11px] opacity-90">
                    {policy.liveVoiceBlockReason}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'eco_browser' ? (
          <div className="space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col items-center justify-center gap-3 py-5 rounded-xl bg-emerald-50/50 dark:bg-slate-950 border border-emerald-200/80 dark:border-slate-800">
              <button
                type="button"
                disabled={ecoBusy}
                onClick={toggleEcoBrowserMic}
                className={`px-6 py-3 rounded-xl text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-colors ${
                  ecoListening
                    ? 'bg-red-600 hover:bg-red-700 animate-pulse'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {ecoBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : ecoListening ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
                {ecoBusy
                  ? `Réponse en cours (${zeroCostLabel})...`
                  : ecoListening
                    ? 'Écoute en cours — cliquez pour arrêter'
                    : `Parler au micro (Mode Économie ${zeroCostLabel})`}
              </button>
              <span className="text-[11px] text-slate-500">
                0 crédit débité · Réponse orale instantanée par la voix du navigateur
              </span>
            </div>

            <div className="h-40 overflow-y-auto p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-2 text-xs">
              {transcripts.length === 0 ? (
                <p className="text-slate-400 text-center py-10">
                  Cliquez sur le micro ou saisissez une phrase ci-dessous pour parler gratuitement avec {agent?.name || 'votre agent'}.
                </p>
              ) : (
                transcripts.map((t, idx) => (
                  <div key={idx}>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{t.speaker} : </span>
                    <span className="text-slate-600 dark:text-slate-300">{t.text}</span>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!ecoInput.trim() || ecoBusy) return;
                const val = ecoInput;
                setEcoInput('');
                void sendEcoVoiceTurn(val);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={ecoInput}
                onChange={(e) => setEcoInput(e.target.value)}
                placeholder={`Ou écrivez ici pour obtenir une réponse orale gratuite (${zeroCostLabel})...`}
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={ecoBusy || !ecoInput.trim()}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        ) : tab === 'duplex' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Voix neuronale
                </label>
                <select
                  value={voiceName}
                  disabled={status !== 'idle'}
                  onChange={(e) => setVoiceName(e.target.value as (typeof VOICES)[number])}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Canal Live API
                </label>
                <select
                  value={mode}
                  disabled={status !== 'idle'}
                  onChange={(e) => setMode(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="duplex">Conversation interactive HD</option>
                  <option value="translate">Interprète / Traduction Live</option>
                  <option value="transcribe">Dictée & Transcription Live</option>
                </select>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {/* Live controls */}
            <div className="flex flex-col items-center justify-center gap-3 py-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {status === 'idle' || status === 'error' ? (
                policy && !policy.liveVoiceGeminiAllowed ? (
                  <div className="text-center space-y-2 px-4">
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Pour démarrer un appel vocal sans frais serveur, utilisez le Mode Économie ({zeroCostLabel}) ou rechargez vos crédits / activez un Pass 24h.
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('eco_browser')}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      Utiliser le Mode Économie ({zeroCostLabel})
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startDuplexCall()}
                    className="px-6 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold flex items-center gap-2 shadow-sm"
                  >
                    <PhoneCall className="w-4 h-4" />
                    Démarrer l’appel Voix Live HD (
                    {policy?.hasPersonalGeminiByomKey
                      ? '0 cr. · BYOM'
                      : `${policy?.liveVoiceCreditsPerMinute ?? 2} cr./min`}
                    )
                  </button>
                )
              ) : status === 'connecting' ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Connexion au pont audio WebSocket duplex...
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                    <Volume2 className="w-4 h-4 animate-pulse" />
                    En ligne · Parlez pour interrompre
                  </div>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className={`p-2.5 rounded-xl border text-xs font-semibold ${
                      muted
                        ? 'bg-amber-50 border-amber-300 text-amber-700'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                    title={muted ? 'Réactiver le micro' : 'Couper le micro'}
                  >
                    {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={disconnectCall}
                    className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <PhoneOff className="w-4 h-4" />
                    Raccrocher
                  </button>
                </div>
              )}
            </div>

            {/* Live transcript feed */}
            <div className="h-40 overflow-y-auto p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-2 text-xs">
              {transcripts.length === 0 ? (
                <p className="text-slate-400 text-center py-10">
                  La transcription temps réel de votre conversation apparaîtra ici.
                </p>
              ) : (
                transcripts.map((t, idx) => (
                  <div key={idx}>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{t.speaker} : </span>
                    <span className="text-slate-600 dark:text-slate-300">{t.text}</span>
                  </div>
                ))
              )}
            </div>

            {status === 'connected' && (
              <form onSubmit={handleSendTextToLive} className="flex gap-2">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Envoyer une précision écrite pendant l’appel..."
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            )}
          </div>
        ) : (
          <form onSubmit={handleLaunchTwilioCall} className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Votre collaborateur Geniis appelle un vrai numéro mobile ou fixe avec synthèse vocale interactive en français.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Numéro cible (format international E.164)
              </label>
              <input
                type="tel"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+2290197000000 ou +33612345678"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Phrase d’accueil prononcée au décroché
              </label>
              <textarea
                rows={3}
                value={openingMsg}
                onChange={(e) => setOpeningMsg(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={callingTwilio}
                className="px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-2"
              >
                {callingTwilio ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Phone className="w-3.5 h-3.5" />}
                Lancer l’appel téléphonique
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
