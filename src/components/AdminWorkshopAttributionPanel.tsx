import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  FlaskConical,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { WORLD_DEPARTMENTS, WORLD_JOB_POSITIONS } from '../shared/worldWorkforceCatalog';
import {
  ALL_ASSIGNABLE_WORKSHOPS,
  DEFAULT_STUDIO_PRICING_MATRIX,
  DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
  DEFAULT_WORKSHOP_VISIBILITY,
  detectAllAutoWorkshopsForAgent,
  normalizeAttributionKey,
  normalizeWorkshopAttributionMatrix,
  resolveAgentWorkshops,
  type AssignableWorkshopId,
  type StudioPricingMatrix,
  type WorkshopAssignmentMode,
  type WorkshopAttributionMatrix,
  type WorkshopPlanTier,
  type WorkshopVisibilityScope,
} from '../shared/verticalStudios';

interface AttributionOrgItem {
  id: string;
  name: string;
  sector: string;
  country: string;
  planTier: string;
}

interface AttributionAgentItem {
  id: string;
  name: string;
  roleTitle: string;
  department: string;
  organizationId: string;
  professionId: string | null;
  status: string;
}

interface AdminWorkshopAttributionPanelProps {
  organizationId: string;
  currentPricingMatrix?: StudioPricingMatrix | null;
  onMatrixSaved?: (nextPricing: StudioPricingMatrix) => void;
}

type AttributionSubTab = 'by_role' | 'by_workshop' | 'by_department' | 'exceptions' | 'simulator';

const PLAN_TIER_OPTIONS: Array<{ id: WorkshopPlanTier; label: string }> = [
  { id: 'free', label: 'Tous forfaits (Gratuit inclus)' },
  { id: 'starter', label: 'Starter et +' },
  { id: 'pro', label: 'Pro et +' },
  { id: 'business', label: 'Business et +' },
  { id: 'business_plus', label: 'Business+ et +' },
  { id: 'enterprise', label: 'Enterprise uniquement' },
];

export const AdminWorkshopAttributionPanel: React.FC<AdminWorkshopAttributionPanelProps> = ({
  organizationId,
  currentPricingMatrix,
  onMatrixSaved,
}) => {
  const [subTab, setSubTab] = useState<AttributionSubTab>('by_role');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [matrix, setMatrix] = useState<WorkshopAttributionMatrix>(
    normalizeWorkshopAttributionMatrix(
      currentPricingMatrix?.workshopAttribution,
      DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
    ),
  );
  const [orgs, setOrgs] = useState<AttributionOrgItem[]>([]);
  const [agents, setAgents] = useState<AttributionAgentItem[]>([]);

  // Tab 1: By Role
  const [roleSearch, setRoleSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [selectedRoleKey, setSelectedRoleKey] = useState<string>(() =>
    normalizeAttributionKey(WORLD_JOB_POSITIONS[0]?.title || 'Tutrice Pédagogique Adaptative'),
  );
  const [selectedRoleLabel, setSelectedRoleLabel] = useState<string>(
    WORLD_JOB_POSITIONS[0]?.title || 'Tutrice Pédagogique Adaptative',
  );
  const [selectedRoleDept, setSelectedRoleDept] = useState<string>(
    WORLD_JOB_POSITIONS[0]?.department || 'Apprentissage',
  );
  const [customRoleInput, setCustomRoleInput] = useState('');

  // Tab 2: By Workshop
  const [selectedWorkshopId, setSelectedWorkshopId] = useState<AssignableWorkshopId>('fashion');
  const [workshopRoleFilter, setWorkshopRoleFilter] = useState('');

  // Tab 3: By Department
  const [selectedDeptName, setSelectedDeptName] = useState<string>(
    WORLD_DEPARTMENTS[0]?.name || 'Apprentissage',
  );

  // Tab 4: Exceptions (Org & Agent)
  const [exceptionOrgId, setExceptionOrgId] = useState('');
  const [exceptionAgentId, setExceptionAgentId] = useState('');

  // Tab 5: Simulator
  const [simRoleTitle, setSimRoleTitle] = useState('Tutrice Pédagogique Adaptative');
  const [simDept, setSimDept] = useState('Apprentissage');
  const [simOrgId, setSimOrgId] = useState('');
  const [simAgentId, setSimAgentId] = useState('');
  const [simPlanTier, setSimPlanTier] = useState<WorkshopPlanTier>('free');

  const loadAttributionData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        attribution: WorkshopAttributionMatrix;
        organizations: AttributionOrgItem[];
        agents: AttributionAgentItem[];
      }>(`/api/admin/super/workshop-attribution?organizationId=${encodeURIComponent(organizationId)}`, {
        skipConfirm: true,
      });
      if (res?.attribution) {
        setMatrix(normalizeWorkshopAttributionMatrix(res.attribution));
      }
      setOrgs(res?.organizations || []);
      setAgents(res?.agents || []);
      if (res?.organizations?.[0]?.id && !exceptionOrgId) {
        setExceptionOrgId(res.organizations[0].id);
      }
      if (res?.agents?.[0]?.id && !exceptionAgentId) {
        setExceptionAgentId(res.agents[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger la matrice d’attribution des ateliers.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadAttributionData();
  }, [loadAttributionData]);

  const handleSaveMatrix = async () => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const outcome = await confirmAndRunAction(
        {
          title: 'Enregistrer l’attribution des Ateliers aux Postes',
          description:
            'Applique immédiatement vos règles d’attribution (globales, départements, entreprises et agents) dans tout le Chat et les menus.',
          successMessage: 'Matrice Ateliers ↔ Postes synchronisée sur toute la plateforme.',
        },
        () =>
          apiFetch<{ attribution: WorkshopAttributionMatrix; pricing: StudioPricingMatrix }>(
            '/api/admin/super/workshop-attribution',
            {
              method: 'POST',
              body: JSON.stringify({ organizationId, attribution: matrix }),
            },
          ),
      );
      if (outcome.cancelled) return;
      const res = outcome.result;
      if (res?.attribution) {
        setMatrix(normalizeWorkshopAttributionMatrix(res.attribution));
      }
      if (res?.pricing) {
        onMatrixSaved?.(res.pricing);
      }
      window.dispatchEvent(new CustomEvent('geniis:studio-pricing-updated'));
      setNotice('Attribution des ateliers enregistrée et propagée en temps réel.');
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  // All known roles (180+ catalog + custom saved rules + deployed agents)
  const catalogRoleEntries = useMemo(() => {
    const map = new Map<
      string,
      { key: string; title: string; department: string; isCatalog: boolean; id?: string }
    >();
    // Include common built-in roles like Tutrice Pédagogique Adaptative
    const extras = [
      { title: 'Tutrice Pédagogique Adaptative', department: 'Apprentissage' },
      { title: 'Répétiteur Scolaire Adaptatif', department: 'Apprentissage' },
    ];
    for (const ex of extras) {
      const k = normalizeAttributionKey(ex.title);
      map.set(k, { key: k, title: ex.title, department: ex.department, isCatalog: true });
    }
    for (const job of WORLD_JOB_POSITIONS) {
      const k = normalizeAttributionKey(job.title);
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          title: job.title,
          department: job.department,
          isCatalog: true,
          id: job.id,
        });
      }
    }
    for (const ag of agents) {
      if (!ag.roleTitle) continue;
      const k = normalizeAttributionKey(ag.roleTitle);
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          title: ag.roleTitle,
          department: ag.department || 'Opérations',
          isCatalog: false,
        });
      }
    }
    for (const rr of Object.values(matrix.roleRules || {})) {
      if (!map.has(rr.roleKey)) {
        map.set(rr.roleKey, {
          key: rr.roleKey,
          title: rr.roleLabel || rr.roleKey,
          department: rr.department || 'Personnalisé',
          isCatalog: false,
        });
      }
    }
    return Array.from(map.values());
  }, [agents, matrix.roleRules]);

  const filteredRoles = useMemo(() => {
    const q = normalizeAttributionKey(roleSearch);
    return catalogRoleEntries.filter((r) => {
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false;
      if (!q) return true;
      return (
        normalizeAttributionKey(r.title).includes(q) ||
        normalizeAttributionKey(r.department).includes(q)
      );
    });
  }, [catalogRoleEntries, roleSearch, deptFilter]);

  const currentRoleRule = matrix.roleRules?.[selectedRoleKey];
  const effectiveRoleMode: WorkshopAssignmentMode = currentRoleRule?.mode || 'auto';
  const effectiveRoleWorkshops: AssignableWorkshopId[] = useMemo(() => {
    if (effectiveRoleMode === 'custom') return currentRoleRule?.workshops || [];
    if (effectiveRoleMode === 'none') return [];
    return detectAllAutoWorkshopsForAgent({
      roleTitle: selectedRoleLabel,
      department: selectedRoleDept,
    });
  }, [effectiveRoleMode, currentRoleRule, selectedRoleLabel, selectedRoleDept]);

  const effectiveRoleVisibility: WorkshopVisibilityScope =
    currentRoleRule?.visibility || { ...DEFAULT_WORKSHOP_VISIBILITY };

  const upsertRoleRule = (patch: {
    mode?: WorkshopAssignmentMode;
    workshops?: AssignableWorkshopId[];
    visibility?: WorkshopVisibilityScope;
  }) => {
    const prev = matrix.roleRules?.[selectedRoleKey];
    const nextMode = patch.mode ?? prev?.mode ?? 'auto';
    const nextWorkshops =
      patch.workshops ??
      (nextMode === 'custom'
        ? prev?.workshops ||
          detectAllAutoWorkshopsForAgent({
            roleTitle: selectedRoleLabel,
            department: selectedRoleDept,
          })
        : prev?.workshops || []);
    const nextVisibility = patch.visibility ?? prev?.visibility ?? { ...DEFAULT_WORKSHOP_VISIBILITY };
    setMatrix({
      ...matrix,
      roleRules: {
        ...matrix.roleRules,
        [selectedRoleKey]: {
          roleKey: selectedRoleKey,
          roleLabel: selectedRoleLabel,
          department: selectedRoleDept,
          mode: nextMode,
          workshops: nextWorkshops,
          visibility: nextVisibility,
          updatedAt: new Date().toISOString(),
        },
      },
    });
  };

  const toggleRoleWorkshop = (wId: AssignableWorkshopId) => {
    const base =
      effectiveRoleMode === 'custom'
        ? effectiveRoleWorkshops
        : detectAllAutoWorkshopsForAgent({
            roleTitle: selectedRoleLabel,
            department: selectedRoleDept,
          });
    const exists = base.includes(wId);
    const nextWorkshops = exists ? base.filter((x) => x !== wId) : [...base, wId];
    upsertRoleRule({ mode: 'custom', workshops: nextWorkshops });
  };

  const resetRoleRule = (roleKeyToDelete: string) => {
    const next = { ...matrix.roleRules };
    delete next[roleKeyToDelete];
    setMatrix({ ...matrix, roleRules: next });
  };

  const selectedDeptKey = normalizeAttributionKey(selectedDeptName);
  const currentDeptRule = matrix.departmentRules?.[selectedDeptKey];
  const deptVisibility = currentDeptRule?.visibility || { ...DEFAULT_WORKSHOP_VISIBILITY };

  const upsertDeptRule = (patch: {
    mode?: WorkshopAssignmentMode;
    workshops?: AssignableWorkshopId[];
    visibility?: WorkshopVisibilityScope;
  }) => {
    const prev = matrix.departmentRules?.[selectedDeptKey];
    setMatrix({
      ...matrix,
      departmentRules: {
        ...matrix.departmentRules,
        [selectedDeptKey]: {
          departmentKey: selectedDeptKey,
          departmentLabel: selectedDeptName,
          mode: patch.mode ?? prev?.mode ?? 'custom',
          workshops: patch.workshops ?? prev?.workshops ?? [],
          visibility: patch.visibility ?? prev?.visibility ?? { ...DEFAULT_WORKSHOP_VISIBILITY },
          updatedAt: new Date().toISOString(),
        },
      },
    });
  };

  const simResolution = useMemo(() => {
    const simAgent = agents.find((a) => a.id === simAgentId);
    const targetAgent = simAgent
      ? {
          id: simAgent.id,
          professionId: simAgent.professionId,
          roleTitle: simAgent.roleTitle,
          department: simAgent.department,
        }
      : {
          roleTitle: simRoleTitle,
          department: simDept,
        };
    const pricingProxy: StudioPricingMatrix = {
      ...(currentPricingMatrix || DEFAULT_STUDIO_PRICING_MATRIX),
      workshopAttribution: matrix,
    };
    return resolveAgentWorkshops(targetAgent, pricingProxy, {
      organizationId: simOrgId || simAgent?.organizationId || null,
      planTier: simPlanTier,
    });
  }, [agents, simAgentId, simRoleTitle, simDept, simOrgId, simPlanTier, matrix, currentPricingMatrix]);

  const rulesSummaryCount =
    Object.keys(matrix.roleRules || {}).length +
    Object.keys(matrix.departmentRules || {}).length +
    Object.keys(matrix.orgExceptions || {}).length +
    Object.keys(matrix.agentExceptions || {}).length;

  return (
    <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-500/40 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-bold flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Attribution Ateliers Métiers ↔ Postes (Matrice &amp; Exceptions)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl">
            Décidez exactement quels ateliers (9 Studios 3D, Vitrine Locale, Studio Créatif, SEO, Code, Éducation) apparaissent selon chaque poste, département, entreprise ou agent.{' '}
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
              {rulesSummaryCount} règle(s) personnalisée(s) active(s)
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAttributionData()}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
            Actualiser
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveMatrix()}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Enregistrer &amp; appliquer l’attribution
          </button>
        </div>
      </div>

      {/* Anti-faux-positifs rule notice */}
      <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-xs cursor-pointer">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Mode strict anti-faux-positifs :</strong> ne jamais deviner d’atelier 3D à partir du texte libre des descriptions de mission (évite d’afficher Mode 3D sur Répétiteur, Comptable, RH, Juriste…).
          </span>
        </div>
        <input
          type="checkbox"
          checked={matrix.strictNoFreeTextGuessing !== false}
          onChange={(e) =>
            setMatrix({ ...matrix, strictNoFreeTextGuessing: e.target.checked })
          }
          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
      </label>

      {error && (
        <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 text-xs">
        {[
          { id: 'by_role' as const, label: '1. Par Poste (180+)', icon: UserCheck },
          { id: 'by_workshop' as const, label: '2. Par Atelier (vue inversée)', icon: Sparkles },
          { id: 'by_department' as const, label: '3. Par Département', icon: Layers },
          { id: 'exceptions' as const, label: '4. Exceptions Entreprises & Agents', icon: Building2 },
          { id: 'simulator' as const, label: '5. Simulateur instantané', icon: FlaskConical },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BY ROLE */}
      {subTab === 'by_role' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          {/* Role selector list */}
          <div className="lg:col-span-5 space-y-2.5 border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-950/40">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                placeholder="Rechercher un poste (ex: Répétiteur, Couturier, Chasseur...)"
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>

            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="ALL">Tous les départements ({catalogRoleEntries.length} postes)</option>
              {WORLD_DEPARTMENTS.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
              <option value="Apprentissage">Apprentissage</option>
            </select>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={customRoleInput}
                onChange={(e) => setCustomRoleInput(e.target.value)}
                placeholder="Ou ajouter un titre de poste sur mesure..."
                className="flex-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = customRoleInput.trim();
                  if (!clean) return;
                  const k = normalizeAttributionKey(clean);
                  setSelectedRoleKey(k);
                  setSelectedRoleLabel(clean);
                  setSelectedRoleDept('Personnalisé');
                  setCustomRoleInput('');
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-white font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                Cibler
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800">
              {filteredRoles.slice(0, 120).map((role) => {
                const rule = matrix.roleRules?.[role.key];
                const isSelected = selectedRoleKey === role.key;
                const badgeText =
                  rule?.mode === 'none'
                    ? 'Aucun'
                    : rule?.mode === 'custom'
                      ? `${rule.workshops.length} manuel(s)`
                      : 'Auto';
                return (
                  <button
                    key={role.key}
                    type="button"
                    onClick={() => {
                      setSelectedRoleKey(role.key);
                      setSelectedRoleLabel(role.title);
                      setSelectedRoleDept(role.department);
                    }}
                    className={`w-full px-2.5 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-semibold'
                        : 'hover:bg-white dark:hover:bg-slate-900'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{role.title}</div>
                      <div className="text-[10px] text-slate-500 truncate">{role.department}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                        rule?.mode === 'none'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : rule?.mode === 'custom'
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {badgeText}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Role editor */}
          <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {selectedRoleLabel}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Département : {selectedRoleDept} · Clé : <code>{selectedRoleKey}</code>
                </p>
              </div>
              {currentRoleRule && (
                <button
                  type="button"
                  onClick={() => resetRoleRule(selectedRoleKey)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Revenir au mode Auto
                </button>
              )}
            </div>

            {/* 3 Modes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { id: 'auto' as const, label: 'Automatique métier', hint: 'Selon référentiel exact' },
                { id: 'custom' as const, label: 'Personnalisé Admin', hint: 'Uniquement ateliers cochés' },
                { id: 'none' as const, label: 'Aucun atelier (bloqué)', hint: 'Masque tous les ateliers' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => upsertRoleRule({ mode: m.id })}
                  className={`p-2.5 rounded-lg border text-left transition ${
                    effectiveRoleMode === m.id
                      ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 ring-1 ring-indigo-600'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{m.label}</div>
                  <div className="text-[10px] text-slate-500">{m.hint}</div>
                </button>
              ))}
            </div>

            {/* Multi-select 15 workshops */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Ateliers &amp; modules accessibles pour ce poste ({effectiveRoleWorkshops.length} actif(s)) :
                </span>
                <div className="flex gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      upsertRoleRule({
                        mode: 'custom',
                        workshops: ALL_ASSIGNABLE_WORKSHOPS.map((w) => w.id),
                      })
                    }
                    className="text-indigo-600 hover:underline font-medium"
                  >
                    Tout cocher
                  </button>
                  <button
                    type="button"
                    onClick={() => upsertRoleRule({ mode: 'custom', workshops: [] })}
                    className="text-slate-500 hover:underline"
                  >
                    Tout décocher
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_ASSIGNABLE_WORKSHOPS.map((w) => {
                  const checked = effectiveRoleWorkshops.includes(w.id);
                  return (
                    <label
                      key={w.id}
                      className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                        effectiveRoleMode === 'none'
                          ? 'opacity-45 border-slate-200 dark:border-slate-800'
                          : checked
                            ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={effectiveRoleMode === 'none'}
                        checked={checked}
                        onChange={() => toggleRoleWorkshop(w.id)}
                        className="mt-0.5 rounded border-slate-300 text-indigo-600"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                          {w.label}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">{w.description}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Visibility & Min Plan Tier */}
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5">
              <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-indigo-600" />
                Contrôle d’affichage &amp; forfait minimum
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={effectiveRoleVisibility.showInChatToolbar}
                    onChange={(e) =>
                      upsertRoleRule({
                        visibility: { ...effectiveRoleVisibility, showInChatToolbar: e.target.checked },
                      })
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Afficher dans entête Chat &amp; Menu Outils</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={effectiveRoleVisibility.showInSidebar}
                    onChange={(e) =>
                      upsertRoleRule({
                        visibility: { ...effectiveRoleVisibility, showInSidebar: e.target.checked },
                      })
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Débloquer dans le menu latéral gauche</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={effectiveRoleVisibility.allowAgentSuggestion}
                    onChange={(e) =>
                      upsertRoleRule({
                        visibility: { ...effectiveRoleVisibility, allowAgentSuggestion: e.target.checked },
                      })
                    }
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Autoriser suggestions proactives sous messages</span>
                </label>
                <label className="flex items-center gap-2">
                  <span className="text-slate-500 shrink-0">Forfait min :</span>
                  <select
                    value={effectiveRoleVisibility.minPlanTier}
                    onChange={(e) =>
                      upsertRoleRule({
                        visibility: {
                          ...effectiveRoleVisibility,
                          minPlanTier: e.target.value as WorkshopPlanTier,
                        },
                      })
                    }
                    className="flex-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {PLAN_TIER_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REVERSE VIEW BY WORKSHOP */}
      {subTab === 'by_workshop' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label className="sm:col-span-2 space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Sélectionner l’Atelier / Module à attribuer aux postes :
              </span>
              <select
                value={selectedWorkshopId}
                onChange={(e) => setSelectedWorkshopId(e.target.value as AssignableWorkshopId)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              >
                {ALL_ASSIGNABLE_WORKSHOPS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>
            <input
              type="text"
              value={workshopRoleFilter}
              onChange={(e) => setWorkshopRoleFilter(e.target.value)}
              placeholder="Filtrer un poste..."
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="max-h-96 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {catalogRoleEntries
              .filter((r) => {
                const q = normalizeAttributionKey(workshopRoleFilter);
                if (!q) return true;
                return (
                  normalizeAttributionKey(r.title).includes(q) ||
                  normalizeAttributionKey(r.department).includes(q)
                );
              })
              .slice(0, 120)
              .map((r) => {
                const res = resolveAgentWorkshops(
                  { roleTitle: r.title, department: r.department },
                  { ...DEFAULT_STUDIO_PRICING_MATRIX, workshopAttribution: matrix },
                );
                const enabledForThis = res.workshops.includes(selectedWorkshopId);
                return (
                  <label
                    key={r.key}
                    className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer ${
                      enabledForThis
                        ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabledForThis}
                      onChange={() => {
                        const nextList = enabledForThis
                          ? res.workshops.filter((x) => x !== selectedWorkshopId)
                          : [...res.workshops, selectedWorkshopId];
                        const prevRule = matrix.roleRules?.[r.key];
                        setMatrix({
                          ...matrix,
                          roleRules: {
                            ...matrix.roleRules,
                            [r.key]: {
                              roleKey: r.key,
                              roleLabel: r.title,
                              department: r.department,
                              mode: 'custom',
                              workshops: nextList,
                              visibility: prevRule?.visibility || { ...DEFAULT_WORKSHOP_VISIBILITY },
                              updatedAt: new Date().toISOString(),
                            },
                          },
                        });
                      }}
                      className="mt-0.5 rounded border-slate-300 text-indigo-600"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{r.title}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {r.department} · {res.source === 'role_rule' ? 'Personnalisé' : 'Auto'}
                      </div>
                    </div>
                  </label>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 3: BULK BY DEPARTMENT */}
      {subTab === 'by_department' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Département cible (s’applique à tous les postes du département sans règle spécifique) :
              </span>
              <select
                value={selectedDeptName}
                onChange={(e) => setSelectedDeptName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              >
                {WORLD_DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
                <option value="Apprentissage">Apprentissage</option>
                <option value="Opérations">Opérations</option>
              </select>
            </label>

            <div className="flex flex-wrap gap-2">
              {(['auto', 'custom', 'none'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => upsertDeptRule({ mode: m })}
                  className={`px-3 py-2 rounded-lg border font-semibold ${
                    (currentDeptRule?.mode || 'auto') === m
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {m === 'auto' ? 'Auto' : m === 'custom' ? 'Personnalisé' : 'Aucun atelier'}
                </button>
              ))}
              {currentDeptRule && (
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...matrix.departmentRules };
                    delete next[selectedDeptKey];
                    setMatrix({ ...matrix, departmentRules: next });
                  }}
                  className="px-3 py-2 rounded-lg border border-rose-200 text-rose-600 font-semibold"
                >
                  Supprimer règle
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {ALL_ASSIGNABLE_WORKSHOPS.map((w) => {
              const list = currentDeptRule?.workshops || [];
              const checked = list.includes(w.id);
              return (
                <label
                  key={w.id}
                  className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer ${
                    checked
                      ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const nextList = checked ? list.filter((x) => x !== w.id) : [...list, w.id];
                      upsertDeptRule({ mode: 'custom', workshops: nextList, visibility: deptVisibility });
                    }}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span className="font-medium truncate">{w.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: ORG & AGENT EXCEPTIONS */}
      {subTab === 'exceptions' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Org Exception */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-600" />
              Exception par Entreprise / Organisation
            </h3>
            <select
              value={exceptionOrgId}
              onChange={(e) => setExceptionOrgId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">-- Choisir une entreprise --</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.sector} · {o.planTier})
                </option>
              ))}
            </select>

            {exceptionOrgId && (() => {
              const cur = matrix.orgExceptions?.[exceptionOrgId];
              const orgInfo = orgs.find((o) => o.id === exceptionOrgId);
              const list = cur?.workshops || [];
              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {(['custom', 'none'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setMatrix({
                            ...matrix,
                            orgExceptions: {
                              ...matrix.orgExceptions,
                              [exceptionOrgId]: {
                                organizationId: exceptionOrgId,
                                organizationName: orgInfo?.name,
                                mode: m,
                                workshops: list,
                                visibility: cur?.visibility || { ...DEFAULT_WORKSHOP_VISIBILITY },
                                updatedAt: new Date().toISOString(),
                              },
                            },
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg border font-semibold ${
                          cur?.mode === m
                            ? 'bg-sky-700 text-white border-sky-700'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {m === 'custom' ? 'Forcer ces ateliers' : 'Bloquer tous les ateliers'}
                      </button>
                    ))}
                    {cur && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...matrix.orgExceptions };
                          delete next[exceptionOrgId];
                          setMatrix({ ...matrix, orgExceptions: next });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Retirer exception
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
                    {ALL_ASSIGNABLE_WORKSHOPS.map((w) => {
                      const checked = list.includes(w.id);
                      return (
                        <label key={w.id} className="flex items-center gap-2 p-1.5 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const nextList = checked ? list.filter((x) => x !== w.id) : [...list, w.id];
                              setMatrix({
                                ...matrix,
                                orgExceptions: {
                                  ...matrix.orgExceptions,
                                  [exceptionOrgId]: {
                                    organizationId: exceptionOrgId,
                                    organizationName: orgInfo?.name,
                                    mode: 'custom',
                                    workshops: nextList,
                                    visibility: cur?.visibility || { ...DEFAULT_WORKSHOP_VISIBILITY },
                                    updatedAt: new Date().toISOString(),
                                  },
                                },
                              });
                            }}
                            className="rounded border-slate-300 text-sky-600"
                          />
                          <span className="truncate">{w.shortLabel}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Agent Exception */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              Exception par Agent précis
            </h3>
            <select
              value={exceptionAgentId}
              onChange={(e) => setExceptionAgentId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">-- Choisir un agent déployé --</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} — {a.roleTitle} ({a.department})
                </option>
              ))}
            </select>

            {exceptionAgentId && (() => {
              const cur = matrix.agentExceptions?.[exceptionAgentId];
              const agInfo = agents.find((a) => a.id === exceptionAgentId);
              const list = cur?.workshops || [];
              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {(['custom', 'none'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setMatrix({
                            ...matrix,
                            agentExceptions: {
                              ...matrix.agentExceptions,
                              [exceptionAgentId]: {
                                agentId: exceptionAgentId,
                                agentName: agInfo?.name,
                                organizationId: agInfo?.organizationId,
                                mode: m,
                                workshops: list,
                                visibility: cur?.visibility || { ...DEFAULT_WORKSHOP_VISIBILITY },
                                updatedAt: new Date().toISOString(),
                              },
                            },
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg border font-semibold ${
                          cur?.mode === m
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {m === 'custom' ? 'Forcer ces ateliers' : 'Bloquer tous les ateliers'}
                      </button>
                    ))}
                    {cur && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...matrix.agentExceptions };
                          delete next[exceptionAgentId];
                          setMatrix({ ...matrix, agentExceptions: next });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Retirer exception
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
                    {ALL_ASSIGNABLE_WORKSHOPS.map((w) => {
                      const checked = list.includes(w.id);
                      return (
                        <label key={w.id} className="flex items-center gap-2 p-1.5 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const nextList = checked ? list.filter((x) => x !== w.id) : [...list, w.id];
                              setMatrix({
                                ...matrix,
                                agentExceptions: {
                                  ...matrix.agentExceptions,
                                  [exceptionAgentId]: {
                                    agentId: exceptionAgentId,
                                    agentName: agInfo?.name,
                                    organizationId: agInfo?.organizationId,
                                    mode: 'custom',
                                    workshops: nextList,
                                    visibility: cur?.visibility || { ...DEFAULT_WORKSHOP_VISIBILITY },
                                    updatedAt: new Date().toISOString(),
                                  },
                                },
                              });
                            }}
                            className="rounded border-slate-300 text-emerald-600"
                          />
                          <span className="truncate">{w.shortLabel}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* TAB 5: INSTANT SIMULATOR */}
      {subTab === 'simulator' && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Tests rapides :</span>
            {[
              { label: 'Léa Répétitrice', title: 'Tutrice Pédagogique Adaptative', dept: 'Apprentissage' },
              { label: 'Styliste / Couturier', title: 'Styliste Modéliste Pagne', dept: 'Création, Médias & Culture' },
              { label: 'Chasseur Clients', title: 'Chasseur de Clients & Acquisition', dept: 'Commerce & Vente' },
              { label: 'Architecte BTP', title: 'Architecte BTP', dept: 'BTP & Génie Civil' },
              { label: 'Mécanicien Auto', title: 'Mécanicien Automobile', dept: 'Maintenance & Dépannage' },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setSimAgentId('');
                  setSimRoleTitle(p.title);
                  setSimDept(p.dept);
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-500 font-medium"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Titre du poste simulé</span>
              <input
                value={simRoleTitle}
                onChange={(e) => {
                  setSimAgentId('');
                  setSimRoleTitle(e.target.value);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Département</span>
              <input
                value={simDept}
                onChange={(e) => {
                  setSimAgentId('');
                  setSimDept(e.target.value);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Entreprise (optionnel)</span>
              <select
                value={simOrgId}
                onChange={(e) => setSimOrgId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="">Aucune</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Forfait utilisateur</span>
              <select
                value={simPlanTier}
                onChange={(e) => setSimPlanTier(e.target.value as WorkshopPlanTier)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {PLAN_TIER_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="p-4 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                Résultat réel dans le Chat &amp; le Menu :
              </span>
              <span className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300">
                Source : {simResolution.source} · Mode : {simResolution.mode}
                {simResolution.lockedByPlan ? ' · Verrouillé par forfait' : ''}
              </span>
            </div>
            {simResolution.workshops.length === 0 ? (
              <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                Aucun atelier 3D ou module externe affiché pour ce poste (interface épurée).
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {simResolution.workshops.map((wId) => {
                  const meta = ALL_ASSIGNABLE_WORKSHOPS.find((m) => m.id === wId);
                  return (
                    <span
                      key={wId}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 font-semibold"
                    >
                      {meta?.label || wId}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
