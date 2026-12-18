import crypto from 'node:crypto';
import type { Server as HttpServer, IncomingMessage } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality } from '@google/genai';
import type { SupportedLanguage, VoiceCallLogRecord } from '../../src/shared/types.ts';
import { getSupabaseAdmin, getSupabasePublic, isMissingSchemaTableError } from './supabase.ts';
import { verifyPlatformSessionToken } from './oauthAndSession.ts';
import { getAppBaseUrl } from './authSecurityStore.ts';
import { repository } from './repository.ts';
import {
  getTwilioVoiceCredentials,
  isValidE164Phone,
  normalizeE164Phone,
} from './twilioPhoneOtp.ts';
import { buildGrandRagContext } from './grandRagAndCacheService.ts';
import { generateUnifiedAiTextOrJson } from './unifiedAiBrain.ts';
import {
  LIVE_VOICE_CREDITS_PER_MINUTE,
  getNextGenEconomyPolicy,
  resolveOrganizationGeminiKey,
} from './economyPolicy.ts';

const memVoiceLogs = new Map<string, VoiceCallLogRecord[]>();
let wsAttached = false;

export function isLiveVoiceWebSocketReady(): boolean {
  return wsAttached;
}

function mapVoiceRow(row: any): VoiceCallLogRecord {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    agentId: row.agent_id ?? null,
    agentName: row.agent_name ?? null,
    channel: row.channel as VoiceCallLogRecord['channel'],
    targetNumber: row.target_number ?? null,
    voiceName: String(row.voice_name || 'Zephyr'),
    status: row.status as VoiceCallLogRecord['status'],
    transcriptExcerpt: row.transcript_excerpt ?? null,
    durationSeconds: Number(row.duration_seconds || 0),
    billingMode: (row.billing_mode || 'eco_zero_cost') as VoiceCallLogRecord['billingMode'],
    creditsCharged: Number(row.credits_charged || 0),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function saveVoiceCallLog(log: VoiceCallLogRecord): Promise<void> {
  const list = memVoiceLogs.get(log.organizationId) || [];
  const idx = list.findIndex((l) => l.id === log.id);
  if (idx >= 0) list[idx] = log;
  else list.unshift(log);
  memVoiceLogs.set(log.organizationId, list.slice(0, 80));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('voice_call_logs').upsert({
        id: log.id,
        organization_id: log.organizationId,
        agent_id: log.agentId ?? null,
        agent_name: log.agentName ?? null,
        channel: log.channel,
        target_number: log.targetNumber ?? null,
        voice_name: log.voiceName,
        status: log.status,
        transcript_excerpt: log.transcriptExcerpt ? log.transcriptExcerpt.slice(0, 2000) : null,
        duration_seconds: log.durationSeconds,
        billing_mode: log.billingMode || 'eco_zero_cost',
        credits_charged: Number(log.creditsCharged || 0),
        created_at: log.createdAt,
      });
      if (error && !isMissingSchemaTableError(error)) {
        // non-blocking
      }
    } catch {
      // non-blocking
    }
  }
}

export async function listVoiceCallLogs(
  organizationId: string,
  limit = 30,
): Promise<VoiceCallLogRecord[]> {
  if (!organizationId) return [];
  const local = memVoiceLogs.get(organizationId) || [];
  const byId = new Map<string, VoiceCallLogRecord>(local.map((r) => [r.id, r]));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('voice_call_logs')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (!error && Array.isArray(data)) {
        for (const row of data) byId.set(String(row.id), mapVoiceRow(row));
      }
    } catch {
      // fallback
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);
}

async function authorizeWsToken(token: string, organizationId: string): Promise<{ ok: boolean; userId: string }> {
  const clean = (token || '').trim();
  if (clean.startsWith('uaw1.')) {
    const session = verifyPlatformSessionToken(clean);
    if (!session) return { ok: false, userId: '' };
    if (organizationId && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        await repository.assertOrganizationAccess(session.sub, organizationId);
      } catch {
        return { ok: false, userId: '' };
      }
    }
    return { ok: true, userId: session.sub };
  }

  if (clean) {
    const verifier = getSupabaseAdmin() ?? getSupabasePublic();
    if (verifier) {
      const { data, error } = await verifier.auth.getUser(clean);
      if (!error && data?.user) {
        if (organizationId) {
          try {
            await repository.assertOrganizationAccess(data.user.id, organizationId);
          } catch {
            return { ok: false, userId: '' };
          }
        }
        return { ok: true, userId: data.user.id };
      }
    }
  }

  if (
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_UNAUTH_PREVIEW === 'true'
  ) {
    return { ok: true, userId: 'preview-user' };
  }
  return { ok: false, userId: '' };
}

function sendWsJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachLiveVoiceWebSocketServer(httpServer: HttpServer): void {
  if (wsAttached) return;
  const wss = new WebSocketServer({ noServer: true });
  wsAttached = true;

  httpServer.on('upgrade', (req: IncomingMessage, socket, head) => {
    const rawUrl = req.url || '/';
    let pathname = '/';
    try {
      pathname = new URL(rawUrl, 'http://localhost').pathname;
    } catch {
      pathname = rawUrl.split('?')[0];
    }
    if (pathname !== '/ws/live-voice') {
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (ws: WebSocket, req: IncomingMessage) => {
    const startedMs = Date.now();
    let callLogId = crypto.randomUUID();
    let orgId = '';
    let agentId = '';
    let agentName = 'Collaborateur IA Geniis';
    let voiceName = 'Zephyr';
    const transcriptLines: string[] = [];
    let liveSession: any = null;
    let closed = false;

    const url = new URL(req.url || '/ws/live-voice', 'http://localhost');
    const token = url.searchParams.get('token') || '';
    orgId = (url.searchParams.get('organizationId') || '').trim();
    agentId = (url.searchParams.get('agentId') || '').trim();
    voiceName = (url.searchParams.get('voiceName') || 'Zephyr').trim();
    const liveMode = (url.searchParams.get('mode') || 'duplex').trim();

    const auth = await authorizeWsToken(token, orgId);
    if (!auth.ok) {
      sendWsJson(ws, { type: 'error', message: 'Authentification requise pour le canal vocal temps réel.' });
      ws.close(1008, 'Unauthorized');
      return;
    }

    const policy = orgId ? await getNextGenEconomyPolicy(orgId) : null;
    const resolvedKey = await resolveOrganizationGeminiKey(orgId || undefined);
    const apiKey = resolvedKey.apiKey;
    const usingPersonalByom = resolvedKey.source === 'user_byom_vault';
    const billingMode: NonNullable<VoiceCallLogRecord['billingMode']> = usingPersonalByom
      ? 'byom_zero_cost'
      : 'paid_credits';

    if (!apiKey) {
      sendWsJson(ws, {
        type: 'error',
        code: 'ECO_BROWSER_REQUIRED',
        message:
          'Aucune clé vocale HD disponible. Passez sur le Mode Économie (Gratuit · Micro + Voix Navigateur) dans cette fenêtre.',
      });
      ws.close(1011, 'Missing Audio Key');
      return;
    }

    if (policy && !usingPersonalByom && !policy.liveVoiceGeminiAllowed) {
      sendWsJson(ws, {
        type: 'error',
        code: 'ECO_BROWSER_REQUIRED',
        message:
          policy.liveVoiceBlockReason ||
          'La Voix Live HD nécessite une clé IA personnelle (BYOM), un Pass 24h ou des crédits. Utilisez le Mode Économie (Gratuit · Voix Navigateur).',
      });
      ws.close(1008, 'Plan or Credit Limit');
      return;
    }

    const maxDurationSeconds = policy?.liveVoiceMaxSeconds || 180;
    let totalCreditsCharged = 0;
    let durationLimitTimer: ReturnType<typeof setTimeout> | null = null;
    let billingIntervalTimer: ReturnType<typeof setInterval> | null = null;

    if (!usingPersonalByom && orgId) {
      const meterRes = await repository
        .meterCredits(
          orgId,
          'ai_reasoning',
          -LIVE_VOICE_CREDITS_PER_MINUTE,
          'Appel Voix Live HD (minute 1)',
          `livevoice-${callLogId}-m1`,
        )
        .catch(() => null);
      if (meterRes) {
        totalCreditsCharged += LIVE_VOICE_CREDITS_PER_MINUTE;
      }
    }

    try {
      let agentRole = 'Collaborateur IA Polyvalent';
      if (orgId && agentId) {
        const ag = await repository.findAgentById(agentId, orgId).catch(() => null);
        if (ag) {
          agentName = ag.name;
          agentRole = ag.roleTitle;
        }
      }
      const ragDigest = orgId
        ? await buildGrandRagContext({ organizationId: orgId, agentId, agentRole }).catch(() => '')
        : '';

      const systemInstruction = [
        `Tu es ${agentName}, poste « ${agentRole} » sur la plateforme Geniis.`,
        'Tu es actuellement en appel vocal temps réel full-duplex avec ton dirigeant ou client.',
        'Réponds de façon naturelle, orale, concise, claire et chaleureuse, sans balises Markdown.',
        ragDigest ? `Contexte interne de l'entreprise :\n${ragDigest.slice(0, 1800)}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const modelId =
        liveMode === 'translate'
          ? 'gemini-4-live-translate'
          : liveMode === 'transcribe'
            ? 'gemini-3.5-transcribe-live'
            : 'gemini-4-live';

      const liveAi = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const allowedVoices = ['Zephyr', 'Puck', 'Kore', 'Charon', 'Fenrir', 'Aoede'];
      const safeVoice = allowedVoices.includes(voiceName) ? voiceName : 'Zephyr';

      liveSession = await liveAi.live.connect({
        model: modelId,
        config: {
          responseModalities: liveMode === 'transcribe' ? [Modality.TEXT] : [Modality.AUDIO],
          systemInstruction,
          ...(liveMode !== 'transcribe'
            ? {
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: safeVoice } },
                },
                outputAudioTranscription: {},
              }
            : {}),
          inputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            sendWsJson(ws, {
              type: 'ready',
              callId: callLogId,
              model: modelId,
              agentName,
              voiceName: safeVoice,
              billingMode,
              creditsPerMinute: usingPersonalByom ? 0 : LIVE_VOICE_CREDITS_PER_MINUTE,
              maxDurationSeconds,
            });

            durationLimitTimer = setTimeout(() => {
              if (!closed) {
                sendWsJson(ws, {
                  type: 'error',
                  message: `Durée maximale atteinte (${Math.round(maxDurationSeconds / 60)} min) pour protéger votre solde. Vous pouvez relancer un nouvel appel ou passer en Mode Économie (Gratuit).`,
                });
                ws.close(1000, 'Max call duration reached');
              }
            }, maxDurationSeconds * 1000);

            if (!usingPersonalByom && orgId) {
              let minuteIndex = 1;
              billingIntervalTimer = setInterval(async () => {
                if (closed) return;
                minuteIndex++;
                const wallet = await repository.getWalletSnapshot(orgId).catch(() => null);
                const availableCredits =
                  Number(wallet?.purchasedCredits || 0) + Number(wallet?.monthlyIncludedCredits || 0);
                if (!wallet || availableCredits < LIVE_VOICE_CREDITS_PER_MINUTE) {
                  sendWsJson(ws, {
                    type: 'error',
                    code: 'ECO_BROWSER_REQUIRED',
                    message: 'Crédits épuisés pendant l’appel Live. Basculez vers le Mode Économie (Gratuit · Voix Navigateur).',
                  });
                  ws.close(1008, 'Credits exhausted');
                  return;
                }
                await repository
                  .meterCredits(
                    orgId,
                    'ai_reasoning',
                    -LIVE_VOICE_CREDITS_PER_MINUTE,
                    `Appel Voix Live HD (minute ${minuteIndex})`,
                    `livevoice-${callLogId}-m${minuteIndex}`,
                  )
                  .catch(() => undefined);
                totalCreditsCharged += LIVE_VOICE_CREDITS_PER_MINUTE;
              }, 60_000);
            }
          },
          onmessage: (msg: any) => {
            if (closed) return;
            const sc = msg?.serverContent;
            if (!sc) return;

            if (sc.interrupted) {
              sendWsJson(ws, { type: 'interrupted' });
            }

            const inTrans = sc.inputTranscription?.text;
            if (typeof inTrans === 'string' && inTrans.trim()) {
              transcriptLines.push(`Utilisateur: ${inTrans.trim()}`);
              sendWsJson(ws, { type: 'input_transcript', text: inTrans });
            }

            const outTrans = sc.outputTranscription?.text;
            if (typeof outTrans === 'string' && outTrans.trim()) {
              transcriptLines.push(`${agentName}: ${outTrans.trim()}`);
              sendWsJson(ws, { type: 'output_transcript', text: outTrans });
            }

            const parts = sc.modelTurn?.parts;
            if (Array.isArray(parts)) {
              for (const part of parts) {
                if (part?.inlineData?.data && String(part.inlineData.mimeType || '').startsWith('audio/')) {
                  sendWsJson(ws, {
                    type: 'audio_out',
                    mimeType: part.inlineData.mimeType,
                    dataBase64: part.inlineData.data,
                  });
                } else if (typeof part?.text === 'string' && part.text.trim()) {
                  transcriptLines.push(`${agentName}: ${part.text.trim()}`);
                  sendWsJson(ws, { type: 'text_out', text: part.text });
                }
              }
            }

            if (sc.turnComplete) {
              sendWsJson(ws, { type: 'turn_complete' });
            }
          },
          onerror: (err: any) => {
            sendWsJson(ws, {
              type: 'error',
              message: err?.message || 'Erreur flux audio Gemini Live.',
            });
          },
          onclose: () => {
            if (!closed) {
              sendWsJson(ws, { type: 'session_closed' });
            }
          },
        },
      });

      if (orgId) {
        await saveVoiceCallLog({
          id: callLogId,
          organizationId: orgId,
          agentId: agentId || null,
          agentName,
          channel: 'gemini_live_duplex',
          voiceName: safeVoice,
          status: 'active',
          transcriptExcerpt: '',
          durationSeconds: 0,
          billingMode,
          creditsCharged: totalCreditsCharged,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      sendWsJson(ws, {
        type: 'error',
        message: err?.message || 'Impossible d’ouvrir la session vocale Gemini Live.',
      });
      ws.close(1011, 'Gemini Live init failed');
      return;
    }

    ws.on('message', (raw) => {
      if (!liveSession || closed) return;
      try {
        const parsed = JSON.parse(raw.toString('utf8')) as any;
        if (parsed?.type === 'audio_pcm' && typeof parsed.dataBase64 === 'string') {
          liveSession.sendRealtimeInput({
            audio: {
              data: parsed.dataBase64,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (parsed?.type === 'text' && typeof parsed.text === 'string' && parsed.text.trim()) {
          transcriptLines.push(`Utilisateur: ${parsed.text.trim()}`);
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: parsed.text.trim() }] }],
            turnComplete: true,
          });
        } else if (parsed?.type === 'end_call') {
          ws.close(1000, 'Ended by user');
        }
      } catch {
        // Ignore malformed frame
      }
    });

    ws.on('close', () => {
      closed = true;
      if (durationLimitTimer) clearTimeout(durationLimitTimer);
      if (billingIntervalTimer) clearInterval(billingIntervalTimer);
      try {
        liveSession?.close?.();
      } catch {
        // ignore
      }
      if (orgId) {
        const durationSeconds = Math.max(1, Math.round((Date.now() - startedMs) / 1000));
        void saveVoiceCallLog({
          id: callLogId,
          organizationId: orgId,
          agentId: agentId || null,
          agentName,
          channel: 'gemini_live_duplex',
          voiceName,
          status: 'completed',
          transcriptExcerpt: transcriptLines.slice(-16).join('\n'),
          durationSeconds,
          billingMode,
          creditsCharged: totalCreditsCharged,
          createdAt: new Date(startedMs).toISOString(),
        });
      }
    });
  });
}

/**
 * 0 € Zero-Cost Voice Turn (for Free Tier & Eco Mode):
 * Routes through Cache -> BYOM -> Free AI Pool (`ecoOnly: true`), returning concise text
 * meant to be spoken locally by the browser Web Speech API (`speechSynthesis`) with 0 server audio billing.
 */
export async function runEcoBrowserVoiceTurn(input: {
  organizationId: string;
  agentId?: string;
  transcript: string;
  userId?: string;
  preferredLanguage?: SupportedLanguage;
}): Promise<{
  replyText: string;
  detectedLanguage: SupportedLanguage;
  modelDisplayName: string;
  billingMode: 'eco_zero_cost' | 'byom_zero_cost';
  creditsCharged: number;
}> {
  const clean = (input.transcript || '').trim();
  if (!clean) throw new Error('Message vocal vide.');

  const { detectInputLanguage } = await import('../../src/shared/languageDetector.ts');
  const detectedLanguage = detectInputLanguage(clean, input.preferredLanguage || 'fr');

  let agentName = 'Collaborateur IA Geniis';
  let agentRole = 'Assistant Professionnel';
  if (input.agentId) {
    const ag = await repository.findAgentById(input.agentId, input.organizationId).catch(() => null);
    if (ag) {
      agentName = ag.name;
      agentRole = ag.roleTitle;
    }
  }

  const aiReply = await generateUnifiedAiTextOrJson({
    organizationId: input.organizationId,
    userId: input.userId,
    agentId: input.agentId,
    agentName,
    agentRole,
    includeOrgMemory: true,
    ecoOnly: true,
    prompt: `Tu es ${agentName} (${agentRole}) en appel vocal direct en Mode Économie (Gratuit).\nLangue détectée de l'utilisateur : "${detectedLanguage}". TU DOIS IMPÉRATIVEMENT RÉPONDRE DANS CETTE MÊME LANGUE (${detectedLanguage}).\nL'utilisateur vient de dire à l'oral : "${clean}".\nRéponds de manière orale, naturelle, chaleureuse et concise (2 à 4 phrases maximum, sans Markdown ni astérisques).`,
    cachePrompt: `${detectedLanguage}::${clean}`,
    operationLabel: 'Appel Vocal Éco (Gratuit · Voix Navigateur)',
    recordLedger: false,
  });

  const cleanSpeech = aiReply.text.replace(/[*#_`]/g, '').trim();
  const billingMode = aiReply.provider === 'byom' ? 'byom_zero_cost' : 'eco_zero_cost';

  await saveVoiceCallLog({
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    agentId: input.agentId || null,
    agentName,
    channel: 'eco_browser_duplex',
    voiceName: `Voix Navigateur (${detectedLanguage})`,
    status: 'completed',
    transcriptExcerpt: `Vous: ${clean}\n${agentName}: ${cleanSpeech}`,
    durationSeconds: Math.max(3, Math.round(cleanSpeech.length / 18)),
    billingMode,
    creditsCharged: 0,
    createdAt: new Date().toISOString(),
  });

  return {
    replyText: cleanSpeech,
    detectedLanguage,
    modelDisplayName: aiReply.modelDisplayName,
    billingMode,
    creditsCharged: 0,
  };
}

export async function triggerTwilioOutboundVoiceCall(input: {
  organizationId: string;
  agentId?: string;
  toPhoneNumber: string;
  openingMessage?: string;
  requestBaseUrl?: string;
}): Promise<{
  ok: boolean;
  callSid?: string;
  status: string;
  message: string;
  callLog: VoiceCallLogRecord;
}> {
  const e164 = normalizeE164Phone(input.toPhoneNumber);
  if (!isValidE164Phone(e164)) {
    throw new Error('Numéro cible invalide. Format international E.164 requis (ex: +229..., +33...).');
  }

  const creds = await getTwilioVoiceCredentials();
  if (!creds.configured) {
    throw new Error(
      'La passerelle de téléphonie sortante n’est pas encore configurée par l’administrateur.',
    );
  }

  let agentName = 'Collaborateur IA Geniis';
  if (input.agentId) {
    const ag = await repository.findAgentById(input.agentId, input.organizationId).catch(() => null);
    if (ag) agentName = ag.name;
  }

  const base = (input.requestBaseUrl || process.env.TWILIO_VOICE_TWIML_URL || getAppBaseUrl()).replace(/\/+$/, '');
  const twimlUrl = `${base}/api/nextgen/voice/twiml/${encodeURIComponent(input.organizationId)}/${encodeURIComponent(input.agentId || 'default')}?intro=${encodeURIComponent((input.openingMessage || '').slice(0, 280))}`;

  const basicAuth = Buffer.from(`${creds.accountSid}:${creds.authToken}`).toString('base64');
  const form = new URLSearchParams({
    To: e164,
    From: creds.fromNumber,
    Url: twimlUrl,
    Method: 'POST',
  });

  const resp = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(creds.accountSid)}/Calls.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(10000),
    },
  );
  const data = (await resp.json().catch(() => ({}))) as any;

  const log: VoiceCallLogRecord = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    agentId: input.agentId || null,
    agentName,
    channel: 'twilio_outbound_call',
    targetNumber: e164,
    voiceName: 'Polly.Lea-Neural',
    status: resp.ok ? 'active' : 'failed',
    transcriptExcerpt: input.openingMessage || `Appel sortant vers ${e164}`,
    durationSeconds: 0,
    createdAt: new Date().toISOString(),
  };
  await saveVoiceCallLog(log);

  if (!resp.ok) {
    return {
      ok: false,
      status: 'failed',
      message: data?.message || `Échec de l’appel téléphonique (HTTP ${resp.status}).`,
      callLog: log,
    };
  }

  return {
    ok: true,
    callSid: String(data.sid || ''),
    status: String(data.status || 'queued'),
    message: `Appel téléphonique lancé vers ${e164} (SID : ${data.sid}).`,
    callLog: log,
  };
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function buildTwilioVoiceTwiml(input: {
  organizationId: string;
  agentId?: string;
  speechResult?: string;
  introMessage?: string;
  actionUrl: string;
}): Promise<string> {
  const speech = (input.speechResult || '').trim();
  let spokenText =
    input.introMessage?.trim() ||
    'Bonjour, ici votre assistant Geniis. Comment puis-je vous aider aujourd’hui ?';

  if (speech) {
    const aiReply = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      agentId: input.agentId && input.agentId !== 'default' ? input.agentId : undefined,
      prompt: `Tu es au téléphone avec un interlocuteur qui vient de dire : "${speech}". Réponds-lui en français de manière directe, naturelle et courte (2 phrases maximum).`,
      operationLabel: 'Appel téléphonique Twilio TwiML',
      recordLedger: false,
    }).catch(() => null);
    if (aiReply?.text) {
      spokenText = aiReply.text.replace(/[*#_`]/g, '').slice(0, 420);
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Response>',
    `  <Gather input="speech" language="fr-FR" speechTimeout="auto" action="${escapeXml(input.actionUrl)}" method="POST">`,
    `    <Say voice="Polly.Lea-Neural" language="fr-FR">${escapeXml(spokenText)}</Say>`,
    '  </Gather>',
    '  <Say voice="Polly.Lea-Neural" language="fr-FR">Je reste à votre disposition. À très bientôt.</Say>',
    '</Response>',
  ].join('\n');
}
