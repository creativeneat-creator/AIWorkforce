import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Brain,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileAudio,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Globe,
  GraduationCap,
  Headphones,
  Image as ImageIcon,
  Info,
  Laptop,
  Layers,
  Loader2,
  Mail,
  Maximize2,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  Mic,
  MicOff,
  Minimize2,
  MoreVertical,
  Paperclip,
  Pause,
  PauseCircle,
  PhoneCall,
  Plane,
  Play,
  Plus,
  Presentation,
  Radio,
  RotateCcw,
  Scale,
  Scissors,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Store,
  Target,
  Timer,
  Trash2,
  Unlink,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { AgentSiteAutopilotModal } from './AgentSiteAutopilotModal';
import type { GenuisSeoLaunchRequest } from './GenuisSeoLaunchModal';
import { AgentDeviceAutopilotModal } from './AgentDeviceAutopilotModal';
import { AgentGrandRagModal } from './AgentGrandRagModal';
import { LiveVoiceCallModal } from './LiveVoiceCallModal';
import { PhoneStepUpModal } from './PhoneStepUpModal';
import { SmartDelegationCard } from './SmartDelegationCard';
import { WhatsAdsChatBoostModal, type WhatsAdsBoostPrefill } from './WhatsAdsChatBoostModal';
import { WhatsAdsChatStorefrontModal } from './WhatsAdsChatStorefrontModal';
import { AgentDeskAbsenceModal } from './AgentDeskAbsenceModal';
import { isGuideDismissed } from './AgentDeskOnboardingGuide';
import { FashionAtelierStudioView, type FashionAtelierTab } from './FashionAtelierStudioView';
import { VerticalArsenalStudioView } from './VerticalArsenalStudioView';
import type { Universal3DWorkbenchDomain } from './StudioUniversal3DWorkbench';
import {
  ALL_ASSIGNABLE_WORKSHOPS,
  DEFAULT_STUDIO_PRICING_MATRIX,
  getAssignableWorkshopsForParticipants,
  getStudioDomainsForParticipants,
  resolveAgentWorkshops,
  type AssignableWorkshopId,
  type StudioDomainId,
  type StudioPricingMatrix,
} from '../shared/verticalStudios';
import { Box, Gem, Hammer, HeartPulse, PaintBucket, Trees, Wrench } from 'lucide-react';

const LazyStudioUniversal3DWorkbench = React.lazy(() =>
  import('./StudioUniversal3DWorkbench').then((m) => ({ default: m.StudioUniversal3DWorkbench })),
);

type NonFashionStudioDomain = Exclude<StudioDomainId, 'fashion'>;

const STUDIO_DOMAIN_META: Record<
  StudioDomainId,
  {
    label: string;
    shortLabel: string;
    desc: string;
    btnClass: string;
    menuHover: string;
    icon: React.ComponentType<{ className?: string }>;
    iconClass: string;
  }
> = {
  fashion: {
    label: 'Atelier Mode 3D & Beauté',
    shortLabel: 'Mode 3D',
    desc: 'Pagne 3D, patron SVG, visagisme · Palier 0 gratuit',
    btnClass:
      'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-200',
    menuHover: 'hover:bg-amber-50 dark:hover:bg-amber-950/40',
    icon: Scissors,
    iconClass: 'text-amber-600 dark:text-amber-400',
  },
  btp_painting: {
    label: 'Studio BTP, Architecture 3D & Peinture',
    shortLabel: 'BTP & Peinture',
    desc: 'Plans 2D↔3D, carrelage 3D, quantitatif ciment/fers · 0 cr.',
    btnClass:
      'border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-900 dark:text-sky-200',
    menuHover: 'hover:bg-sky-50 dark:hover:bg-sky-950/40',
    icon: PaintBucket,
    iconClass: 'text-sky-600 dark:text-sky-400',
  },
  repair_universal: {
    label: 'Atelier Dépannage & Diag 3D',
    shortLabel: 'Dépannage',
    desc: 'Jumeau 3D éclaté, OBD, froid/clim, solaire, plomberie · 0 cr.',
    btnClass:
      'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200',
    menuHover: 'hover:bg-emerald-50 dark:hover:bg-emerald-950/40',
    icon: Wrench,
    iconClass: 'text-emerald-600 dark:text-emerald-400',
  },
  medical_health: {
    label: 'Cabinet Santé, Dentaire & Optique 3D',
    shortLabel: 'Santé 3D',
    desc: 'Anatomie/Dentaire/Optique 3D, IMC, planning SVG · 0 cr.',
    btnClass:
      'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-900 dark:text-rose-200',
    menuHover: 'hover:bg-rose-50 dark:hover:bg-rose-950/40',
    icon: HeartPulse,
    iconClass: 'text-rose-600 dark:text-rose-400',
  },
  carpentry_metal: {
    label: 'Studio Menuiserie, Cuisiniste & Ferronnerie 3D',
    shortLabel: 'Menuiserie 3D',
    desc: 'Armoire, cuisine, portail 3D, éclaté & feuille de débit · 0 cr.',
    btnClass:
      'border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-950 dark:text-amber-200',
    menuHover: 'hover:bg-amber-50 dark:hover:bg-amber-950/40',
    icon: Hammer,
    iconClass: 'text-amber-700 dark:text-amber-400',
  },
  jewelry_crafts: {
    label: 'Établi Joaillerie & Maroquinerie 3D',
    shortLabel: 'Joaillerie 3D',
    desc: 'Bague/collier/sac PBR 360°, calcul grammes & patron · 0 cr.',
    btnClass:
      'border-yellow-400 dark:border-yellow-700 bg-yellow-50 dark:bg-yellow-950/40 hover:bg-yellow-100 dark:hover:bg-yellow-900/50 text-yellow-950 dark:text-yellow-200',
    menuHover: 'hover:bg-yellow-50 dark:hover:bg-yellow-950/40',
    icon: Gem,
    iconClass: 'text-yellow-600 dark:text-yellow-400',
  },
  packaging_print: {
    label: 'Studio Mockup Packaging 3D & Enseignes',
    shortLabel: 'Packaging 3D',
    desc: 'Boîte/flacon/enseigne 3D, plaquage logo & dieline SVG · 0 cr.',
    btnClass:
      'border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-950 dark:text-indigo-200',
    menuHover: 'hover:bg-indigo-50 dark:hover:bg-indigo-950/40',
    icon: Box,
    iconClass: 'text-indigo-600 dark:text-indigo-400',
  },
  landscape_staging: {
    label: 'Studio Paysage, Piscine & Home Staging 3D',
    shortLabel: 'Paysage 3D',
    desc: 'Jardin/piscine 3D, home staging avant/après & devis · 0 cr.',
    btnClass:
      'border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-950 dark:text-emerald-200',
    menuHover: 'hover:bg-emerald-50 dark:hover:bg-emerald-950/40',
    icon: Trees,
    iconClass: 'text-emerald-600 dark:text-emerald-400',
  },
  cinema_events_pastry: {
    label: 'Studio Scéno, Ciné & Cake Design 3D',
    shortLabel: 'Scéno & Cake 3D',
    desc: 'Plateau truss/caméra 3D, gâteau multi-étages 3D · 0 cr.',
    btnClass:
      'border-fuchsia-300 dark:border-fuchsia-700 bg-fuchsia-50 dark:bg-fuchsia-950/40 hover:bg-fuchsia-100 dark:hover:bg-fuchsia-900/50 text-fuchsia-950 dark:text-fuchsia-200',
    menuHover: 'hover:bg-fuchsia-50 dark:hover:bg-fuchsia-950/40',
    icon: Sparkles,
    iconClass: 'text-fuchsia-600 dark:text-fuchsia-400',
  },
};
import type {
  AgentInteractionMode,
  AgentRecord,
  AgentSchedule,
  AgentWorkGoal,
  CmsConnection,
  CompanionDevice,
  DeskAttachmentCategory,
  DeskChatAttachment,
  DeskChatMessage,
  DeskChatThread,
  DeskDeliverableFile,
  DeskDeliverablePreviewPayload,
  DeskTaskStep,
  NextGenEconomyPolicy,
  OmnichannelChannel,
  OmnichannelDispatchResult,
  OmnichannelMessageRecord,
  OrgAbsenceDelegationMandate,
  SupportedLanguage,
  UiMode,
  WorkHorizon,
} from '../shared/types';
import type { NavSectionId } from '../lib/i18n';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';
import { apiFetch, downloadAuthenticatedBinary, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import {
  extractStorefrontNeedAnalysis,
  shouldShowLocalStorefrontInChatToolbar,
  shouldShowLocalStorefrontOnMessage,
  shouldShowWhatsAdsBoostInHeader,
  shouldShowWhatsAdsBoostOnMessage,
} from '../lib/whatsadsContextDetector';
import { detectInputLanguage, getSpeechBcp47ForLanguage } from '../shared/languageDetector';
import { analyzePromptEfficiency } from '../lib/jarvisEngine';

interface AgentDeskViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  currency?: SupportedCurrency;
  organizationId: string;
  organizationName: string;
  organizationCountry?: string;
  planTier?: string | null;
  studioMatrix?: StudioPricingMatrix | null;
  userName?: string | null;
  agents: AgentRecord[];
  schedules: AgentSchedule[];
  isPlatformAdmin?: boolean;
  initialAgentId?: string | null;
  onClearInitialAgent?: () => void;
  onNavigate?: (section: NavSectionId) => void;
  onRefreshWorkspace?: () => Promise<void>;
  onOpenJarvisWithPrompt?: (prompt: string) => void;
  onOpenGenuisSeo?: (request: GenuisSeoLaunchRequest) => void;
}

const HORIZON_LABELS: Record<WorkHorizon, string> = {
  day: 'Jour',
  week: 'Semaine',
  month: 'Mois',
  year: 'Année',
};

const MODE_LABELS: Record<
  AgentInteractionMode,
  { title: string; subtitle: string; userLabel: string; accentClass: string }
> = {
  enterprise_employee: {
    title: 'Patron ↔ Employé IA',
    subtitle: 'Exécute vos demandes à la lettre, justifie chaque action et rend compte.',
    userLabel: 'Direction (Patron)',
    accentClass: 'text-sky-700 dark:text-sky-400',
  },
  tutor_pedagogical: {
    title: 'Répétiteur ↔ Élève',
    subtitle: 'Explications claires étape par étape, correction de cahiers/PDF et quiz.',
    userLabel: 'Élève / Parent',
    accentClass: 'text-amber-700 dark:text-amber-400',
  },
  teacher_assistant: {
    title: 'Enseignant ↔ Assistant',
    subtitle: 'Fiches de séance, barèmes, exercices et préparation de cours.',
    userLabel: 'Enseignant',
    accentClass: 'text-emerald-700 dark:text-emerald-400',
  },
  creative_studio: {
    title: 'Direction Artistique ↔ Studio',
    subtitle: 'Scripts, découpages visuels, concepts médias et livrables créatifs.',
    userLabel: 'Directeur de Création',
    accentClass: 'text-indigo-700 dark:text-indigo-400',
  },
  specialist_regulated: {
    title: 'Praticien ↔ Assistant Encadré',
    subtitle: 'Synthèses factuelles et projets soumis à validation professionnelle.',
    userLabel: 'Superviseur',
    accentClass: 'text-rose-700 dark:text-rose-400',
  },
};

function renderAttachmentIcon(category: DeskAttachmentCategory) {
  switch (category) {
    case 'image':
      return <ImageIcon className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />;
    case 'spreadsheet':
      return <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case 'presentation':
      return <Presentation className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'audio':
      return <FileAudio className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />;
    case 'video':
      return <FileVideo className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />;
    default:
      return <FileText className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function formatScheduleText(sched?: AgentSchedule): string {
  if (!sched) return '09:00–18:00 · Horaires standards';
  return `${sched.startTime}–${sched.endTime} · ${sched.workDays.length}j/sem`;
}

export const AgentDeskView: React.FC<AgentDeskViewProps> = ({
  uiMode,
  language,
  currency = 'XOF',
  organizationId,
  organizationName,
  organizationCountry = 'BJ',
  planTier = 'free',
  studioMatrix: studioMatrixProp = null,
  userName,
  agents,
  schedules,
  isPlatformAdmin = false,
  initialAgentId,
  onClearInitialAgent,
  onNavigate,
  onRefreshWorkspace,
  onOpenJarvisWithPrompt,
  onOpenGenuisSeo,
}) => {
  const [threads, setThreads] = useState<DeskChatThread[]>([]);
  const [goals, setGoals] = useState<AgentWorkGoal[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(`uaw_desk_thread_${organizationId}`) || null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Mobile responsive view switcher + Expanded Full-Width Focus Mode
  const [mobilePane, setMobilePane] = useState<'directory' | 'chat' | 'board'>('chat');
  const [directorySearch, setDirectorySearch] = useState('');
  const [chatExpanded, setChatExpanded] = useState(false);
  const [expandedDrawer, setExpandedDrawer] = useState<
    'directory' | 'tasks' | 'goals' | 'connections' | null
  >(null);

  const closeDrawerIfExpanded = () => {
    if (chatExpanded) setExpandedDrawer(null);
  };

  const openBoardTarget = (tab: 'tasks' | 'goals' | 'connections') => {
    setRightTab(tab);
    if (chatExpanded) {
      setExpandedDrawer(tab);
    } else {
      setMobilePane('board');
    }
  };

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<Record<string, string>>({});
  const [horizonHint, setHorizonHint] = useState<WorkHorizon | ''>('');
  const [sending, setSending] = useState(false);
  const [phoneStepUpOpen, setPhoneStepUpOpen] = useState(false);
  const [phoneStepUpReason, setPhoneStepUpReason] = useState<string | null>(null);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [whatsAdsBoostOpen, setWhatsAdsBoostOpen] = useState(false);
  const [whatsAdsBoostPrefill, setWhatsAdsBoostPrefill] = useState<WhatsAdsBoostPrefill | null>(null);
  const [chatStorefrontOpen, setChatStorefrontOpen] = useState(false);
  const [chatStorefrontFocusMsg, setChatStorefrontFocusMsg] = useState<DeskChatMessage | null>(null);
  const [localStudioMatrix, setLocalStudioMatrix] = useState<StudioPricingMatrix>(
    studioMatrixProp || DEFAULT_STUDIO_PRICING_MATRIX,
  );
  const [absenceModalOpen, setAbsenceModalOpen] = useState(false);
  const [orgAbsenceMandate, setOrgAbsenceMandate] = useState<OrgAbsenceDelegationMandate | null>(null);
  const [economyPolicy, setEconomyPolicy] = useState<NextGenEconomyPolicy | null>(null);
  const [showEconomyPopover, setShowEconomyPopover] = useState(false);
  const [delegationBusyMsgId, setDelegationBusyMsgId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Voice Recording (Microphone) state
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedAudioFile, setRecordedAudioFile] = useState<File | null>(null);
  const [recordingLevels, setRecordingLevels] = useState<number[]>([15, 25, 45, 60, 30, 20, 50, 70, 40, 25, 35, 55]);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordTimerRef = useRef<any>(null);
  const animFrameRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);

  // Agent Voice Response (Audio + Text)
  const [agentAudioMode, setAgentAudioMode] = useState<'off' | 'free_browser' | 'ai_neural'>(() => {
    try {
      return (localStorage.getItem('agent_audio_mode') as any) || 'free_browser';
    } catch {
      return 'free_browser';
    }
  });
  const [showVoiceMenu, setShowVoiceMenu] = useState(false);
  const [showChatToolsMenu, setShowChatToolsMenu] = useState(false);
  const chatToolsMenuRef = useRef<HTMLDivElement | null>(null);
  const [activeSpeechMsgId, setActiveSpeechMsgId] = useState<string | null>(null);
  const [speechPlaybackRate, setSpeechPlaybackRate] = useState<number>(1);
  const [aiSynthesizingId, setAiSynthesizingId] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!showChatToolsMenu) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (chatToolsMenuRef.current && !chatToolsMenuRef.current.contains(event.target as Node)) {
        setShowChatToolsMenu(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowChatToolsMenu(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showChatToolsMenu]);

  // Format seconds to MM:SS
  const formatRecordingTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Start microphone recording
  const startVoiceRecording = async () => {
    setMicError(null);
    setRecordedAudioBlob(null);
    setRecordedAudioUrl(null);
    setRecordedAudioFile(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Votre navigateur ne prend pas en charge la capture audio.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Audio analyser for real-time waveform bars
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          analyserRef.current = analyser;

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const updateLevels = () => {
            if (analyserRef.current) {
              analyserRef.current.getByteFrequencyData(dataArray);
              const slice = Array.from(dataArray.slice(0, 12)).map((v) => Math.max(12, Math.round((v / 255) * 100)));
              setRecordingLevels(slice);
              animFrameRef.current = requestAnimationFrame(updateLevels);
            }
          };
          updateLevels();
        }
      } catch (err) {
        console.warn('AudioAnalyser non disponible, animation fallback', err);
      }

      // Check supported mime type for opus compression
      let mimeType = 'audio/webm;codecs=opus';
      if (typeof MediaRecorder !== 'undefined') {
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          if (MediaRecorder.isTypeSupported('audio/webm')) {
            mimeType = 'audio/webm';
          } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
            mimeType = 'audio/mp4';
          } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
            mimeType = 'audio/ogg';
          } else {
            mimeType = '';
          }
        }
      }

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      recorder.onstop = () => {
        const finalBlob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const finalUrl = URL.createObjectURL(finalBlob);
        const ext = recorder.mimeType.includes('ogg') ? 'ogg' : recorder.mimeType.includes('mp4') ? 'm4a' : 'webm';
        const file = new File([finalBlob], `instruction_vocale_${Date.now()}.${ext}`, {
          type: finalBlob.type,
        });
        setRecordedAudioBlob(finalBlob);
        setRecordedAudioUrl(finalUrl);
        setRecordedAudioFile(file);
        setIsRecording(false);
        setIsRecordingPaused(false);

        // cleanup streams
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        if (audioContextRef.current) {
          audioContextRef.current.close().catch(() => {});
          audioContextRef.current = null;
        }
        if (animFrameRef.current) {
          cancelAnimationFrame(animFrameRef.current);
          animFrameRef.current = null;
        }
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
      };

      recorder.start(250);
      setIsRecording(true);
      setIsRecordingPaused(false);
      setRecordingSeconds(0);

      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      setMicError(err?.message || 'Accès au microphone refusé ou non disponible.');
      setIsRecording(false);
    }
  };

  // Pause / Resume recording
  const pauseVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      if (isRecordingPaused) {
        mediaRecorderRef.current.resume();
        setIsRecordingPaused(false);
      } else {
        mediaRecorderRef.current.pause();
        setIsRecordingPaused(true);
      }
    }
  };

  // Stop recording and show preview
  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  // Cancel and discard recording
  const cancelVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setIsRecording(false);
    setIsRecordingPaused(false);
    setRecordingSeconds(0);
    setRecordedAudioBlob(null);
    setRecordedAudioUrl(null);
    setRecordedAudioFile(null);
  };

  // Attach recorded file to composer
  const attachRecordedVoiceNote = () => {
    if (recordedAudioFile) {
      addFilesToQueue([recordedAudioFile]);
      setRecordedAudioBlob(null);
      setRecordedAudioUrl(null);
      setRecordedAudioFile(null);
      setRecordingSeconds(0);
    }
  };

  // Stop any active speech (speechSynthesis or HTMLAudio)
  const stopAgentSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current.currentTime = 0;
      audioElementRef.current = null;
    }
    setActiveSpeechMsgId(null);
    setAiSynthesizingId(null);
  };

  // Speak agent message strictly in the detected / matched language
  const playAgentMessage = async (msgId: string, text: string, msgLang?: SupportedLanguage) => {
    if (activeSpeechMsgId === msgId) {
      stopAgentSpeech();
      return;
    }
    stopAgentSpeech();
    setActiveSpeechMsgId(msgId);

    // Filter text for natural speech reading
    const cleanText = text
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/#+\s/g, '')
      .replace(/[*_~]/g, '')
      .trim();

    if (!cleanText) {
      setActiveSpeechMsgId(null);
      return;
    }

    const effectiveLang = detectInputLanguage(cleanText, msgLang || language);
    const targetBcp47 = getSpeechBcp47ForLanguage(effectiveLang);

    if (agentAudioMode === 'ai_neural') {
      try {
        setAiSynthesizingId(msgId);
        const res = await apiFetch<{ audioDataUrl?: string; error?: string }>('/api/desk/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organizationId,
            text: cleanText.slice(0, 1500),
            voice: 'Puck',
            language: effectiveLang,
          }),
        });
        setAiSynthesizingId(null);
        if (res.audioDataUrl) {
          const audio = new Audio(res.audioDataUrl);
          audio.playbackRate = speechPlaybackRate;
          audioElementRef.current = audio;
          audio.onended = () => {
            setActiveSpeechMsgId(null);
            audioElementRef.current = null;
          };
          audio.onerror = () => {
            setActiveSpeechMsgId(null);
            audioElementRef.current = null;
          };
          await audio.play();
          return;
        }
      } catch (err) {
        console.warn('AI TTS fallback to browser speech', err);
        setAiSynthesizingId(null);
      }
    }

    // Free Browser SpeechSynthesis (0 credit) matched to detected language
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = targetBcp47;
      utterance.rate = speechPlaybackRate;

      const voices = window.speechSynthesis.getVoices();
      const shortCode = targetBcp47.split('-')[0].toLowerCase();
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === targetBcp47.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(shortCode));
      if (matchedVoice) utterance.voice = matchedVoice;

      utterance.onend = () => {
        setActiveSpeechMsgId(null);
      };
      utterance.onerror = () => {
        setActiveSpeechMsgId(null);
      };

      window.speechSynthesis.speak(utterance);
    } else {
      setActiveSpeechMsgId(null);
    }
  };

  const handleSelectAudioMode = (mode: 'off' | 'free_browser' | 'ai_neural') => {
    setAgentAudioMode(mode);
    try {
      localStorage.setItem('agent_audio_mode', mode);
    } catch {}
    setShowVoiceMenu(false);
    if (mode === 'ai_neural') {
      setVoiceNotice('Voix Studio IA activée : consomme ~0.2 crédit par réponse vocale générée.');
      setTimeout(() => setVoiceNotice(null), 5000);
    } else if (mode === 'free_browser') {
      setVoiceNotice('Voix gratuite activée : 0 crédit débité, synthèse instantanée.');
      setTimeout(() => setVoiceNotice(null), 4000);
    } else {
      stopAgentSpeech();
    }
  };

  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioContextRef.current) audioContextRef.current.close().catch(() => {});
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (audioElementRef.current) {
        audioElementRef.current.pause();
        audioElementRef.current = null;
      }
    };
  }, []);

  // Right panel tabs & filters
  const [rightTab, setRightTab] = useState<'tasks' | 'goals' | 'connections'>('tasks');
  const [taskFilter, setTaskFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [taskBusyId, setTaskBusyId] = useState<string | null>(null);

  // Deliverable Preview & Revision Modal state
  const [previewState, setPreviewState] = useState<{
    file: DeskDeliverableFile;
    taskId?: string | null;
    taskTitle?: string | null;
  } | null>(null);
  const [previewLoadedPayload, setPreviewLoadedPayload] =
    useState<DeskDeliverablePreviewPayload | null>(null);
  const [fullscreenSlideIndex, setFullscreenSlideIndex] = useState<number | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [correctionDraft, setCorrectionDraft] = useState('');
  const [revisionBusy, setRevisionBusy] = useState(false);

  // Goals panel state
  const [goalHorizonFilter, setGoalHorizonFilter] = useState<'all' | WorkHorizon>('all');
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [newGoalAgentId, setNewGoalAgentId] = useState('');
  const [newGoalHorizon, setNewGoalHorizon] = useState<WorkHorizon>('day');
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalMetric, setNewGoalMetric] = useState('');
  const [newGoalDesc, setNewGoalDesc] = useState('');
  const [goalBusy, setGoalBusy] = useState(false);

  // Meeting creation / edit / closing / absentee readers state
  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingTopic, setMeetingTopic] = useState('');
  const [meetingScheduledAt, setMeetingScheduledAt] = useState('');
  const [meetingAgendaText, setMeetingAgendaText] = useState('');
  const [meetingAgentIds, setMeetingAgentIds] = useState<string[]>([]);
  const [meetingBusy, setMeetingBusy] = useState(false);
  const [meetingCloseBusy, setMeetingCloseBusy] = useState(false);
  const [readersModalOpen, setReadersModalOpen] = useState(false);
  const [readersDraftIds, setReadersDraftIds] = useState<string[]>([]);
  const [readersBusy, setReadersBusy] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmailsText, setInviteEmailsText] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [sealModalOpen, setSealModalOpen] = useState(false);
  const [sealIdInput, setSealIdInput] = useState('');
  const [sealHashInput, setSealHashInput] = useState('');
  const [sealTargetFilename, setSealTargetFilename] = useState('');
  const [sealVerifyBusy, setSealVerifyBusy] = useState(false);
  const [sealVerifyResult, setSealVerifyResult] = useState<{
    valid: boolean;
    reason: string;
    seal?: { sealId: string; title: string; issuer: string; contentSha256: string; issuedAt: string } | null;
  } | null>(null);

  const [siteAutopilotOpen, setSiteAutopilotOpen] = useState(false);
  const [siteAutopilotAgentId, setSiteAutopilotAgentId] = useState<string | null>(null);
  const [deviceAutopilotOpen, setDeviceAutopilotOpen] = useState(false);
  const [deviceAutopilotAgentId, setDeviceAutopilotAgentId] = useState<string | null>(null);
  const [grandRagModalOpen, setGrandRagModalOpen] = useState(false);
  const [fashionAtelierOpen, setFashionAtelierOpen] = useState(false);
  const [fashionAtelierTab, setFashionAtelierTab] = useState<FashionAtelierTab>('styliste_3d');
  const [verticalStudioDomain, setVerticalStudioDomain] = useState<NonFashionStudioDomain | null>(null);
  const promptedGuideAgentIdsRef = useRef<Set<string>>(new Set());
  const [cmsConnections, setCmsConnections] = useState<CmsConnection[]>([]);
  const [linkedDevices, setLinkedDevices] = useState<CompanionDevice[]>([]);

  // Omnichannel messaging & auto-actions state
  const [omniInbox, setOmniInbox] = useState<OmnichannelMessageRecord[]>([]);
  const [omniWhatsappReady, setOmniWhatsappReady] = useState(false);
  const [omniEmailReady, setOmniEmailReady] = useState(false);
  const [omniMode, setOmniMode] = useState<'dispatch' | 'simulate_inbound'>('dispatch');
  const [omniChannel, setOmniChannel] = useState<OmnichannelChannel>('whatsapp');
  const [omniTarget, setOmniTarget] = useState('');
  const [omniSubject, setOmniSubject] = useState('');
  const [omniMessage, setOmniMessage] = useState('');
  const [omniAutoPolish, setOmniAutoPolish] = useState(true);
  const [omniTargetSiteId, setOmniTargetSiteId] = useState('');
  const [omniTargetDeviceId, setOmniTargetDeviceId] = useState('');
  const [omniBusy, setOmniBusy] = useState(false);
  const [omniLastResult, setOmniLastResult] = useState<OmnichannelDispatchResult | null>(null);

  async function loadOmnichannelInbox() {
    try {
      const inboxRes = await apiFetch<{
        records?: OmnichannelMessageRecord[];
        whatsappReady?: boolean;
        emailReady?: boolean;
      }>(`/api/omnichannel/inbox?organizationId=${encodeURIComponent(organizationId)}`);
      setOmniInbox(inboxRes.records || []);
      setOmniWhatsappReady(Boolean(inboxRes.whatsappReady));
      setOmniEmailReady(Boolean(inboxRes.emailReady));
    } catch {
      // non-blocking
    }
  }

  async function loadDeskState(preferredAgentId?: string | null) {
    setLoading(true);
    setError(null);
    try {
      const [res, phase46Res, omniRes, absenceRes] = await Promise.all([
        apiFetch<{ threads: DeskChatThread[]; goals: AgentWorkGoal[] }>(
          `/api/desk/state?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ cmsConnections?: CmsConnection[]; devices?: CompanionDevice[] }>(
          `/api/phase46/state?organizationId=${encodeURIComponent(organizationId)}`,
        ).catch(() => ({
          cmsConnections: [] as CmsConnection[],
          devices: [] as CompanionDevice[],
        })),
        apiFetch<{
          records?: OmnichannelMessageRecord[];
          whatsappReady?: boolean;
          emailReady?: boolean;
        }>(`/api/omnichannel/inbox?organizationId=${encodeURIComponent(organizationId)}`).catch(
          () => ({
            records: [] as OmnichannelMessageRecord[],
            whatsappReady: false,
            emailReady: false,
          }),
        ),
        apiFetch<{ mandate?: OrgAbsenceDelegationMandate | null }>(
          `/api/desk/absence-mandate?organizationId=${encodeURIComponent(organizationId)}`,
        ).catch(() => ({ mandate: null })),
      ]);
      const cleanName = (userName || '').trim();
      const nextThreads = (res.threads || []).map((t) => {
        if (
          cleanName &&
          t.type === 'direct' &&
          t.messages.length === 1 &&
          t.messages[0]?.senderType === 'agent' &&
          t.messages[0].content.startsWith('Bonjour !')
        ) {
          return {
            ...t,
            messages: [
              {
                ...t.messages[0],
                content: t.messages[0].content.replace(/^Bonjour !/, `Salut ${cleanName} !`),
              },
            ],
          };
        }
        return t;
      });
      setThreads(nextThreads);
      setGoals(res.goals || []);
      setCmsConnections(phase46Res.cmsConnections || []);
      setLinkedDevices(phase46Res.devices || []);
      setOmniInbox(omniRes.records || []);
      setOmniWhatsappReady(Boolean(omniRes.whatsappReady));
      setOmniEmailReady(Boolean(omniRes.emailReady));
      setOrgAbsenceMandate(absenceRes?.mandate || null);

      if (preferredAgentId) {
        const directMatch = nextThreads.find(
          (t) => t.type === 'direct' && t.participantAgentIds.includes(preferredAgentId),
        );
        if (directMatch) {
          setSelectedThreadId(directMatch.id);
          setMobilePane('chat');
          onClearInitialAgent?.();
          return;
        }
      }

      setSelectedThreadId((prev) => {
        if (prev && nextThreads.some((t) => t.id === prev)) return prev;
        return nextThreads[0]?.id || null;
      });
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger le Bureau & Chat IA.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDeskState(initialAgentId);
    apiFetch<{ policy?: NextGenEconomyPolicy }>(
      `/api/nextgen/economy-policy?organizationId=${encodeURIComponent(organizationId)}`,
      { skipConfirm: true },
    )
      .then((res) => {
        if (res.policy) setEconomyPolicy(res.policy);
      })
      .catch(() => {
        // non-blocking
      });
  }, [organizationId, agents.length]);

  useEffect(() => {
    if (!selectedThreadId) return;
    try {
      sessionStorage.setItem(`uaw_desk_thread_${organizationId}`, selectedThreadId);
    } catch {
      // ignore
    }
  }, [selectedThreadId, organizationId]);

  useEffect(() => {
    if (!initialAgentId || threads.length === 0) return;
    const match = threads.find(
      (t) => t.type === 'direct' && t.participantAgentIds.includes(initialAgentId),
    );
    if (match) {
      setSelectedThreadId(match.id);
      setMobilePane('chat');
      onClearInitialAgent?.();
    }
  }, [initialAgentId, threads]);

  useEffect(() => {
    if (!chatExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        previewState ||
        meetingModalOpen ||
        readersModalOpen ||
        inviteModalOpen ||
        sealModalOpen ||
        siteAutopilotOpen ||
        deviceAutopilotOpen ||
        grandRagModalOpen ||
        fashionAtelierOpen ||
        showChatToolsMenu
      ) {
        return;
      }
      if (expandedDrawer) {
        setExpandedDrawer(null);
      } else {
        setChatExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    chatExpanded,
    expandedDrawer,
    previewState,
    meetingModalOpen,
    readersModalOpen,
    inviteModalOpen,
    sealModalOpen,
    siteAutopilotOpen,
    deviceAutopilotOpen,
    grandRagModalOpen,
    fashionAtelierOpen,
    showChatToolsMenu,
  ]);

  useEffect(() => {
    if (studioMatrixProp) {
      setLocalStudioMatrix(studioMatrixProp);
      return;
    }
    let active = true;
    const syncMatrix = () => {
      void apiFetch<{ pricing: StudioPricingMatrix }>('/api/studios/pricing', { skipConfirm: true })
        .then((res) => {
          if (active && res?.pricing) setLocalStudioMatrix(res.pricing);
        })
        .catch(() => null);
    };
    syncMatrix();
    window.addEventListener('geniis:studio-pricing-updated', syncMatrix);
    return () => {
      active = false;
      window.removeEventListener('geniis:studio-pricing-updated', syncMatrix);
    };
  }, [studioMatrixProp]);

  const effectiveStudioMatrix = studioMatrixProp || localStudioMatrix;

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || threads[0] || null,
    [threads, selectedThreadId],
  );

  const activeParticipants = useMemo(() => {
    if (!activeThread) return [];
    return agents.filter((a) => activeThread.participantAgentIds.includes(a.id));
  }, [agents, activeThread]);

  const primaryAgent = activeParticipants[0] || agents[0] || null;

  const resolvedParticipantsForWorkshops = useMemo(() => {
    if (activeThread?.type === 'meeting' && activeParticipants.length > 0) {
      return activeParticipants;
    }
    return primaryAgent ? [primaryAgent] : [];
  }, [activeThread?.type, activeParticipants, primaryAgent]);

  const activeThreadStudioDomains = useMemo<StudioDomainId[]>(() => {
    return getStudioDomainsForParticipants(resolvedParticipantsForWorkshops, effectiveStudioMatrix, {
      organizationId,
      planTier,
      surface: 'chat',
    });
  }, [resolvedParticipantsForWorkshops, effectiveStudioMatrix, organizationId, planTier]);

  const activeThreadAssignableWorkshops = useMemo<AssignableWorkshopId[]>(() => {
    return getAssignableWorkshopsForParticipants(resolvedParticipantsForWorkshops, effectiveStudioMatrix, {
      organizationId,
      planTier,
      surface: 'chat',
    });
  }, [resolvedParticipantsForWorkshops, effectiveStudioMatrix, organizationId, planTier]);

  const primaryAgentResolution = useMemo(
    () =>
      resolveAgentWorkshops(primaryAgent, effectiveStudioMatrix, {
        organizationId,
        planTier,
      }),
    [primaryAgent, effectiveStudioMatrix, organizationId, planTier],
  );

  const participantResolutions = useMemo(
    () =>
      resolvedParticipantsForWorkshops.map((p) =>
        resolveAgentWorkshops(p, effectiveStudioMatrix, {
          organizationId,
          planTier,
        }),
      ),
    [resolvedParticipantsForWorkshops, effectiveStudioMatrix, organizationId, planTier],
  );

  const activeThreadHasStorefront = activeThreadAssignableWorkshops.includes('local_storefront');
  const isStorefrontBlockedByAdmin =
    participantResolutions.length === 0
      ? primaryAgentResolution.mode === 'none' ||
        primaryAgentResolution.lockedByPlan ||
        (primaryAgentResolution.mode === 'custom' &&
          !primaryAgentResolution.workshops.includes('local_storefront'))
      : !participantResolutions.some((res) => {
          if (res.mode === 'none' || res.lockedByPlan) return false;
          if (res.mode === 'custom') return res.workshops.includes('local_storefront');
          return true;
        });

  const allowStorefrontSuggestion =
    participantResolutions.length === 0
      ? !isStorefrontBlockedByAdmin && primaryAgentResolution.visibility.allowAgentSuggestion
      : participantResolutions.some((res) => {
          if (res.mode === 'none' || res.lockedByPlan) return false;
          if (res.mode === 'custom' && !res.workshops.includes('local_storefront')) return false;
          return res.visibility.allowAgentSuggestion;
        });

  const showStorefrontHeaderButton = useMemo(
    () =>
      !isStorefrontBlockedByAdmin &&
      shouldShowLocalStorefrontInChatToolbar(
        activeThread,
        primaryAgent,
        draftText,
        activeThreadHasStorefront,
      ),
    [isStorefrontBlockedByAdmin, activeThread, primaryAgent, draftText, activeThreadHasStorefront],
  );

  const activeThreadPlatformWorkshops = useMemo(
    () =>
      activeThreadAssignableWorkshops
        .filter(
          (w) =>
            w === 'creative_studio' ||
            w === 'seo_studio' ||
            w === 'dev_studio' ||
            w === 'tutor_pedagogical' ||
            w === 'teacher_assistant',
        )
        .map((w) => ALL_ASSIGNABLE_WORKSHOPS.find((meta) => meta.id === w))
        .filter((m): m is NonNullable<typeof m> => Boolean(m)),
    [activeThreadAssignableWorkshops],
  );

  const openStudioForDomain = (domain: StudioDomainId) => {
    if (domain === 'fashion') {
      setFashionAtelierTab('styliste_3d');
      setFashionAtelierOpen(true);
    } else {
      setVerticalStudioDomain(domain);
    }
  };

  const openAssignableWorkshop = (wId: AssignableWorkshopId) => {
    if (wId === 'local_storefront') {
      setChatStorefrontFocusMsg(null);
      setChatStorefrontOpen(true);
      return;
    }
    if (
      wId === 'fashion' ||
      wId === 'btp_painting' ||
      wId === 'repair_universal' ||
      wId === 'medical_health' ||
      wId === 'carpentry_metal' ||
      wId === 'jewelry_crafts' ||
      wId === 'packaging_print' ||
      wId === 'landscape_staging' ||
      wId === 'cinema_events_pastry'
    ) {
      openStudioForDomain(wId);
      return;
    }
    if (!onNavigate) return;
    if (wId === 'creative_studio') onNavigate('creative');
    else if (wId === 'seo_studio') onNavigate('seo_studio');
    else if (wId === 'dev_studio') onNavigate('dev_studio');
    else if (wId === 'tutor_pedagogical') onNavigate('tutor');
    else if (wId === 'teacher_assistant') onNavigate('teacher');
  };

  // Automatically offer the interactive step-by-step guide inside the integrated Geniis chat (never in the agent chat)
  useEffect(() => {
    if (!primaryAgent || activeThread?.type === 'meeting') return;
    if (promptedGuideAgentIdsRef.current.has(primaryAgent.id)) return;
    if (isGuideDismissed(primaryAgent.id)) return;
    promptedGuideAgentIdsRef.current.add(primaryAgent.id);
    const timer = window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('geniis:open-agent-guide', {
          detail: { agent: primaryAgent, forceReopen: false },
        }),
      );
    }, 80);
    return () => window.clearTimeout(timer);
  }, [primaryAgent?.id, activeThread?.type]);

  // Receive actions triggered from the interactive guide inside Geniis Copilot
  useEffect(() => {
    const onGuideAction = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          type: 'prompt' | 'open_vault' | 'open_fashion' | 'open_studio';
          prompt?: string;
          tab?: FashionAtelierTab;
          domain?: Exclude<StudioDomainId, 'fashion'>;
        }>
      ).detail;
      if (!detail) return;
      if (detail.type === 'prompt' && detail.prompt) {
        setDraftText(detail.prompt);
      } else if (detail.type === 'open_vault') {
        fileInputRef.current?.click();
      } else if (detail.type === 'open_fashion') {
        setFashionAtelierTab(detail.tab || 'styliste_3d');
        setFashionAtelierOpen(true);
      } else if (detail.type === 'open_studio' && detail.domain) {
        setVerticalStudioDomain(detail.domain);
      }
    };
    window.addEventListener('geniis:apply-agent-guide-action', onGuideAction as EventListener);
    return () =>
      window.removeEventListener('geniis:apply-agent-guide-action', onGuideAction as EventListener);
  }, []);

  const threadLinkedSites = useMemo(() => {
    if (!activeThread) return [];
    const participantSet = new Set(activeThread.participantAgentIds || []);
    return cmsConnections.filter(
      (c) => c.assignedAgentId && participantSet.has(c.assignedAgentId),
    );
  }, [cmsConnections, activeThread]);

  const threadLinkedDevices = useMemo(() => {
    if (!activeThread) return [];
    const participantSet = new Set(activeThread.participantAgentIds || []);
    return linkedDevices.filter(
      (d) => d.assignedAgentId && participantSet.has(d.assignedAgentId),
    );
  }, [linkedDevices, activeThread]);

  async function handleDisconnectSite(conn: CmsConnection) {
    await confirmAndRunAction(
      {
        title: `Couper la liaison avec « ${conn.label} »`,
        description:
          'Révocation instantanée : tous les accès de l’agent et la clé associée seront immédiatement supprimés, sans impacter votre site.',
        confirmLabel: 'Couper la liaison maintenant',
        tone: 'danger',
        successMessage: `Liaison coupée avec « ${conn.label} ».`,
      },
      async () => {
        setError(null);
        await apiFetch('/api/agents/site-autopilot/disconnect', {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({ organizationId, connectionId: conn.id }),
        });
        setNotice(`Liaison coupée immédiatement avec « ${conn.label} ».`);
        await loadDeskState(primaryAgent?.id || null);
        closeDrawerIfExpanded();
      },
    );
  }

  async function handleToggleDeviceAbsence(dev: CompanionDevice) {
    const currentlyAbsent = Boolean(dev.delegationMandate?.active);
    await confirmAndRunAction(
      {
        title: currentlyAbsent
          ? `Révoquer le Mode Absence sur « ${dev.deviceName} »`
          : `Activer le Mode Absence (4h) sur « ${dev.deviceName} »`,
        description: currentlyAbsent
          ? 'Votre agent repassera immédiatement en mode assistant encadré avec validation préalable.'
          : 'Votre agent pourra exécuter ses tâches sur les logiciels autorisés pendant 4 heures, avec journal complet et retour arrière par snapshot.',
        confirmLabel: currentlyAbsent ? 'Révoquer maintenant' : 'Activer Mode Absence (4h)',
        tone: 'primary',
        successMessage: currentlyAbsent
          ? `Mode Absence révoqué pour « ${dev.deviceName} ».`
          : `Mode Absence activé pour 4 heures sur « ${dev.deviceName} ».`,
      },
      async () => {
        setError(null);
        await apiFetch('/api/devices/autopilot/delegation', {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            deviceId: dev.id,
            active: !currentlyAbsent,
            scope: 'selected_apps',
            durationMinutes: !currentlyAbsent ? 240 : null,
          }),
        });
        setNotice(
          currentlyAbsent
            ? `Mode Absence révoqué sur « ${dev.deviceName} » — retour au mode assistant.`
            : `Mode Absence activé pendant 4 heures sur « ${dev.deviceName} ».`,
        );
        await loadDeskState(primaryAgent?.id || null);
        closeDrawerIfExpanded();
      },
    );
  }

  async function handleDisconnectDevice(dev: CompanionDevice) {
    await confirmAndRunAction(
      {
        title: `Couper la liaison avec « ${dev.deviceName} »`,
        description:
          'Révocation instantanée : tous les accès de l’agent et le jeton du compagnon seront détruits immédiatement, sans toucher à vos fichiers.',
        confirmLabel: 'Couper la liaison maintenant',
        tone: 'danger',
        successMessage: `Liaison coupée avec « ${dev.deviceName} ».`,
      },
      async () => {
        setError(null);
        await apiFetch('/api/devices/autopilot/disconnect', {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({ organizationId, deviceId: dev.id }),
        });
        setNotice(`Liaison coupée immédiatement avec « ${dev.deviceName} ».`);
        await loadDeskState(primaryAgent?.id || null);
        closeDrawerIfExpanded();
      },
    );
  }

  async function handleOmnichannelSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTarget = omniTarget.trim();
    const cleanContent = omniMessage.trim();
    if (!cleanTarget || !cleanContent) {
      setError('Veuillez indiquer le destinataire (ou expéditeur) et le message/consigne.');
      return;
    }
    setOmniBusy(true);
    setError(null);
    try {
      const endpoint =
        omniMode === 'dispatch' ? '/api/omnichannel/reply-and-act' : '/api/omnichannel/simulate-inbound';
      const bodyPayload =
        omniMode === 'dispatch'
          ? {
              organizationId,
              channel: omniChannel,
              target: cleanTarget,
              subject: omniSubject.trim() || undefined,
              message: cleanContent,
              agentId: primaryAgent?.id,
              autoPolishWithAi: omniAutoPolish,
              targetSiteConnectionId: omniTargetSiteId || undefined,
              targetDeviceId: omniTargetDeviceId || undefined,
            }
          : {
              organizationId,
              channel: omniChannel,
              sender: cleanTarget,
              subject: omniSubject.trim() || undefined,
              content: cleanContent,
              agentId: primaryAgent?.id,
              autoReply: true,
              targetSiteConnectionId: omniTargetSiteId || undefined,
              targetDeviceId: omniTargetDeviceId || undefined,
            };

      const result = await apiFetch<OmnichannelDispatchResult>(endpoint, {
        method: 'POST',
        body: JSON.stringify(bodyPayload),
      });

      setOmniLastResult(result);
      setOmniMessage('');
      setNotice(
        `${result.deliveryNote}${result.siteActionOutcome ? ` · ${result.siteActionOutcome}` : ''}${
          result.deviceActionOutcome ? ` · ${result.deviceActionOutcome}` : ''
        }`,
      );
      await loadOmnichannelInbox();
      closeDrawerIfExpanded();
    } catch (err: any) {
      if (!isActionCancelled(err)) {
        setError(err?.message || 'Erreur lors du traitement omnicanal.');
      }
    } finally {
      setOmniBusy(false);
    }
  }

  function handleReplyFromInboxItem(rec: OmnichannelMessageRecord) {
    setOmniMode('dispatch');
    setOmniChannel(rec.channel);
    setOmniTarget(rec.senderOrTarget);
    if (rec.subject) {
      setOmniSubject(rec.subject.startsWith('Re:') ? rec.subject : `Re: ${rec.subject}`);
    }
    openBoardTarget('connections');
  }

  useEffect(() => {
    if (primaryAgent && !newGoalAgentId) {
      setNewGoalAgentId(primaryAgent.id);
    } else if (primaryAgent && activeThread?.type === 'direct') {
      setNewGoalAgentId(primaryAgent.id);
    }
  }, [primaryAgent?.id, activeThread?.id]);

  // Image thumbnail previews for queued files
  useEffect(() => {
    const urls: Record<string, string> = {};
    for (const file of pendingFiles) {
      if (file.type.startsWith('image/')) {
        urls[`${file.name}-${file.size}`] = URL.createObjectURL(file);
      }
    }
    setPendingPreviews(urls);
    return () => {
      for (const u of Object.values(urls)) {
        URL.revokeObjectURL(u);
      }
    };
  }, [pendingFiles]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, sending]);

  const directThreads = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return threads
      .filter((t) => t.type === 'direct')
      .filter((t) => {
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          (t.topic || '').toLowerCase().includes(q)
        );
      });
  }, [threads, directorySearch]);

  const meetingThreads = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return threads
      .filter((t) => t.type === 'meeting')
      .filter((t) => {
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          (t.topic || '').toLowerCase().includes(q)
        );
      });
  }, [threads, directorySearch]);

  const activeThreadTasks = useMemo(() => {
    const list = activeThread?.tasks || [];
    const sorted = [...list].sort((a, b) => a.order - b.order);
    if (taskFilter === 'pending') {
      return sorted.filter(
        (t) =>
          t.status === 'awaiting_approval' ||
          t.status === 'in_progress' ||
          t.status === 'planned' ||
          t.status === 'paused_for_meeting' ||
          t.status === 'blocked',
      );
    }
    if (taskFilter === 'completed') {
      return sorted.filter((t) => t.status === 'completed' || t.status === 'rejected');
    }
    return sorted;
  }, [activeThread?.tasks, taskFilter]);

  const relevantGoals = useMemo(() => {
    const participantIds = new Set(activeThread?.participantAgentIds || []);
    return goals
      .filter((g) => (participantIds.size > 0 ? participantIds.has(g.agentId) : true))
      .filter((g) => (goalHorizonFilter === 'all' ? true : g.horizon === goalHorizonFilter));
  }, [goals, activeThread?.participantAgentIds, goalHorizonFilter]);

  function addFilesToQueue(incoming: FileList | File[]) {
    const next = Array.from(incoming);
    if (next.length === 0) return;
    setPendingFiles((prev) => [...prev, ...next].slice(0, 8));
  }

  const promptShield = useMemo(
    () => analyzePromptEfficiency(draftText, language),
    [draftText, language],
  );

  async function handleSendMessage(e?: React.FormEvent, overrideText?: string) {
    e?.preventDefault();
    if (!activeThread || sending) return;

    const effectiveText = overrideText !== undefined ? overrideText.trim() : draftText.trim();
    const filesToSend = overrideText !== undefined ? [] : [...pendingFiles];
    if (overrideText === undefined && recordedAudioFile && !filesToSend.includes(recordedAudioFile)) {
      filesToSend.push(recordedAudioFile);
    }

    if (!effectiveText && filesToSend.length === 0) return;

    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const detectedLang = effectiveText ? detectInputLanguage(effectiveText, language) : language;
      const formData = new FormData();
      formData.append('organizationId', organizationId);
      formData.append('content', effectiveText);
      formData.append('language', detectedLang);
      if (horizonHint) formData.append('horizonHint', horizonHint);
      for (const file of filesToSend) {
        formData.append('files', file);
      }

      const res = await apiFetch<{
        thread: DeskChatThread;
        goals: AgentWorkGoal[];
      }>(`/api/desk/threads/${encodeURIComponent(activeThread.id)}/messages`, {
        method: 'POST',
        body: formData,
      });

      setThreads((prev) =>
        prev.map((t) => (t.id === res.thread.id ? res.thread : t)),
      );
      if (Array.isArray(res.goals)) setGoals(res.goals);
      if (overrideText === undefined) {
        setDraftText('');
        setPendingFiles([]);
        setHorizonHint('');
        setRecordedAudioBlob(null);
        setRecordedAudioUrl(null);
        setRecordedAudioFile(null);
        setRecordingSeconds(0);
      }

      // Auto-speak agent response when voice is enabled + execute chained Jarvis command UI actions
      const lastMsg = res.thread?.messages?.[res.thread.messages.length - 1];
      if (lastMsg && lastMsg.senderType === 'agent' && agentAudioMode !== 'off') {
        setTimeout(() => {
          void playAgentMessage(lastMsg.id, lastMsg.content, lastMsg.detectedLanguage);
        }, 300);
      }

      const execInfo = lastMsg?.jarvisActionExecution;
      if (execInfo?.status === 'executed') {
        setNotice(
          execInfo.actionType === 'disable_absence'
            ? 'Mode absence désactivé et synchronisé sur toute la plateforme.'
            : 'Mode absence activé et synchronisé sur toute la plateforme.',
        );
        void onRefreshWorkspace?.();
        void loadDeskState();

        const actions = execInfo.clientActions || [];
        for (const act of actions) {
          if (act.kind === 'open_whatsads') {
            if (onNavigate) {
              setTimeout(() => onNavigate('revenue_hunter'), 450);
            } else {
              setWhatsAdsBoostPrefill({
                bodyText: lastMsg?.content || '',
                mediaUrl: null,
                agentName: primaryAgent?.name || null,
                agentRole: primaryAgent?.roleTitle || null,
              });
              setWhatsAdsBoostOpen(true);
            }
          } else if (act.kind === 'open_section' && act.section && onNavigate) {
            setTimeout(() => onNavigate(act.section!), 450);
          } else if (act.kind === 'open_absence_modal') {
            setTimeout(() => setAbsenceModalOpen(true), 350);
          }
        }
      }
    } catch (err: any) {
      if (err && isActionCancelled(err)) return;
      if (err?.code === 'PHONE_STEPUP_REQUIRED') {
        setPhoneStepUpReason(err?.message || null);
        setPhoneStepUpOpen(true);
      }
      setError(err?.message || 'Impossible d’envoyer le message.');
    } finally {
      setSending(false);
    }
  }

  async function handleGenerateHdImageForMessage(messageId: string) {
    if (delegationBusyMsgId) return;
    setDelegationBusyMsgId(messageId);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ thread: DeskChatThread; creditsSpent: number }>(
        `/api/desk/messages/${encodeURIComponent(messageId)}/generate-hd-image`,
        {
          method: 'POST',
          body: JSON.stringify({ organizationId }),
          confirmTitle: 'Générer l’image HD photoréaliste',
          confirmDescription:
            'Notre Studio Graphique IA va générer le visuel haute définition pour ce message (2 crédits).',
          successMessage: 'Image HD générée par le Studio Graphique IA.',
        },
      );
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      setNotice('Image HD générée par le Studio Graphique IA.');
      void onRefreshWorkspace?.();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de générer l’image HD.');
    } finally {
      setDelegationBusyMsgId(null);
    }
  }

  async function handleResolveCodeDelegation(
    messageId: string,
    decision: 'execute_code' | 'theory_only',
  ) {
    if (delegationBusyMsgId) return;
    setDelegationBusyMsgId(messageId);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ thread: DeskChatThread; creditsSpent: number }>(
        `/api/desk/messages/${encodeURIComponent(messageId)}/resolve-delegation`,
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            decision,
            language,
          }),
        },
      );
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      setNotice(
        decision === 'execute_code'
          ? 'Code complet généré par le Pôle Ingénierie IA.'
          : 'Explication théorique ajoutée sans frais.',
      );
      if (decision === 'execute_code') {
        void onRefreshWorkspace?.();
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de traiter votre choix.');
    } finally {
      setDelegationBusyMsgId(null);
    }
  }

  async function handleTaskDecision(
    task: DeskTaskStep,
    decision: 'verify' | 'approve' | 'reject',
  ) {
    setTaskBusyId(task.id);
    setError(null);
    setNotice(null);
    try {
      const feedback = feedbackDrafts[task.id] || '';
      const res = await apiFetch<{ task: DeskTaskStep; thread: DeskChatThread }>(
        `/api/desk/tasks/${encodeURIComponent(task.id)}/decision`,
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            decision,
            feedback,
          }),
        },
      );
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      setFeedbackDrafts((prev) => ({ ...prev, [task.id]: '' }));
      setNotice(
        decision === 'reject'
          ? `Tâche #${task.order} renvoyée pour reprise.`
          : `Tâche #${task.order} validée et vérifiée.`,
      );
      closeDrawerIfExpanded();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la validation.');
    } finally {
      setTaskBusyId(null);
    }
  }

  async function handleRollbackSiteAction(task: DeskTaskStep) {
    if (!task.siteAction) return;
    await confirmAndRunAction(
      {
        title: `Défaire l’action sur « ${task.siteAction.connectionLabel} »`,
        description: `Votre publication « ${task.siteAction.title} » sera dépubliée / remise en brouillon sur le site sans supprimer vos données.`,
        confirmLabel: 'Annuler sur le site (Rollback)',
        tone: 'danger',
        successMessage: `Action annulée sur « ${task.siteAction.connectionLabel} ».`,
      },
      async () => {
        setTaskBusyId(task.id);
        setError(null);
        setNotice(null);
        try {
          const res = await apiFetch<{ task: DeskTaskStep; thread: DeskChatThread }>(
            `/api/desk/tasks/${encodeURIComponent(task.id)}/rollback-site`,
            {
              method: 'POST',
              skipConfirm: true,
              body: JSON.stringify({ organizationId }),
            },
          );
          setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
          setNotice(
            `Retour arrière effectué sur « ${task.siteAction?.connectionLabel} » (remis en brouillon).`,
          );
          closeDrawerIfExpanded();
        } finally {
          setTaskBusyId(null);
        }
      },
    );
  }

  async function handleSaveGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!newGoalTitle.trim() || !newGoalAgentId) return;
    setGoalBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ goals: AgentWorkGoal[] }>('/api/desk/goals', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: newGoalAgentId,
          horizon: newGoalHorizon,
          title: newGoalTitle.trim(),
          description: newGoalDesc.trim() || newGoalTitle.trim(),
          targetMetric: newGoalMetric.trim() || undefined,
        }),
      });
      setGoals(res.goals || []);
      setNewGoalTitle('');
      setNewGoalMetric('');
      setNewGoalDesc('');
      setShowGoalForm(false);
      setNotice('Objectif enregistré et transmis à l’employé IA.');
      closeDrawerIfExpanded();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur ajout objectif.');
    } finally {
      setGoalBusy(false);
    }
  }

  async function handleUpdateGoalProgress(goal: AgentWorkGoal, nextProgress: number) {
    try {
      const res = await apiFetch<{ goals: AgentWorkGoal[] }>(
        `/api/desk/goals/${encodeURIComponent(goal.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            organizationId,
            agentId: goal.agentId,
            progressPercent: nextProgress,
            status: nextProgress >= 100 ? 'achieved' : 'active',
          }),
        },
      );
      setGoals(res.goals || []);
      closeDrawerIfExpanded();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de mettre à jour l’objectif.');
    }
  }

  async function handleDeleteGoal(goal: AgentWorkGoal) {
    try {
      const res = await apiFetch<{ goals: AgentWorkGoal[] }>(
        `/api/desk/goals/${encodeURIComponent(goal.id)}?organizationId=${encodeURIComponent(
          organizationId,
        )}&agentId=${encodeURIComponent(goal.agentId)}`,
        { method: 'DELETE' },
      );
      setGoals(res.goals || []);
      closeDrawerIfExpanded();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de supprimer l’objectif.');
    }
  }

  function openNewMeetingModal() {
    setEditingMeetingId(null);
    setMeetingTitle('');
    setMeetingTopic('');
    setMeetingScheduledAt('');
    setMeetingAgendaText('');
    setMeetingAgentIds(agents.slice(0, Math.min(3, agents.length)).map((a) => a.id));
    setMeetingModalOpen(true);
  }

  function openEditMeetingModal(thread: DeskChatThread) {
    setEditingMeetingId(thread.id);
    setMeetingTitle(thread.title);
    setMeetingTopic(thread.topic || '');
    setMeetingScheduledAt(
      thread.scheduledAt ? new Date(thread.scheduledAt).toISOString().slice(0, 16) : '',
    );
    setMeetingAgendaText((thread.agendaItems || []).join('\n'));
    setMeetingAgentIds([...thread.participantAgentIds]);
    setMeetingModalOpen(true);
  }

  async function handleSubmitMeeting(e: React.FormEvent) {
    e.preventDefault();
    if (!meetingTitle.trim() || meetingAgentIds.length === 0) return;
    setMeetingBusy(true);
    setError(null);
    const parsedAgenda = meetingAgendaText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const scheduledIso = meetingScheduledAt
      ? new Date(meetingScheduledAt).toISOString()
      : null;
    try {
      if (editingMeetingId) {
        const res = await apiFetch<{ thread: DeskChatThread }>(
          `/api/desk/threads/${encodeURIComponent(editingMeetingId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              organizationId,
              title: meetingTitle.trim(),
              topic: meetingTopic.trim(),
              participantAgentIds: meetingAgentIds,
              scheduledAt: scheduledIso,
              agendaItems: parsedAgenda,
            }),
          },
        );
        setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
        setNotice('Réunion, horaire et ordre du jour mis à jour.');
      } else {
        const res = await apiFetch<{ thread: DeskChatThread }>('/api/desk/threads/meeting', {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            title: meetingTitle.trim(),
            topic: meetingTopic.trim(),
            participantAgentIds: meetingAgentIds,
            scheduledAt: scheduledIso,
            agendaItems: parsedAgenda,
          }),
        });
        setThreads((prev) => [res.thread, ...prev]);
        setSelectedThreadId(res.thread.id);
        setMobilePane('chat');
        setNotice(
          scheduledIso
            ? `Réunion « ${res.thread.title} » programmée (${new Date(scheduledIso).toLocaleString('fr-FR')}).`
            : `Réunion « ${res.thread.title} » ouverte.`,
        );
      }
      setMeetingModalOpen(false);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de sauvegarder la réunion.');
    } finally {
      setMeetingBusy(false);
    }
  }

  async function handleCloseMeeting() {
    if (!activeThread || activeThread.type !== 'meeting' || meetingCloseBusy) return;
    setMeetingCloseBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        thread: DeskChatThread;
        minutesFiles?: DeskDeliverableFile[];
      }>(`/api/desk/threads/${encodeURIComponent(activeThread.id)}/close-meeting`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      setNotice(
        'Réunion clôturée : compte rendu PDF/Word généré, décisions enregistrées en mémoire active et tâches en pause relancées.',
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de clôturer la réunion.');
    } finally {
      setMeetingCloseBusy(false);
    }
  }

  function openReadersModal(thread: DeskChatThread) {
    setReadersDraftIds([...(thread.reportReaderAgentIds || [])]);
    setReadersModalOpen(true);
  }

  async function handleSaveReportReaders(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread || readersBusy) return;
    setReadersBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ thread: DeskChatThread }>(
        `/api/desk/threads/${encodeURIComponent(activeThread.id)}/report-readers`,
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            reportReaderAgentIds: readersDraftIds,
          }),
        },
      );
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      setReadersModalOpen(false);
      setNotice('Droits de lecture du compte rendu mis à jour pour les agents sélectionnés.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de mettre à jour les lecteurs autorisés.');
    } finally {
      setReadersBusy(false);
    }
  }

  async function openDeliverablePreview(
    file: DeskDeliverableFile,
    taskId?: string | null,
    taskTitle?: string | null,
  ) {
    closeDrawerIfExpanded();
    setPreviewState({ file, taskId: taskId || null, taskTitle: taskTitle || null });
    setCorrectionDraft('');
    if (file.previewPayload) {
      setPreviewLoadedPayload(file.previewPayload);
      setPreviewLoading(false);
      return;
    }
    setPreviewLoadedPayload(null);
    setPreviewLoading(true);
    try {
      const res = await apiFetch<{
        preview?: { payload?: DeskDeliverablePreviewPayload };
      }>(file.previewUrl);
      if (res?.preview?.payload) {
        setPreviewLoadedPayload(res.preview.payload);
      }
    } catch {
      // keep summary fallback
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleSubmitRevision(e: React.FormEvent) {
    e.preventDefault();
    if (!previewState?.taskId || !correctionDraft.trim() || revisionBusy) return;
    setRevisionBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        task: DeskTaskStep;
        thread: DeskChatThread;
      }>(`/api/desk/tasks/${encodeURIComponent(previewState.taskId)}/request-revision`, {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          correctionRequest: correctionDraft.trim(),
        }),
      });
      setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
      const updatedFile = res.task?.deliverableFiles?.[0];
      if (updatedFile) {
        setPreviewState({
          file: updatedFile,
          taskId: res.task.id,
          taskTitle: res.task.title,
        });
        setPreviewLoadedPayload(updatedFile.previewPayload || null);
      }
      setCorrectionDraft('');
      setNotice(
        `Corrections appliquées sur « ${res.task.title} » — nouveau fichier téléchargeable prêt.`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’appliquer la demande de correction.');
    } finally {
      setRevisionBusy(false);
    }
  }

  async function handleDownloadMeetingIcs(thread: DeskChatThread) {
    try {
      await downloadAuthenticatedBinary(
        `/api/desk/threads/${encodeURIComponent(thread.id)}/meeting.ics?organizationId=${encodeURIComponent(organizationId)}`,
        `reunion-${thread.id.slice(0, 8)}.ics`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de générer le fichier calendrier .ics.');
    }
  }

  async function handleSendMeetingInvitations(e: React.FormEvent) {
    e.preventDefault();
    if (!activeThread || activeThread.type !== 'meeting' || inviteBusy) return;
    const recipients = inviteEmailsText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.includes('@'));
    if (recipients.length === 0) {
      setError('Indiquez au moins une adresse e-mail valide.');
      return;
    }
    setInviteBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{
        sentCount: number;
        totalRecipients: number;
        message: string;
        results: { email: string; sent: boolean; previewMode: boolean; error?: string }[];
      }>(`/api/desk/threads/${encodeURIComponent(activeThread.id)}/send-invitations`, {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          emails: recipients,
        }),
      });
      setNotice(
        res.sentCount > 0
          ? res.message
          : `${res.message} Vous pouvez aussi télécharger le fichier .ics directement ci-dessous.`,
      );
      setInviteModalOpen(false);
      setInviteEmailsText('');
      await loadDeskState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’envoyer les invitations calendrier.');
    } finally {
      setInviteBusy(false);
    }
  }

  function openSealModalForFile(df?: DeskDeliverableFile) {
    closeDrawerIfExpanded();
    setSealTargetFilename(df?.filename || '');
    setSealIdInput('');
    setSealHashInput('');
    setSealVerifyResult(null);
    setSealModalOpen(true);
  }

  async function handleVerifyPdfSeal(e: React.FormEvent) {
    e.preventDefault();
    if (!sealIdInput.trim() && !sealHashInput.trim()) return;
    setSealVerifyBusy(true);
    setSealVerifyResult(null);
    try {
      const res = await apiFetch<{
        valid: boolean;
        reason: string;
        seal?: { sealId: string; title: string; issuer: string; contentSha256: string; issuedAt: string } | null;
      }>('/api/desk/verify-seal', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          sealId: sealIdInput.trim() || undefined,
          contentSha256: sealHashInput.trim() || undefined,
        }),
      });
      setSealVerifyResult(res);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setSealVerifyResult({
        valid: false,
        reason: err?.message || 'Erreur lors de la vérification du sceau PDF.',
      });
    } finally {
      setSealVerifyBusy(false);
    }
  }

  function renderDeliverableFileChips(
    files?: DeskDeliverableFile[],
    taskId?: string | null,
    taskTitle?: string | null,
  ) {
    if (!files || files.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {files.map((df) => (
          <div
            key={df.id}
            className="flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] max-w-full"
          >
            <span className="font-mono-tabular font-bold uppercase text-sky-700 dark:text-sky-400 shrink-0">
              {df.format}
            </span>
            <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[160px]">
              {df.filename}
            </span>
            <span className="font-mono-tabular text-slate-400 shrink-0">
              {formatBytes(df.sizeBytes)}
            </span>
            {df.format === 'pdf' && (
              <button
                type="button"
                onClick={() => openSealModalForFile(df)}
                className="px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold inline-flex items-center gap-1 shrink-0"
                title="Document scellé par HMAC-SHA256 — vérifier le sceau"
              >
                <ShieldCheck className="w-3 h-3" />
                Sceau PDF
              </button>
            )}
            <button
              type="button"
              onClick={() => void openDeliverablePreview(df, taskId, taskTitle)}
              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-sky-500 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <Eye className="w-3 h-3 text-sky-600 dark:text-sky-400" />
              Voir
            </button>
            <a
              href={df.downloadUrl}
              download={df.filename}
              className="px-2 py-0.5 rounded bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <Download className="w-3 h-3" />
              Télécharger
            </a>
          </div>
        ))}
      </div>
    );
  }

  const quickPrompts = useMemo(() => {
    if (!activeThread) return [];
    if (activeThread.type === 'meeting') {
      return [
        'Répartissez-vous le plan d’action avec justification de chaque rôle.',
        'Analysez les pièces jointes et préparez chacun votre livrable.',
        'Faites le point sur les objectifs de la semaine.',
      ];
    }
    switch (activeThread.interactionMode) {
      case 'tutor_pedagogical':
        return [
          'Explique-moi ce chapitre simplement avec un exemple concret.',
          'Corrige l’exercice joint étape par étape.',
          'Fais-moi un mini-quiz de 3 questions pour vérifier.',
        ];
      case 'teacher_assistant':
        return [
          'Prépare une fiche de séance complète prête à imprimer.',
          'Propose un barème détaillé et corrige la copie jointe.',
        ];
      case 'creative_studio':
        return [
          'Propose 2 concepts créatifs avec découpage scène par scène.',
          'Transforme ce brief en livrable structuré prêt à valider.',
        ];
      default:
        return [
          'Exécute cette demande étape par étape et soumets les livrables.',
          'Fais le point sur mes objectifs du jour et de la semaine.',
          'Analyse les documents joints et rédige un compte rendu détaillé.',
        ];
    }
  }, [activeThread]);

  if (agents.length === 0) {
    return (
      <div className="space-y-6 studio-enter">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Bureau des Employés & Chat IA
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Discutez en 1-à-1 ou en réunion de groupe avec vos employés IA, partagez tous vos fichiers et vérifiez chaque livrable.
          </p>
        </div>

        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-4 max-w-xl mx-auto">
          <MessagesSquare className="w-10 h-10 text-sky-600 dark:text-sky-400 mx-auto" />
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Aucun employé IA n’est encore recruté dans {organizationName}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Recrutez au moins un poste (Comptable, Commercial, Répétiteur, Développeur, Studio Créatif...) pour ouvrir immédiatement son bureau de travail, son chat et son tableau de suivi.
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Recruter mon premier employé IA
            </button>
          )}
        </div>
      </div>
    );
  }

  const allTasks = activeThread?.tasks || [];
  const completedCount = allTasks.filter((t) => t.status === 'completed').length;
  const verifiedCount = allTasks.filter((t) => t.verifiedByBoss).length;
  const awaitingCount = allTasks.filter((t) => t.status === 'awaiting_approval').length;
  const modeMeta = activeThread
    ? MODE_LABELS[activeThread.interactionMode]
    : MODE_LABELS.enterprise_employee;

  return (
    <div className="space-y-4 studio-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Bureau & Chat de vos Employés IA'
              : 'Espace Collaboratif · Discussions 1-à-1, Réunions, Tâches & Objectifs'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Travaillez en direct avec chaque employé ou en réunion : envoyez images, PDF, Word, Excel, PowerPoint, audio ou vidéo, suivez les étapes animées et vérifiez chaque livrable.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeThreadStudioDomains.map((domainId) => {
            const meta = STUDIO_DOMAIN_META[domainId];
            const IconComp = meta.icon;
            return (
              <button
                key={domainId}
                type="button"
                onClick={() => openStudioForDomain(domainId)}
                className={`px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0 transition ${meta.btnClass}`}
                title="Ouvrir l’atelier 3D spécialisé attribué à ce poste directement dans le chat"
              >
                <IconComp className={`w-4 h-4 ${meta.iconClass}`} />
                {meta.label}
              </button>
            );
          })}
          {showStorefrontHeaderButton && (
            <button
              type="button"
              onClick={() => {
                setChatStorefrontFocusMsg(null);
                setChatStorefrontOpen(true);
              }}
              className="px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0 transition"
              title="Créer, alimenter ou suivre votre Vitrine Locale WhatsAds depuis le chat"
            >
              <Store className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Vitrine Locale
            </button>
          )}
          <button
            type="button"
            onClick={() => setGrandRagModalOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0 transition"
            title="Gérer les directives du patron, clauses de l'entreprise, livrables de référence et cache d'intelligence"
          >
            <Brain className="w-4 h-4" />
            Grand RAG & Directives Patron
          </button>
          <button
            type="button"
            onClick={openNewMeetingModal}
            className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4" />
            Nouvelle réunion d’équipe
          </button>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Recruter un poste
            </button>
          )}
        </div>
      </div>

      {/* Notices & Errors */}
      {notice && (
        <div className="px-4 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="hover:underline shrink-0">
            Fermer
          </button>
        </div>
      )}
      {error && (
        <div className="px-4 py-2.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-800 dark:text-red-300 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} className="hover:underline shrink-0">
            Fermer
          </button>
        </div>
      )}

      {/* Mobile Pane Switcher (hidden when expanded focus mode is active) */}
      {!chatExpanded && (
        <div className="flex xl:hidden items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          {(
            [
              { id: 'directory', label: `Équipe (${agents.length})` },
              { id: 'chat', label: 'Discussion' },
              { id: 'board', label: `Suivi & Objectifs (${allTasks.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMobilePane(item.id)}
              className={`flex-1 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                mobilePane === item.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Main 3-Pane Interactive Workbench (or Full-Width Focus Chat with Floating Option Drawers) */}
      {loading ? (
        <div className="p-16 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-sky-600" />
          Ouverture des bureaux et salles de réunion...
        </div>
      ) : (
        <div
          className={`relative ${
            chatExpanded ? 'block' : 'grid grid-cols-1 xl:grid-cols-12 gap-4 items-start'
          }`}
        >
          {/* Backdrop when an on-demand option drawer is open in Expanded Mode */}
          {chatExpanded && expandedDrawer && (
            <div
              onClick={() => setExpandedDrawer(null)}
              className="absolute inset-0 z-30 rounded-xl bg-slate-950/25 backdrop-blur-[1px] transition-opacity"
            />
          )}

          {/* ================= LEFT PANE / OPTION DRAWER: DIRECTORY (1-ON-1 + GROUP MEETINGS) ================= */}
          <aside
            className={
              chatExpanded
                ? expandedDrawer === 'directory'
                  ? 'absolute top-0 bottom-0 left-0 z-40 w-full sm:w-[350px] max-w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col animate-drawer-left'
                  : 'hidden'
                : `xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col xl:h-[760px] ${
                    mobilePane === 'directory' ? 'block' : 'hidden xl:flex'
                  }`
            }
          >
            {chatExpanded && (
              <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-sky-50/70 dark:bg-sky-950/30 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    Équipe & Réunions
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    Se referme automatiquement après sélection
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedDrawer(null)}
                  aria-label="Fermer le panneau équipe"
                  className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="Rechercher employé ou réunion..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {/* Group Meetings */}
              <div className="p-3 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Réunions d’équipe ({meetingThreads.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      closeDrawerIfExpanded();
                      openNewMeetingModal();
                    }}
                    className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-0.5 whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" /> Créer
                  </button>
                </div>

                {meetingThreads.length === 0 ? (
                  <p className="px-1 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Aucune réunion. Regroupez plusieurs employés IA pour coordonner un projet commun.
                  </p>
                ) : (
                  meetingThreads.map((m) => {
                    const isSelected = activeThread?.id === m.id;
                    const pendingCount = m.tasks.filter((t) => t.status === 'awaiting_approval').length;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSelectedThreadId(m.id);
                          setMobilePane('chat');
                          closeDrawerIfExpanded();
                        }}
                        className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                          isSelected
                            ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/40'
                            : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                            <span className="truncate">{m.title}</span>
                          </span>
                          {pendingCount > 0 && (
                            <span className="font-mono-tabular text-[11px] font-bold text-amber-700 dark:text-amber-400 shrink-0">
                              {pendingCount}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono-tabular">
                          {m.participantAgentIds.length} participant(s) · {m.tasks.length} tâche(s)
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* 1-on-1 Employee Channels */}
              <div className="p-3 space-y-1.5">
                <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Employés & Répétiteurs ({directThreads.length})
                </div>

                {directThreads.map((thread) => {
                  const ag = agents.find((a) => a.id === thread.participantAgentIds[0]);
                  if (!ag) return null;
                  const sched = schedules.find((s) => s.agentId === ag.id);
                  const isSelected = activeThread?.id === thread.id;
                  const pendingCount = thread.tasks.filter(
                    (t) => t.status === 'awaiting_approval',
                  ).length;
                  const unverifiedCompleted = thread.tasks.filter(
                    (t) => t.status === 'completed' && !t.verifiedByBoss,
                  ).length;
                  const imgUrl = ag.avatarConfig?.imageUrl;

                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => {
                        setSelectedThreadId(thread.id);
                        setMobilePane('chat');
                        closeDrawerIfExpanded();
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/40'
                          : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={ag.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center font-display font-bold text-xs shrink-0">
                          {ag.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {ag.name}
                          </span>
                          {(pendingCount > 0 || unverifiedCompleted > 0) && (
                            <span className="font-mono-tabular text-[11px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                              {pendingCount > 0 ? `${pendingCount} val.` : `${unverifiedCompleted} à vérif.`}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                          {ag.roleTitle}
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono-tabular truncate mt-0.5">
                          {formatScheduleText(sched)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* ================= CENTER PANE: LIVE MULTIMODAL CHAT ================= */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) addFilesToQueue(e.dataTransfer.files);
            }}
            className={`rounded-xl border bg-white dark:bg-slate-900 overflow-hidden flex flex-col transition-all duration-200 ${
              chatExpanded
                ? 'w-full h-[78vh] min-h-[680px] max-h-[880px] flex shadow-lg'
                : `xl:col-span-5 h-[700px] xl:h-[760px] ${
                    mobilePane === 'chat' ? 'flex' : 'hidden xl:flex'
                  }`
            } ${
              dragOver
                ? 'border-sky-500 ring-2 ring-sky-500/30'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            {activeThread && (
              <>
                {/* Thread Role-Aware Header + Expand/Reduce Mode & Contextual Option Bar */}
                <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5 shrink-0">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {activeThread.type === 'meeting' ? (
                        <div className="w-10 h-10 rounded-lg bg-sky-700 text-white flex items-center justify-center shrink-0">
                          <Users className="w-5 h-5" />
                        </div>
                      ) : primaryAgent?.avatarConfig?.imageUrl ? (
                        <img
                          src={primaryAgent.avatarConfig.imageUrl}
                          alt={primaryAgent.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center font-display font-bold text-sm shrink-0">
                          {activeThread.title.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                            {activeThread.title}
                          </h2>
                          <span className={`text-[11px] font-semibold whitespace-nowrap ${modeMeta.accentClass}`}>
                            {activeThread.type === 'meeting'
                              ? `Réunion (${activeParticipants.length}) · ${
                                  activeThread.meetingStatus === 'closed'
                                    ? 'Clôturée'
                                    : activeThread.meetingStatus === 'scheduled'
                                      ? 'Programmée'
                                      : 'En cours'
                                }`
                              : modeMeta.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                          {activeThread.type === 'meeting'
                            ? activeThread.topic || 'Coordination d’équipe & décisions enregistrées'
                            : modeMeta.subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Compact Expand / Reduce Focus Chat Icon */}
                    <button
                      type="button"
                      onClick={() => {
                        if (chatExpanded) {
                          setChatExpanded(false);
                          setExpandedDrawer(null);
                        } else {
                          setChatExpanded(true);
                          setExpandedDrawer(null);
                        }
                      }}
                      aria-label={chatExpanded ? 'Réduire le chat' : 'Agrandir le chat'}
                      title={
                        chatExpanded
                          ? 'Réduire le chat et revenir à la vue complète (Échap)'
                          : 'Agrandir le chat en mode large (les autres fenêtres passent en options)'
                      }
                      className={`p-2 rounded-lg border transition-all duration-200 active:scale-95 shrink-0 ${
                        chatExpanded
                          ? 'border-sky-600 bg-sky-700 text-white hover:bg-sky-800 shadow-xs'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300'
                      }`}
                    >
                      {chatExpanded ? (
                        <Minimize2 className="w-4 h-4" />
                      ) : (
                        <Maximize2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {/* Action Controls Row: never covers or squeezes employee/meeting name */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeThread.type === 'meeting' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDownloadMeetingIcs(activeThread)}
                            className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                            title="Télécharger l’événement calendrier RFC 5545 (.ics)"
                          >
                            <CalendarClock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                            Agenda .ics
                          </button>
                          <button
                            type="button"
                            onClick={() => setInviteModalOpen(true)}
                            className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 inline-flex items-center gap-1 whitespace-nowrap"
                            title="Envoyer une invitation calendrier .ics par e-mail"
                          >
                            <Mail className="w-3 h-3" />
                            Inviter e-mail
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditMeetingModal(activeThread)}
                            className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            Participants
                          </button>
                          <button
                            type="button"
                            onClick={() => openReadersModal(activeThread)}
                            className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                            title="Autoriser des agents absents à lire le compte rendu et les décisions"
                          >
                            Lecteurs absents ({(activeThread.reportReaderAgentIds || []).length})
                          </button>
                          {activeThread.meetingStatus !== 'closed' && (
                            <button
                              type="button"
                              disabled={meetingCloseBusy}
                              onClick={() => void handleCloseMeeting()}
                              className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                            >
                              {meetingCloseBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <ClipboardCheck className="w-3 h-3" />
                              )}
                              Clôturer & Compte rendu
                            </button>
                          )}
                        </>
                      )}

                      {/* Subtle Mode Economie / Cost Transparency Indicator */}
                      {economyPolicy && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setShowEconomyPopover((prev) => !prev)}
                            aria-expanded={showEconomyPopover}
                            title={`Comprendre le mode de consommation IA actif (Mode Économie ${formatCurrencyAmount(0, currency || 'XOF', language)}, BYOM ou Crédits)`}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors shrink-0 ${
                              economyPolicy.hasPersonalGeminiByomKey
                                ? 'border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300'
                                : economyPolicy.isFreePlan
                                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <Info className="w-3.5 h-3.5 shrink-0" />
                            <span className="hidden lg:inline">
                              {economyPolicy.hasPersonalGeminiByomKey
                                ? 'BYOM · 0 cr.'
                                : economyPolicy.isFreePlan
                                  ? `Mode Éco · ${formatCurrencyAmount(0, currency || 'XOF', language)}`
                                  : `${economyPolicy.availableCredits.toFixed(0)} cr.`}
                            </span>
                          </button>

                          {showEconomyPopover && (
                            <div className="absolute left-0 top-full mt-1.5 w-72 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 text-xs space-y-2">
                              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  Mode actif : {economyPolicy.planName}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setShowEconomyPopover(false)}
                                  className="text-slate-400 hover:text-slate-600"
                                  aria-label="Fermer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                                <li>
                                  <strong>Échanges & Tâches :</strong>{' '}
                                  {economyPolicy.hasPersonalGeminiByomKey
                                    ? 'Clé BYOM prioritaire (0 crédit plateforme).'
                                    : economyPolicy.isFreePlan
                                      ? `Routage gratuit (${formatCurrencyAmount(0, currency || 'XOF', language)}) sans bascule payante automatique.`
                                      : `Solde disponible : ${economyPolicy.availableCredits.toFixed(1)} crédits.`}
                                </li>
                                <li>
                                  <strong>Appels & Voix :</strong>{' '}
                                  {economyPolicy.liveVoiceGeminiAllowed
                                    ? `Appel Voix Live HD autorisé (${economyPolicy.hasPersonalGeminiByomKey ? 'BYOM 0 cr.' : `${economyPolicy.liveVoiceCreditsPerMinute} cr./min`}) ou Voix Navigateur gratuite.`
                                    : `Voix Navigateur gratuite (${formatCurrencyAmount(0, currency || 'XOF', language)}) activée par défaut.`}
                                </li>
                                <li>
                                  <strong>Documents :</strong>{' '}
                                  {economyPolicy.ragDefaultMode === 'gemini_embedding_2'
                                    ? 'Indexation sémantique avancée avec cache.'
                                    : 'Indexation rapide locale gratuite.'}
                                </li>
                              </ul>
                              {onNavigate && (
                                <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowEconomyPopover(false);
                                      onNavigate('nextgen_hub');
                                    }}
                                    className="font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                                  >
                                    Hub Économie & IA
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowEconomyPopover(false);
                                      onNavigate('payments');
                                    }}
                                    className="font-medium text-slate-600 dark:text-slate-300 hover:underline"
                                  >
                                    Pass 24h / Crédits
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 ml-auto shrink-0 relative" ref={chatToolsMenuRef}>
                      <button
                        type="button"
                        onClick={() => {
                          setShowEconomyPopover(false);
                          setShowVoiceMenu(false);
                          setShowChatToolsMenu((prev) => !prev);
                        }}
                        aria-haspopup="menu"
                        aria-expanded={showChatToolsMenu}
                        aria-label="Outils du chat"
                        title="Ouvrir le menu des outils du chat (Mode 3D, WhatsAds, Appel Live, Voix, Absence)"
                        className={`px-2.5 py-1.5 rounded-lg border transition-all duration-150 shrink-0 inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                          showChatToolsMenu
                            ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 shadow-2xs'
                            : orgAbsenceMandate?.active
                              ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <MoreVertical className="w-4 h-4 shrink-0" />
                        <span>Outils</span>
                        {orgAbsenceMandate?.active && (
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" aria-hidden="true" />
                        )}
                      </button>

                      {showChatToolsMenu && (
                        <div
                          role="menu"
                          className="absolute right-0 top-full mt-1.5 w-72 max-w-[calc(100vw-2rem)] p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl z-50 text-xs space-y-1 studio-enter"
                        >
                          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <span>Outils du chat</span>
                            <button
                              type="button"
                              onClick={() => setShowChatToolsMenu(false)}
                              aria-label="Fermer le menu Outils"
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Ateliers 3D spécialisés affichés strictement selon le poste actif et les règles Admin */}
                          {activeThreadStudioDomains.map((domainId) => {
                            const meta = STUDIO_DOMAIN_META[domainId];
                            const IconComp = meta.icon;
                            return (
                              <button
                                key={domainId}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setShowChatToolsMenu(false);
                                  openStudioForDomain(domainId);
                                }}
                                className={`w-full px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left ${meta.menuHover} text-slate-800 dark:text-slate-100 transition-colors`}
                              >
                                <IconComp className={`w-4 h-4 ${meta.iconClass} shrink-0`} />
                                <div className="min-w-0">
                                  <div className="font-semibold">{meta.label}</div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                    {meta.desc}
                                  </div>
                                </div>
                              </button>
                            );
                          })}

                          {/* Ateliers complémentaires attribués par l’Admin à ce poste */}
                          {activeThreadPlatformWorkshops.map((wMeta) => (
                            <button
                              key={wMeta.id}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setShowChatToolsMenu(false);
                                openAssignableWorkshop(wMeta.id);
                              }}
                              className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-800 dark:text-slate-100 transition-colors"
                            >
                              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="font-semibold">{wMeta.label}</div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  {wMeta.description}
                                </div>
                              </div>
                            </button>
                          ))}

                          {/* Vitrine Locale WhatsAds directement depuis le Chat */}
                          {!isStorefrontBlockedByAdmin && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setShowChatToolsMenu(false);
                                setChatStorefrontFocusMsg(null);
                                setChatStorefrontOpen(true);
                              }}
                              className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-800 dark:text-slate-100 transition-colors"
                            >
                              <Store className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="font-semibold">Vitrine Locale (WhatsAds)</div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  Créer, publier une offre &amp; suivre les commandes locales
                                </div>
                              </div>
                            </button>
                          )}

                          {/* Guide interactif de prise de poste (ouvre le chat système Geniis) */}
                          {primaryAgent && activeThread.type !== 'meeting' && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setShowChatToolsMenu(false);
                                window.dispatchEvent(
                                  new CustomEvent('geniis:open-agent-guide', {
                                    detail: { agent: primaryAgent, forceReopen: true },
                                  }),
                                );
                              }}
                              className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left hover:bg-sky-50 dark:hover:bg-sky-950/40 text-slate-800 dark:text-slate-100 transition-colors"
                            >
                              <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="font-semibold">Guide interactif</div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  Ouvrir le guide Geniis pour {primaryAgent.name} · 0 cr.
                                </div>
                              </div>
                            </button>
                          )}

                          {/* Booster avec WhatsAds */}
                          {shouldShowWhatsAdsBoostInHeader(activeThread, primaryAgent, draftText) && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setShowChatToolsMenu(false);
                                const latestAgentMsg = [...(activeThread?.messages || [])]
                                  .reverse()
                                  .find((m) => m.senderType === 'agent' && (m.content || '').trim().length > 0);
                                const msgImg =
                                  latestAgentMsg?.deliverableFiles?.find((f) => f.previewKind === 'image')?.previewUrl ||
                                  latestAgentMsg?.attachments?.find((a) => a.category === 'image')?.fileUrl ||
                                  latestAgentMsg?.attachments?.find((a) => a.category === 'image')?.previewDataUrl ||
                                  null;
                                setWhatsAdsBoostPrefill({
                                  bodyText: draftText.trim() || latestAgentMsg?.content || '',
                                  mediaUrl: msgImg,
                                  agentName: primaryAgent?.name || latestAgentMsg?.senderName || null,
                                  agentRole: primaryAgent?.roleTitle || latestAgentMsg?.senderRole || null,
                                });
                                setWhatsAdsBoostOpen(true);
                              }}
                              className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-800 dark:text-slate-100 transition-colors"
                            >
                              <Megaphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="font-semibold">Booster avec WhatsAds</div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  Diffuser sur Statut WhatsApp, TikTok, Instagram
                                </div>
                              </div>
                            </button>
                          )}

                          {/* Appel Live / Téléphone */}
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowChatToolsMenu(false);
                              setLiveVoiceOpen(true);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left hover:bg-sky-50 dark:hover:bg-sky-950/40 text-slate-800 dark:text-slate-100 transition-colors"
                          >
                            <PhoneCall className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold">Appel Live & Téléphone</div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {economyPolicy && !economyPolicy.liveVoiceGeminiAllowed
                                  ? `Mode Économie (${formatCurrencyAmount(0, currency || 'XOF', language)}) ou téléphone`
                                  : 'Audio direct duplex ou appel sortant'}
                              </div>
                            </div>
                          </button>

                          {/* Mandat d'Absence & Délégation */}
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowChatToolsMenu(false);
                              setAbsenceModalOpen(true);
                            }}
                            className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors ${
                              orgAbsenceMandate?.active
                                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                                : 'hover:bg-amber-50/70 dark:hover:bg-amber-950/30 text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Plane
                                className={`w-4 h-4 shrink-0 ${
                                  orgAbsenceMandate?.active ? 'text-amber-600 animate-pulse' : 'text-amber-500'
                                }`}
                              />
                              <span className="min-w-0 block">
                                <span className="font-semibold block">
                                  {orgAbsenceMandate?.active ? 'Mode Absence (Actif)' : 'Mode Absence'}
                                </span>
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate block">
                                  Délégation, voyage ou réunion
                                </span>
                              </span>
                            </span>
                            {orgAbsenceMandate?.active && (
                              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                                ON
                              </span>
                            )}
                          </button>

                          {/* Voix & Réponses Audio Agent */}
                          <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800 space-y-0.5">
                            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              Voix de l’agent
                            </div>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                handleSelectAudioMode('off');
                                setShowChatToolsMenu(false);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between text-left transition-colors ${
                                agentAudioMode === 'off'
                                  ? 'bg-slate-100 dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-100'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                                <span>Désactivé (texte seul)</span>
                              </span>
                              {agentAudioMode === 'off' && <Check className="w-3.5 h-3.5 text-slate-600" />}
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                handleSelectAudioMode('free_browser');
                                setShowChatToolsMenu(false);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between text-left transition-colors ${
                                agentAudioMode === 'free_browser'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 font-semibold text-emerald-800 dark:text-emerald-200'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Voix Gratuite (0 cr.)</span>
                              </span>
                              {agentAudioMode === 'free_browser' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                            </button>

                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                handleSelectAudioMode('ai_neural');
                                setShowChatToolsMenu(false);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between text-left transition-colors ${
                                agentAudioMode === 'ai_neural'
                                  ? 'bg-purple-50 dark:bg-purple-950/50 font-semibold text-purple-800 dark:text-purple-200'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                                <span>Voix Studio IA (~0.2 cr.)</span>
                              </span>
                              {agentAudioMode === 'ai_neural' && <Check className="w-3.5 h-3.5 text-purple-600" />}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Expanded Mode: On-Demand Floating Option Bar */}
                  {chatExpanded && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800 studio-enter">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDrawer((prev) =>
                              prev === 'directory' ? null : 'directory',
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                            expandedDrawer === 'directory'
                              ? 'border-sky-600 bg-sky-700 text-white shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-sky-500'
                          }`}
                        >
                          <Users className="w-3.5 h-3.5" />
                          Équipe & Réunions ({agents.length})
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRightTab('tasks');
                            setExpandedDrawer((prev) => (prev === 'tasks' ? null : 'tasks'));
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                            expandedDrawer === 'tasks'
                              ? 'border-sky-600 bg-sky-700 text-white shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-sky-500'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5" />
                          Suivi & Livrables ({allTasks.length})
                          {awaitingCount > 0 && (
                            <span className="ml-0.5 px-1.5 py-0.2 rounded-md bg-amber-500 text-white font-mono-tabular text-[10px]">
                              {awaitingCount}
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRightTab('goals');
                            setExpandedDrawer((prev) => (prev === 'goals' ? null : 'goals'));
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                            expandedDrawer === 'goals'
                              ? 'border-emerald-600 bg-emerald-700 text-white shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-500'
                          }`}
                        >
                          <Target className="w-3.5 h-3.5" />
                          Objectifs ({relevantGoals.length})
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRightTab('connections');
                            setExpandedDrawer((prev) =>
                              prev === 'connections' ? null : 'connections',
                            );
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                            expandedDrawer === 'connections'
                              ? 'border-indigo-600 bg-indigo-700 text-white shadow-xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-500'
                          }`}
                        >
                          <Globe className="w-3.5 h-3.5" />
                          Connexions & Omnicanal ({threadLinkedSites.length + threadLinkedDevices.length})
                        </button>

                        {activeThreadStudioDomains.map((domainId) => {
                          const meta = STUDIO_DOMAIN_META[domainId];
                          const IconComp = meta.icon;
                          return (
                            <button
                              key={domainId}
                              type="button"
                              onClick={() => openStudioForDomain(domainId)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${meta.btnClass}`}
                            >
                              <IconComp className={`w-3.5 h-3.5 ${meta.iconClass}`} />
                              {meta.label}
                            </button>
                          );
                        })}
                        {showStorefrontHeaderButton && (
                          <button
                            type="button"
                            onClick={() => {
                              setChatStorefrontFocusMsg(null);
                              setChatStorefrontOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Store className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            Vitrine Locale
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setChatExpanded(false);
                          setExpandedDrawer(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Minimize2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        Mode normal
                      </button>
                    </div>
                  )}

                  {/* Participant Chips, Schedule & Minutes for Group Meeting */}
                  {activeThread.type === 'meeting' && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="font-medium text-slate-500 dark:text-slate-400">Présents :</span>
                        {activeParticipants.map((p, idx) => (
                          <span key={p.id} className="inline-flex items-center gap-1">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {p.name}
                            </span>
                            <span className="text-slate-400">({p.roleTitle})</span>
                            {idx < activeParticipants.length - 1 && <span aria-hidden="true">·</span>}
                          </span>
                        ))}
                        {activeThread.scheduledAt && (
                          <span className="font-mono-tabular text-sky-700 dark:text-sky-400 ml-auto">
                            Prévue : {new Date(activeThread.scheduledAt).toLocaleString('fr-FR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                      {activeThread.agendaItems && activeThread.agendaItems.length > 0 && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Ordre du jour :</span>{' '}
                          {activeThread.agendaItems.join(' · ')}
                        </div>
                      )}
                      {activeThread.meetingMinutesFiles && activeThread.meetingMinutesFiles.length > 0 && (
                        <div className="pt-0.5">
                          <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            Compte rendu officiel de réunion (mémoire active mise à jour) :
                          </div>
                          {renderDeliverableFileChips(activeThread.meetingMinutesFiles)}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Voice Notice or Mic Error Toast Banner */}
                {voiceNotice && (
                  <div className="px-3.5 py-2 mx-4 mt-2 rounded-lg bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-xs text-purple-800 dark:text-purple-200 flex items-center justify-between gap-2 studio-enter">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                      {voiceNotice}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVoiceNotice(null)}
                      className="text-purple-400 hover:text-purple-600 font-bold"
                    >
                      ✕
                    </button>
                  </div>
                )}
                {micError && (
                  <div className="px-3.5 py-2 mx-4 mt-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-2 studio-enter">
                    <span className="flex items-center gap-1.5 font-medium">
                      <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      {micError}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMicError(null)}
                      className="text-red-400 hover:text-red-600 font-bold"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Active Workspace Absence & Delegation Mandate Pinned Banner */}
                {orgAbsenceMandate?.active && (
                  <div className="mx-4 mt-2 px-3.5 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/95 dark:bg-amber-950/50 flex flex-wrap items-center justify-between gap-2 text-xs shadow-xs studio-enter">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="flex h-2.5 w-2.5 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
                      </span>
                      <span className="font-bold text-amber-900 dark:text-amber-200">
                        ✈️ Mandat d’Absence actif ({orgAbsenceMandate.durationLabel})
                      </span>
                      <span className="text-amber-700 dark:text-amber-300">
                        · Fin : {new Date(orgAbsenceMandate.expiresAt).toLocaleString('fr-FR')}
                      </span>
                      <span className="hidden sm:inline text-amber-800 dark:text-amber-300 font-medium">
                        ·{' '}
                        {orgAbsenceMandate.delegationType === 'supervisor_agent'
                          ? `Validation déléguée à ${orgAbsenceMandate.supervisorAgentName || 'Superviseur'}`
                          : orgAbsenceMandate.delegationType === 'hybrid_risk'
                            ? 'Mode Hybride Équilibré'
                            : '⚡ Pleins pouvoirs Autopilot 5/5'}
                        {' · '}
                        {(orgAbsenceMandate.grantedAccessModules || []).filter((m) => m.enabled).length} accès ouverts
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate('delegation_absence')}
                          className="px-2.5 py-1 rounded-lg border border-amber-400 dark:border-amber-700 bg-white/80 dark:bg-slate-900/70 hover:bg-white text-amber-900 dark:text-amber-200 font-semibold text-[11px] transition-colors"
                        >
                          Centre Complet & Accès →
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAbsenceModalOpen(true)}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] transition-colors"
                      >
                        Gérer / Révoquer
                      </button>
                    </div>
                  </div>
                )}

                {/* Chat Messages Stream */}
                <div
                  className={`flex-1 overflow-y-auto space-y-4 ${
                    chatExpanded ? 'p-4 sm:px-8 sm:py-5' : 'p-4'
                  }`}
                >
                  {activeThread.messages.map((msg) => {
                    const isUser = msg.senderType === 'user';
                    const isSystem = msg.senderType === 'system';
                    const linkedTasks = (activeThread.tasks || []).filter((t) =>
                      msg.taskIds.includes(t.id),
                    );

                    if (isSystem) {
                      return (
                        <div
                          key={msg.id}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2"
                        >
                          <Scale className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <span>{msg.content}</span>
                            <span className="ml-2 font-mono-tabular text-[10px] text-slate-400">
                              {new Date(msg.createdAt).toLocaleTimeString('fr-FR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col gap-1.5 studio-enter ${
                          isUser ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {!isUser && msg.senderAvatarUrl && (
                            <img
                              src={msg.senderAvatarUrl}
                              alt={msg.senderName}
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full object-cover"
                            />
                          )}
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {msg.senderName}
                          </span>
                          {msg.senderRole && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{msg.senderRole}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {new Date(msg.createdAt).toLocaleTimeString('fr-FR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        <div
                          className={`rounded-xl px-4 py-3 text-sm leading-relaxed space-y-3 ${
                            chatExpanded ? 'max-w-[88%] xl:max-w-4xl' : 'max-w-[92%]'
                          } ${
                            isUser
                              ? 'bg-sky-700 text-white'
                              : 'border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {msg.content && (
                            <div className="whitespace-pre-line">{msg.content}</div>
                          )}

                          {/* Agent Audio Response Player Chip */}
                          {!isUser && msg.content && (
                            <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void playAgentMessage(msg.id, msg.content, msg.detectedLanguage)
                                  }
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all ${
                                    activeSpeechMsgId === msg.id
                                      ? 'border-emerald-500 bg-emerald-600 text-white shadow-xs'
                                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 text-slate-700 dark:text-slate-200'
                                  }`}
                                  title={activeSpeechMsgId === msg.id ? 'Arrêter la lecture' : "Écouter la réponse de l'agent"}
                                >
                                  {aiSynthesizingId === msg.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
                                  ) : activeSpeechMsgId === msg.id ? (
                                    <Square className="w-3 h-3 fill-current" />
                                  ) : (
                                    <Volume2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                                  )}
                                  {aiSynthesizingId === msg.id
                                    ? 'Génération voix IA...'
                                    : activeSpeechMsgId === msg.id
                                    ? 'Arrêter la voix'
                                    : 'Écouter la réponse'}
                                </button>

                                {activeSpeechMsgId === msg.id && (
                                  <div className="flex items-center gap-0.5 h-4 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60">
                                    <span className="w-0.5 h-2.5 bg-emerald-600 dark:bg-emerald-400 animate-pulse" />
                                    <span className="w-0.5 h-4 bg-emerald-600 dark:bg-emerald-400 animate-pulse delay-75" />
                                    <span className="w-0.5 h-1.5 bg-emerald-600 dark:bg-emerald-400 animate-pulse delay-150" />
                                    <span className="w-0.5 h-3 bg-emerald-600 dark:bg-emerald-400 animate-pulse delay-100" />
                                  </div>
                                )}

                                <span className="text-[10px] text-slate-400 font-medium">
                                  {agentAudioMode === 'ai_neural' ? 'Voix Studio IA' : 'Voix Gratuite'}
                                </span>

                                {shouldShowWhatsAdsBoostOnMessage(msg, activeThread, primaryAgent) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const imgFile = msg.deliverableFiles?.find((f) => f.previewKind === 'image');
                                      const imgAtt = msg.attachments?.find((a) => a.category === 'image');
                                      const msgImg = imgFile?.previewUrl || imgAtt?.fileUrl || imgAtt?.previewDataUrl || null;
                                      setWhatsAdsBoostPrefill({
                                        bodyText: msg.content,
                                        mediaUrl: msgImg,
                                        agentName: msg.senderName || primaryAgent?.name || null,
                                        agentRole: msg.senderRole || primaryAgent?.roleTitle || null,
                                      });
                                      setWhatsAdsBoostOpen(true);
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                                    title="Lancer cette annonce ou ce visuel en publicité sur WhatsAds"
                                  >
                                    <Megaphone className="w-3.5 h-3.5" />
                                    Booster sur WhatsAds
                                  </button>
                                )}

                                {shouldShowLocalStorefrontOnMessage(
                                  msg,
                                  activeThread,
                                  primaryAgent,
                                  allowStorefrontSuggestion,
                                ) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setChatStorefrontFocusMsg(msg);
                                      setChatStorefrontOpen(true);
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-800 dark:text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                                    title="Transformer cette recommandation ou ce livrable en offre sur votre Vitrine Locale"
                                  >
                                    <Store className="w-3.5 h-3.5" />
                                    Publier sur Vitrine Locale
                                  </button>
                                )}
                              </div>

                              <div className="flex items-center gap-1 text-[10px] text-slate-500">
                                <span className="text-slate-400">Vitesse :</span>
                                {([1, 1.25, 1.5] as const).map((rate) => (
                                  <button
                                    key={rate}
                                    type="button"
                                    onClick={() => {
                                      setSpeechPlaybackRate(rate);
                                      if (audioElementRef.current) audioElementRef.current.playbackRate = rate;
                                    }}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold transition-colors ${
                                      speechPlaybackRate === rate
                                        ? 'bg-sky-700 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {rate}x
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Agent Operational Command Quick-Reply & Sync Bar */}
                          {!isUser && msg.jarvisActionExecution && (
                            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 space-y-2 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  {msg.jarvisActionExecution.status === 'executed'
                                    ? 'Mandat appliqué & synchronisé (0 crédit)'
                                    : msg.jarvisActionExecution.status === 'needs_info'
                                      ? 'Précision requise pour exécuter (0 crédit)'
                                      : 'Commande annulée'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setAbsenceModalOpen(true)}
                                  className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                                >
                                  Réglages absence
                                </button>
                              </div>
                              {msg.jarvisActionExecution.status === 'needs_info' &&
                                Array.isArray(msg.jarvisActionExecution.quickReplies) &&
                                msg.jarvisActionExecution.quickReplies.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    {msg.jarvisActionExecution.quickReplies.map((qr) => (
                                      <button
                                        key={qr}
                                        type="button"
                                        disabled={sending}
                                        onClick={() => void handleSendMessage(undefined, qr)}
                                        className="px-2.5 py-1 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-900 dark:text-sky-100 font-medium transition-colors"
                                      >
                                        {qr}
                                      </button>
                                    ))}
                                  </div>
                                )}
                            </div>
                          )}

                          {/* Contextual Inline Site / Device Link Prompt (Triggered Only When Task Demands Linking) */}
                          {msg.linkPrompt && !isUser && (
                            <div className="p-3 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/40 space-y-2 text-xs">
                              <div className="font-semibold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                                <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                                Connexion externe requise pour cette tâche
                              </div>
                              <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                                {msg.linkPrompt.reason}
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {(msg.linkPrompt.kind === 'site' || msg.linkPrompt.kind === 'both') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSiteAutopilotAgentId(
                                        msg.senderAgentId ||
                                          activeThread.participantAgentIds?.[0] ||
                                          primaryAgent?.id ||
                                          null,
                                      );
                                      setSiteAutopilotOpen(true);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center gap-1.5"
                                  >
                                    <Globe className="w-3.5 h-3.5" />
                                    Lier mon site web
                                  </button>
                                )}
                                {(msg.linkPrompt.kind === 'device' || msg.linkPrompt.kind === 'both') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeviceAutopilotAgentId(
                                        msg.senderAgentId ||
                                          activeThread.participantAgentIds?.[0] ||
                                          primaryAgent?.id ||
                                          null,
                                      );
                                      setDeviceAutopilotOpen(true);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-semibold inline-flex items-center gap-1.5"
                                  >
                                    <Laptop className="w-3.5 h-3.5" />
                                    Lier PC / Téléphone
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Smart Model Delegation Card (SVG Free + HD Option / Studio Graphique / Code Consent) */}
                          {msg.smartDelegation && !isUser && (
                            <SmartDelegationCard
                              smartDelegation={msg.smartDelegation}
                              deliverableFiles={msg.deliverableFiles}
                              busy={delegationBusyMsgId === msg.id}
                              onGenerateHdImage={() => void handleGenerateHdImageForMessage(msg.id)}
                              onResolveCodeDelegation={(decision) =>
                                void handleResolveCodeDelegation(msg.id, decision)
                              }
                              onOpenUpgradeOrCredits={() => onNavigate?.('payments')}
                              onOpenFashionAtelier={(tab) => {
                                setFashionAtelierTab(tab || 'styliste_3d');
                                setFashionAtelierOpen(true);
                              }}
                            />
                          )}

                          {/* Generated Downloadable Deliverables on Chat Turn */}
                          {msg.deliverableFiles && msg.deliverableFiles.length > 0 && !isUser && (
                            <div className="space-y-1.5 pt-1">
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Livrables téléchargeables générés
                              </div>
                              {renderDeliverableFileChips(
                                msg.deliverableFiles,
                                msg.taskIds?.[0] || null,
                                linkedTasks[0]?.title || null,
                              )}
                            </div>
                          )}

                          {/* Multimodal Attachments Preview */}
                          {msg.attachments && msg.attachments.length > 0 && (
                            <div className="space-y-2 pt-1">
                              {msg.attachments.map((att: DeskChatAttachment) => {
                                const mediaSrc = att.previewDataUrl || att.fileUrl || '';
                                return (
                                  <div
                                    key={att.id}
                                    className={`rounded-lg p-2.5 text-xs ${
                                      isUser
                                        ? 'bg-sky-800/80 text-white'
                                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      {att.fileUrl ? (
                                        <a
                                          href={att.fileUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 font-medium truncate hover:underline"
                                        >
                                          {renderAttachmentIcon(att.category)}
                                          <span className="truncate">{att.filename}</span>
                                        </a>
                                      ) : (
                                        <span className="inline-flex items-center gap-1.5 font-medium truncate">
                                          {renderAttachmentIcon(att.category)}
                                          <span className="truncate">{att.filename}</span>
                                        </span>
                                      )}
                                      <span className="font-mono-tabular text-[11px] opacity-75 shrink-0">
                                        {formatBytes(att.sizeBytes)}
                                      </span>
                                    </div>
                                    {att.category === 'image' && mediaSrc && (
                                      <img
                                        src={mediaSrc}
                                        alt={att.filename}
                                        className="mt-2 max-h-48 rounded-md object-contain"
                                      />
                                    )}
                                    {att.category === 'audio' && mediaSrc && (
                                      <audio controls src={mediaSrc} className="mt-2 w-full h-8" />
                                    )}
                                    {att.category === 'video' && mediaSrc && (
                                      <video
                                        controls
                                        src={mediaSrc}
                                        className="mt-2 max-h-48 w-full rounded-md"
                                      />
                                    )}
                                    {att.extractedSummary && att.category !== 'image' && (
                                      <p className="mt-1.5 text-[11px] opacity-80 line-clamp-2">
                                        {att.extractedSummary}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Inline Action Cards Created During This Turn */}
                          {linkedTasks.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Actions & Comptes rendus générés ({linkedTasks.length})
                              </div>
                              {linkedTasks.map((t) => (
                                <div
                                  key={t.id}
                                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                                      <span className="font-mono-tabular text-sky-700 dark:text-sky-400 mr-1.5">
                                        #{String(t.order).padStart(2, '0')}
                                      </span>
                                      {t.title}
                                    </span>
                                    <span
                                      className={`font-medium shrink-0 ${
                                        t.verifiedByBoss
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : t.status === 'awaiting_approval'
                                            ? 'text-amber-700 dark:text-amber-400'
                                            : t.status === 'rejected'
                                              ? 'text-red-600 dark:text-red-400'
                                              : 'text-sky-700 dark:text-sky-400'
                                      }`}
                                    >
                                      {t.verifiedByBoss
                                        ? 'Vérifié'
                                        : t.status === 'awaiting_approval'
                                          ? 'Validation requise'
                                          : t.status === 'in_progress'
                                            ? 'En cours'
                                            : t.status === 'rejected'
                                              ? 'À reprendre'
                                              : 'Prêt à vérifier'}
                                    </span>
                                  </div>
                                  <p className="text-slate-600 dark:text-slate-400">
                                    <strong className="text-slate-700 dark:text-slate-300">Justification :</strong>{' '}
                                    {t.justification}
                                  </p>
                                  {t.approvalQuestion && t.status === 'awaiting_approval' && (
                                    <p className="text-amber-800 dark:text-amber-300 font-medium">
                                      Question au patron : {t.approvalQuestion}
                                    </p>
                                  )}
                                  {t.siteAction && (
                                    <div className="p-2 rounded-md border border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/30 space-y-1">
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                        <span className="font-semibold text-sky-900 dark:text-sky-200 inline-flex items-center gap-1">
                                          <Globe className="w-3 h-3" />
                                          Impact Site : {t.siteAction.connectionLabel} (
                                          {t.siteAction.publishMode === 'publish'
                                            ? 'Publication directe'
                                            : 'Brouillon'}
                                          )
                                        </span>
                                        <span
                                          className={`font-semibold ${
                                            t.siteAction.executionStatus === 'executed'
                                              ? 'text-emerald-700 dark:text-emerald-400'
                                              : t.siteAction.executionStatus === 'rolled_back'
                                                ? 'text-slate-500 dark:text-slate-400'
                                                : t.siteAction.executionStatus === 'failed'
                                                  ? 'text-red-600 dark:text-red-400'
                                                  : 'text-amber-700 dark:text-amber-400'
                                          }`}
                                        >
                                          {t.siteAction.executionStatus === 'executed'
                                            ? 'Appliqué en direct'
                                            : t.siteAction.executionStatus === 'rolled_back'
                                              ? 'Annulé (Rollback)'
                                              : t.siteAction.executionStatus === 'failed'
                                                ? 'Échec envoi'
                                                : 'Aperçu Avant / Après'}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-700 dark:text-slate-300">
                                        {t.siteAction.impactSummary}
                                      </p>
                                      {t.siteAction.remoteUrl && (
                                        <a
                                          href={t.siteAction.remoteUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:underline"
                                        >
                                          <ExternalLink className="w-3 h-3" /> Voir sur le site
                                        </a>
                                      )}
                                      {t.siteAction.error && (
                                        <p className="text-[11px] text-red-600 dark:text-red-400">
                                          {t.siteAction.error}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    {t.status === 'awaiting_approval' ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={taskBusyId === t.id}
                                          onClick={() => handleTaskDecision(t, 'approve')}
                                          className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-medium inline-flex items-center gap-1"
                                        >
                                          <Check className="w-3 h-3" />{' '}
                                          {t.siteAction ? 'Autoriser & Exécuter sur le site' : 'Autoriser'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={taskBusyId === t.id}
                                          onClick={() => handleTaskDecision(t, 'reject')}
                                          className="px-2.5 py-1 rounded-md border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 font-medium"
                                        >
                                          Refuser
                                        </button>
                                      </>
                                    ) : (
                                      !t.verifiedByBoss &&
                                      t.status !== 'rejected' && (
                                        <button
                                          type="button"
                                          disabled={taskBusyId === t.id}
                                          onClick={() => handleTaskDecision(t, 'verify')}
                                          className="px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white font-medium inline-flex items-center gap-1"
                                        >
                                          <ClipboardCheck className="w-3 h-3" /> Vérifier le livrable
                                        </button>
                                      )
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setExpandedTaskIds((prev) => ({ ...prev, [t.id]: true }));
                                        openBoardTarget('tasks');
                                      }}
                                      className="text-sky-700 dark:text-sky-400 hover:underline font-medium"
                                    >
                                      Inspecter le livrable
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftText(
                                          `Ajustement sur la tâche #${String(t.order).padStart(2, '0')} (${t.title}) : `,
                                        )
                                      }
                                      className="text-slate-600 dark:text-slate-400 hover:underline"
                                    >
                                      Ajuster
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Animated Active Execution Banner */}
                  {sending && (
                    <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 space-y-2 studio-enter">
                      <div className="flex items-center gap-2 text-xs font-semibold text-sky-900 dark:text-sky-200">
                        <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
                        <span>
                          {activeThread.type === 'meeting'
                            ? 'L’équipe en réunion analyse vos instructions et rédige les comptes rendus...'
                            : `${activeThread.title} exécute votre demande et prépare les livrables vérifiables...`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-sky-100 dark:bg-sky-900/60 overflow-hidden relative">
                        <div className="h-full w-1/3 bg-sky-600 dark:bg-sky-400 animate-shimmer-sweep rounded-full" />
                      </div>
                    </div>
                  )}

                  <div ref={chatEndRef} />
                </div>

                {/* Quick Role Prompts + Pending Files + Composer */}
                <form
                  onSubmit={handleSendMessage}
                  className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 space-y-2.5 shrink-0"
                >
                  {quickPrompts.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto thin-h-scrollbar pb-2 pt-0.5 max-w-full scroll-smooth">
                      {quickPrompts.map((qp) => (
                        <button
                          key={qp}
                          type="button"
                          onClick={() => setDraftText(qp)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 transition-colors shadow-2xs"
                        >
                          {qp}
                        </button>
                      ))}
                    </div>
                  )}

                  {pendingFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {pendingFiles.map((file, idx) => {
                        const preview = pendingPreviews[`${file.name}-${file.size}`];
                        return (
                          <div
                            key={`${file.name}-${idx}`}
                            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-[210px]"
                          >
                            {preview ? (
                              <img src={preview} alt={file.name} className="w-6 h-6 rounded object-cover shrink-0" />
                            ) : (
                              <Paperclip className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            )}
                            <span className="truncate">{file.name}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Retirer fichier"
                              className="text-slate-400 hover:text-red-600 shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Dynamic Composer: Recording Deck vs Audio Preview vs Textarea */}
                  {isRecording ? (
                    <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-inner studio-enter">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="relative flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600"></span>
                          </span>
                          <span className="font-mono font-bold text-xs text-red-600 dark:text-red-400">
                            REC {formatRecordingTime(recordingSeconds)}
                          </span>
                        </div>

                        {/* Real-time Audio Waveform Equalizer */}
                        <div className="flex items-center gap-1 h-6 px-2 py-0.5 rounded-lg bg-white/70 dark:bg-slate-900/70 border border-red-100 dark:border-red-900/40">
                          {recordingLevels.map((lvl, idx) => (
                            <span
                              key={idx}
                              className="w-1 rounded-full bg-gradient-to-t from-red-600 to-amber-500 transition-all duration-100"
                              style={{
                                height: isRecordingPaused ? '4px' : `${Math.max(4, Math.min(22, Math.round(lvl * 0.22)))}px`,
                              }}
                            />
                          ))}
                        </div>

                        <span className="text-[11px] text-slate-600 dark:text-slate-300 hidden md:inline">
                          {isRecordingPaused ? 'Enregistrement en pause' : 'Parlez dans votre micro (instructions vocales)...'}
                        </span>
                      </div>

                      {/* Live Recording Action Controls */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={pauseVoiceRecording}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shadow-2xs transition-colors"
                          title={isRecordingPaused ? 'Reprendre l’enregistrement' : 'Mettre en pause'}
                        >
                          {isRecordingPaused ? (
                            <>
                              <Play className="w-3.5 h-3.5 text-emerald-600 fill-current" />
                              <span>Reprendre</span>
                            </>
                          ) : (
                            <>
                              <Pause className="w-3.5 h-3.5 text-amber-600 fill-current" />
                              <span>Pause</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={stopVoiceRecording}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 shadow-2xs transition-colors"
                          title="Terminer et écouter l’enregistrement"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Terminer</span>
                        </button>

                        <button
                          type="button"
                          onClick={cancelVoiceRecording}
                          className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 hover:bg-red-50 text-red-600 dark:text-red-400 text-xs inline-flex items-center transition-colors"
                          title="Annuler et supprimer l’enregistrement"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : recordedAudioUrl ? (
                    <div className="p-3 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 studio-enter">
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                          <Headphones className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-semibold text-sky-950 dark:text-sky-200 truncate flex items-center gap-1.5">
                            <span>Note vocale prête à l’envoi</span>
                            <span className="font-mono text-slate-500 text-[10px]">({formatRecordingTime(recordingSeconds)})</span>
                          </div>
                          <audio controls src={recordedAudioUrl} className="mt-1 w-full h-7" />
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={cancelVoiceRecording}
                          className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 hover:bg-red-50 text-red-600 dark:text-red-400 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                          title="Supprimer la note vocale"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Supprimer</span>
                        </button>

                        <button
                          type="button"
                          onClick={attachRecordedVoiceNote}
                          className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1 shadow-2xs transition-colors"
                          title="Joindre la note vocale aux pièces jointes"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Joindre au message</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {(promptShield.isPlatformQuestion || promptShield.missingElements.length > 0) && (
                        <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 text-xs flex flex-wrap items-center justify-between gap-2">
                          {promptShield.isPlatformQuestion ? (
                            <>
                              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 min-w-0 flex-1">
                                <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                                <span className="truncate">{promptShield.platformQuestionReason}</span>
                              </div>
                              {onOpenJarvisWithPrompt && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const q = draftText.trim();
                                    setDraftText('');
                                    onOpenJarvisWithPrompt(q);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold shrink-0 transition-colors"
                                >
                                  Demander à Geniis (0 cr.)
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                                <span className="font-semibold tabular-nums text-sky-700 dark:text-sky-400">
                                  Précision {promptShield.scorePercent}%
                                </span>
                                <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
                                  · {promptShield.estimatedSavingsTip}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {promptShield.missingElements.map((item) => (
                                  <button
                                    key={item.key}
                                    type="button"
                                    onClick={() =>
                                      setDraftText((prev) => `${prev.trim()}${item.insertSnippet}`)
                                    }
                                    className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
                                  >
                                    + {item.label}
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <textarea
                          rows={2}
                          value={draftText}
                          onChange={(e) => setDraftText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              void handleSendMessage();
                            }
                          }}
                          placeholder={
                            activeThread.interactionMode === 'tutor_pedagogical'
                              ? 'Posez votre question, instruction vocale ou glissez votre cahier/PDF...'
                              : 'Donnez une directive précise, un ordre (« passe en mode absence jusqu’à vendredi et ouvre WhatsAds ») ou glissez vos fichiers...'
                          }
                          className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 resize-none focus:outline-2 focus:outline-sky-600"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1 flex-wrap sm:flex-nowrap">
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/*,application/pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx,.ppt,.pptx,audio/*,video/*"
                        onChange={(e) => {
                          if (e.target.files) addFilesToQueue(e.target.files);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        aria-label="Joindre des fichiers"
                        title={
                          pendingFiles.length > 0
                            ? `${pendingFiles.length} pièce(s) jointe(s) — Cliquer pour ajouter`
                            : 'Joindre des fichiers (PDF, image, document, audio...)'
                        }
                        className="relative w-9 h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0 transition-colors shadow-2xs"
                      >
                        <Paperclip className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        {pendingFiles.length > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-sky-600 text-white text-[10px] font-bold flex items-center justify-center">
                            {pendingFiles.length}
                          </span>
                        )}
                      </button>

                      {/* Microphone Voice Recording Button (Icon Only) */}
                      <button
                        type="button"
                        onClick={() => {
                          if (isRecording) {
                            stopVoiceRecording();
                          } else {
                            void startVoiceRecording();
                          }
                        }}
                        aria-label={
                          isRecording
                            ? `Arrêter l'enregistrement (${formatRecordingTime(recordingSeconds)})`
                            : 'Enregistrer une instruction vocale'
                        }
                        title={
                          isRecording
                            ? `Enregistrement en cours (${formatRecordingTime(recordingSeconds)}) — Cliquer pour arrêter`
                            : 'Enregistrer une note vocale (micro)'
                        }
                        className={`relative w-9 h-9 rounded-lg border inline-flex items-center justify-center shrink-0 transition-colors shadow-2xs ${
                          isRecording
                            ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 animate-pulse'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <Mic className={`w-4 h-4 ${isRecording ? 'text-red-600 animate-bounce' : 'text-red-500'}`} />
                        {isRecording && (
                          <span className="absolute -top-1.5 -right-1.5 px-1 rounded-full bg-red-600 text-white text-[9px] font-mono font-bold">
                            {formatRecordingTime(recordingSeconds)}
                          </span>
                        )}
                      </button>

                      <select
                        aria-label="Horizon de l’instruction"
                        value={horizonHint}
                        onChange={(e) => setHorizonHint(e.target.value as WorkHorizon | '')}
                        className="min-w-0 max-w-[132px] truncate px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200 shrink"
                      >
                        <option value="">Horizon : Libre</option>
                        <option value="day">Objectif du Jour</option>
                        <option value="week">Objectif Semaine</option>
                        <option value="month">Objectif Mois</option>
                        <option value="year">Objectif Année</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          if (draftText.trim() && !omniMessage.trim()) {
                            setOmniMessage(draftText.trim());
                          }
                          openBoardTarget('connections');
                        }}
                        aria-label="Messagerie Omnicanale (WhatsApp, E-mail, Réseaux)"
                        title="Répondre sur WhatsApp, E-mail, Réseaux ou Connecteurs et piloter un site/PC"
                        className="px-2.5 h-9 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-xs font-medium text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="hidden sm:inline">Omnicanal</span>
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={
                        sending ||
                        (!draftText.trim() && pendingFiles.length === 0 && !recordedAudioFile)
                      }
                      aria-label={sending ? 'Exécution en cours...' : 'Envoyer'}
                      title={sending ? 'Exécution en cours...' : 'Envoyer (Entrée)'}
                      className="w-9 h-9 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center justify-center shrink-0 transition-all duration-200 active:scale-95"
                    >
                      {sending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>

          {/* ================= RIGHT PANE / OPTION DRAWER: ANIMATED TASK CARDS, GOALS & CONNECTIONS ================= */}
          <aside
            className={
              chatExpanded
                ? expandedDrawer === 'tasks' ||
                  expandedDrawer === 'goals' ||
                  expandedDrawer === 'connections'
                  ? 'absolute top-0 bottom-0 right-0 z-40 w-full sm:w-[440px] max-w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col animate-drawer-right'
                  : 'hidden'
                : `xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col xl:h-[760px] ${
                    mobilePane === 'board' ? 'flex' : 'hidden xl:flex'
                  }`
            }
          >
            {chatExpanded && (
              <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-sky-50/70 dark:bg-sky-950/30 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {rightTab === 'tasks'
                      ? 'Suivi & Livrables'
                      : rightTab === 'goals'
                        ? 'Objectifs J/S/M/A'
                        : 'Connexions & Omnicanal'}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    Se referme automatiquement après votre action
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedDrawer(null)}
                  aria-label="Fermer le panneau options"
                  className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Segmented Tab Bar (3 tabs: Suivi & Livrables | Objectifs J/S/M/A | Connexions) */}
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 bg-slate-50/70 dark:bg-slate-950/60 shrink-0 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setRightTab('tasks');
                  if (chatExpanded) setExpandedDrawer('tasks');
                }}
                className={`flex-1 py-2 px-2.5 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                  rightTab === 'tasks'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                Suivi ({allTasks.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setRightTab('goals');
                  if (chatExpanded) setExpandedDrawer('goals');
                }}
                className={`flex-1 py-2 px-2.5 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                  rightTab === 'goals'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                Objectifs ({relevantGoals.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setRightTab('connections');
                  if (chatExpanded) setExpandedDrawer('connections');
                }}
                className={`flex-1 py-2 px-2.5 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                  rightTab === 'connections'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                Connexions ({threadLinkedSites.length + threadLinkedDevices.length})
              </button>
            </div>

            {rightTab === 'tasks' ? (
              <div className="flex-1 flex flex-col min-h-0">
                {/* Summary Strip + Filters */}
                <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-tabular text-slate-600 dark:text-slate-400">
                      {completedCount}/{allTasks.length} terminées · {verifiedCount} vérifiées
                    </span>
                    {awaitingCount > 0 && (
                      <span className="font-mono-tabular font-semibold text-amber-700 dark:text-amber-400">
                        {awaitingCount} validation(s)
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-500"
                      style={{
                        width: `${allTasks.length > 0 ? Math.round((completedCount / allTasks.length) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'all', label: 'Toutes' },
                        { id: 'pending', label: 'En cours / À valider' },
                        { id: 'completed', label: 'Terminées' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTaskFilter(f.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                          taskFilter === f.id
                            ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 font-semibold'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Ordered Animated Task Cards */}
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                  {activeThreadTasks.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                      <Sparkles className="w-6 h-6 text-sky-600 dark:text-sky-400 mx-auto" />
                      <p>
                        Chaque directive envoyée dans le chat génère ici un plan d’actions numéroté (01, 02, 03...) avec la justification et le livrable vérifiable.
                      </p>
                    </div>
                  ) : (
                    activeThreadTasks.map((task) => {
                      const isExpanded = Boolean(expandedTaskIds[task.id]);
                      const isWorking = task.status === 'in_progress';
                      return (
                        <div
                          key={task.id}
                          className={`p-3.5 rounded-xl border bg-white dark:bg-slate-950 space-y-2.5 transition-all studio-enter ${
                            task.status === 'awaiting_approval'
                              ? 'border-amber-300 dark:border-amber-800'
                              : task.verifiedByBoss
                                ? 'border-emerald-200 dark:border-emerald-900'
                                : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono-tabular font-bold text-sky-700 dark:text-sky-400">
                                  #{String(task.order).padStart(2, '0')}
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {task.title}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {task.agentName}
                                {task.horizon ? ` · Objectif ${HORIZON_LABELS[task.horizon]}` : ''}
                                {typeof task.loggedMinutes === 'number' && task.loggedMinutes > 0
                                  ? ` · ${task.loggedMinutes} min`
                                  : ''}
                                {typeof task.delayMinutes === 'number' && task.delayMinutes > 0
                                  ? ` · Retard ${task.delayMinutes} min`
                                  : ''}
                              </div>
                            </div>

                            <span
                              className={`text-[11px] font-semibold shrink-0 inline-flex items-center gap-1 ${
                                task.verifiedByBoss
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : task.status === 'awaiting_approval'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : task.status === 'paused_for_meeting'
                                      ? 'text-indigo-700 dark:text-indigo-400'
                                      : task.status === 'blocked'
                                        ? 'text-slate-600 dark:text-slate-300'
                                        : task.status === 'in_progress'
                                          ? 'text-sky-700 dark:text-sky-400'
                                          : task.status === 'rejected'
                                            ? 'text-red-600 dark:text-red-400'
                                            : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isWorking && <Loader2 className="w-3 h-3 animate-spin" />}
                              {task.status === 'paused_for_meeting' && <PauseCircle className="w-3.5 h-3.5" />}
                              {task.verifiedByBoss && <CheckCircle2 className="w-3.5 h-3.5" />}
                              {task.verifiedByBoss
                                ? 'Vérifiée'
                                : task.status === 'awaiting_approval'
                                  ? 'À autoriser'
                                  : task.status === 'paused_for_meeting'
                                    ? 'Pause réunion'
                                    : task.status === 'blocked'
                                      ? task.blockerCategory === 'credit_exhausted'
                                        ? 'Crédits épuisés'
                                        : 'En attente'
                                      : task.status === 'in_progress'
                                        ? 'En cours'
                                        : task.status === 'rejected'
                                          ? 'Refusée'
                                          : 'Terminée'}
                            </span>
                          </div>

                          {isWorking && (
                            <div className="h-1 w-full rounded-full bg-sky-100 dark:bg-sky-900/50 overflow-hidden relative">
                              <div className="h-full w-1/3 bg-sky-600 animate-shimmer-sweep rounded-full" />
                            </div>
                          )}

                          {/* Credit Exhausted Non-Penalized Notice or Progress Report */}
                          {(task.blockerCategory === 'credit_exhausted' || task.penalizeAgent === false) && (
                            <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-300 flex items-start gap-2">
                              <ShieldAlert className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                              <div>
                                <div className="font-semibold">
                                  Crédit utilisateur épuisé · Agent non pénalisé
                                </div>
                                <div className="text-slate-500 dark:text-slate-400">
                                  {task.progressReport?.blockerReason ||
                                    'Blocage indépendant de la volonté de l’agent. Reprise automatique dès recharge des crédits.'}
                                </div>
                              </div>
                            </div>
                          )}

                          {task.progressReport && task.progressReport.blockerCategory !== 'credit_exhausted' && (
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="font-semibold">Avancement ({task.progressReport.ongoingPercent}%) :</span>{' '}
                              {task.progressReport.accomplished}
                            </div>
                          )}

                          {task.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              {task.description}
                            </p>
                          )}

                          {/* Mandatory Justification */}
                          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-xs space-y-1">
                            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Justification de l’employé
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                              {task.justification}
                            </p>
                          </div>

                          {/* Approval Question if needed */}
                          {task.approvalQuestion && (
                            <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                              <strong>Question / Autorisation :</strong> {task.approvalQuestion}
                            </div>
                          )}

                          {/* Connected Site Impact Preview & 1-Click Rollback */}
                          {task.siteAction && (
                            <div className="p-2.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 text-xs space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-sky-900 dark:text-sky-200 inline-flex items-center gap-1.5">
                                  <Globe className="w-3.5 h-3.5" />
                                  Site : {task.siteAction.connectionLabel} (
                                  {task.siteAction.publishMode === 'publish'
                                    ? 'Publication directe'
                                    : 'Brouillon'}
                                  )
                                </span>
                                <span
                                  className={`text-[11px] font-semibold ${
                                    task.siteAction.executionStatus === 'executed'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : task.siteAction.executionStatus === 'rolled_back'
                                        ? 'text-slate-500 dark:text-slate-400'
                                        : task.siteAction.executionStatus === 'failed'
                                          ? 'text-red-600 dark:text-red-400'
                                          : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {task.siteAction.executionStatus === 'executed'
                                    ? 'Appliqué sur le site'
                                    : task.siteAction.executionStatus === 'rolled_back'
                                      ? 'Annulé (Rollback)'
                                      : task.siteAction.executionStatus === 'failed'
                                        ? 'Échec envoi'
                                        : 'En attente de feu vert'}
                                </span>
                              </div>
                              <div className="text-[11px] font-medium text-slate-800 dark:text-slate-200">
                                Titre cible : {task.siteAction.title}
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                {task.siteAction.impactSummary}
                              </p>
                              {task.siteAction.error && (
                                <p className="text-[11px] text-red-600 dark:text-red-400">
                                  {task.siteAction.error}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                {task.siteAction.remoteUrl && (
                                  <a
                                    href={task.siteAction.remoteUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                                  >
                                    <ExternalLink className="w-3 h-3" /> Ouvrir sur le site
                                  </a>
                                )}
                                {task.siteAction.executionStatus === 'executed' && (
                                  <button
                                    type="button"
                                    disabled={taskBusyId === task.id}
                                    onClick={() => void handleRollbackSiteAction(task)}
                                    className="px-2.5 py-1 rounded-md border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <RotateCcw className="w-3 h-3" /> Défaire sur le site (Rollback)
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Downloadable Generated Deliverable Files (Voir + Télécharger) */}
                          {task.deliverableFiles && task.deliverableFiles.length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                Fichiers livrables prêts à visualiser / télécharger
                              </div>
                              {renderDeliverableFileChips(task.deliverableFiles, task.id, task.title)}
                            </div>
                          )}

                          {/* Verifiable Deliverable Text */}
                          {task.deliverable && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedTaskIds((prev) => ({
                                      ...prev,
                                      [task.id]: !isExpanded,
                                    }))
                                  }
                                  className="font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                                >
                                  {isExpanded
                                    ? 'Masquer le compte rendu détaillé'
                                    : 'Lire & vérifier le livrable complet'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void confirmAndRunAction(
                                      {
                                        title: `Copier le livrable #${task.order}`,
                                        description: 'Confirmez la copie de ce livrable dans votre presse-papiers.',
                                        successMessage: `Livrable #${task.order} copié.`,
                                      },
                                      async () => {
                                        await navigator.clipboard.writeText(task.deliverable);
                                        setNotice(`Livrable #${task.order} copié.`);
                                        closeDrawerIfExpanded();
                                      },
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                >
                                  <Copy className="w-3 h-3" /> Copier
                                </button>
                              </div>
                              <div
                                className={`p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line ${
                                  isExpanded ? '' : 'line-clamp-3'
                                }`}
                              >
                                {task.deliverable}
                              </div>
                            </div>
                          )}

                          {/* Boss Feedback History */}
                          {task.bossFeedback && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                              Note du patron : « {task.bossFeedback} »
                            </div>
                          )}

                          {/* Boss Verification / Decision Controls */}
                          {!task.verifiedByBoss && task.status !== 'rejected' && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                              <input
                                type="text"
                                value={feedbackDrafts[task.id] || ''}
                                onChange={(e) =>
                                  setFeedbackDrafts((prev) => ({
                                    ...prev,
                                    [task.id]: e.target.value,
                                  }))
                                }
                                placeholder="Commentaire / consigne de vérification (optionnel)..."
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                {task.status === 'awaiting_approval' ? (
                                  <button
                                    type="button"
                                    disabled={taskBusyId === task.id}
                                    onClick={() => handleTaskDecision(task, 'approve')}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <Check className="w-3.5 h-3.5" />{' '}
                                    {task.siteAction ? 'Autoriser & Exécuter sur le site' : 'Autoriser'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={taskBusyId === task.id}
                                    onClick={() => handleTaskDecision(task, 'verify')}
                                    className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <ClipboardCheck className="w-3.5 h-3.5" /> Vérifier & valider
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={taskBusyId === task.id}
                                  onClick={() => handleTaskDecision(task, 'reject')}
                                  className="px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <XCircle className="w-3.5 h-3.5" /> Refuser
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : rightTab === 'goals' ? (
              /* ================= GOALS TAB (DAY / WEEK / MONTH / YEAR) ================= */
              <div className="flex-1 flex flex-col min-h-0">
                <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
                  {primaryAgent && (
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5 font-mono-tabular truncate">
                        <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        {formatScheduleText(schedules.find((s) => s.agentId === primaryAgent.id))}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowGoalForm((v) => !v)}
                        className="px-2.5 py-1 rounded-md bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" /> Objectif
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {(['all', 'day', 'week', 'month', 'year'] as const).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setGoalHorizonFilter(h)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                          goalHorizonFilter === h
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {h === 'all' ? 'Tous' : HORIZON_LABELS[h]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                  {showGoalForm && (
                    <form
                      onSubmit={handleSaveGoal}
                      className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/20 space-y-2.5 text-xs"
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Définir un objectif clair
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={newGoalAgentId}
                          onChange={(e) => setNewGoalAgentId(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          {agents.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={newGoalHorizon}
                          onChange={(e) => setNewGoalHorizon(e.target.value as WorkHorizon)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <option value="day">Jour</option>
                          <option value="week">Semaine</option>
                          <option value="month">Mois</option>
                          <option value="year">Année</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        required
                        value={newGoalTitle}
                        onChange={(e) => setNewGoalTitle(e.target.value)}
                        placeholder="Ex. : Clôturer 15 devis clients avant vendredi"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <input
                        type="text"
                        value={newGoalMetric}
                        onChange={(e) => setNewGoalMetric(e.target.value)}
                        placeholder="Critère de réussite (ex. : 15 devis vérifiés)"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <textarea
                        rows={2}
                        value={newGoalDesc}
                        onChange={(e) => setNewGoalDesc(e.target.value)}
                        placeholder="Détails et attentes pendant les heures de travail..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowGoalForm(false)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        >
                          Annuler
                        </button>
                        <button
                          type="submit"
                          disabled={goalBusy || !newGoalTitle.trim()}
                          className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
                        >
                          {goalBusy ? 'Ajout...' : 'Enregistrer'}
                        </button>
                      </div>
                    </form>
                  )}

                  {relevantGoals.map((goal) => {
                    const goalAgent = agents.find((a) => a.id === goal.agentId);
                    return (
                      <div
                        key={goal.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                              <Calendar className="w-3 h-3 shrink-0" />
                              <span>{HORIZON_LABELS[goal.horizon]}</span>
                              {goalAgent && activeThread?.type === 'meeting' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-500">{goalAgent.name}</span>
                                </>
                              )}
                            </div>
                            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                              {goal.title}
                            </h4>
                          </div>
                          <span className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-slate-100 shrink-0">
                            {goal.progressPercent}%
                          </span>
                        </div>

                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ${
                              goal.progressPercent >= 100 ? 'bg-emerald-600' : 'bg-sky-600'
                            }`}
                            style={{ width: `${goal.progressPercent}%` }}
                          />
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          {goal.description}
                        </p>

                        {goal.targetMetric && (
                          <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                            Cible : {goal.targetMetric}
                          </div>
                        )}

                        {goal.lastAgentNote && (
                          <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-300">
                            Point employé : {goal.lastAgentNote}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateGoalProgress(
                                  goal,
                                  Math.min(100, goal.progressPercent + 20),
                                )
                              }
                              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono-tabular"
                            >
                              +20%
                            </button>
                            {goal.progressPercent < 100 && (
                              <button
                                type="button"
                                onClick={() => handleUpdateGoalProgress(goal, 100)}
                                className="px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                              >
                                Atteint
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteGoal(goal)}
                            aria-label="Supprimer objectif"
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* ================= CONNEXIONS & INTEGRATIONS TAB ================= */
              <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Connecter une ressource à cet employé
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Liez un site web, un PC ou un smartphone uniquement lorsque la mission l’exige. Vous pouvez révoquer chaque accès en un clic.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        closeDrawerIfExpanded();
                        setSiteAutopilotAgentId(
                          activeThread?.participantAgentIds?.[0] || primaryAgent?.id || null,
                        );
                        setSiteAutopilotOpen(true);
                      }}
                      className="px-2.5 py-2 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-sky-100"
                    >
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                      Lier un site
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        closeDrawerIfExpanded();
                        setDeviceAutopilotAgentId(
                          activeThread?.participantAgentIds?.[0] || primaryAgent?.id || null,
                        );
                        setDeviceAutopilotOpen(true);
                      }}
                      className="px-2.5 py-2 rounded-lg border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-indigo-100"
                    >
                      <Laptop className="w-3.5 h-3.5 shrink-0" />
                      Lier PC / Tél
                    </button>
                  </div>

                  {activeThread?.interactionMode === 'tutor_pedagogical' && onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDrawerIfExpanded();
                        onNavigate('tutor');
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <GraduationCap className="w-4 h-4" /> Ouvrir Quiz & Leçons adaptatives
                    </button>
                  )}
                  {activeThread?.interactionMode === 'teacher_assistant' && onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        closeDrawerIfExpanded();
                        onNavigate('teacher');
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <BookOpen className="w-4 h-4" /> Ouvrir l’Espace Classe
                    </button>
                  )}
                </div>

                {/* Omnichannel Messaging, Emails, Socials & Auto-Actions */}
                <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900/80 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        Messagerie &amp; Actions Omnicanales
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Répondez aux messages WhatsApp, e-mails, réseaux et connecteurs tout en mettant à jour vos sites ou PC reliés.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadOmnichannelInbox()}
                      title="Actualiser la boîte omnicanale"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Clean readiness strip */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 border-y border-slate-100 dark:border-slate-800 py-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          omniWhatsappReady ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span>WhatsApp {omniWhatsappReady ? 'connecté' : 'sandbox prêt'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          omniEmailReady ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span>E-mail {omniEmailReady ? 'SMTP actif' : 'sandbox prêt'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono-tabular">
                      <Globe className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span>{cmsConnections.length} site(s) disponible(s)</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono-tabular">
                      <Laptop className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>{linkedDevices.length} appareil(s) relié(s)</span>
                    </div>
                  </div>

                  {/* Mode Switcher */}
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950">
                    <button
                      type="button"
                      onClick={() => setOmniMode('dispatch')}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors ${
                        omniMode === 'dispatch'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Envoyer / Agir
                    </button>
                    <button
                      type="button"
                      onClick={() => setOmniMode('simulate_inbound')}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors ${
                        omniMode === 'simulate_inbound'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      Simuler message reçu
                    </button>
                  </div>

                  <form onSubmit={handleOmnichannelSubmit} className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        aria-label="Canal omnicanal"
                        value={omniChannel}
                        onChange={(e) => setOmniChannel(e.target.value as OmnichannelChannel)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100"
                      >
                        <option value="whatsapp">WhatsApp</option>
                        <option value="email">E-mail</option>
                        <option value="slack">Slack</option>
                        <option value="telegram">Telegram</option>
                        <option value="instagram">Instagram DM</option>
                        <option value="facebook">Facebook Messenger</option>
                        <option value="linkedin">LinkedIn</option>
                        <option value="x_twitter">X / Twitter</option>
                        <option value="wordpress">WordPress</option>
                        <option value="shopify">Shopify</option>
                        <option value="prestashop">PrestaShop</option>
                        <option value="custom_connector">Connecteur Webhook</option>
                      </select>

                      <input
                        type="text"
                        value={omniTarget}
                        onChange={(e) => setOmniTarget(e.target.value)}
                        placeholder={
                          omniChannel === 'whatsapp'
                            ? '+229... ou +33...'
                            : omniChannel === 'email'
                              ? 'client@entreprise.com'
                              : '@compte ou https://webhook...'
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>

                    {omniChannel === 'email' && (
                      <input
                        type="text"
                        value={omniSubject}
                        onChange={(e) => setOmniSubject(e.target.value)}
                        placeholder="Objet de l’e-mail"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100"
                      />
                    )}

                    <textarea
                      rows={3}
                      value={omniMessage}
                      onChange={(e) => setOmniMessage(e.target.value)}
                      placeholder={
                        omniMode === 'dispatch'
                          ? 'Consigne ou réponse à envoyer (ex. Confirmer la commande et mettre à jour le stock sur le site)...'
                          : 'Message client simulé reçu sur ce canal (ex. Bonjour, quel est le délai pour 50 licences ?)...'
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 resize-none"
                    />

                    {/* Optional simultaneous Site & PC Auto-Actions */}
                    {(cmsConnections.length > 0 || linkedDevices.length > 0) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {cmsConnections.length > 0 && (
                          <select
                            aria-label="Site web à mettre à jour"
                            value={omniTargetSiteId}
                            onChange={(e) => setOmniTargetSiteId(e.target.value)}
                            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-700 dark:text-slate-200"
                          >
                            <option value="">Site web : Aucune action</option>
                            {cmsConnections.map((c) => (
                              <option key={c.id} value={c.id}>
                                Mettre à jour · {c.label}
                              </option>
                            ))}
                          </select>
                        )}
                        {linkedDevices.length > 0 && (
                          <select
                            aria-label="PC ou appareil à piloter"
                            value={omniTargetDeviceId}
                            onChange={(e) => setOmniTargetDeviceId(e.target.value)}
                            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-700 dark:text-slate-200"
                          >
                            <option value="">PC / Tél : Aucune action</option>
                            {linkedDevices.map((d) => (
                              <option key={d.id} value={d.id}>
                                Piloter · {d.deviceName}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      {omniMode === 'dispatch' ? (
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={omniAutoPolish}
                            onChange={(e) => setOmniAutoPolish(e.target.checked)}
                            className="rounded border-slate-300 text-emerald-600"
                          />
                          Polir avec Grand RAG
                        </label>
                      ) : (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Réponse auto + cache sémantique
                        </span>
                      )}

                      <button
                        type="submit"
                        disabled={omniBusy || !omniTarget.trim() || !omniMessage.trim()}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0"
                      >
                        {omniBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        {omniMode === 'dispatch' ? 'Diffuser & Exécuter' : 'Tester réception'}
                      </button>
                    </div>
                  </form>

                  {omniLastResult && (
                    <div className="p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-1 text-[11px]">
                      <div className="flex items-center justify-between gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
                        <span>{omniLastResult.deliveryNote}</span>
                        {omniLastResult.cacheHit && (
                          <span className="font-mono-tabular text-[10px] text-sky-700 dark:text-sky-300">
                            Cache RAG actif
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {omniLastResult.replyText}
                      </p>
                      {omniLastResult.siteActionOutcome && (
                        <div className="text-sky-800 dark:text-sky-300 font-medium">
                          Site : {omniLastResult.siteActionOutcome}
                        </div>
                      )}
                      {omniLastResult.deviceActionOutcome && (
                        <div className="text-indigo-800 dark:text-indigo-300 font-medium">
                          Appareil : {omniLastResult.deviceActionOutcome}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Recent Omnichannel History */}
                  <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      <span>Historique récent ({omniInbox.length})</span>
                    </div>
                    {omniInbox.length === 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Aucun échange omnicanal enregistré pour cette organisation.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                        {omniInbox.slice(0, 8).map((rec) => (
                          <div
                            key={rec.id}
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                <span className="uppercase font-mono-tabular text-emerald-700 dark:text-emerald-400 mr-1.5">
                                  {rec.channel}
                                </span>
                                {rec.direction === 'inbound' ? '←' : '→'} {rec.senderOrTarget}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleReplyFromInboxItem(rec)}
                                className="text-[10px] font-semibold text-sky-700 dark:text-sky-400 hover:underline shrink-0"
                              >
                                Répondre
                              </button>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                              {rec.content}
                            </p>
                            {rec.replySentText && rec.direction === 'inbound' && (
                              <p className="text-[10px] text-emerald-700 dark:text-emerald-300 line-clamp-2 border-l-2 border-emerald-400 pl-1.5">
                                Réponse agent : {rec.replySentText}
                              </p>
                            )}
                            {rec.actionTriggeredSummary && (
                              <div className="text-[10px] text-indigo-700 dark:text-indigo-300">
                                Action : {rec.actionTriggeredSummary}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Linked Sites */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Sites web connectés ({threadLinkedSites.length})
                  </div>
                  {threadLinkedSites.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Aucun site relié à ce poste pour le moment.
                    </p>
                  ) : (
                    threadLinkedSites.map((conn) => {
                      const modeLabel =
                        conn.autonomyLevel === 'autopilot'
                          ? 'Autopilot'
                          : conn.autonomyLevel === 'semi_autonomous'
                            ? 'Semi-Autonome'
                            : 'Assistant';
                      return (
                        <div
                          key={conn.id}
                          className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 truncate">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                {conn.label}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {conn.detectedStack?.cmsLabel || conn.provider} · {modeLabel}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDisconnectSite(conn)}
                              className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                            >
                              <Unlink className="w-3 h-3" /> Couper
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Linked Devices */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    PC & Téléphones reliés ({threadLinkedDevices.length})
                  </div>
                  {threadLinkedDevices.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Aucun appareil relié à ce poste pour le moment.
                    </p>
                  ) : (
                    threadLinkedDevices.map((dev) => {
                      const absenceActive = Boolean(dev.delegationMandate?.active);
                      const approvedAppsCount =
                        dev.detectedSoftware.filter((s) => s.selectedForAgent).length ||
                        dev.detectedSoftware.length;
                      return (
                        <div
                          key={dev.id}
                          className={`p-3 rounded-xl border space-y-2 ${
                            absenceActive
                              ? 'border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-950/20'
                              : 'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/20'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 truncate">
                                <Laptop className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                {dev.deviceName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {approvedAppsCount} logiciel(s) ·{' '}
                                {absenceActive
                                  ? `Mode Absence (${dev.delegationMandate?.durationLabel || 'actif'})`
                                  : dev.autonomyMode === 'semi_autonomous'
                                    ? 'Semi-Autonome'
                                    : 'Assistant'}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleDeviceAbsence(dev)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 ${
                                absenceActive
                                  ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                              }`}
                            >
                              <Timer className="w-3 h-3" />
                              {absenceActive ? 'Révoquer Absence' : 'Mode Absence (4h)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDisconnectDevice(dev)}
                              className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Unlink className="w-3 h-3" /> Couper
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* ================= DELIVERABLE PREVIEW ("VOIR") & REVISION MODAL ================= */}
      {previewState && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs"
          onClick={() => setPreviewState(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden studio-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-xs font-bold uppercase text-sky-700 dark:text-sky-400">
                    {previewState.file.format}
                  </span>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                    {previewState.file.previewTitle || previewState.file.filename}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {previewState.file.filename} · {formatBytes(previewState.file.sizeBytes)}
                  {previewState.taskTitle ? ` · Tâche : ${previewState.taskTitle}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewState.file.downloadUrl}
                  download={previewState.file.filename}
                  className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Télécharger (.{previewState.file.format})
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewState(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs bg-slate-50/50 dark:bg-slate-950/40">
              {previewLoading ? (
                <div className="p-10 text-center text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-sky-600" />
                  Chargement de l’aperçu du livrable...
                </div>
              ) : previewLoadedPayload?.imageDataUrl ||
                previewState.file.previewKind === 'image' ? (
                <div className="flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <img
                    src={previewLoadedPayload?.imageDataUrl || previewState.file.viewUrl}
                    alt={previewState.file.filename}
                    className="max-h-[420px] rounded-lg object-contain border border-slate-200 dark:border-slate-800"
                  />
                </div>
              ) : previewLoadedPayload?.headers && previewLoadedPayload.rows ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                      <tr>
                        {previewLoadedPayload.headers.map((col, idx) => (
                          <th key={idx} className="px-3 py-2 font-semibold border-b border-slate-200 dark:border-slate-700 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {previewLoadedPayload.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-2 text-slate-700 dark:text-slate-300 font-mono-tabular">
                              {cell === null || cell === undefined ? '' : String(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : previewLoadedPayload?.slides && previewLoadedPayload.slides.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      {previewLoadedPayload.slides.length} diapositives prêtes — cliquez sur une diapositive ou lancez le diaporama
                    </span>
                    <button
                      type="button"
                      onClick={() => setFullscreenSlideIndex(0)}
                      className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Mode Diaporama plein écran
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {previewLoadedPayload.slides.map((sl, sIdx) => (
                      <div
                        key={sIdx}
                        onClick={() => setFullscreenSlideIndex(sIdx)}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shadow-2xs cursor-pointer hover:border-sky-500 transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-mono-tabular font-bold text-sky-700 dark:text-sky-400">
                            SLIDE {String(sIdx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-[10px] text-slate-400">Agrandir ↗</span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {sl.title}
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                          {sl.bullets.map((b, bIdx) => (
                            <li key={bIdx}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                  {fullscreenSlideIndex !== null && previewLoadedPayload.slides[fullscreenSlideIndex] && (
                    <div
                      className="fixed inset-0 z-[140] bg-slate-950/95 text-white flex flex-col justify-between p-6 sm:p-12"
                      onClick={() => setFullscreenSlideIndex(null)}
                    >
                      <div className="flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
                        <div className="text-xs font-mono-tabular text-sky-300">
                          {previewState.file.filename} · Diapositive {fullscreenSlideIndex + 1} / {previewLoadedPayload.slides.length}
                        </div>
                        <button
                          type="button"
                          onClick={() => setFullscreenSlideIndex(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <X className="w-4 h-4" /> Quitter le diaporama
                        </button>
                      </div>
                      <div
                        className="max-w-4xl mx-auto w-full my-auto p-8 sm:p-12 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-2xl space-y-6"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="text-xs font-mono-tabular uppercase tracking-widest text-sky-400">
                          SLIDE {String(fullscreenSlideIndex + 1).padStart(2, '0')}
                        </div>
                        <h3 className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight">
                          {previewLoadedPayload.slides[fullscreenSlideIndex].title}
                        </h3>
                        <ul className="space-y-3 text-base sm:text-xl text-slate-200 list-disc pl-6">
                          {previewLoadedPayload.slides[fullscreenSlideIndex].bullets.map((b, bIdx) => (
                            <li key={bIdx}>{b}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex items-center justify-center gap-4" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          disabled={fullscreenSlideIndex <= 0}
                          onClick={() => setFullscreenSlideIndex((idx) => (idx !== null && idx > 0 ? idx - 1 : 0))}
                          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-xs font-semibold"
                        >
                          ← Précédent
                        </button>
                        <button
                          type="button"
                          disabled={fullscreenSlideIndex >= previewLoadedPayload.slides.length - 1}
                          onClick={() =>
                            setFullscreenSlideIndex((idx) =>
                              idx !== null && idx < previewLoadedPayload.slides!.length - 1 ? idx + 1 : idx,
                            )
                          }
                          className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-30 text-xs font-semibold"
                        >
                          Suivant →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : previewLoadedPayload?.codeFiles && previewLoadedPayload.codeFiles.length > 0 ? (
                <div className="space-y-3">
                  {previewLoadedPayload.codeFiles.map((cf, cIdx) => (
                    <div
                      key={cIdx}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                    >
                      <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5">
                          <FileArchive className="w-3.5 h-3.5 text-sky-600" />
                          {cf.path}
                        </span>
                        <span className="text-[10px] uppercase text-slate-500">{cf.language || 'code'}</span>
                      </div>
                      <pre className="p-3 overflow-x-auto text-[11px] font-mono text-slate-800 dark:text-slate-200">
                        <code>{cf.content}</code>
                      </pre>
                    </div>
                  ))}
                </div>
              ) : previewLoadedPayload?.sections && previewLoadedPayload.sections.length > 0 ? (
                <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                  {previewLoadedPayload.sections.map((sec, sIdx) => (
                    <div key={sIdx} className="space-y-1">
                      {sec.heading && (
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {sec.heading}
                        </h4>
                      )}
                      <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                        {sec.body}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 whitespace-pre-line">
                  {previewState.file.previewSummary || 'Aperçu synthétique prêt pour téléchargement.'}
                </div>
              )}
            </div>

            {previewState.taskId && (
              <form
                onSubmit={handleSubmitRevision}
                className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 text-xs"
              >
                <label className="block font-semibold text-slate-800 dark:text-slate-200">
                  Demander des corrections avant ou après téléchargement
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={correctionDraft}
                    onChange={(e) => setCorrectionDraft(e.target.value)}
                    placeholder="Ex. : Ajoute une ligne TVA 18%, précise les délais ou reformule le résumé..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={revisionBusy || !correctionDraft.trim()}
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {revisionBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    {revisionBusy ? 'Mise à jour...' : 'Demander des corrections'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ================= GROUP MEETING MODAL (CREATE / SCHEDULE / AGENDA) ================= */}
      {meetingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                {editingMeetingId ? 'Modifier / Programmer la réunion' : 'Créer ou programmer une réunion'}
              </h3>
              <button
                type="button"
                onClick={() => setMeetingModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitMeeting} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Titre de la réunion
                </label>
                <input
                  type="text"
                  required
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  placeholder="Ex. : Point hebdomadaire Finance & Commercial"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Date & heure programmée (optionnel)
                  </label>
                  <input
                    type="datetime-local"
                    value={meetingScheduledAt}
                    onChange={(e) => setMeetingScheduledAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Objet principal (optionnel)
                  </label>
                  <input
                    type="text"
                    value={meetingTopic}
                    onChange={(e) => setMeetingTopic(e.target.value)}
                    placeholder="Ex. : Recadrer les objectifs du mois"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Points à l’ordre du jour (1 par ligne · pause auto des tâches liées à l’heure prévue)
                </label>
                <textarea
                  rows={2}
                  value={meetingAgendaText}
                  onChange={(e) => setMeetingAgendaText(e.target.value)}
                  placeholder={'Ex. : Validation budget Q2\nNouvelle priorité campagne'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Choisissez les participants ({meetingAgentIds.length} sélectionné(s))
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setMeetingAgentIds(
                        meetingAgentIds.length === agents.length
                          ? []
                          : agents.map((a) => a.id),
                      )
                    }
                    className="text-sky-700 dark:text-sky-400 hover:underline font-medium"
                  >
                    {meetingAgentIds.length === agents.length
                      ? 'Tout désélectionner'
                      : 'Tout sélectionner'}
                  </button>
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {agents.map((ag) => {
                    const checked = meetingAgentIds.includes(ag.id);
                    return (
                      <label
                        key={ag.id}
                        className="flex items-center gap-3 p-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setMeetingAgentIds((prev) =>
                              checked ? prev.filter((id) => id !== ag.id) : [...prev, ag.id],
                            )
                          }
                          className="rounded border-slate-300 text-sky-700"
                        />
                        {ag.avatarConfig?.imageUrl ? (
                          <img
                            src={ag.avatarConfig.imageUrl}
                            alt={ag.name}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-lg object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center font-bold shrink-0">
                            {ag.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {ag.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {ag.roleTitle} · {ag.department}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMeetingModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={meetingBusy || !meetingTitle.trim() || meetingAgentIds.length === 0}
                  className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold"
                >
                  {meetingBusy
                    ? 'Enregistrement...'
                    : editingMeetingId
                      ? 'Mettre à jour'
                      : meetingScheduledAt
                        ? 'Programmer la réunion'
                        : 'Ouvrir la réunion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= ABSENTEE REPORT READERS PERMISSION MODAL ================= */}
      {readersModalOpen && activeThread && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Droits de lecture du compte rendu
              </h3>
              <button
                type="button"
                onClick={() => setReadersModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Accordez aux employés absents l’accès aux conclusions et décisions de cette réunion dans leur mémoire active.
            </p>
            <form onSubmit={handleSaveReportReaders} className="space-y-4">
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {agents.map((ag) => {
                  const isParticipant = activeThread.participantAgentIds.includes(ag.id);
                  const checked = isParticipant || readersDraftIds.includes(ag.id);
                  return (
                    <label
                      key={ag.id}
                      className="flex items-center gap-3 p-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <input
                        type="checkbox"
                        disabled={isParticipant}
                        checked={checked}
                        onChange={() =>
                          setReadersDraftIds((prev) =>
                            prev.includes(ag.id)
                              ? prev.filter((id) => id !== ag.id)
                              : [...prev, ag.id],
                          )
                        }
                        className="rounded border-slate-300 text-sky-700"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {ag.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {ag.roleTitle}
                          {isParticipant ? ' · Participant' : ' · Absent'}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReadersModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  disabled={readersBusy}
                  className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
                >
                  {readersBusy ? 'Application...' : 'Enregistrer les accès'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= CALENDAR EMAIL INVITATION MODAL ================= */}
      {inviteModalOpen && activeThread && (
        <div
          className="fixed inset-0 z-[115] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          onClick={() => setInviteModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                <Mail className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                Inviter des participants par e-mail (.ics)
              </div>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Envoie l’invitation calendrier iCalendar (.ics) pour « {activeThread.title} » (séparées par virgules ou sauts de ligne).
            </p>
            <form onSubmit={handleSendMeetingInvitations} className="space-y-3">
              <textarea
                rows={3}
                value={inviteEmailsText}
                onChange={(e) => setInviteEmailsText(e.target.value)}
                placeholder="direction@entreprise.com, finance@entreprise.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
              />
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDownloadMeetingIcs(activeThread)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger .ics
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setInviteModalOpen(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={inviteBusy || !inviteEmailsText.trim()}
                    className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold disabled:opacity-50"
                  >
                    {inviteBusy ? 'Envoi...' : 'Envoyer invitations'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= CRYPTOGRAPHIC PDF SEAL VERIFICATION MODAL ================= */}
      {sealModalOpen && (
        <div
          className="fixed inset-0 z-[115] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          onClick={() => setSealModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Vérifier un sceau cryptographique PDF
              </div>
              <button
                type="button"
                onClick={() => setSealModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              {sealTargetFilename
                ? `Chaque PDF généré (${sealTargetFilename}) porte en pied de page un identifiant SEAL-... et son empreinte SHA-256.`
                : 'Saisissez l’identifiant SEAL-... ou l’empreinte SHA-256 figurant au bas du PDF.'}
            </p>
            <form onSubmit={handleVerifyPdfSeal} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Identifiant du sceau (ex. SEAL-A1B2C3D4E5F6)
                </label>
                <input
                  type="text"
                  value={sealIdInput}
                  onChange={(e) => setSealIdInput(e.target.value)}
                  placeholder="SEAL-..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Ou empreinte SHA-256 du document
                </label>
                <input
                  type="text"
                  value={sealHashInput}
                  onChange={(e) => setSealHashInput(e.target.value)}
                  placeholder="Empreinte hexadécimale 64 caractères"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
              </div>

              {sealVerifyResult && (
                <div
                  className={`p-3 rounded-xl border space-y-1 ${
                    sealVerifyResult.valid
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                      : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <div className="font-semibold">
                    {sealVerifyResult.valid ? 'Document authentifié' : 'Non vérifié'}
                  </div>
                  <p>{sealVerifyResult.reason}</p>
                  {sealVerifyResult.seal && (
                    <div className="font-mono-tabular text-[11px] pt-1 opacity-90">
                      Émetteur : {sealVerifyResult.seal.issuer} · Titre : {sealVerifyResult.seal.title}
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSealModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  disabled={sealVerifyBusy || (!sealIdInput.trim() && !sealHashInput.trim())}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50"
                >
                  {sealVerifyBusy ? 'Vérification...' : 'Vérifier l’authenticité'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AgentSiteAutopilotModal
        isOpen={siteAutopilotOpen}
        onClose={() => setSiteAutopilotOpen(false)}
        organizationId={organizationId}
        agents={agents}
        initialAgentId={siteAutopilotAgentId}
        onConnectionSuccess={async () => {
          await loadDeskState(siteAutopilotAgentId);
          setNotice('Site relié avec succès ! L’agent a pris en compte vos directives.');
        }}
        onOpenGenuisSeo={
          onOpenGenuisSeo
            ? (conn) =>
                onOpenGenuisSeo({
                  cmsConnectionId: conn.id,
                  siteLabel: conn.label,
                  siteUrl: conn.siteUrl,
                  target: 'setup',
                  initialTab: 'snippet',
                })
            : undefined
        }
      />

      <AgentDeviceAutopilotModal
        isOpen={deviceAutopilotOpen}
        onClose={() => setDeviceAutopilotOpen(false)}
        organizationId={organizationId}
        agents={agents}
        initialAgentId={deviceAutopilotAgentId}
        onConnectionSuccess={async () => {
          await loadDeskState(deviceAutopilotAgentId);
          setNotice(
            'Appareil relié avec succès ! Votre agent respecte le Passeport d’Autorisations.',
          );
        }}
      />

      {grandRagModalOpen && (
        <AgentGrandRagModal
          organizationId={organizationId}
          agents={agents}
          isPlatformAdmin={isPlatformAdmin}
          onClose={() => setGrandRagModalOpen(false)}
          onNotice={(msg) => setNotice(msg)}
        />
      )}

      {/* Embedded Atelier Mode 3D, Pagne & Beauté directly inside Chat */}
      {fashionAtelierOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-2 sm:p-4"
          onClick={() => setFashionAtelierOpen(false)}
        >
          <div
            className="w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Scissors className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                    Atelier Mode 3D, Pagne & Beauté
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Intégré au chat · Palier 0 gratuit (3D + SVG + devis + visagisme + CompCard)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFashionAtelierOpen(false)}
                aria-label="Fermer l’Atelier Mode 3D"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-4 sm:p-6">
              <FashionAtelierStudioView
                organizationId={organizationId}
                uiMode={uiMode}
                language={language}
                agents={agents}
                currency={currency === 'EUR' || currency === 'USD' ? currency : 'XOF'}
                initialTab={fashionAtelierTab}
                embeddedInChat
                onShareToChat={(text) => {
                  setDraftText(text);
                  setFashionAtelierOpen(false);
                  setNotice('Proposition Atelier insérée dans votre message de chat.');
                }}
                onRefreshWorkspace={
                  onRefreshWorkspace ? async () => { await onRefreshWorkspace(); } : undefined
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* Embedded Multi-Trade 3D Vertical Arsenal Modal (All 8 non-fashion 3D Studios) */}
      {verticalStudioDomain && (() => {
        const meta = STUDIO_DOMAIN_META[verticalStudioDomain];
        const ActiveIcon = meta.icon;
        const switchable = activeThreadStudioDomains.filter(
          (d): d is NonFashionStudioDomain => d !== 'fashion',
        );
        const isCoreVertical =
          verticalStudioDomain === 'btp_painting' ||
          verticalStudioDomain === 'repair_universal' ||
          verticalStudioDomain === 'medical_health';
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-2 sm:p-4"
            onClick={() => setVerticalStudioDomain(null)}
          >
            <div
              className="w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ActiveIcon className={`w-5 h-5 ${meta.iconClass} shrink-0`} />
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {meta.label}
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Rendu 3D temps réel fluide · 0 donnée démo · tarifs synchronisés avec l’Admin
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {switchable.length > 1 &&
                    switchable.map((domainId) => (
                      <button
                        key={domainId}
                        type="button"
                        onClick={() => setVerticalStudioDomain(domainId)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          verticalStudioDomain === domainId
                            ? 'bg-slate-900 dark:bg-sky-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {STUDIO_DOMAIN_META[domainId].shortLabel}
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => setVerticalStudioDomain(null)}
                    aria-label="Fermer l’atelier métier"
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 ml-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="overflow-y-auto p-4 sm:p-6">
                {isCoreVertical ? (
                  <VerticalArsenalStudioView
                    organizationId={organizationId}
                    domain={verticalStudioDomain}
                    currency={currency === 'EUR' || currency === 'USD' ? currency : 'XOF'}
                    onShareToChat={(text) => {
                      setDraftText(text);
                      setVerticalStudioDomain(null);
                      setNotice('Proposition métier insérée dans votre message de chat.');
                    }}
                    onRefreshWorkspace={
                      onRefreshWorkspace ? async () => { await onRefreshWorkspace(); } : undefined
                    }
                  />
                ) : (
                  <React.Suspense
                    fallback={
                      <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Chargement du studio 3D interactif...
                      </div>
                    }
                  >
                    <LazyStudioUniversal3DWorkbench
                      organizationId={organizationId}
                      domain={verticalStudioDomain as Universal3DWorkbenchDomain}
                      currency={currency === 'EUR' || currency === 'USD' ? currency : 'XOF'}
                      onShareToChat={(text) => {
                        setDraftText(text);
                        setVerticalStudioDomain(null);
                        setNotice('Devis / fiche 3D inséré dans votre message de chat.');
                      }}
                      onRefreshWorkspace={
                        onRefreshWorkspace ? async () => { await onRefreshWorkspace(); } : undefined
                      }
                    />
                  </React.Suspense>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      <PhoneStepUpModal
        open={phoneStepUpOpen}
        organizationId={organizationId}
        reason={phoneStepUpReason}
        onClose={() => setPhoneStepUpOpen(false)}
        onVerified={async (msg) => {
          setError(null);
          setNotice(`${msg} Vous pouvez maintenant renvoyer votre message.`);
          await onRefreshWorkspace?.();
        }}
      />

      <LiveVoiceCallModal
        open={liveVoiceOpen}
        onClose={() => setLiveVoiceOpen(false)}
        organizationId={organizationId}
        agent={primaryAgent}
        currency={currency}
        language={language}
      />

      <WhatsAdsChatBoostModal
        isOpen={whatsAdsBoostOpen}
        onClose={() => setWhatsAdsBoostOpen(false)}
        organizationId={organizationId}
        organizationName={organizationName}
        prefill={whatsAdsBoostPrefill}
        onOpenFullHub={onNavigate ? () => onNavigate('revenue_hunter') : undefined}
        onCampaignSubmitted={(campaign) => {
          setNotice(
            `Annonce WhatsAds « ${campaign.title} » lancée sur ${campaign.channelType}. Suivi temps réel actif dans Chasseur Clients & WhatsAds.`,
          );
        }}
      />

      <WhatsAdsChatStorefrontModal
        isOpen={chatStorefrontOpen}
        onClose={() => setChatStorefrontOpen(false)}
        organizationId={organizationId}
        organizationName={organizationName}
        organizationCountry={organizationCountry}
        currency={currency}
        needAnalysis={extractStorefrontNeedAnalysis({
          thread: activeThread,
          primaryAgent,
          organizationName,
          focusMessage: chatStorefrontFocusMsg,
        })}
        onOpenFullHub={onNavigate ? () => onNavigate('revenue_hunter') : undefined}
        onBoostFromStorefront={(sf) => {
          setChatStorefrontOpen(false);
          setWhatsAdsBoostPrefill({
            bodyText: sf.bodyText,
            mediaUrl: sf.mediaUrl || null,
            agentName: primaryAgent?.name || null,
            agentRole: primaryAgent?.roleTitle || null,
          });
          setWhatsAdsBoostOpen(true);
        }}
      />

      <AgentDeskAbsenceModal
        isOpen={absenceModalOpen}
        onClose={() => setAbsenceModalOpen(false)}
        activeAgent={primaryAgent}
        allAgents={agents}
        organizationId={organizationId}
        currency={currency || 'XOF'}
        language={language}
        currentMandate={orgAbsenceMandate}
        onOpenFullCenter={
          onNavigate
            ? () => {
                setAbsenceModalOpen(false);
                onNavigate('delegation_absence');
              }
            : undefined
        }
        onSaveMandate={async (mandateData) => {
          const res = await apiFetch<{ success: boolean; mandate: OrgAbsenceDelegationMandate }>(
            '/api/desk/absence-mandate',
            {
              method: 'POST',
              body: JSON.stringify({ organizationId, ...mandateData }),
            },
          );
          setOrgAbsenceMandate(res?.mandate || null);
          setNotice(`Mandat d’absence & accès synchronisé (${mandateData.durationLabel}).`);
          await loadDeskState(primaryAgent?.id || null);
        }}
        onRevokeMandate={async () => {
          await apiFetch('/api/desk/absence-mandate/revoke', {
            method: 'POST',
            body: JSON.stringify({ organizationId }),
          });
          setOrgAbsenceMandate(null);
          setNotice('Mandat d’absence révoqué. Contrôle humain standard rétabli.');
          await loadDeskState(primaryAgent?.id || null);
        }}
      />
    </div>
  );
};
