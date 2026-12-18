import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Eye,
  FileText,
  FolderArchive,
  Globe2,
  Laptop,
  Lock,
  Megaphone,
  MessageSquare,
  PauseCircle,
  Plane,
  RefreshCw,
  Rocket,
  Search,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import type {
  AbsenceAccessDomain,
  AbsenceAccessLevel,
  AbsenceIntendanceReport,
  AbsenceMissionAccessGrant,
  AbsenceRedLineKey,
  AgentRecord,
  CmsConnection,
  CompanionDevice,
  OrgAbsenceDelegationMandate,
  SupportedLanguage,
  UiMode,
} from '../shared/types';
import type { NavSectionId } from '../lib/i18n';
import { apiFetch } from '../lib/supabaseClient';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';

interface DelegationAndAbsenceViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  currency: string;
  organizationId: string;
  organizationName: string;
  agents: AgentRecord[];
  onNavigate?: (section: NavSectionId) => void;
  onRefreshWorkspace?: () => Promise<void> | void;
  onMandateStatusChange?: (active: boolean) => void;
}

type WizardStepId = 'scope_timer' | 'governance' | 'mission_access' | 'guardrails' | 'intendance';

const DURATION_PRESETS = [
  { id: '2h', label: '2 heures (Rendez-vous)', minutes: 120 },
  { id: '4h', label: '4 heures (Demi-journée)', minutes: 240 },
  { id: '8h', label: '8 heures (Journée complète)', minutes: 480 },
  { id: '24h', label: '24 heures (1 jour)', minutes: 1440 },
  { id: '48h', label: '48 heures (Week-end)', minutes: 2880 },
  { id: '3d', label: '3 jours (Voyage d’affaires)', minutes: 4320 },
  { id: '7d', label: '7 jours (Mission semaine)', minutes: 10080 },
  { id: '14d', label: '14 jours (Déplacement long)', minutes: 20160 },
];

const RED_LINE_LABELS: Record<
  AbsenceRedLineKey,
  { title: string; desc: string }
> = {
  no_account_deletion: {
    title: 'Aucune suppression de compte ou d’agent',
    desc: 'Empêche toute fermeture définitive d’espace, d’agent ou de connecteur.',
  },
  no_password_change: {
    title: 'Aucun changement de mot de passe / clé API',
    desc: 'Bloque la modification des identifiants maîtres, 2FA ou secrets BYOM.',
  },
  no_bulk_client_export: {
    title: 'Aucun export massif de base clients',
    desc: 'Interdit l’extraction ou le téléchargement en masse du CRM confidentiel.',
  },
  no_irreversible_bank_wire: {
    title: 'Aucun virement bancaire irréversible',
    desc: 'Maintient le blocage humain strict sur les transferts financiers sortants.',
  },
};

const FALLBACK_ACCESS_MODULES: AbsenceMissionAccessGrant[] = [
  {
    domain: 'proactive_missions',
    label: 'Missions Proactives & Essaims 24/7',
    description: 'Veille, analyses quotidiennes, synthèses, comptes-rendus et coordination multi-agents automatiques.',
    enabled: true,
    level: 'full_execute',
    riskCap: 'B',
    examples: ['Point du jour automatique', 'Veille concurrence & opportunités', 'Relances internes'],
  },
  {
    domain: 'vault_documents',
    label: 'Coffre Documentaire, Factures & Devis',
    description: 'Lecture des factures/PDF, génération de devis, tableaux Excel, rapports Word et dossiers PDF scellés.',
    enabled: true,
    level: 'full_execute',
    riskCap: 'B',
    examples: ['Calcul devis client', 'Imputation reçus', 'Export PDF/Word/Excel'],
  },
  {
    domain: 'cms_websites',
    label: 'Sites Web, Blogs & Boutiques (CMS)',
    description: 'Rédaction, mise à jour de fiches produits, gestion de stock WooCommerce/Shopify et publication d’articles.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Publier un article de presse', 'Mettre à jour un tarif ou stock', 'Corriger une page'],
  },
  {
    domain: 'social_publishing',
    label: 'Réseaux Sociaux & Communautés',
    description: 'Publication programmée et modération sur Facebook, Instagram, TikTok, LinkedIn et canaux Telegram.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Poster les visuels planifiés', 'Répondre aux commentaires', 'Animer le canal presse'],
  },
  {
    domain: 'messaging_crm',
    label: 'Messagerie Client (WhatsApp & E-mails)',
    description: 'Réponse directe aux demandes entrantes des clients, envoi de devis chiffrés et prise de rendez-vous.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Répondre sur WhatsApp Business', 'Envoyer un devis par e-mail', 'Qualifier un prospect'],
  },
  {
    domain: 'whatsads_campaigns',
    label: 'Publicités WhatsAds & Budget Wallet',
    description: 'Création de créatifs Studio IA, lancement d’annonces et approbation Autopilot dans la limite du plafond fixé.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Lancer une promo Flash 48h', 'Approuver une hausse de budget Autopilot', 'Reciblage SEO'],
  },
  {
    domain: 'pc_mobile_software',
    label: 'Logiciels PC, Mac & Appareils Compagnons',
    description: 'Manipulation encadrée de vos logiciels de bureau et dossiers locaux autorisés avec point de restauration.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
    examples: ['Saisir dans Excel/Sage', 'Organiser les dossiers locaux', 'Capturer l’état avant action'],
  },
  {
    domain: 'seo_dev_patches',
    label: 'Atelier SEO & Correctifs Techniques',
    description: 'Audits techniques en 32 points, optimisation de balises JSON-LD et préparation de correctifs en staging.',
    enabled: true,
    level: 'draft_and_prepare',
    riskCap: 'B',
    examples: ['Audit visibilité Google', 'Préparer un diff SEO en staging', 'Corriger balises méta'],
  },
];

function getDomainIcon(domain: AbsenceAccessDomain) {
  switch (domain) {
    case 'proactive_missions':
      return Sparkles;
    case 'vault_documents':
      return FolderArchive;
    case 'cms_websites':
      return Globe2;
    case 'social_publishing':
      return Share2;
    case 'messaging_crm':
      return MessageSquare;
    case 'whatsads_campaigns':
      return Megaphone;
    case 'pc_mobile_software':
      return Laptop;
    case 'seo_dev_patches':
      return Search;
    default:
      return Briefcase;
  }
}

function formatCountdown(expiresAtIso: string, nowMs: number): { text: string; progressPct: number; expired: boolean } {
  const end = Date.parse(expiresAtIso);
  if (Number.isNaN(end) || end <= nowMs) {
    return { text: 'Expiré', progressPct: 0, expired: true };
  }
  const diffSec = Math.max(0, Math.floor((end - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = days > 0 ? `${days}j ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s` : `${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
  return { text, progressPct: 100, expired: false };
}

export const DelegationAndAbsenceView: React.FC<DelegationAndAbsenceViewProps> = ({
  uiMode,
  language,
  currency,
  organizationId,
  organizationName,
  agents,
  onNavigate,
  onRefreshWorkspace,
  onMandateStatusChange,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [currentMandate, setCurrentMandate] = useState<OrgAbsenceDelegationMandate | null>(null);
  const [intendanceReport, setIntendanceReport] = useState<AbsenceIntendanceReport | null>(null);
  const [connectedDevices, setConnectedDevices] = useState<CompanionDevice[]>([]);
  const [cmsConnections, setCmsConnections] = useState<CmsConnection[]>([]);

  const [activeStep, setActiveStep] = useState<WizardStepId>('scope_timer');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Form states synchronized everywhere
  const [targetScope, setTargetScope] = useState<'all_agents' | 'selected_agents' | 'single_agent'>('all_agents');
  const [singleAgentId, setSingleAgentId] = useState<string>(agents[0]?.id || '');
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>(() => agents.map((a) => a.id));
  const [delegationType, setDelegationType] = useState<'supervisor_agent' | 'hybrid_risk' | 'full_autopilot'>('hybrid_risk');
  const [supervisorAgentId, setSupervisorAgentId] = useState<string>('');

  const [durationMinutes, setDurationMinutes] = useState<number>(4320);
  const [durationLabel, setDurationLabel] = useState<string>('3 jours (Voyage d’affaires)');
  const [customReturnLocal, setCustomReturnLocal] = useState<string>('');
  const [reason, setReason] = useState<string>('Voyage d’affaires & pilotage à distance');

  const [accessModules, setAccessModules] = useState<AbsenceMissionAccessGrant[]>(FALLBACK_ACCESS_MODULES);
  const [syncDevices, setSyncDevices] = useState<boolean>(true);
  const [deviceScope, setDeviceScope] = useState<'none' | 'selected_apps' | 'full_workspace'>('selected_apps');
  const [cmsAutopilotMode, setCmsAutopilotMode] = useState<'keep' | 'semi_autonomous' | 'autopilot'>('semi_autonomous');

  const [maxBudgetMinor, setMaxBudgetMinor] = useState<number>(50000);
  const [allowVaultUploadAndExport, setAllowVaultUploadAndExport] = useState<boolean>(true);
  const [allowWhatsAdsSpend, setAllowWhatsAdsSpend] = useState<boolean>(false);
  const [blackoutRedLines, setBlackoutRedLines] = useState<AbsenceRedLineKey[]>([
    'no_account_deletion',
    'no_password_change',
    'no_bulk_client_export',
    'no_irreversible_bank_wire',
  ]);

  const activeAgents = useMemo(() => agents.filter((a) => a.status !== 'archived'), [agents]);

  const defaultSupervisorId = useMemo(() => {
    return (
      activeAgents.find((a) =>
        /(directeur|responsable|chef|superviseur|lead|manager|rédacteur en chef)/i.test(`${a.roleTitle} ${a.name}`),
      )?.id ||
      activeAgents[0]?.id ||
      ''
    );
  }, [activeAgents]);

  const loadUnifiedState = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError(null);
    try {
      const [reportRes, p46Res] = await Promise.all([
        apiFetch<{
          mandate: OrgAbsenceDelegationMandate | null;
          report: AbsenceIntendanceReport;
          defaultAccessModules?: AbsenceMissionAccessGrant[];
        }>(`/api/desk/absence-mandate/report?organizationId=${encodeURIComponent(organizationId)}`),
        apiFetch<{
          cmsConnections?: CmsConnection[];
          devices?: CompanionDevice[];
        }>(`/api/phase46/state?organizationId=${encodeURIComponent(organizationId)}`).catch(() => ({
          cmsConnections: [],
          devices: [],
        })),
      ]);

      const mandate = reportRes.mandate || null;
      setCurrentMandate(mandate);
      setIntendanceReport(reportRes.report || null);
      setConnectedDevices(p46Res.devices || []);
      setCmsConnections(p46Res.cmsConnections || []);
      onMandateStatusChange?.(Boolean(mandate?.active));

      const defaults =
        Array.isArray(reportRes.defaultAccessModules) && reportRes.defaultAccessModules.length > 0
          ? reportRes.defaultAccessModules
          : FALLBACK_ACCESS_MODULES;

      if (mandate) {
        setTargetScope(mandate.targetScope || 'all_agents');
        if (mandate.agentId) setSingleAgentId(mandate.agentId);
        if (Array.isArray(mandate.selectedAgentIds) && mandate.selectedAgentIds.length > 0) {
          setSelectedAgentIds(mandate.selectedAgentIds);
        }
        setDelegationType(mandate.delegationType || 'hybrid_risk');
        setSupervisorAgentId(mandate.supervisorAgentId || defaultSupervisorId);
        setDurationMinutes(mandate.durationMinutes || 4320);
        setDurationLabel(mandate.durationLabel || '3 jours (Voyage d’affaires)');
        setReason(mandate.reason || 'Déplacement / Absence du patron');
        setSyncDevices(mandate.syncDevices !== false);
        setDeviceScope(mandate.deviceScope || 'selected_apps');
        setCmsAutopilotMode(mandate.cmsAutopilotMode || 'semi_autonomous');
        setMaxBudgetMinor(mandate.maxBudgetMinor ?? 50000);
        setAllowVaultUploadAndExport(mandate.allowVaultUploadAndExport !== false);
        setAllowWhatsAdsSpend(Boolean(mandate.allowWhatsAdsSpend));
        if (Array.isArray(mandate.blackoutRedLines) && mandate.blackoutRedLines.length > 0) {
          setBlackoutRedLines(mandate.blackoutRedLines);
        }
        if (Array.isArray(mandate.grantedAccessModules) && mandate.grantedAccessModules.length > 0) {
          // Merge with defaults to ensure newly added domains are also visible
          const byDomain = new Map(mandate.grantedAccessModules.map((g) => [g.domain, g]));
          setAccessModules(defaults.map((d) => byDomain.get(d.domain) || d));
        } else {
          setAccessModules(defaults);
        }
      } else {
        setSupervisorAgentId(defaultSupervisorId);
        setAccessModules(defaults);
      }
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger la configuration Délégation & Absence.');
    } finally {
      setLoading(false);
    }
  }, [defaultSupervisorId, onMandateStatusChange, organizationId]);

  useEffect(() => {
    void loadUnifiedState();
  }, [loadUnifiedState]);

  useEffect(() => {
    if (!currentMandate?.active) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [currentMandate?.active]);

  const countdown = useMemo(() => {
    if (!currentMandate?.active) return null;
    const info = formatCountdown(currentMandate.expiresAt, nowMs);
    const totalMs = Math.max(60_000, Date.parse(currentMandate.expiresAt) - Date.parse(currentMandate.startsAt));
    const leftMs = Math.max(0, Date.parse(currentMandate.expiresAt) - nowMs);
    const pct = Math.min(100, Math.max(2, Math.round((leftMs / totalMs) * 100)));
    return { ...info, progressPct: pct };
  }, [currentMandate, nowMs]);

  const enabledAccessCount = useMemo(
    () => accessModules.filter((m) => m.enabled).length,
    [accessModules],
  );

  const toggleAccessModule = (domain: AbsenceAccessDomain) => {
    setAccessModules((prev) =>
      prev.map((m) =>
        m.domain === domain
          ? {
              ...m,
              enabled: !m.enabled,
            }
          : m,
      ),
    );
  };

  const setAccessLevel = (domain: AbsenceAccessDomain, level: AbsenceAccessLevel) => {
    setAccessModules((prev) =>
      prev.map((m) =>
        m.domain === domain
          ? {
              ...m,
              enabled: true,
              level,
              riskCap: level === 'full_execute' ? 'D' : level === 'draft_and_prepare' ? 'C' : 'A',
            }
          : m,
      ),
    );
  };

  const applyAccessPreset = (mode: 'full_autonomous' | 'balanced_drafts' | 'minimal') => {
    setAccessModules((prev) =>
      prev.map((m) => {
        if (mode === 'full_autonomous') {
          return { ...m, enabled: true, level: 'full_execute', riskCap: 'D' };
        }
        if (mode === 'balanced_drafts') {
          const auto = m.domain === 'proactive_missions' || m.domain === 'vault_documents';
          return {
            ...m,
            enabled: true,
            level: auto ? 'full_execute' : 'draft_and_prepare',
            riskCap: auto ? 'B' : 'C',
          };
        }
        const safeOnly = m.domain === 'proactive_missions' || m.domain === 'vault_documents';
        return {
          ...m,
          enabled: safeOnly,
          level: safeOnly ? 'draft_and_prepare' : 'read_only',
          riskCap: 'B',
        };
      }),
    );
    if (mode === 'full_autonomous') {
      setCmsAutopilotMode('autopilot');
      setAllowWhatsAdsSpend(true);
    } else if (mode === 'balanced_drafts') {
      setCmsAutopilotMode('semi_autonomous');
    } else {
      setCmsAutopilotMode('keep');
      setAllowWhatsAdsSpend(false);
    }
  };

  const applyQuickScenario = (scenario: 'meeting' | 'trip_hybrid' | 'full_week' | 'press_room') => {
    setNotice(null);
    if (scenario === 'meeting') {
      setTargetScope('all_agents');
      setDelegationType('supervisor_agent');
      setDurationMinutes(240);
      setDurationLabel('4 heures (Demi-journée)');
      setReason('En réunion extérieure / rendez-vous client');
      applyAccessPreset('minimal');
      setSyncDevices(false);
      setDeviceScope('none');
      setMaxBudgetMinor(0);
    } else if (scenario === 'trip_hybrid') {
      setTargetScope('all_agents');
      setDelegationType('hybrid_risk');
      setDurationMinutes(4320);
      setDurationLabel('3 jours (Voyage d’affaires)');
      setReason('Voyage d’affaires — décisions courantes autonomes, gros risques supervisés');
      applyAccessPreset('balanced_drafts');
      setSyncDevices(true);
      setDeviceScope('selected_apps');
      setMaxBudgetMinor(50000);
    } else if (scenario === 'full_week') {
      setTargetScope('all_agents');
      setDelegationType('full_autopilot');
      setDurationMinutes(10080);
      setDurationLabel('7 jours (Mission semaine)');
      setReason('Absence prolongée — Pleins pouvoirs encadrés sur toutes les plateformes');
      applyAccessPreset('full_autonomous');
      setSyncDevices(true);
      setDeviceScope('full_workspace');
      setMaxBudgetMinor(150000);
    } else if (scenario === 'press_room') {
      setTargetScope('all_agents');
      setDelegationType('supervisor_agent');
      setDurationMinutes(2880);
      setDurationLabel('48 heures (Week-end)');
      setReason('Continuité éditoriale Presse & Réseaux Sociaux en votre absence');
      setAccessModules((prev) =>
        prev.map((m) => {
          const isEditorial =
            m.domain === 'proactive_missions' ||
            m.domain === 'cms_websites' ||
            m.domain === 'social_publishing' ||
            m.domain === 'seo_dev_patches';
          return {
            ...m,
            enabled: isEditorial,
            level: isEditorial ? 'full_execute' : 'read_only',
            riskCap: isEditorial ? 'C' : 'A',
          };
        }),
      );
      setCmsAutopilotMode('autopilot');
      setSyncDevices(true);
      setDeviceScope('selected_apps');
      setMaxBudgetMinor(25000);
    }
    setActiveStep('mission_access');
  };

  const handleCustomDateChange = (val: string) => {
    setCustomReturnLocal(val);
    if (!val) return;
    const targetMs = Date.parse(val);
    if (!Number.isNaN(targetMs)) {
      const diffMin = Math.max(15, Math.min(43200, Math.round((targetMs - Date.now()) / 60_000)));
      setDurationMinutes(diffMin);
      setDurationLabel(`Jusqu’au ${new Date(targetMs).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`);
    }
  };

  const handleToggleRedLine = (key: AbsenceRedLineKey) => {
    setBlackoutRedLines((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleToggleSelectedAgent = (agentId: string) => {
    setSelectedAgentIds((prev) =>
      prev.includes(agentId) ? prev.filter((id) => id !== agentId) : [...prev, agentId],
    );
  };

  const handleActivateAndSync = async () => {
    if (!organizationId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        success: boolean;
        mandate: OrgAbsenceDelegationMandate;
        syncStats?: { syncedDevices: number; syncedConnectors: number; policiesCreated: number };
      }>('/api/desk/absence-mandate', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          targetScope,
          agentId: targetScope === 'single_agent' ? singleAgentId || activeAgents[0]?.id || null : null,
          selectedAgentIds: targetScope === 'selected_agents' ? selectedAgentIds : [],
          delegationType,
          supervisorAgentId:
            delegationType === 'supervisor_agent' || delegationType === 'hybrid_risk'
              ? supervisorAgentId || defaultSupervisorId || null
              : null,
          deviceScope: syncDevices ? deviceScope : 'none',
          syncDevices,
          cmsAutopilotMode,
          grantedAccessModules: accessModules,
          allowVaultUploadAndExport,
          allowWhatsAdsSpend,
          blackoutRedLines,
          durationMinutes,
          durationLabel,
          maxBudgetMinor: Math.max(0, Number(maxBudgetMinor) || 0),
          reason: reason.trim() || 'Absence / Déplacement du patron',
        }),
      });

      setCurrentMandate(res.mandate);
      onMandateStatusChange?.(true);
      const stats = res.syncStats;
      setNotice(
        `Mandat d’Absence & Accès Missions activé et synchronisé (${stats?.policiesCreated || 0} règle(s) agent, ${stats?.syncedDevices || 0} appareil(s), ${stats?.syncedConnectors || 0} site(s)/connecteur(s)).`,
      );
      await loadUnifiedState();
      await onRefreshWorkspace?.();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la synchronisation du mandat d’absence.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeMandate = async () => {
    if (!organizationId) return;
    setRevoking(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/desk/absence-mandate/revoke', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setCurrentMandate(null);
      onMandateStatusChange?.(false);
      setNotice('Arrêt d’urgence effectué : le mandat est révoqué partout et votre validation humaine est rétablie.');
      await loadUnifiedState();
      await onRefreshWorkspace?.();
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la révocation.');
    } finally {
      setRevoking(false);
    }
  };

  const STEPS: Array<{
    id: WizardStepId;
    num: string;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'scope_timer',
      num: '1',
      title: 'Équipe & Durée',
      subtitle: 'Qui travaille & quand revenez-vous',
      icon: Clock,
    },
    {
      id: 'governance',
      num: '2',
      title: 'Chaîne de Décision',
      subtitle: 'Superviseur, Hybride ou 5/5',
      icon: UserCheck,
    },
    {
      id: 'mission_access',
      num: '3',
      title: 'Accès Missions',
      subtitle: `${enabledAccessCount}/${accessModules.length} domaines ouverts`,
      icon: Unlock,
    },
    {
      id: 'guardrails',
      num: '4',
      title: 'Garde-Fous & Sync',
      subtitle: 'Plafonds, Lignes Rouges & Envoi',
      icon: ShieldCheck,
    },
    {
      id: 'intendance',
      num: '5',
      title: 'Rapport Retour',
      subtitle: 'Bilan complet & journal scellé',
      icon: FileText,
    },
  ];

  const isMandateActive = Boolean(currentMandate?.active && !countdown?.expired);

  return (
    <div className="space-y-6 studio-enter pb-10">
      {/* Header & Live Status Hero */}
      <div
        className={`relative overflow-hidden rounded-2xl border p-6 transition-all duration-500 ${
          isMandateActive
            ? 'border-amber-300/90 dark:border-amber-700/80 bg-gradient-to-br from-amber-50 via-white to-sky-50 dark:from-amber-950/35 dark:via-slate-900 dark:to-sky-950/25 shadow-lg shadow-amber-500/10'
            : 'border-slate-200 dark:border-slate-800 bg-gradient-to-br from-white via-slate-50 to-sky-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/20 shadow-sm'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80">
              {isMandateActive ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                  <span className="text-amber-700 dark:text-amber-300">
                    Pilotage en Absence ACTIF · Synchronisé sur toutes les plateformes
                  </span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="text-slate-600 dark:text-slate-300">
                    Centre Unifié de Délégation, Absence & Accès Missions · {organizationName}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-sky-600 text-white flex items-center justify-center shadow-md shrink-0">
                <Plane className="w-5 h-5" />
              </span>
              <span>
                {uiMode === 'simple'
                  ? 'Délégation, Absence & Accès en votre absence'
                  : 'Gouvernance d’Absence, Délégation Multi-Agents & Accès Missions'}
              </span>
            </h1>

            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Partez en rendez-vous ou en voyage l’esprit tranquille : configurez exactement quels agents travaillent, qui valide les décisions sensibles, quels <strong>accès missions</strong> sont ouverts sur vos sites, réseaux, WhatsAds et PC, et retrouvez un bilan complet au retour.
            </p>
          </div>

          {/* Right Live Timer / Kill-Switch Card */}
          <div className="shrink-0 w-full lg:w-[340px] rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-950/80 p-4 space-y-3 shadow-sm">
            {isMandateActive && currentMandate ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 animate-spin" style={{ animationDuration: '8s' }} />
                    Compte à rebours
                  </span>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                    {currentMandate.emergencyFreezeKey}
                  </span>
                </div>

                <div className="font-mono-tabular text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {countdown?.text}
                </div>

                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-500 via-sky-500 to-emerald-500 transition-all duration-700"
                    style={{ width: `${countdown?.progressPct || 100}%` }}
                  />
                </div>

                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>Mode : <strong>{currentMandate.delegationType === 'full_autopilot' ? 'Autopilot 5/5' : currentMandate.delegationType === 'hybrid_risk' ? 'Hybride Équilibré' : 'Superviseur IA'}</strong></span>
                  <span>{(currentMandate.grantedAccessModules || []).filter((m) => m.enabled).length} accès ouverts</span>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={revoking}
                    onClick={handleRevokeMandate}
                    className="flex-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-50"
                  >
                    <PauseCircle className="w-4 h-4" />
                    <span>{revoking ? 'Arrêt...' : 'Arrêt d’urgence'}</span>
                  </button>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('agent_desk')}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Chat</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    Présence normale active
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">Synchronisé</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Vos agents demandent actuellement votre accord sur les actions sensibles. Configurez votre prochain départ ci-dessous en 4 étapes guidées.
                </p>
                <div className="grid grid-cols-3 gap-1.5 pt-1 text-center text-[10px]">
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">{activeAgents.length}</div>
                    <div className="text-slate-500">Agents IA</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">{cmsConnections.length}</div>
                    <div className="text-slate-500">Sites / CMS</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                    <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">{connectedDevices.length}</div>
                    <div className="text-slate-500">PC / Mobiles</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* One-Click Scenarios */}
        <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
            Modèles guidés 1-clic :
          </span>
          <button
            type="button"
            onClick={() => applyQuickScenario('meeting')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-sky-400 dark:hover:border-sky-500 text-slate-700 dark:text-slate-200 transition-all hover:-translate-y-0.5"
          >
            🤝 Rendez-vous 4h (Prudent)
          </button>
          <button
            type="button"
            onClick={() => applyQuickScenario('trip_hybrid')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 dark:hover:border-amber-500 text-slate-700 dark:text-slate-200 transition-all hover:-translate-y-0.5"
          >
            ✈️ Voyage 3 jours (Hybride Équilibré)
          </button>
          <button
            type="button"
            onClick={() => applyQuickScenario('press_room')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 text-slate-700 dark:text-slate-200 transition-all hover:-translate-y-0.5"
          >
            📰 Rédaction Presse 48h (CMS + Social)
          </button>
          <button
            type="button"
            onClick={() => applyQuickScenario('full_week')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500 text-slate-700 dark:text-slate-200 transition-all hover:-translate-y-0.5"
          >
            🚀 Mission 7 jours (Autopilot 5/5)
          </button>
        </div>
      </div>

      {/* Notices / Errors */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2 animate-fade-in">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between gap-2 animate-fade-in">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span>{notice}</span>
          </span>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('agent_desk')}
              className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 shrink-0"
            >
              Voir dans le Chat →
            </button>
          )}
        </div>
      )}

      {/* Guided Stepper Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {STEPS.map((st) => {
          const Icon = st.icon;
          const active = activeStep === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setActiveStep(st.id)}
              className={`group p-3 rounded-xl border text-left transition-all duration-200 ${
                active
                  ? 'border-sky-500 bg-sky-50/90 dark:bg-sky-950/50 shadow-sm ring-2 ring-sky-500/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-sky-100 dark:group-hover:bg-sky-900/40'
                  }`}
                >
                  {st.num}
                </span>
                <Icon className={`w-4 h-4 ${active ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400'}`} />
              </div>
              <div className="mt-2 font-bold text-xs text-slate-900 dark:text-slate-100">{st.title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{st.subtitle}</div>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="p-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="w-6 h-6 animate-spin text-sky-600" />
          <span className="text-xs font-medium">Chargement des délégations, accès et appareils connectés...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Main Interactive Wizard Panel */}
          <div className="xl:col-span-8 space-y-6">
            {/* STEP 1: SCOPE & TIMER */}
            {activeStep === 'scope_timer' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 animate-fade-in">
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Users className="w-5 h-5 text-sky-600" />
                      <span>Étape 1 — Qui continue de travailler pendant votre absence ?</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Sélectionnez l’ensemble de l’entreprise, une équipe précise ou un agent unique, puis fixez la durée exacte de votre absence.
                    </p>
                  </div>
                </div>

                {/* Target Scope Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setTargetScope('all_agents')}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      targetScope === 'all_agents'
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30 ring-2 ring-sky-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-xs text-slate-900 dark:text-slate-100">
                      <span>🏢 Toute l’entreprise</span>
                      {targetScope === 'all_agents' && <CheckCircle2 className="w-4 h-4 text-sky-600" />}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                      Tous les {activeAgents.length} postes actifs restent mobilisés 24/7 sous ce mandat.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargetScope('selected_agents')}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      targetScope === 'selected_agents'
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30 ring-2 ring-sky-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-xs text-slate-900 dark:text-slate-100">
                      <span>👥 Équipe choisie</span>
                      {targetScope === 'selected_agents' && <CheckCircle2 className="w-4 h-4 text-sky-600" />}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                      Cochez uniquement les agents autorisés (ex: CM + Assistant, sans le Comptable).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargetScope('single_agent')}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      targetScope === 'single_agent'
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30 ring-2 ring-sky-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-xs text-slate-900 dark:text-slate-100">
                      <span>👤 Un seul poste</span>
                      {targetScope === 'single_agent' && <CheckCircle2 className="w-4 h-4 text-sky-600" />}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                      Délégation ciblée sur un unique collaborateur IA clé.
                    </p>
                  </button>
                </div>

                {/* Multi-agent picker */}
                {targetScope === 'selected_agents' && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Cochez les agents couverts ({selectedAgentIds.length}/{activeAgents.length}) :
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeAgents.map((ag) => {
                        const checked = selectedAgentIds.includes(ag.id);
                        return (
                          <button
                            key={ag.id}
                            type="button"
                            onClick={() => handleToggleSelectedAgent(ag.id)}
                            className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                              checked
                                ? 'border-sky-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'border-slate-200 dark:border-slate-800 opacity-70 hover:opacity-100'
                            }`}
                          >
                            <div
                              className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                                checked
                                  ? 'bg-sky-600 border-sky-600 text-white'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {checked && <Check className="w-3.5 h-3.5" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold truncate">{ag.name}</div>
                              <div className="text-[11px] text-slate-500 truncate">{ag.roleTitle}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {targetScope === 'single_agent' && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 space-y-2">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      Poste concerné par le mandat :
                    </label>
                    <select
                      value={singleAgentId}
                      onChange={(e) => setSingleAgentId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                    >
                      {activeAgents.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {ag.name} — {ag.roleTitle} ({ag.department})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Duration & Custom Date */}
                <div className="space-y-3">
                  <label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-500" />
                    <span>Durée du minuteur d’absence (extinction automatique garantie)</span>
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setDurationMinutes(preset.minutes);
                          setDurationLabel(preset.label);
                          setCustomReturnLocal('');
                        }}
                        className={`px-3 py-2.5 rounded-xl border text-left text-xs font-semibold transition-all ${
                          durationMinutes === preset.minutes && !customReturnLocal
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 ring-2 ring-amber-500/20'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1 mb-1">
                        <Calendar className="w-3.5 h-3.5" />
                        Ou choisir date & heure exacte de retour :
                      </label>
                      <input
                        type="datetime-local"
                        value={customReturnLocal}
                        onChange={(e) => handleCustomDateChange(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                        Motif / Consigne générale pendant votre absence :
                      </label>
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Ex: Voyage d’affaires à Dakar — priorité devis & presse"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveStep('governance')}
                    className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-2 transition-all"
                  >
                    <span>Continuer : Chaîne de Décision</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: GOVERNANCE */}
            {activeStep === 'governance' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-indigo-600" />
                    <span>Étape 2 — Comment les décisions sont validées sans vous ?</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Choisissez le niveau d’autorité hiérarchique appliqué à tous vos agents pendant la durée du mandat.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {/* Supervisor Delegation */}
                  <button
                    type="button"
                    onClick={() => setDelegationType('supervisor_agent')}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      delegationType === 'supervisor_agent'
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-indigo-600" />
                        Option A — Délégation Hiérarchique à un Agent Superviseur
                      </span>
                      {delegationType === 'supervisor_agent' && <CheckCircle2 className="w-5 h-5 text-indigo-600" />}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                      Vos autres agents préparent factures, posts et articles, mais l’<strong>Agent Superviseur choisi</strong> (ex : Directeur Général ou Rédacteur en Chef) relit, contrôle la conformité et valide à votre place avant publication ou envoi.
                    </p>
                  </button>

                  {/* Hybrid Risk */}
                  <button
                    type="button"
                    onClick={() => setDelegationType('hybrid_risk')}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      delegationType === 'hybrid_risk'
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30 ring-2 ring-sky-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-sky-600" />
                        Option B — Mode Équilibré Hybride (Recommandé pour voyager)
                      </span>
                      {delegationType === 'hybrid_risk' && <CheckCircle2 className="w-5 h-5 text-sky-600" />}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                      Rapidité maximale sur les tâches courantes (risques A, B, C : réponses clients, articles standards, devis) et contrôle obligatoire du Superviseur IA pour les décisions sensibles D/E (budget WhatsAds, suppression/modification critique).
                    </p>
                  </button>

                  {/* Full Autopilot */}
                  <button
                    type="button"
                    onClick={() => setDelegationType('full_autopilot')}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      delegationType === 'full_autopilot'
                        ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Zap className="w-4 h-4 text-emerald-600" />
                        Option C — Pleins Pouvoirs Autonomes (Autopilot 5/5)
                      </span>
                      {delegationType === 'full_autopilot' && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                      Chaque agent autorisé s’auto-valide et exécute immédiatement 24/7 sans aucune file d’attente, strictement encadré par vos <strong>Accès Missions accordés</strong> (Étape 3), votre plafond financier et vos lignes rouges.
                    </p>
                  </button>
                </div>

                {(delegationType === 'supervisor_agent' || delegationType === 'hybrid_risk') && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Bot className="w-4 h-4 text-indigo-500" />
                      <span>Désigner votre Agent Superviseur signataire pendant l’absence :</span>
                    </label>
                    <select
                      value={supervisorAgentId}
                      onChange={(e) => setSupervisorAgentId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                    >
                      {activeAgents.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {ag.name} — {ag.roleTitle} ({ag.department})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveStep('scope_timer')}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    ← Retour
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStep('mission_access')}
                    className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-2"
                  >
                    <span>Continuer : Accorder les Accès Missions</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: GRANULAR MISSION ACCESS GRANTS */}
            {activeStep === 'mission_access' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 animate-fade-in">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Unlock className="w-5 h-5 text-emerald-600" />
                      <span>Étape 3 — Accès accordés pour les missions en absence</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Accordez ou bloquez avec précision les accès sur chaque plateforme, site web, réseau social, campagne WhatsAds ou ordinateur connecté.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => applyAccessPreset('full_autonomous')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold hover:bg-emerald-100"
                    >
                      Tout ouvrir (Autonome)
                    </button>
                    <button
                      type="button"
                      onClick={() => applyAccessPreset('balanced_drafts')}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-[11px] font-bold hover:bg-sky-100"
                    >
                      Mode Prudent (Brouillons)
                    </button>
                  </div>
                </div>

                {/* 8 Mission Access Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {accessModules.map((mod) => {
                    const Icon = getDomainIcon(mod.domain);
                    const connectedCount =
                      mod.domain === 'cms_websites'
                        ? cmsConnections.filter(
                            (c) =>
                              c.provider !== 'whatsapp' &&
                              c.provider !== 'telegram' &&
                              c.provider !== 'email_smtp',
                          ).length
                        : mod.domain === 'pc_mobile_software'
                          ? connectedDevices.length
                          : mod.domain === 'messaging_crm'
                            ? cmsConnections.filter(
                                (c) =>
                                  c.provider === 'whatsapp' ||
                                  c.provider === 'telegram' ||
                                  c.provider === 'email_smtp',
                              ).length
                            : 0;

                    return (
                      <div
                        key={mod.domain}
                        className={`p-4 rounded-xl border transition-all duration-200 flex flex-col justify-between gap-3 ${
                          mod.enabled
                            ? 'border-emerald-400/80 dark:border-emerald-700/80 bg-emerald-50/35 dark:bg-emerald-950/20 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 opacity-80'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                  mod.enabled
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                  {mod.label}
                                </div>
                                {connectedCount > 0 && (
                                  <span className="inline-block mt-0.5 text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                                    {connectedCount} ressource(s) connectée(s)
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Switch Toggle */}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={mod.enabled}
                              onClick={() => toggleAccessModule(mod.domain)}
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                                mod.enabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                                  mod.enabled ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>

                          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                            {mod.description}
                          </p>

                          {mod.examples && mod.examples.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {mod.examples.map((ex) => (
                                <span
                                  key={ex}
                                  className="px-2 py-0.5 rounded bg-white/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-[10px] text-slate-600 dark:text-slate-300"
                                >
                                  {ex}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Granular Level Segmented Selector */}
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
                          {mod.enabled ? (
                            <div className="grid grid-cols-3 gap-1">
                              {(
                                [
                                  { id: 'read_only', label: '👁️ Lecture' },
                                  { id: 'draft_and_prepare', label: '📝 Brouillon' },
                                  { id: 'full_execute', label: '⚡ Autonome' },
                                ] as Array<{ id: AbsenceAccessLevel; label: string }>
                              ).map((lvl) => (
                                <button
                                  key={lvl.id}
                                  type="button"
                                  onClick={() => setAccessLevel(mod.domain, lvl.id)}
                                  className={`px-2 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                                    mod.level === lvl.id
                                      ? lvl.id === 'full_execute'
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : lvl.id === 'draft_and_prepare'
                                          ? 'bg-sky-600 text-white shadow-xs'
                                          : 'bg-slate-700 text-white shadow-xs'
                                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-400'
                                  }`}
                                >
                                  {lvl.label}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                              <Lock className="w-3.5 h-3.5" />
                              <span>Accès bloqué pendant votre absence</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Cross-Platform Synchronization Box */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Cpu className="w-4 h-4 text-sky-600" />
                    <span>Synchronisation Multi-Plateformes (Appareils & Sites Web)</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={syncDevices}
                          onChange={(e) => setSyncDevices(e.target.checked)}
                          className="rounded border-slate-300 text-sky-600"
                        />
                        <span>Synchroniser mes Appareils Compagnons ({connectedDevices.length})</span>
                      </label>
                      {syncDevices && (
                        <select
                          value={deviceScope}
                          onChange={(e) => setDeviceScope(e.target.value as any)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                        >
                          <option value="selected_apps">Logiciels & dossiers autorisés uniquement (avec Snapshot)</option>
                          <option value="full_workspace">Espace de travail complet sur les appareils liés</option>
                          <option value="none">Ne pas toucher aux PC / Mobiles pendant l’absence</option>
                        </select>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">
                        Régime des Sites Web / CMS connectés ({cmsConnections.length}) :
                      </label>
                      <select
                        value={cmsAutopilotMode}
                        onChange={(e) => setCmsAutopilotMode(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                      >
                        <option value="semi_autonomous">Semi-Autonome (Préparer & valider selon le superviseur)</option>
                        <option value="autopilot">Autopilot Direct (Publication & mises à jour automatiques)</option>
                        <option value="keep">Conserver le réglage actuel de chaque site</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveStep('governance')}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    ← Retour
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStep('guardrails')}
                    className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-2"
                  >
                    <span>Continuer : Garde-Fous & Activation</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: GUARDRAILS & ACTIVATION */}
            {activeStep === 'guardrails' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 animate-fade-in">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-amber-600" />
                    <span>Étape 4 — Plafonds Financiers, Lignes Rouges & Activation Globale</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Définissez les limites inviolables que même l’Autopilot 5/5 ne pourra jamais dépasser, puis synchronisez partout en un clic.
                  </p>
                </div>

                {/* Budget Cap & Permissions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      Plafond de dépense maximal ({currency}) :
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="5000"
                      value={maxBudgetMinor}
                      onChange={(e) => setMaxBudgetMinor(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold"
                    />
                    <div className="text-[11px] text-slate-500">
                      Montant plafonné :{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {formatCurrencyAmount(Math.max(0, maxBudgetMinor), currency as SupportedCurrency, language)}
                      </strong>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Autorisations Spécifiques Complémentaires
                    </div>
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowVaultUploadAndExport}
                        onChange={(e) => setAllowVaultUploadAndExport(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-sky-600"
                      />
                      <span>Autoriser la lecture/écriture des livrables PDF, Word et Excel dans le Coffre Documentaire.</span>
                    </label>
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowWhatsAdsSpend}
                        onChange={(e) => setAllowWhatsAdsSpend(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-sky-600"
                      />
                      <span>Autoriser le déclenchement de boosts WhatsAds dans la limite du plafond ci-contre.</span>
                    </label>
                  </div>
                </div>

                {/* Blackout Red Lines */}
                <div className="space-y-3">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-rose-500" />
                    <span>Lignes Rouges Absolues (Verrouillées en permanence)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(Object.keys(RED_LINE_LABELS) as AbsenceRedLineKey[]).map((key) => {
                      const active = blackoutRedLines.includes(key);
                      const info = RED_LINE_LABELS[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleToggleRedLine(key)}
                          className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
                            active
                              ? 'border-rose-300 dark:border-rose-800/80 bg-rose-50/40 dark:bg-rose-950/20'
                              : 'border-slate-200 dark:border-slate-800 opacity-65'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                              active ? 'bg-rose-600 text-white' : 'border border-slate-400'
                            }`}
                          >
                            {active && <Lock className="w-3 h-3" />}
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{info.title}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{info.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveStep('mission_access')}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    ← Retour aux Accès
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleActivateAndSync}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 via-sky-600 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white text-xs font-extrabold shadow-lg shadow-sky-600/20 inline-flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
                  >
                    <Rocket className="w-4 h-4" />
                    <span>
                      {saving
                        ? 'Synchronisation sur toutes les plateformes...'
                        : isMandateActive
                          ? 'Mettre à jour & Synchroniser Partout'
                          : 'Activer le Mandat & Synchroniser Partout'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* STEP 5: INTENDANCE RETURN REPORT */}
            {activeStep === 'intendance' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 animate-fade-in">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <FileText className="w-5 h-5 text-sky-600" />
                      <span>Rapport d’Intendance au Retour & Journal Scellé</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Tout ce que vos agents IA, vos connecteurs web et vos PC/Mobiles ont accompli pendant la période d’absence.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadUnifiedState()}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Actualiser</span>
                  </button>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 font-medium">Événements audités</div>
                    <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                      {intendanceReport?.actionsCount ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 font-medium">Missions terminées</div>
                    <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                      {intendanceReport?.missionsCompletedCount ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 font-medium">Validés par délégation</div>
                    <div className="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
                      {intendanceReport?.approvedByDelegationCount ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 font-medium">Actions PC & Sites</div>
                    <div className="text-xl font-extrabold text-sky-600 dark:text-sky-400 mt-1">
                      {(intendanceReport?.softwareActionsCount ?? 0) + (intendanceReport?.syncedConnectorsCount ?? 0)}
                    </div>
                  </div>
                </div>

                {/* Recent Audit Events */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Dernières opérations tracées sur la période :
                  </div>
                  {!intendanceReport?.recentEvents?.length ? (
                    <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                      Aucune opération enregistrée sur la période du mandat actuel.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                      {intendanceReport.recentEvents.map((ev) => (
                        <div key={ev.id} className="p-3 flex items-center justify-between gap-3 text-xs bg-white dark:bg-slate-900">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{ev.summary}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                              <span className="font-mono">{ev.action}</span>
                              <span>·</span>
                              <span>Risque {ev.riskClass}</span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                ev.decision === 'approved'
                                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {ev.decision}
                            </span>
                            <div className="text-[10px] text-slate-400 mt-1">
                              {new Date(ev.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Live Summary & Multi-Platform Sync Preview */}
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 sticky top-6">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Database className="w-4 h-4 text-sky-600" />
                  <span>Récapitulatif Synchronisé</span>
                </h3>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    isMandateActive
                      ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isMandateActive ? 'ACTIF' : 'BROUILLON'}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-slate-500">Périmètre</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {targetScope === 'all_agents'
                      ? `Tous (${activeAgents.length})`
                      : targetScope === 'selected_agents'
                        ? `${selectedAgentIds.length} choisi(s)`
                        : activeAgents.find((a) => a.id === singleAgentId)?.name || '1 agent'}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-slate-500">Décision</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {delegationType === 'full_autopilot'
                      ? 'Autopilot 5/5'
                      : delegationType === 'hybrid_risk'
                        ? 'Hybride Équilibré'
                        : 'Superviseur IA'}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-slate-500">Durée</span>
                  <span className="font-bold text-amber-700 dark:text-amber-300">{durationLabel}</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-slate-500">Accès Missions ouverts</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {enabledAccessCount} / {accessModules.length} domaines
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-slate-500">Plafond financier</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {formatCurrencyAmount(Math.max(0, maxBudgetMinor), currency as SupportedCurrency, language)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Accès actifs en absence :
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {accessModules
                    .filter((m) => m.enabled)
                    .map((m) => (
                      <span
                        key={m.domain}
                        className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300"
                      >
                        ✓ {m.label.split(',')[0]} ({m.level === 'full_execute' ? 'Auto' : m.level === 'draft_and_prepare' ? 'Brouillon' : 'Lecture'})
                      </span>
                    ))}
                  {enabledAccessCount === 0 && (
                    <span className="text-[11px] text-slate-400 italic">Aucun domaine externe activé</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={handleActivateAndSync}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 via-sky-600 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white text-xs font-extrabold shadow-md inline-flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{saving ? 'Enregistrement...' : isMandateActive ? 'Enregistrer & Synchroniser' : 'Activer & Synchroniser Partout'}</span>
              </button>

              {onNavigate && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('agent_desk')}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    💬 Aller au Chat IA
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('runtime')}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    💻 Appareils & Sites
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
