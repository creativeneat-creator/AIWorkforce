import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bookmark,
  Command,
  Compass,
  Lightbulb,
  MapPin,
  Mic,
  MicOff,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type {
  AgentRecord,
  NavSectionId,
  OrgAbsenceDelegationMandate,
  SupportedLanguage,
} from '../shared/types';
import { detectInputLanguage, getSpeechBcp47ForLanguage } from '../shared/languageDetector';
import {
  detectOrganizationTeamGaps,
  diagnoseTechnicalErrorDeterministic,
  JARVIS_KNOWLEDGE_GRAPH,
  queryJarvisDeterministic,
  simulateAbsenceDryRun,
  type JarvisActionChip,
  type JarvisContextSnapshot,
} from '../lib/jarvisEngine';
import {
  loadJarvisContinuity,
  saveJarvisContinuity,
  type JarvisContinuityState,
  type JarvisProactiveTrigger,
} from '../lib/jarvisEventBus';
import { apiFetch } from '../lib/supabaseClient';
import { JarvisSpotlightOverlay, type JarvisSpotlightStep } from './JarvisSpotlightOverlay';
import { AgentDeskOnboardingGuide, isGuideDismissed } from './AgentDeskOnboardingGuide';
import type { FashionAtelierTab } from './FashionAtelierStudioView';
import type { StudioDomainId, StudioPricingMatrix } from '../shared/verticalStudios';

export interface JarvisPrefillAgentPayload {
  roleHint?: string;
  scheduleStart?: string;
  scheduleEnd?: string;
}

interface JarvisChatEntry {
  id: string;
  sender: 'user' | 'jarvis';
  text: string;
  title?: string;
  detectedLang: SupportedLanguage;
  latencyMs?: number;
  chips?: JarvisActionChip[];
  createdAt: string;
}

interface JarvisCopilotWidgetProps {
  language: SupportedLanguage;
  context: JarvisContextSnapshot;
  agents: AgentRecord[];
  studioMatrix?: StudioPricingMatrix | null;
  planTier?: string | null;
  absenceMandate?: OrgAbsenceDelegationMandate | null;
  proactiveTrigger?: JarvisProactiveTrigger | null;
  onDismissProactive?: () => void;
  externalPromptRequest?: { id: string; text: string } | null;
  onConsumeExternalPrompt?: () => void;
  recentTechnicalError?: string | null;
  onClearTechnicalError?: () => void;
  onNavigate?: (section: NavSectionId) => void;
  onOpenApps?: () => void;
  onPrefillAgent?: (payload: JarvisPrefillAgentPayload) => void;
}

const SECTION_LABELS_FR: Record<string, string> = {
  overview: 'Tableau de bord',
  workforce: 'Entreprises, Postes & Agents',
  agent_desk: 'Bureau & Chat IA',
  missions: 'Missions & Validations',
  delegation_absence: 'Délégation & Absence',
  revenue_hunter: 'Chasseur Clients & WhatsAds',
  runtime: 'Extensions, Sites & Appareils',
  vault: 'Coffre Documentaire',
  payments: 'Abonnements & Paiements',
  byom: 'Moteurs & Modèles IA (BYOM)',
  security: 'Sécurité & Audit',
};

export const JarvisCopilotWidget: React.FC<JarvisCopilotWidgetProps> = ({
  language,
  context,
  agents,
  studioMatrix = null,
  planTier = null,
  absenceMandate = null,
  proactiveTrigger,
  onDismissProactive,
  externalPromptRequest,
  onConsumeExternalPrompt,
  recentTechnicalError,
  onClearTechnicalError,
  onNavigate,
  onOpenApps,
  onPrefillAgent,
}) => {
  const [open, setOpen] = useState(false);
  const [edgeExpanded, setEdgeExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'copilot' | 'radar' | 'palette'>('copilot');
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState<JarvisChatEntry[]>([]);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [dictating, setDictating] = useState(false);
  const [spotlightSteps, setSpotlightSteps] = useState<JarvisSpotlightStep[]>([]);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [showResumeBanner, setShowResumeBanner] = useState(true);
  const [guideAgent, setGuideAgent] = useState<AgentRecord | null>(null);
  const [guideVisible, setGuideVisible] = useState(false);
  const [guideReopenSeq, setGuideReopenSeq] = useState(0);
  const recognitionRef = useRef<any>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const wasAuthenticatedRef = useRef<boolean>(false);
  const autoOpenedUserKeyRef = useRef<string | null>(null);
  const edgeCollapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (edgeCollapseTimerRef.current) clearTimeout(edgeCollapseTimerRef.current);
    };
  }, []);

  const scheduleMobileEdgeCollapse = () => {
    if (edgeCollapseTimerRef.current) clearTimeout(edgeCollapseTimerRef.current);
    edgeCollapseTimerRef.current = setTimeout(() => {
      setEdgeExpanded(false);
    }, 4500);
  };

  const handleLauncherClick = () => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
    if (isMobile && !edgeExpanded) {
      setEdgeExpanded(true);
      scheduleMobileEdgeCollapse();
      return;
    }
    if (edgeCollapseTimerRef.current) clearTimeout(edgeCollapseTimerRef.current);
    setEdgeExpanded(false);
    setOpen(true);
  };

  const [continuity, setContinuity] = useState<JarvisContinuityState>(() =>
    loadJarvisContinuity({
      isAuthenticated: context.isAuthenticated,
      userId: context.isAuthenticated ? 'auth' : null,
      organizationId: context.organizationId || null,
    }),
  );

  // Reload / hydrate private continuity strictly scoped to user & org
  useEffect(() => {
    const localState = loadJarvisContinuity({
      isAuthenticated: context.isAuthenticated,
      userId: context.isAuthenticated ? 'auth' : null,
      organizationId: context.organizationId || null,
    });
    setContinuity(localState);

    if (context.isAuthenticated && context.organizationId) {
      apiFetch<{ continuity?: Partial<JarvisContinuityState> | null }>(
        `/api/jarvis/continuity?organizationId=${encodeURIComponent(context.organizationId)}`,
        { skipConfirm: true },
      )
        .then((res) => {
          if (res?.continuity) {
            setContinuity((prev) => {
              const merged: JarvisContinuityState = {
                ...prev,
                lastSection: (res.continuity?.lastSection as NavSectionId) || prev.lastSection,
                lastStepLabel: res.continuity?.lastStepLabel || prev.lastStepLabel,
                draftAgentRole: res.continuity?.draftAgentRole || prev.draftAgentRole,
                fluencyScore: res.continuity?.fluencyScore ?? prev.fluencyScore,
                preferredVoiceEnabled:
                  res.continuity?.preferredVoiceEnabled !== undefined
                    ? Boolean(res.continuity.preferredVoiceEnabled)
                    : prev.preferredVoiceEnabled,
                customMacros: Array.isArray(res.continuity?.customMacros)
                  ? (res.continuity.customMacros as any)
                  : prev.customMacros,
              };
              saveJarvisContinuity(true, merged);
              return merged;
            });
          }
        })
        .catch(() => {
          // Non-blocking: local session/user persistence remains active
        });
    }
  }, [context.isAuthenticated, context.organizationId]);

  // Persist current section continuity cleanly
  useEffect(() => {
    if (!context.section) return;
    setContinuity((prev) => {
      if (prev.lastSection === context.section) return prev;
      const next: JarvisContinuityState = {
        ...prev,
        lastSection: context.section,
        lastStepLabel: SECTION_LABELS_FR[context.section!] || context.section,
        updatedAt: new Date().toISOString(),
      };
      saveJarvisContinuity(context.isAuthenticated, next);
      if (context.isAuthenticated && context.organizationId) {
        void apiFetch('/api/jarvis/continuity', {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId: context.organizationId,
            lastSection: next.lastSection,
            lastStepLabel: next.lastStepLabel,
            fluencyScore: next.fluencyScore,
            preferredVoiceEnabled: next.preferredVoiceEnabled,
            customMacros: next.customMacros,
          }),
        }).catch(() => undefined);
      }
      return next;
    });
  }, [context.section, context.isAuthenticated, context.organizationId]);

  // Global Ctrl+K / Cmd+K Command Palette & Copilot Shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
        setActiveTab('palette');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Consume external handoff (e.g. from AgentDesk Credit Shield button)
  useEffect(() => {
    if (!externalPromptRequest?.text) return;
    setOpen(true);
    setActiveTab('copilot');
    void submitJarvisQuery(externalPromptRequest.text);
    onConsumeExternalPrompt?.();
  }, [externalPromptRequest?.id]);

  // Open interactive step-by-step guide inside integrated Geniis system chat (never inside the AI agent chat)
  useEffect(() => {
    const onOpenAgentGuide = (ev: Event) => {
      const detail = (ev as CustomEvent<{ agent?: AgentRecord; forceReopen?: boolean }>).detail;
      const targetAgent = detail?.agent;
      if (!targetAgent) return;
      const force = Boolean(detail?.forceReopen);
      if (!force && isGuideDismissed(targetAgent.id)) return;
      setGuideAgent(targetAgent);
      setGuideVisible(true);
      if (force) {
        setGuideReopenSeq((s) => s + 1);
      }
      setActiveTab('copilot');
      setOpen(true);
    };
    window.addEventListener('geniis:open-agent-guide', onOpenAgentGuide as EventListener);
    return () =>
      window.removeEventListener('geniis:open-agent-guide', onOpenAgentGuide as EventListener);
  }, []);

  // Personalized welcome greeting & auto-start discussion as soon as user connects
  useEffect(() => {
    const isNowConnected = Boolean(context.isAuthenticated && context.appView === 'workspace');
    if (!context.isAuthenticated) {
      if (wasAuthenticatedRef.current) {
        setMessages([]);
        setOpen(false);
        autoOpenedUserKeyRef.current = null;
      }
      wasAuthenticatedRef.current = false;
      return;
    }

    wasAuthenticatedRef.current = true;
    if (!isNowConnected) return;

    const rawName = (context.userName || '').trim();
    const emailLocal =
      context.userEmail && context.userEmail !== 'session@locale.privee'
        ? context.userEmail.split('@')[0]
        : '';
    const formattedEmailName = emailLocal
      ? emailLocal.charAt(0).toUpperCase() + emailLocal.slice(1)
      : '';
    const displayName = rawName || formattedEmailName || 'Utilisateur';
    const orgSuffix = context.organizationName ? ` sur ${context.organizationName}` : '';

    const greetingByLang: Record<string, { title: string; text: string; chips: JarvisActionChip[] }> = {
      fr: {
        title: `Salut ${displayName} !`,
        text: `Salut ${displayName} ! Ravi de vous retrouver${orgSuffix}. La discussion est ouverte : comment puis-je vous aider à démarrer aujourd’hui ?`,
        chips: [
          { id: 'w-desk', label: 'Discuter avec mes agents IA', kind: 'navigate', section: 'agent_desk' },
          { id: 'w-workforce', label: 'Recruter un agent', kind: 'navigate', section: 'workforce' },
        ],
      },
      en: {
        title: `Hi ${displayName}!`,
        text: `Hi ${displayName}! Great to see you${orgSuffix}. Our chat is ready—how can I help you get started today?`,
        chips: [
          { id: 'w-desk', label: 'Chat with my AI agents', kind: 'navigate', section: 'agent_desk' },
          { id: 'w-workforce', label: 'Recruit an agent', kind: 'navigate', section: 'workforce' },
        ],
      },
      es: {
        title: `¡Hola ${displayName}!`,
        text: `¡Hola ${displayName}! Qué gusto verte${orgSuffix}. ¿En qué puedo ayudarte para empezar hoy?`,
        chips: [
          { id: 'w-desk', label: 'Hablar con mis agentes IA', kind: 'navigate', section: 'agent_desk' },
          { id: 'w-workforce', label: 'Reclutar un agente', kind: 'navigate', section: 'workforce' },
        ],
      },
      pt: {
        title: `Olá ${displayName}!`,
        text: `Olá ${displayName}! Bom ver você${orgSuffix}. Como posso ajudar você a começar hoje?`,
        chips: [
          { id: 'w-desk', label: 'Conversar com agentes IA', kind: 'navigate', section: 'agent_desk' },
          { id: 'w-workforce', label: 'Recrutar um agente', kind: 'navigate', section: 'workforce' },
        ],
      },
      de: {
        title: `Hallo ${displayName}!`,
        text: `Hallo ${displayName}! Schön, Sie zu sehen${orgSuffix}. Wie kann ich Ihnen heute zum Start helfen?`,
        chips: [
          { id: 'w-desk', label: 'Mit KI-Agenten chatten', kind: 'navigate', section: 'agent_desk' },
          { id: 'w-workforce', label: 'Agenten einstellen', kind: 'navigate', section: 'workforce' },
        ],
      },
    };
    const localizedGreeting = greetingByLang[language] || greetingByLang.fr;

    const welcomeEntry: JarvisChatEntry = {
      id: 'j-welcome-session',
      sender: 'jarvis',
      title: localizedGreeting.title,
      text: localizedGreeting.text,
      detectedLang: language,
      chips: localizedGreeting.chips,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => {
      if (prev.length === 0) return [welcomeEntry];
      if (prev.length === 1 && prev[0].id === 'j-welcome-session') {
        if (prev[0].text === welcomeEntry.text) return prev;
        return [welcomeEntry];
      }
      return prev;
    });

    const userSessionKey = context.userEmail || context.organizationId || 'connected';
    let alreadyAutoOpened = autoOpenedUserKeyRef.current === userSessionKey;
    if (!alreadyAutoOpened) {
      try {
        const stored = sessionStorage.getItem('uaw_jarvis_greeted_user');
        if (stored === userSessionKey) alreadyAutoOpened = true;
      } catch {
        // ignore
      }
    }
    if (!alreadyAutoOpened) {
      autoOpenedUserKeyRef.current = userSessionKey;
      try {
        sessionStorage.setItem('uaw_jarvis_greeted_user', userSessionKey);
      } catch {
        // ignore
      }
      // On mobile, never auto-open the chat drawer; only user click on the bubble opens it.
      if (typeof window !== 'undefined' && window.innerWidth >= 640) {
        setActiveTab('copilot');
        setOpen(true);
      }
    }
  }, [
    context.isAuthenticated,
    context.appView,
    context.userName,
    context.userEmail,
    context.organizationId,
    context.organizationName,
    language,
  ]);

  useEffect(() => {
    if (!guideVisible) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, open, guideVisible]);

  const teamGaps = useMemo(() => detectOrganizationTeamGaps(agents), [agents]);

  const diagnosticFix = useMemo(
    () => (recentTechnicalError ? diagnoseTechnicalErrorDeterministic(recentTechnicalError) : null),
    [recentTechnicalError],
  );

  const contextPinnedLabel = useMemo(() => {
    if (!context.isAuthenticated || context.appView !== 'workspace') {
      return context.appView === 'landing'
        ? 'Accueil & Découverte Plateforme'
        : context.appView === 'auth'
          ? 'Connexion & Inscription'
          : 'Espace Plateforme';
    }
    const secLabel = (context.section && SECTION_LABELS_FR[context.section]) || 'Espace de travail';
    if (context.section === 'agent_desk' && context.activeAgentName) {
      return `${secLabel} · ${context.activeAgentName} (${context.activeAgentRole || 'Agent IA'})`;
    }
    return context.organizationName ? `${secLabel} · ${context.organizationName}` : secLabel;
  }, [context]);

  function stopSpeaking() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
  }

  function speakJarvisReply(msgId: string, text: string, lang: SupportedLanguage) {
    if (speakingMsgId === msgId) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = text.replace(/[*_`#•→]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return;

    const effectiveLang = detectInputLanguage(clean, lang);
    const bcp47 = getSpeechBcp47ForLanguage(effectiveLang);
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = bcp47;
    const voices = window.speechSynthesis.getVoices();
    const short = bcp47.split('-')[0].toLowerCase();
    const voiceMatch =
      voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(short));
    if (voiceMatch) utterance.voice = voiceMatch;

    setSpeakingMsgId(msgId);
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    window.speechSynthesis.speak(utterance);
  }

  function toggleAudioPreference() {
    const nextEnabled = !continuity.preferredVoiceEnabled;
    if (!nextEnabled) stopSpeaking();
    const next: JarvisContinuityState = {
      ...continuity,
      preferredVoiceEnabled: nextEnabled,
      updatedAt: new Date().toISOString(),
    };
    setContinuity(next);
    saveJarvisContinuity(context.isAuthenticated, next);
    if (context.isAuthenticated && context.organizationId) {
      void apiFetch('/api/jarvis/continuity', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({
          organizationId: context.organizationId,
          preferredVoiceEnabled: nextEnabled,
        }),
      }).catch(() => undefined);
    }
  }

  async function translateJarvisResponseIfNeeded(
    title: string,
    answer: string,
    chips: JarvisActionChip[],
    targetLang: SupportedLanguage,
  ): Promise<{ title: string; answer: string; chips: JarvisActionChip[] }> {
    if (targetLang === 'fr' || targetLang === 'en') {
      return { title, answer, chips };
    }
    try {
      const texts = [title, answer, ...chips.map((c) => c.label)];
      const tr = await apiFetch<{ translations?: Record<string, string> }>('/api/site/translate-batch', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({ targetLanguage: targetLang, texts }),
      });
      if (!tr?.translations) return { title, answer, chips };
      return {
        title: tr.translations[title] || title,
        answer: tr.translations[answer] || answer,
        chips: chips.map((c) => ({ ...c, label: tr.translations?.[c.label] || c.label })),
      };
    } catch {
      return { title, answer, chips };
    }
  }

  async function submitJarvisQuery(rawQuery: string) {
    const q = rawQuery.trim();
    if (!q) return;

    const detectedLang = detectInputLanguage(q, language);
    const userMsg: JarvisChatEntry = {
      id: `j-u-${Date.now()}`,
      sender: 'user',
      text: q,
      detectedLang,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputText('');

    // Command palette fast-path when prefixed by ">"
    if (q.startsWith('>')) {
      const cmd = q.slice(1).trim().toLowerCase();
      if (cmd.includes('whatsads') || cmd.includes('pub')) {
        onNavigate?.('revenue_hunter');
      } else if (cmd.includes('absence') || cmd.includes('deleg')) {
        onNavigate?.('delegation_absence');
      } else if (cmd.includes('chat') || cmd.includes('bureau')) {
        onNavigate?.('agent_desk');
      } else if (cmd.includes('agent') || cmd.includes('poste')) {
        onNavigate?.('workforce');
      } else if (cmd.includes('mission') || cmd.includes('valid')) {
        onNavigate?.('missions');
      }
    }

    // Layer 1 + 2: Local deterministic <20 ms Graph & NLP engine (0% LLM)
    const localResult = queryJarvisDeterministic({
      query: q,
      context,
      preferredLanguage: language,
      moodScore: continuity.fluencyScore,
    });

    const localized = await translateJarvisResponseIfNeeded(
      localResult.title,
      localResult.answer,
      localResult.chips,
      localResult.detectedLanguage,
    );

    const botMsgId = `j-b-${Date.now() + 1}`;
    const botMsg: JarvisChatEntry = {
      id: botMsgId,
      sender: 'jarvis',
      title: localized.title,
      text: localized.answer,
      detectedLang: localResult.detectedLanguage,
      latencyMs: localResult.latencyMs,
      chips: localized.chips,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, botMsg]);

    if (continuity.preferredVoiceEnabled) {
      speakJarvisReply(botMsgId, `${localized.title}. ${localized.answer}`, localResult.detectedLanguage);
    }

    // Background isolated Public RAG enrichment (never transmits private org data)
    void apiFetch<{ results?: Array<{ title: string; excerpt: string }> }>('/api/jarvis/public-rag', {
      method: 'POST',
      skipConfirm: true,
      body: JSON.stringify({ query: q, targetLanguage: localResult.detectedLanguage }),
    })
      .then((rag) => {
        const hit = rag?.results?.[0];
        if (!hit || localized.answer.includes(hit.excerpt.slice(0, 28))) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId
              ? { ...m, text: `${m.text}\n\n• ${hit.title} : ${hit.excerpt}` }
              : m,
          ),
        );
      })
      .catch(() => undefined);
  }

  function handleChipAction(chip: JarvisActionChip) {
    if (chip.kind === 'navigate' && chip.section) {
      onNavigate?.(chip.section);
      return;
    }
    if (chip.kind === 'open_whatsads') {
      onNavigate?.('revenue_hunter');
      return;
    }
    if (chip.kind === 'open_absence') {
      onNavigate?.('delegation_absence');
      return;
    }
    if (chip.kind === 'open_apps') {
      onOpenApps?.();
      return;
    }
    if (chip.kind === 'prefill_agent') {
      onPrefillAgent?.({
        roleHint: chip.payload?.roleHint,
        scheduleStart: chip.payload?.scheduleStart,
        scheduleEnd: chip.payload?.scheduleEnd,
      });
      onNavigate?.('workforce');
      return;
    }
    if (chip.kind === 'spotlight' && chip.targetSelector) {
      setSpotlightSteps([
        {
          selector: chip.targetSelector,
          title: 'Repère Geniis',
          instruction: chip.label,
          section: chip.section,
        },
      ]);
      setSpotlightIndex(0);
      return;
    }
    if (chip.kind === 'start_tour' && chip.tourSteps?.length) {
      setSpotlightSteps(chip.tourSteps);
      setSpotlightIndex(0);
      return;
    }
    if (chip.kind === 'simulate_dry_run') {
      const simText = simulateAbsenceDryRun({
        mandate: absenceMandate || null,
        agents,
      });
      const simId = `j-sim-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: simId,
          sender: 'jarvis',
          title: 'Simulateur Dry-Run (0 crédit)',
          text: simText,
          detectedLang: language,
          latencyMs: 2,
          chips: [
            { id: 'go-del', label: 'Ouvrir Délégation & Absence', kind: 'navigate', section: 'delegation_absence' },
          ],
          createdAt: new Date().toISOString(),
        },
      ]);
      setActiveTab('copilot');
      if (continuity.preferredVoiceEnabled) {
        speakJarvisReply(simId, simText, language);
      }
      return;
    }
    if (chip.kind === 'apply_macro' && Array.isArray(chip.payload?.sequence)) {
      const sequence = chip.payload.sequence as NavSectionId[];
      const label = String(chip.payload.label || 'Raccourci rapide');
      const newMacro = {
        id: `macro-${Date.now()}`,
        label,
        sequence,
        createdAt: new Date().toISOString(),
      };
      const next: JarvisContinuityState = {
        ...continuity,
        customMacros: [newMacro, ...continuity.customMacros].slice(0, 8),
        updatedAt: new Date().toISOString(),
      };
      setContinuity(next);
      saveJarvisContinuity(context.isAuthenticated, next);
      onDismissProactive?.();
      setActiveTab('palette');
    }
  }

  function startJarvisDictation() {
    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRec) return;

    if (dictating && recognitionRef.current) {
      recognitionRef.current.stop();
      setDictating(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = getSpeechBcp47ForLanguage(language);
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || '';
      setDictating(false);
      if (transcript.trim()) {
        void submitJarvisQuery(transcript.trim());
      }
    };
    rec.onerror = () => setDictating(false);
    rec.onend = () => setDictating(false);
    recognitionRef.current = rec;
    setDictating(true);
    rec.start();
  }

  const quickCommands = useMemo(() => {
    const filter = inputText.replace(/^>/, '').trim().toLowerCase();
    return JARVIS_KNOWLEDGE_GRAPH.filter((n) => {
      if (!filter) return true;
      return `${n.title} ${n.titleEn} ${n.keywords.join(' ')}`.toLowerCase().includes(filter);
    });
  }, [inputText]);

  return (
    <>
      <JarvisSpotlightOverlay
        steps={spotlightSteps}
        activeIndex={spotlightIndex}
        onNext={() => setSpotlightIndex((i) => i + 1)}
        onClose={() => setSpotlightSteps([])}
        onNavigate={onNavigate}
      />

      {/* Proactive Hint Bubble when Drawer is Closed — Desktop only (mobile requires clicking the launcher) */}
      {!open && (proactiveTrigger || diagnosticFix) && (
        <div className="hidden sm:block fixed top-1/2 -translate-y-1/2 right-14 z-40 max-w-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl p-3.5 space-y-2.5 animate-in fade-in slide-in-from-right-3 duration-200">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-400">
              {diagnosticFix ? (
                <>
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Auto-Diagnostic Geniis (0 cr.)</span>
                </>
              ) : (
                <>
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Aide contextuelle Geniis (0 cr.)</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                onDismissProactive?.();
                onClearTechnicalError?.();
              }}
              aria-label="Fermer l’astuce"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {diagnosticFix ? diagnosticFix.explanation : proactiveTrigger?.message}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {diagnosticFix ? (
              <button
                type="button"
                onClick={() => {
                  handleChipAction(diagnosticFix.chip);
                  onClearTechnicalError?.();
                }}
                className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold"
              >
                {diagnosticFix.chip.label}
              </button>
            ) : (
              proactiveTrigger?.chips.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    handleChipAction(c);
                    onDismissProactive?.();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold"
                >
                  {c.label}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Floating Launcher — Slim line handle on mobile that expands on hover/tap then opens; vertical tab on desktop */}
      {!open && (
        <button
          type="button"
          onClick={handleLauncherClick}
          onMouseEnter={() => {
            if (typeof window !== 'undefined' && window.innerWidth < 640) {
              setEdgeExpanded(true);
              scheduleMobileEdgeCollapse();
            }
          }}
          onMouseLeave={() => {
            if (typeof window !== 'undefined' && window.innerWidth < 640) {
              setEdgeExpanded(false);
            }
          }}
          aria-label="Ouvrir Geniis Copilote (0 crédit · 0% IA)"
          title="Geniis · Copilote Plateforme (0 crédit · 0% IA) — Ctrl+K"
          className={`group fixed top-1/2 -translate-y-1/2 right-0 z-40 flex flex-col items-center justify-center transition-all duration-300 ease-out cursor-pointer select-none ${
            edgeExpanded
              ? 'w-11 py-3 px-1.5 rounded-l-2xl border-l border-y border-r-0 border-sky-400/50 bg-slate-900/95 dark:bg-slate-800/95 text-white shadow-2xl backdrop-blur-md opacity-100 translate-x-0'
              : 'w-2 h-[72px] p-0 rounded-l-full bg-gradient-to-b from-sky-400 via-blue-500 to-indigo-500 shadow-[0_0_12px_rgba(14,165,233,0.45)] opacity-85 hover:w-10 hover:h-auto hover:py-3 hover:px-1.5 hover:rounded-l-2xl hover:bg-none hover:bg-slate-900/95 hover:opacity-100 before:content-[""] before:absolute before:-inset-y-4 before:-left-4 before:right-0 sm:before:hidden'
          } sm:w-auto sm:h-auto sm:py-3.5 sm:px-2.5 sm:rounded-l-2xl sm:border-l sm:border-y sm:border-r-0 sm:border-sky-400/30 sm:dark:border-sky-500/30 sm:bg-none sm:bg-slate-900/40 sm:hover:bg-slate-900/90 sm:dark:bg-slate-800/45 sm:dark:hover:bg-slate-800/95 sm:text-white sm:shadow-2xl sm:backdrop-blur-md sm:opacity-35 sm:hover:opacity-95 sm:translate-x-1.5 sm:hover:translate-x-0 sm:overflow-hidden`}
        >
          {/* Pending contextual tip dot on slim mobile handle */}
          {!edgeExpanded && (proactiveTrigger || diagnosticFix) && (
            <span
              className={`sm:hidden absolute -top-1 -left-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-950 animate-pulse ${
                diagnosticFix ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
            />
          )}

          {/* Origami corner fold triangle at top-right */}
          <div
            className={`absolute top-0 right-0 w-3 h-3 bg-gradient-to-bl from-sky-400/50 to-transparent pointer-events-none ${
              edgeExpanded ? 'block' : 'hidden sm:block'
            }`}
          />

          {/* Expanded Content (hidden while slim line on mobile, always visible on sm+) */}
          <div
            className={`flex-col items-center justify-center ${
              edgeExpanded ? 'flex' : 'hidden group-hover:flex sm:flex'
            }`}
          >
            <div className="w-7 h-7 rounded-lg bg-sky-500/20 group-hover:bg-sky-500/40 border border-sky-400/30 flex items-center justify-center mb-2 transition-all shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-sky-400 group-hover:scale-110 transition-transform" />
            </div>

            <span
              className="font-bold tracking-widest text-[11px] text-slate-100 group-hover:text-white transition-colors [writing-mode:vertical-rl] rotate-180"
              style={{ letterSpacing: '0.18em' }}
            >
              GENIIS
            </span>

            <span className="mt-2 text-[9px] font-mono font-semibold px-1 py-0.5 rounded bg-emerald-500/30 text-emerald-300 border border-emerald-400/30 leading-none tabular-nums">
              0 cr.
            </span>
          </div>
        </button>
      )}

      {/* Main Deterministic Geniis Drawer */}
      {open && (
        <aside
          aria-label="Copilote interne Geniis 0 crédit"
          className="fixed bottom-16 lg:bottom-4 right-2 sm:right-4 z-50 w-[calc(100vw-1rem)] sm:w-[430px] max-h-[76vh] sm:max-h-[82vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-sky-600 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold tracking-tight">Geniis Copilote</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-600/90 text-white tabular-nums">
                    0% IA · 0 cr.
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  Guide plateforme & WhatsAds · Déterministe & Instantané
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleAudioPreference}
                title={
                  continuity.preferredVoiceEnabled
                    ? 'Désactiver les réponses audio automatiques de Geniis'
                    : 'Activer les réponses audio sans IA (0 crédit) de Geniis dans votre langue'
                }
                className={`px-2 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                  continuity.preferredVoiceEnabled
                    ? 'border-emerald-400 bg-emerald-600 text-white'
                    : 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {continuity.preferredVoiceEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Audio ON</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Audio OFF</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setOpen(false);
                }}
                aria-label="Fermer Geniis"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Context Pinning Strip */}
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-300">
              <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="truncate font-medium">Contexte : {contextPinnedLabel}</span>
            </div>
            <span className="text-[10px] font-mono text-slate-500 shrink-0 uppercase">
              {language}
            </span>
          </div>

          {/* Mode Tabs */}
          <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 bg-white dark:bg-slate-900 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('copilot')}
              className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 transition-colors ${
                activeTab === 'copilot'
                  ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Copilote</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('radar')}
              className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 transition-colors ${
                activeTab === 'radar'
                  ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Radar Équipe ({teamGaps.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('palette')}
              className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 transition-colors ${
                activeTab === 'palette'
                  ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Command className="w-3.5 h-3.5" />
              <span>Raccourcis</span>
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 min-h-[260px]">
            {/* Pending contextual help or diagnostic surfaced inside drawer on click (never auto-popped on mobile) */}
            {(proactiveTrigger || diagnosticFix) && (
              <div className="sm:hidden p-3 rounded-xl border border-sky-200 dark:border-sky-800/80 bg-sky-50/70 dark:bg-sky-950/35 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-sky-700 dark:text-sky-300">
                    {diagnosticFix ? (
                      <>
                        <Wrench className="w-3.5 h-3.5 shrink-0" />
                        <span>Auto-Diagnostic Geniis (0 cr.)</span>
                      </>
                    ) : (
                      <>
                        <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                        <span>Aide contextuelle (0 cr.)</span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onDismissProactive?.();
                      onClearTechnicalError?.();
                    }}
                    aria-label="Fermer l’astuce"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11.5px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  {diagnosticFix ? diagnosticFix.explanation : proactiveTrigger?.message}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {diagnosticFix ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleChipAction(diagnosticFix.chip);
                        onClearTechnicalError?.();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold"
                    >
                      {diagnosticFix.chip.label}
                    </button>
                  ) : (
                    proactiveTrigger?.chips.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          handleChipAction(c);
                          onDismissProactive?.();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold"
                      >
                        {c.label}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Continuity Return Banner */}
            {showResumeBanner &&
              continuity.lastSection &&
              continuity.lastSection !== context.section &&
              context.isAuthenticated && (
                <div className="p-2.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-sky-900 dark:text-sky-200 truncate">
                      Reprendre là où vous étiez ?
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      Dernière étape : {continuity.lastStepLabel || continuity.lastSection}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate?.(continuity.lastSection!);
                        setShowResumeBanner(false);
                      }}
                      className="px-2 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold"
                    >
                      Ouvrir
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowResumeBanner(false)}
                      className="p-1 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

            {activeTab === 'copilot' && (
              <>
                {guideVisible && guideAgent && (
                  <AgentDeskOnboardingGuide
                    agent={guideAgent}
                    studioMatrix={studioMatrix}
                    organizationId={context.organizationId || null}
                    planTier={planTier}
                    reopenSignal={guideReopenSeq}
                    onDismiss={() => setGuideVisible(false)}
                    onTriggerQuickAction={(prompt) => {
                      window.dispatchEvent(
                        new CustomEvent('geniis:apply-agent-guide-action', {
                          detail: { type: 'prompt', prompt },
                        }),
                      );
                    }}
                    onOpenVaultUpload={() => {
                      window.dispatchEvent(
                        new CustomEvent('geniis:apply-agent-guide-action', {
                          detail: { type: 'open_vault' },
                        }),
                      );
                    }}
                    onOpenFashionAtelier={(tab: FashionAtelierTab) => {
                      window.dispatchEvent(
                        new CustomEvent('geniis:apply-agent-guide-action', {
                          detail: { type: 'open_fashion', tab },
                        }),
                      );
                    }}
                    onOpenVerticalStudio={(domain: Exclude<StudioDomainId, 'fashion'>) => {
                      window.dispatchEvent(
                        new CustomEvent('geniis:apply-agent-guide-action', {
                          detail: { type: 'open_studio', domain },
                        }),
                      );
                    }}
                  />
                )}

                {(messages.length === 0 || (messages.length === 1 && messages[0].id === 'j-welcome-session')) && (
                  <div className="space-y-3 text-xs">
                    {messages.length === 0 && (
                      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                        <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                          Je suis Geniis, votre guide plateforme instantané (0 crédit, &lt; 20 ms, sans IA générative, données étanches). Posez votre question par écrit ou en audio dans n’importe quelle langue — vos agents métier gardent leur rôle à part.
                        </p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Je veux un agent comptable de 8h à 17h',
                        'Comment configurer la délégation en absence ?',
                        'C’est quoi WhatsAds ?',
                        'Où accorder les accès missions ?',
                      ].map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => void submitJarvisQuery(sample)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 text-left text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
                        >
                          {sample}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-1 ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed space-y-2 ${
                        m.sender === 'user'
                          ? 'bg-sky-700 text-white'
                          : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {m.title && (
                        <div className="flex items-center justify-between gap-2 font-bold text-slate-900 dark:text-white">
                          <span>{m.title}</span>
                          {typeof m.latencyMs === 'number' && (
                            <span className="font-mono text-[10px] font-normal text-slate-400 tabular-nums shrink-0">
                              {m.latencyMs} ms · {m.detectedLang}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="whitespace-pre-line">{m.text}</div>

                      {m.sender === 'jarvis' && (
                        <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => speakJarvisReply(m.id, m.text, m.detectedLang)}
                            className={`px-2 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                              speakingMsgId === m.id
                                ? 'border-emerald-500 bg-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-sky-500'
                            }`}
                          >
                            {speakingMsgId === m.id ? (
                              <>
                                <Square className="w-3 h-3 fill-current" />
                                <span>Stop</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                                <span>Écouter (0 cr.)</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {m.chips && m.chips.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {m.chips.map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => handleChipAction(chip)}
                              className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <span>{chip.label}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={listEndRef} />
              </>
            )}

            {activeTab === 'radar' && (
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      Simulateur Dry-Run Absence
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Prévisualisez les actions et lignes rouges avant toute activation.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleChipAction({
                        id: 'radar-sim',
                        label: 'Simuler',
                        kind: 'simulate_dry_run',
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold shrink-0"
                  >
                    Simuler
                  </button>
                </div>

                {teamGaps.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400 p-2">
                    Recrutez ou sélectionnez vos agents IA pour activer l’analyse de synergies (WhatsAds, Supervision, Accès Coffre).
                  </p>
                ) : (
                  teamGaps.map((gap) => (
                    <div
                      key={gap.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-2"
                    >
                      <div className="font-bold text-slate-900 dark:text-white">{gap.title}</div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        {gap.description}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleChipAction(gap.actionChip)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Zap className="w-3 h-3" />
                        <span>{gap.actionChip.label}</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'palette' && (
              <div className="space-y-2 text-xs">
                {continuity.customMacros.length > 0 && (
                  <div className="space-y-1.5 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Vos Macros 1-Clic
                    </div>
                    {continuity.customMacros.map((macro) => (
                      <button
                        key={macro.id}
                        type="button"
                        onClick={() => {
                          const target = macro.sequence[macro.sequence.length - 1];
                          if (target) onNavigate?.(target);
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-sky-500 bg-slate-50 dark:bg-slate-950 flex items-center justify-between text-left"
                      >
                        <span className="font-semibold inline-flex items-center gap-1.5">
                          <Bookmark className="w-3.5 h-3.5 text-sky-600" />
                          {macro.label}
                        </span>
                        <Play className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Navigation & Actions Directes
                </div>
                {quickCommands.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => {
                      if (node.defaultSection) onNavigate?.(node.defaultSection);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-sky-500 bg-white dark:bg-slate-950 flex items-center justify-between gap-2 text-left transition-colors"
                  >
                    <span className="font-medium truncate">
                      {language === 'en' ? node.titleEn : node.title}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitJarvisQuery(inputText);
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={startJarvisDictation}
              title={dictating ? 'Arrêter la dictée' : 'Parler à Geniis dans votre langue (0 cr.)'}
              aria-label="Parler à Geniis"
              className={`w-9 h-9 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors ${
                dictating
                  ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-600'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-sky-500'
              }`}
            >
              {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Posez une question ou tapez > commande..."
              className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-sky-600"
            />

            <button
              type="submit"
              disabled={!inputText.trim()}
              aria-label="Envoyer à Geniis"
              className="w-9 h-9 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-45 text-white inline-flex items-center justify-center shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
};
