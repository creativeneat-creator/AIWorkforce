import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Globe2,
  Laptop,
  Megaphone,
  MessageSquare,
  Plane,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import type {
  AbsenceAccessDomain,
  AbsenceMissionAccessGrant,
  AgentRecord,
  OrgAbsenceDelegationMandate,
  SupportedLanguage,
} from '../shared/types.ts';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency.ts';

interface AgentDeskAbsenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeAgent: AgentRecord | null;
  allAgents: AgentRecord[];
  organizationId: string;
  currency: string;
  language: SupportedLanguage;
  currentMandate: OrgAbsenceDelegationMandate | null;
  onOpenFullCenter?: () => void;
  onSaveMandate: (mandateData: {
    targetScope: 'single_agent' | 'all_agents' | 'selected_agents';
    agentId?: string | null;
    delegationType: 'supervisor_agent' | 'full_autopilot' | 'hybrid_risk';
    supervisorAgentId?: string | null;
    durationMinutes: number;
    durationLabel: string;
    reason: string;
    maxBudgetMinor: number;
    grantedAccessModules?: AbsenceMissionAccessGrant[];
    syncDevices?: boolean;
    deviceScope?: 'none' | 'selected_apps' | 'full_workspace';
    cmsAutopilotMode?: 'keep' | 'semi_autonomous' | 'autopilot';
    allowWhatsAdsSpend?: boolean;
  }) => Promise<void>;
  onRevokeMandate: () => Promise<void>;
}

const DURATION_PRESETS = [
  { label: '4 heures (Rendez-vous / Réunion)', minutes: 240 },
  { label: '8 heures (Journée de travail)', minutes: 480 },
  { label: '24 heures (Déplacement 1 jour)', minutes: 1440 },
  { label: '48 heures (Week-end / 2 jours)', minutes: 2880 },
  { label: '3 jours (Voyage d’affaires)', minutes: 4320 },
  { label: '7 jours (Mission / Voyage long)', minutes: 10080 },
];

const QUICK_ACCESS_DOMAINS: Array<{
  domain: AbsenceAccessDomain;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { domain: 'cms_websites', label: 'Sites Web & CMS', shortDesc: 'Publier / mettre à jour', icon: Globe2 },
  { domain: 'social_publishing', label: 'Réseaux Sociaux', shortDesc: 'Poster & modérer', icon: Share2 },
  { domain: 'messaging_crm', label: 'WhatsApp & E-mails', shortDesc: 'Répondre aux clients', icon: MessageSquare },
  { domain: 'whatsads_campaigns', label: 'Pubs WhatsAds', shortDesc: 'Lancer dans le plafond', icon: Megaphone },
  { domain: 'pc_mobile_software', label: 'PC / Mac & Logiciels', shortDesc: 'Automatiser dossiers', icon: Laptop },
];

const DEFAULT_MODULES: AbsenceMissionAccessGrant[] = [
  {
    domain: 'proactive_missions',
    label: 'Missions Proactives & Essaims 24/7',
    description: 'Veille et synthèses automatiques.',
    enabled: true,
    level: 'full_execute',
    riskCap: 'B',
  },
  {
    domain: 'vault_documents',
    label: 'Coffre Documentaire, Factures & Devis',
    description: 'Lecture/export PDF, Word, Excel.',
    enabled: true,
    level: 'full_execute',
    riskCap: 'B',
  },
  {
    domain: 'cms_websites',
    label: 'Sites Web, Blogs & Boutiques (CMS)',
    description: 'Rédaction, fiches produits, stock et articles.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
  },
  {
    domain: 'social_publishing',
    label: 'Réseaux Sociaux & Communautés',
    description: 'Publication programmée et modération.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
  },
  {
    domain: 'messaging_crm',
    label: 'Messagerie Client (WhatsApp & E-mails)',
    description: 'Réponse directe et devis chiffrés.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
  },
  {
    domain: 'whatsads_campaigns',
    label: 'Publicités WhatsAds & Budget Wallet',
    description: 'Annonces et boosts dans le plafond fixé.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
  },
  {
    domain: 'pc_mobile_software',
    label: 'Logiciels PC, Mac & Appareils Compagnons',
    description: 'Manipulation encadrée avec point de restauration.',
    enabled: false,
    level: 'draft_and_prepare',
    riskCap: 'C',
  },
  {
    domain: 'seo_dev_patches',
    label: 'Atelier SEO & Correctifs Techniques',
    description: 'Audits et correctifs staging.',
    enabled: true,
    level: 'draft_and_prepare',
    riskCap: 'B',
  },
];

export const AgentDeskAbsenceModal: React.FC<AgentDeskAbsenceModalProps> = ({
  isOpen,
  onClose,
  activeAgent,
  allAgents,
  currency,
  language,
  currentMandate,
  onOpenFullCenter,
  onSaveMandate,
  onRevokeMandate,
}) => {
  const [targetScope, setTargetScope] = useState<'single_agent' | 'all_agents'>(
    currentMandate?.targetScope === 'single_agent' ? 'single_agent' : 'all_agents',
  );
  const [delegationType, setDelegationType] = useState<'supervisor_agent' | 'full_autopilot' | 'hybrid_risk'>(
    currentMandate?.delegationType || 'hybrid_risk',
  );
  const [selectedDuration, setSelectedDuration] = useState<number>(
    currentMandate?.durationMinutes || 4320,
  );
  const [supervisorAgentId, setSupervisorAgentId] = useState<string>(
    currentMandate?.supervisorAgentId ||
      allAgents.find((a) => a.id !== activeAgent?.id && /(directeur|responsable|chef|superviseur|lead|manager)/i.test(`${a.roleTitle} ${a.name}`))?.id ||
      allAgents.find((a) => a.id !== activeAgent?.id)?.id ||
      '',
  );
  const [maxBudgetMinor, setMaxBudgetMinor] = useState<number>(
    currentMandate?.maxBudgetMinor ?? 50000,
  );
  const [reason, setReason] = useState<string>(
    currentMandate?.reason || 'Voyage d’affaires & déplacement hors-ligne',
  );
  const [accessModules, setAccessModules] = useState<AbsenceMissionAccessGrant[]>(
    currentMandate?.grantedAccessModules?.length ? currentMandate.grantedAccessModules : DEFAULT_MODULES,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (currentMandate) {
      setTargetScope(currentMandate.targetScope === 'single_agent' ? 'single_agent' : 'all_agents');
      setDelegationType(currentMandate.delegationType || 'hybrid_risk');
      setSelectedDuration(currentMandate.durationMinutes || 4320);
      if (currentMandate.supervisorAgentId) setSupervisorAgentId(currentMandate.supervisorAgentId);
      setMaxBudgetMinor(currentMandate.maxBudgetMinor ?? 50000);
      setReason(currentMandate.reason || 'Voyage d’affaires & déplacement hors-ligne');
      if (Array.isArray(currentMandate.grantedAccessModules) && currentMandate.grantedAccessModules.length > 0) {
        const byDomain = new Map(currentMandate.grantedAccessModules.map((g) => [g.domain, g]));
        setAccessModules(DEFAULT_MODULES.map((d) => byDomain.get(d.domain) || d));
      }
    }
  }, [currentMandate, isOpen]);

  if (!isOpen) return null;

  const isActive = Boolean(currentMandate?.active);

  const selectedPreset =
    DURATION_PRESETS.find((p) => p.minutes === selectedDuration) || {
      label: currentMandate?.durationLabel || `${Math.round(selectedDuration / 60)} heures`,
      minutes: selectedDuration,
    };

  const toggleDomainAccess = (domain: AbsenceAccessDomain) => {
    setAccessModules((prev) =>
      prev.map((m) =>
        m.domain === domain
          ? {
              ...m,
              enabled: !m.enabled,
              level: !m.enabled && delegationType === 'full_autopilot' ? 'full_execute' : m.level,
            }
          : m,
      ),
    );
  };

  const handleActivate = async () => {
    try {
      setIsSubmitting(true);
      setError(null);
      const pcEnabled = accessModules.some((m) => m.domain === 'pc_mobile_software' && m.enabled);
      const cmsEnabled = accessModules.some((m) => m.domain === 'cms_websites' && m.enabled);
      const adsEnabled = accessModules.some((m) => m.domain === 'whatsads_campaigns' && m.enabled);

      await onSaveMandate({
        targetScope,
        agentId: targetScope === 'single_agent' ? activeAgent?.id || null : null,
        delegationType,
        supervisorAgentId: delegationType !== 'full_autopilot' ? supervisorAgentId || null : null,
        durationMinutes: selectedDuration,
        durationLabel: selectedPreset.label,
        reason: reason.trim() || 'Absence / Déplacement du patron',
        maxBudgetMinor: Math.max(0, Number(maxBudgetMinor) || 0),
        grantedAccessModules: accessModules,
        syncDevices: pcEnabled,
        deviceScope: pcEnabled ? 'selected_apps' : 'none',
        cmsAutopilotMode: cmsEnabled
          ? delegationType === 'full_autopilot'
            ? 'autopilot'
            : 'semi_autonomous'
          : 'keep',
        allowWhatsAdsSpend: adsEnabled,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erreur activation du mandat.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevoke = async () => {
    try {
      setIsSubmitting(true);
      setError(null);
      await onRevokeMandate();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erreur révocation du mandat.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-amber-500/10 via-sky-500/10 to-transparent flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold shrink-0">
              <Plane className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                Mandat d’Absence, Délégation & Accès Missions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Synchronisé instantanément avec votre Centre Complet Délégation & Absence et vos appareils.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {onOpenFullCenter && (
              <button
                type="button"
                onClick={onOpenFullCenter}
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-[11px] font-bold hover:bg-sky-100"
              >
                <span>Centre Complet</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700 dark:text-slate-300">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Active Mandate Status Banner */}
          {isActive && currentMandate && (
            <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-700/80 bg-amber-50/80 dark:bg-amber-950/30 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300 text-xs">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  MANDAT D’ABSENCE ACTIF ({currentMandate.durationLabel})
                </span>
                <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
                  Arrêt d’urgence : {currentMandate.emergencyFreezeKey}
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {currentMandate.delegationType === 'supervisor_agent'
                  ? `Validations déléguées à : ${currentMandate.supervisorAgentName || 'Agent Superviseur'}.`
                  : currentMandate.delegationType === 'hybrid_risk'
                    ? `Mode Hybride Équilibré (A–C autonomes · D/E validés par ${currentMandate.supervisorAgentName || 'Superviseur'}).`
                    : 'Mode Pleins Pouvoirs Autonomes (Autopilot 5/5) actif.'}
              </p>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                <span>Fin : <strong>{new Date(currentMandate.expiresAt).toLocaleString('fr-FR')}</strong></span>
                <span>Plafond : <strong>{formatCurrencyAmount(currentMandate.maxBudgetMinor, currency as SupportedCurrency, language)}</strong></span>
              </div>
            </div>
          )}

          {/* 1. Target Scope */}
          <div className="space-y-2">
            <label className="font-semibold text-slate-900 dark:text-slate-100">
              1. Périmètre de la délégation
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTargetScope('all_agents')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  targetScope === 'all_agents'
                    ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 ring-2 ring-sky-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>🏢 Toute l’entreprise (Tous les agents)</span>
                  {targetScope === 'all_agents' && <CheckCircle2 className="w-4 h-4 text-sky-500" />}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Tous vos postes actifs produisent et assurent la continuité 24/7.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setTargetScope('single_agent')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  targetScope === 'single_agent'
                    ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 ring-2 ring-sky-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>👤 Uniquement {activeAgent?.name || 'cet agent'}</span>
                  {targetScope === 'single_agent' && <CheckCircle2 className="w-4 h-4 text-sky-500" />}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Délégation limitée à la conversation en cours.
                </p>
              </button>
            </div>
          </div>

          {/* 2. Delegation Type */}
          <div className="space-y-2">
            <label className="font-semibold text-slate-900 dark:text-slate-100">
              2. Gouvernance pendant votre absence
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setDelegationType('supervisor_agent')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  delegationType === 'supervisor_agent'
                    ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-900 dark:text-indigo-200 ring-2 ring-indigo-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-[11px] flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
                    Superviseur IA
                  </span>
                  {delegationType === 'supervisor_agent' && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500" />}
                </div>
                <p className="mt-1 text-[10px] text-slate-500">Un chef IA valide tout.</p>
              </button>

              <button
                type="button"
                onClick={() => setDelegationType('hybrid_risk')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  delegationType === 'hybrid_risk'
                    ? 'border-sky-500 bg-sky-50/50 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 ring-2 ring-sky-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-[11px] flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-sky-500" />
                    Hybride Équilibré
                  </span>
                  {delegationType === 'hybrid_risk' && <CheckCircle2 className="w-3.5 h-3.5 text-sky-500" />}
                </div>
                <p className="mt-1 text-[10px] text-slate-500">Courant auto · Risques supervisés.</p>
              </button>

              <button
                type="button"
                onClick={() => setDelegationType('full_autopilot')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  delegationType === 'full_autopilot'
                    ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-[11px] flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-emerald-500" />
                    Autopilot 5/5
                  </span>
                  {delegationType === 'full_autopilot' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                </div>
                <p className="mt-1 text-[10px] text-slate-500">Auto-validation directe.</p>
              </button>
            </div>

            {delegationType !== 'full_autopilot' && (
              <div className="mt-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                  Agent Superviseur qui valide à votre place :
                </label>
                <select
                  value={supervisorAgentId}
                  onChange={(e) => setSupervisorAgentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-slate-100"
                >
                  {allAgents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} · {ag.roleTitle} ({ag.department})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 3. Quick Mission Access Grants */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Unlock className="w-4 h-4 text-emerald-500" />
                <span>3. Accès accordés pour les missions en absence</span>
              </label>
              {onOpenFullCenter && (
                <button
                  type="button"
                  onClick={onOpenFullCenter}
                  className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Matrice avancée (8 domaines) →
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {QUICK_ACCESS_DOMAINS.map((item) => {
                const mod = accessModules.find((m) => m.domain === item.domain);
                const enabled = Boolean(mod?.enabled);
                const Icon = item.icon;
                return (
                  <button
                    key={item.domain}
                    type="button"
                    onClick={() => toggleDomainAccess(item.domain)}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all ${
                      enabled
                        ? 'border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${enabled ? 'text-emerald-600' : 'text-slate-400'}`} />
                      <div className="min-w-0">
                        <div className="font-bold text-[11px] truncate">{item.label}</div>
                        <div className="text-[10px] text-slate-500 truncate">{item.shortDesc}</div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        enabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {enabled ? 'OUVERT' : 'BLOQUÉ'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Duration & Timer */}
          <div className="space-y-2">
            <label className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>4. Durée de votre absence</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DURATION_PRESETS.map((preset) => (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => setSelectedDuration(preset.minutes)}
                  className={`px-3 py-2 rounded-lg border text-left text-[11px] font-semibold transition-all ${
                    selectedDuration === preset.minutes
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 5. Safety Guardrails & Budget */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 text-xs">
              <ShieldAlert className="w-4 h-4 text-emerald-500" />
              <span>5. Plafond financier & Motif</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-1">
                  Plafond dépenses autorisé ({currency}) :
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={maxBudgetMinor}
                    onChange={(e) => setMaxBudgetMinor(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  />
                  <span className="absolute right-3 top-2 text-xs font-bold text-slate-400">
                    {currency}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-1">
                  Motif ou consigne du mandat :
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex: Voyage d’affaires à Abidjan"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3">
          {isActive ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleRevoke}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm inline-flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Révoquer l’Absence</span>
            </button>
          ) : (
            <div className="text-[11px] text-slate-400">
              Synchronisé avec le Centre Délégation & Absence et vos appareils.
            </div>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold"
            >
              Fermer
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleActivate}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 via-sky-600 to-indigo-600 hover:from-amber-600 hover:to-indigo-700 text-white text-xs font-bold shadow-md inline-flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
            >
              <Plane className="w-4 h-4" />
              <span>{isActive ? 'Mettre à jour & Sync' : 'Activer & Synchroniser'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
