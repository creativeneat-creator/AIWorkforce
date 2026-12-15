import React, { useEffect, useState } from 'react';
import { CalendarClock, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import type {
  AgentRecord,
  AgentSchedule,
  PermissionPolicy,
  SupportedLanguage,
  UiMode,
} from '../shared/types';
import { RISK_LABELS } from '../lib/i18n';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';

interface PermissionsViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  agents: AgentRecord[];
  permissions: PermissionPolicy[];
  onRefresh: () => Promise<void>;
}

export const PermissionsView: React.FC<PermissionsViewProps> = ({
  uiMode,
  language,
  organizationId,
  agents,
  permissions,
  onRefresh,
}) => {
  const [agentId, setAgentId] = useState(agents[0]?.id || '');
  const [ruleText, setRuleText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!agentId && agents[0]) setAgentId(agents[0].id);
  }, [agents, agentId]);

  async function handleCompilePermission(e: React.FormEvent) {
    e.preventDefault();
    if (!agentId || !ruleText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const agent = agents.find((a) => a.id === agentId);
      await apiFetch('/api/permissions/compile', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId,
          agentRole: agent?.roleTitle || 'Agent',
          naturalLanguageRule: ruleText.trim(),
          language,
          save: true,
        }),
      });
      setRuleText('');
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de compiler la règle.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRevoke(policyId: string) {
    setError(null);
    try {
      await apiFetch(`/api/permissions/${policyId}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      await onRefresh();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la révocation.');
    }
  }

  return (
    <div className="space-y-8 studio-enter">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Définir ce que chaque agent a le droit de faire'
            : 'Universal Permission Center · Compilateur NL & Matrice A→E'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Décrivez la règle en langage courant : la plateforme la traduit en autorisation précise, évalue la classe de risque et impose votre accord pour toute action sensible.
        </p>
      </div>

      <form
        onSubmit={handleCompilePermission}
        className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Agent concerné
            </label>
            <select
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {agents.length === 0 && <option value="">Créez d’abord un agent</option>}
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.roleTitle})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Règle souhaitée en langage simple
            </label>
            <input
              type="text"
              value={ruleText}
              onChange={(e) => setRuleText(e.target.value)}
              placeholder="Ex. : Peut préparer les articles WordPress en brouillon, mais doit me demander avant toute publication"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading || !agentId || !ruleText.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {loading ? 'Analyse de la règle...' : 'Appliquer la règle'}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
        {permissions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Aucune règle d’accès configurée. Par défaut, les actions externes ou sensibles restent bloquées jusqu’à votre autorisation.
          </div>
        ) : (
          permissions.map((perm) => {
            const agent = agents.find((a) => a.id === perm.agentId);
            const revoked = Boolean(perm.revokedAt);
            return (
              <div
                key={perm.id}
                className={`p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  revoked ? 'opacity-60' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {agent?.name || 'Agent'} · {perm.scopeTarget}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{perm.compiledSummary}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {uiMode === 'simple'
                      ? RISK_LABELS[perm.riskClass]?.simple
                      : `${RISK_LABELS[perm.riskClass]?.expert} · Niveaux : ${perm.accessLevels.join(', ')} · Portée : ${perm.scopeType}`}
                    {perm.requiresExplicitApproval ? ' · Validation humaine requise' : ''}
                  </p>
                </div>
                <div className="shrink-0">
                  {revoked ? (
                    <span className="text-xs font-medium text-red-600 dark:text-red-400">
                      Révoquée
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRevoke(perm.id)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Révoquer
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

interface SchedulesViewProps {
  uiMode: UiMode;
  organizationId: string;
  agents: AgentRecord[];
  schedules: AgentSchedule[];
  onRefresh: () => Promise<void>;
}

const WEEK_DAYS = [
  { id: 'mon', label: 'Lun' },
  { id: 'tue', label: 'Mar' },
  { id: 'wed', label: 'Mer' },
  { id: 'thu', label: 'Jeu' },
  { id: 'fri', label: 'Ven' },
  { id: 'sat', label: 'Sam' },
  { id: 'sun', label: 'Dim' },
];

export const SchedulesView: React.FC<SchedulesViewProps> = ({
  uiMode,
  organizationId,
  agents,
  schedules,
  onRefresh,
}) => {
  const [agentId, setAgentId] = useState(agents[0]?.id || '');
  const current = schedules.find((s) => s.agentId === agentId);

  const [timezone, setTimezone] = useState(current?.timezone || 'Europe/Paris');
  const [workDays, setWorkDays] = useState<string[]>(
    current?.workDays || ['mon', 'tue', 'wed', 'thu', 'fri'],
  );
  const [startTime, setStartTime] = useState(current?.startTime || '09:00');
  const [endTime, setEndTime] = useState(current?.endTime || '18:00');
  const [availabilityMode, setAvailabilityMode] = useState<AgentSchedule['availabilityMode']>(
    current?.availabilityMode || 'business_hours',
  );
  const [machineBudget, setMachineBudget] = useState<number>(current?.machineExecBudgetMin || 120);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!agentId && agents[0]) setAgentId(agents[0].id);
  }, [agents, agentId]);

  useEffect(() => {
    const found = schedules.find((s) => s.agentId === agentId);
    if (found) {
      setTimezone(found.timezone);
      setWorkDays(found.workDays);
      setStartTime(found.startTime);
      setEndTime(found.endTime);
      setAvailabilityMode(found.availabilityMode);
      setMachineBudget(found.machineExecBudgetMin);
    }
  }, [agentId, schedules]);

  function toggleDay(dayId: string) {
    setWorkDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!agentId) return;
    setSaving(true);
    setSavedMsg(null);
    setSaveError(null);
    try {
      await apiFetch(`/api/schedules/${agentId}`, {
        method: 'PUT',
        body: JSON.stringify({
          organizationId,
          timezone,
          workDays,
          startTime,
          endTime,
          availabilityMode,
          machineExecBudgetMin: machineBudget,
        }),
      });
      await onRefresh();
      setSavedMsg('Horaire enregistré.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setSaveError(err?.message || 'Impossible d’enregistrer les horaires de cet agent.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8 studio-enter">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Horaires de présence et budget d’exécution'
            : 'Universal Work Schedule · Disponibilité & Quotas'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Distingue clairement les plages de disponibilité professionnelle (fuseau, jours, pauses) du temps maximal d’exécution machine quotidien.
        </p>
      </div>

      {saveError && (
        <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
          {saveError}
        </div>
      )}

      {agents.length === 0 ? (
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
          Créez un agent avant de configurer ses horaires de travail.
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Agent
              </label>
              <select
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Mode de présence
              </label>
              <select
                value={availabilityMode}
                onChange={(e) =>
                  setAvailabilityMode(e.target.value as AgentSchedule['availabilityMode'])
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="business_hours">Heures de bureau configurées</option>
                <option value="continuous">Veille continue (24/7 encadrée)</option>
                <option value="on_demand">À la demande uniquement</option>
                <option value="scheduled_only">Missions planifiées uniquement</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Fuseau horaire
              </label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Jours de travail actifs
            </label>
            <div className="flex flex-wrap gap-2">
              {WEEK_DAYS.map((d) => {
                const active = workDays.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDay(d.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'bg-sky-700 border-sky-700 text-white'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Début de service
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Fin de service
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Temps max d’exécution machine (min/jour)
              </label>
              <input
                type="number"
                min={10}
                max={1440}
                value={machineBudget}
                onChange={(e) => setMachineBudget(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-emerald-700 dark:text-emerald-400">{savedMsg}</span>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 text-white inline-flex items-center gap-2 whitespace-nowrap"
            >
              <CalendarClock className="w-4 h-4" />
              {saving ? 'Enregistrement...' : 'Enregistrer l’horaire'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
