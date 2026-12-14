import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  FileAudio,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessagesSquare,
  Paperclip,
  Plus,
  Presentation,
  Scale,
  Search,
  Send,
  Sparkles,
  Target,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AgentSiteAutopilotModal } from './AgentSiteAutopilotModal';
import type {
  AgentInteractionMode,
  AgentRecord,
  AgentSchedule,
  AgentWorkGoal,
  DeskAttachmentCategory,
  DeskChatAttachment,
  DeskChatThread,
  DeskTaskStep,
  SupportedLanguage,
  UiMode,
  WorkHorizon,
} from '../shared/types';
import type { NavSectionId } from '../lib/i18n';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';

interface AgentDeskViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  organizationName: string;
  agents: AgentRecord[];
  schedules: AgentSchedule[];
  initialAgentId?: string | null;
  onClearInitialAgent?: () => void;
  onNavigate?: (section: NavSectionId) => void;
  onRefreshWorkspace?: () => Promise<void>;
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
  organizationId,
  organizationName,
  agents,
  schedules,
  initialAgentId,
  onClearInitialAgent,
  onNavigate,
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

  // Mobile responsive view switcher
  const [mobilePane, setMobilePane] = useState<'directory' | 'chat' | 'board'>('chat');
  const [directorySearch, setDirectorySearch] = useState('');

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<Record<string, string>>({});
  const [horizonHint, setHorizonHint] = useState<WorkHorizon | ''>('');
  const [sending, setSending] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Right panel tabs & filters
  const [rightTab, setRightTab] = useState<'tasks' | 'goals'>('tasks');
  const [taskFilter, setTaskFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [taskBusyId, setTaskBusyId] = useState<string | null>(null);

  // Goals panel state
  const [goalHorizonFilter, setGoalHorizonFilter] = useState<'all' | WorkHorizon>('all');
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [newGoalAgentId, setNewGoalAgentId] = useState('');
  const [newGoalHorizon, setNewGoalHorizon] = useState<WorkHorizon>('day');
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalMetric, setNewGoalMetric] = useState('');
  const [newGoalDesc, setNewGoalDesc] = useState('');
  const [goalBusy, setGoalBusy] = useState(false);

  // Meeting creation / edit modal
  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingTopic, setMeetingTopic] = useState('');
  const [meetingAgentIds, setMeetingAgentIds] = useState<string[]>([]);
  const [meetingBusy, setMeetingBusy] = useState(false);
  const [siteAutopilotOpen, setSiteAutopilotOpen] = useState(false);
  const [siteAutopilotAgentId, setSiteAutopilotAgentId] = useState<string | null>(null);

  async function loadDeskState(preferredAgentId?: string | null) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ threads: DeskChatThread[]; goals: AgentWorkGoal[] }>(
        `/api/desk/state?organizationId=${encodeURIComponent(organizationId)}`,
      );
      const nextThreads = res.threads || [];
      setThreads(nextThreads);
      setGoals(res.goals || []);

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

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || threads[0] || null,
    [threads, selectedThreadId],
  );

  const activeParticipants = useMemo(() => {
    if (!activeThread) return [];
    return agents.filter((a) => activeThread.participantAgentIds.includes(a.id));
  }, [agents, activeThread]);

  const primaryAgent = activeParticipants[0] || agents[0] || null;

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
        (t) => t.status === 'awaiting_approval' || t.status === 'in_progress' || t.status === 'planned',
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

  async function handleSendMessage(e?: React.FormEvent) {
    e?.preventDefault();
    if (!activeThread || sending) return;
    if (!draftText.trim() && pendingFiles.length === 0) return;

    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append('organizationId', organizationId);
      formData.append('content', draftText.trim());
      formData.append('language', language);
      if (horizonHint) formData.append('horizonHint', horizonHint);
      for (const file of pendingFiles) {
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
      setDraftText('');
      setPendingFiles([]);
      setHorizonHint('');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’envoyer le message.');
    } finally {
      setSending(false);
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
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la validation.');
    } finally {
      setTaskBusyId(null);
    }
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
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de supprimer l’objectif.');
    }
  }

  function openNewMeetingModal() {
    setEditingMeetingId(null);
    setMeetingTitle('');
    setMeetingTopic('');
    setMeetingAgentIds(agents.slice(0, Math.min(3, agents.length)).map((a) => a.id));
    setMeetingModalOpen(true);
  }

  function openEditMeetingModal(thread: DeskChatThread) {
    setEditingMeetingId(thread.id);
    setMeetingTitle(thread.title);
    setMeetingTopic(thread.topic || '');
    setMeetingAgentIds([...thread.participantAgentIds]);
    setMeetingModalOpen(true);
  }

  async function handleSubmitMeeting(e: React.FormEvent) {
    e.preventDefault();
    if (!meetingTitle.trim() || meetingAgentIds.length === 0) return;
    setMeetingBusy(true);
    setError(null);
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
            }),
          },
        );
        setThreads((prev) => prev.map((t) => (t.id === res.thread.id ? res.thread : t)));
        setNotice('Participants et informations de réunion mis à jour.');
      } else {
        const res = await apiFetch<{ thread: DeskChatThread }>('/api/desk/threads/meeting', {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            title: meetingTitle.trim(),
            topic: meetingTopic.trim(),
            participantAgentIds: meetingAgentIds,
          }),
        });
        setThreads((prev) => [res.thread, ...prev]);
        setSelectedThreadId(res.thread.id);
        setMobilePane('chat');
        setNotice(`Réunion « ${res.thread.title} » ouverte.`);
      }
      setMeetingModalOpen(false);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de sauvegarder la réunion.');
    } finally {
      setMeetingBusy(false);
    }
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

      {/* Mobile Pane Switcher */}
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

      {/* Main 3-Pane Interactive Workbench */}
      {loading ? (
        <div className="p-16 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-sky-600" />
          Ouverture des bureaux et salles de réunion...
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* ================= LEFT PANE: DIRECTORY (1-ON-1 + GROUP MEETINGS) ================= */}
          <aside
            className={`xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col xl:h-[760px] ${
              mobilePane === 'directory' ? 'block' : 'hidden xl:flex'
            }`}
          >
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
                    onClick={openNewMeetingModal}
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
            className={`xl:col-span-5 rounded-xl border bg-white dark:bg-slate-900 overflow-hidden flex flex-col h-[700px] xl:h-[760px] transition-colors ${
              dragOver
                ? 'border-sky-500 ring-2 ring-sky-500/30'
                : 'border-slate-200 dark:border-slate-800'
            } ${mobilePane === 'chat' ? 'flex' : 'hidden xl:flex'}`}
          >
            {activeThread && (
              <>
                {/* Thread Role-Aware Header */}
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5 shrink-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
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

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                            {activeThread.title}
                          </h2>
                          <span className={`text-[11px] font-semibold whitespace-nowrap ${modeMeta.accentClass}`}>
                            {activeThread.type === 'meeting'
                              ? `Réunion (${activeParticipants.length})`
                              : modeMeta.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                          {activeThread.type === 'meeting'
                            ? activeThread.topic || 'Coordination d’équipe'
                            : modeMeta.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSiteAutopilotAgentId(activeThread.directAgentId || selectedAgent?.id || null);
                          setSiteAutopilotOpen(true);
                        }}
                        className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 inline-flex items-center gap-1.5 whitespace-nowrap shadow-2xs transition-colors"
                        title="Lier l'agent à votre site web avec scan automatique et passeport d'autorisations"
                      >
                        <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        <span className="hidden sm:inline">Lier mon site web</span>
                        <span className="sm:hidden">Lier site</span>
                      </button>
                      {activeThread.type === 'meeting' && (
                        <button
                          type="button"
                          onClick={() => openEditMeetingModal(activeThread)}
                          className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Participants
                        </button>
                      )}
                      {activeThread.interactionMode === 'tutor_pedagogical' && onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate('tutor')}
                          className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <GraduationCap className="w-3.5 h-3.5" /> Quiz & Leçons
                        </button>
                      )}
                      {activeThread.interactionMode === 'teacher_assistant' && onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate('teacher')}
                          className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <BookOpen className="w-3.5 h-3.5" /> Espace Classe
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Participant Chips for Group Meeting */}
                  {activeThread.type === 'meeting' && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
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
                    </div>
                  )}
                </div>

                {/* Chat Messages Stream */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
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
                          className={`max-w-[92%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-3 ${
                            isUser
                              ? 'bg-sky-700 text-white'
                              : 'border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {msg.content && (
                            <div className="whitespace-pre-line">{msg.content}</div>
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
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    {t.status === 'awaiting_approval' ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={taskBusyId === t.id}
                                          onClick={() => handleTaskDecision(t, 'approve')}
                                          className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-medium inline-flex items-center gap-1"
                                        >
                                          <Check className="w-3 h-3" /> Autoriser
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
                                        setRightTab('tasks');
                                        setExpandedTaskIds((prev) => ({ ...prev, [t.id]: true }));
                                        setMobilePane('board');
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
                          ? 'Posez votre question, décrivez le chapitre ou glissez votre cahier/PDF...'
                          : 'Donnez une directive précise, ajustez une tâche ou glissez vos fichiers (Image, PDF, Word, Excel, PPT, Audio, Vidéo)...'
                      }
                      className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 resize-none focus:outline-2 focus:outline-sky-600"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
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
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Paperclip className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        Joindre fichiers
                      </button>

                      <select
                        aria-label="Horizon de l’instruction"
                        value={horizonHint}
                        onChange={(e) => setHorizonHint(e.target.value as WorkHorizon | '')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200"
                      >
                        <option value="">Horizon : Libre</option>
                        <option value="day">Objectif du Jour</option>
                        <option value="week">Objectif Semaine</option>
                        <option value="month">Objectif Mois</option>
                        <option value="year">Objectif Année</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={sending || (!draftText.trim() && pendingFiles.length === 0)}
                      className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      {sending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      {sending ? 'Exécution...' : 'Envoyer'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>

          {/* ================= RIGHT PANE: ANIMATED TASK CARDS & J/S/M/A GOALS ================= */}
          <aside
            className={`xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col xl:h-[760px] ${
              mobilePane === 'board' ? 'flex' : 'hidden xl:flex'
            }`}
          >
            {/* Segmented Tab Bar */}
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 bg-slate-50/70 dark:bg-slate-950/60 shrink-0">
              <button
                type="button"
                onClick={() => setRightTab('tasks')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  rightTab === 'tasks'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                Suivi & Livrables ({allTasks.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('goals')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  rightTab === 'goals'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Objectifs J/S/M/A ({relevantGoals.length})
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
                              </div>
                            </div>

                            <span
                              className={`text-[11px] font-semibold shrink-0 inline-flex items-center gap-1 ${
                                task.verifiedByBoss
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : task.status === 'awaiting_approval'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : task.status === 'in_progress'
                                      ? 'text-sky-700 dark:text-sky-400'
                                      : task.status === 'rejected'
                                        ? 'text-red-600 dark:text-red-400'
                                        : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isWorking && <Loader2 className="w-3 h-3 animate-spin" />}
                              {task.verifiedByBoss && <CheckCircle2 className="w-3.5 h-3.5" />}
                              {task.verifiedByBoss
                                ? 'Vérifiée'
                                : task.status === 'awaiting_approval'
                                  ? 'À autoriser'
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

                          {/* Verifiable Deliverable */}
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
                                    <Check className="w-3.5 h-3.5" /> Autoriser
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
            ) : (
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
            )}
          </aside>
        </div>
      )}

      {/* ================= GROUP MEETING MODAL ================= */}
      {meetingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                {editingMeetingId ? 'Modifier la réunion' : 'Créer une réunion d’équipe'}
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

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Ordre du jour (optionnel)
                </label>
                <input
                  type="text"
                  value={meetingTopic}
                  onChange={(e) => setMeetingTopic(e.target.value)}
                  placeholder="Ex. : Valider les budgets, répartir les objectifs de la semaine"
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

                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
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
                      : 'Ouvrir la réunion'}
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
      />
    </div>
  );
};
