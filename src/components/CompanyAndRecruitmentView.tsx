import React, { useEffect, useId, useMemo, useState } from 'react';
import { WhatsAdsStorefrontButton } from './WhatsAdsStorefrontButton';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRightLeft,
  Award,
  BookOpen,
  Briefcase,
  Building,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Church,
  Clapperboard,
  Clock,
  Code2,
  Compass,
  CreditCard,
  Eye,
  Factory,
  Flag,
  GraduationCap,
  HardHat,
  Headphones,
  HeartHandshake,
  Hotel,
  Key,
  Landmark,
  Loader2,
  Megaphone,
  Network,
  Newspaper,
  Pencil,
  Pill,
  Play,
  Plus,
  Scale,
  Scissors,
  Search,
  ShieldAlert,
  Ship,
  ShoppingBag,
  Sparkles,
  Sprout,
  Stethoscope,
  Sun,
  Target,
  Trash2,
  TrendingUp,
  UserCircle2,
  UserPlus,
  Users,
  UtensilsCrossed,
  Vote,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type {
  AgentAssignment,
  AgentAvatarCustomization,
  AgentPerformanceSummary,
  AgentRecord,
  AgentRoleProfile,
  AgentSchedule,
  AutoMissionSeed,
  AvatarRenderMode,
  CmsConnection,
  CompanyBlueprintProposal,
  CompanyCategoryTemplate,
  CreditWallet,
  JobPosition,
  KpiTarget,
  MissionRecord,
  Organization,
  OrganizationQuotaStatus,
  PlanTierSpec,
  SupportedLanguage,
  UiMode,
  WorkSchedulePreset,
  WorkforceMovement,
  WorkforceMovementType,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { formatCurrencyAmount, type SupportedCurrency } from '../lib/localeCurrency';
import { WORLD_DEPARTMENTS, type WorldJobPositionTemplate } from '../shared/worldWorkforceCatalog';
import {
  UNIFIED_JOB_POSITIONS as WORLD_JOB_POSITIONS,
  findUnifiedJobPositionsByQuery as findJobPositionsByQuery,
} from '../shared/unifiedWorkforceCatalog';
import {
  WORLD_COMPANY_CATEGORIES,
  DEFAULT_WORK_SCHEDULE,
  buildDefaultEnrichmentForJob,
} from '../shared/worldCompanyTemplates';
import {
  WORLD_AVATARS_CATALOG,
  applyAvatarCustomization,
  getWorldAvatarDataUrl,
  type WorldAvatarItem,
} from '../shared/worldAvatarsCatalog';
import {
  buildExpertSystemPrompt,
  extractAgentRoleProfile,
  findCountrySpec,
  getConnectorSpec,
  getSuggestedPlatformGrants,
} from '../shared/roleIntelligence';
import { WorldAvatarPickerModal } from './WorldAvatarPickerModal';
import { RoleConfigFields } from './RoleConfigFields';
import { WorkScheduleEditor } from './WorkScheduleEditor';
import { CountrySelect } from './CountrySelect';
import { useBodyScrollLock } from '../lib/scrollLock';

import { confirmAndRunAction } from '../lib/actionConfirmBus';
import type { CatalogRecruitIntent } from './AgentAndProfessionViews';

interface CompanyAndRecruitmentProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  currency?: SupportedCurrency;
  organization?: Organization;
  wallet?: CreditWallet;
  organizationId: string;
  country: string;
  agents: AgentRecord[];
  missions: MissionRecord[];
  schedules?: AgentSchedule[];
  departmentFilter?: string | null;
  isPlatformAdmin?: boolean;
  preselectedRecruitIntent?: CatalogRecruitIntent | null;
  onClearRecruitIntent?: () => void;
  onClearDepartmentFilter?: () => void;
  onRefreshWorkspace: () => Promise<void>;
  onNavigateToMissions?: () => void;
  onNavigateToPayments?: () => void;
}

interface Phase2State {
  positions: JobPosition[];
  assignments: AgentAssignment[];
  movements: WorkforceMovement[];
  quota?: OrganizationQuotaStatus;
}

interface DraftPositionItem {
  draftId: string;
  selected: boolean;
  title: string;
  department: string;
  hierarchyTier: number;
  requiresHumanEscalation: boolean;
  requiredSoftware: string[];
  responsibilities: string[];
  performanceObjectives: string[];
  kpiTargets: KpiTarget[];
  schedule: WorkSchedulePreset;
  avatarId: string;
  avatarMode?: AvatarRenderMode;
  avatarCustomization?: AgentAvatarCustomization;
  agentName: string;
  initialMissions: AutoMissionSeed[];
  roleProfile: AgentRoleProfile;
}

function buildDefaultRoleProfile(params: {
  title: string;
  department: string;
  responsibilities?: string[];
  country: string;
  existing?: AgentRoleProfile;
}): AgentRoleProfile {
  const effectiveCountry = params.existing?.interventionCountry || params.country || 'FR';
  return {
    interventionCountry: effectiveCountry,
    specificContext: params.existing?.specificContext || {},
    customNeeds: params.existing?.customNeeds || [],
    expertSystemPrompt:
      params.existing?.expertSystemPrompt ||
      buildExpertSystemPrompt({
        title: params.title || 'Spécialiste',
        department: params.department,
        responsibilities: params.responsibilities,
        interventionCountry: effectiveCountry,
      }),
    userInstructions: params.existing?.userInstructions || '',
    platformAccessGrants:
      params.existing?.platformAccessGrants && params.existing.platformAccessGrants.length > 0
        ? params.existing.platformAccessGrants
        : getSuggestedPlatformGrants(params.title || '', params.department || ''),
  };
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

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  HardHat,
  Megaphone,
  Clapperboard,
  GraduationCap,
  Stethoscope,
  Scale,
  ShoppingBag,
  Factory,
  Ship,
  UtensilsCrossed,
  Sun,
  Landmark,
  Code2,
  Sprout,
  Scissors,
  Building2,
  Users,
  Building,
  Headphones,
  Newspaper,
  Church,
  HeartHandshake,
  Pill,
  Wrench,
  Hotel,
  Key,
  Flag,
  Vote,
};

function getAvatarByIdOrFallback(avatarId?: string, seed = 0): WorldAvatarItem {
  if (avatarId) {
    const found = WORLD_AVATARS_CATALOG.find((a) => a.id === avatarId);
    if (found) return found;
  }
  return WORLD_AVATARS_CATALOG[Math.abs(seed) % WORLD_AVATARS_CATALOG.length];
}

export const CompanyAndRecruitmentView: React.FC<CompanyAndRecruitmentProps> = ({
  uiMode,
  language,
  currency = 'EUR',
  organization,
  wallet,
  organizationId,
  country,
  agents,
  missions,
  schedules = [],
  departmentFilter = null,
  isPlatformAdmin = false,
  preselectedRecruitIntent = null,
  onClearRecruitIntent,
  onClearDepartmentFilter,
  onRefreshWorkspace,
  onNavigateToMissions,
  onNavigateToPayments,
}) => {
  const [phase2, setPhase2] = useState<Phase2State>({ positions: [], assignments: [], movements: [] });
  const [perfMap, setPerfMap] = useState<Record<string, AgentPerformanceSummary>>({});
  const [quota, setQuota] = useState<OrganizationQuotaStatus | null>(null);
  const [planCatalog, setPlanCatalog] = useState<PlanTierSpec[]>([]);
  const [availableConnectors, setAvailableConnectors] = useState<CmsConnection[]>([]);
  const [avatarMode, setAvatarMode] = useState<AvatarRenderMode>('realistic_3d');
  const [custom3dOverrides, setCustom3dOverrides] = useState<Record<string, string>>({});
  const [unlockingQuota, setUnlockingQuota] = useState(false);

  // Edit Organization / Quota Strip Modal
  const [showStripEditModal, setShowStripEditModal] = useState(false);
  const [orgEditName, setOrgEditName] = useState(organization?.name || '');
  const [orgEditSector, setOrgEditSector] = useState(organization?.sector || '');
  const [orgEditCountry, setOrgEditCountry] = useState(organization?.country || country || 'FR');
  const [orgEditCurrency, setOrgEditCurrency] = useState(organization?.currency || currency || 'EUR');
  const [orgEditTimezone, setOrgEditTimezone] = useState(organization?.timezone || 'Europe/Paris');
  const [savingOrgEdit, setSavingOrgEdit] = useState(false);
  const [extraSlotsInput, setExtraSlotsInput] = useState(1);

  const [entryMode, setEntryMode] = useState<'company' | 'direct'>('company');
  const [categorySearch, setCategorySearch] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [companyTitle, setCompanyTitle] = useState('');
  const [draftPositions, setDraftPositions] = useState<DraftPositionItem[]>([]);
  const [expandedDraftId, setExpandedDraftId] = useState<string | null>(null);

  // Custom AI Company Builder
  const [companyDesc, setCompanyDesc] = useState('');
  const [loadingBlueprint, setLoadingBlueprint] = useState(false);
  const [deployingBatch, setDeployingBatch] = useState(false);

  // Scenario runner (kept compatible)
  const [runningScenario, setRunningScenario] = useState(false);
  const [scenarioResult, setScenarioResult] = useState<{
    directorName: string;
    teamCount: number;
    executiveReport: string;
    verifiedPoints: string[];
    pendingOwnerApprovals: string[];
  } | null>(null);

  // Direct standalone position creator (1 Position = 1 Agent = 1 Avatar = Schedule = Auto-Missions)
  const [directTitle, setDirectTitle] = useState('');
  const [directDept, setDirectDept] = useState('');
  const [directTier, setDirectTier] = useState(2);
  const [directEscalation, setDirectEscalation] = useState(false);
  const [directAgentName, setDirectAgentName] = useState('');
  const [directResponsibilitiesText, setDirectResponsibilitiesText] = useState('');
  const [directObjectivesText, setDirectObjectivesText] = useState('');
  const [directSchedule, setDirectSchedule] = useState<WorkSchedulePreset>({ ...DEFAULT_WORK_SCHEDULE });
  const [directAvatarId, setDirectAvatarId] = useState<string>(WORLD_AVATARS_CATALOG[0].id);
  const [directAvatarMode, setDirectAvatarMode] = useState<AvatarRenderMode>('realistic_3d');
  const [directAvatarCustomization, setDirectAvatarCustomization] = useState<
    AgentAvatarCustomization | undefined
  >(undefined);
  const [directMissions, setDirectMissions] = useState<AutoMissionSeed[]>([]);
  const [directRoleProfile, setDirectRoleProfile] = useState<AgentRoleProfile>(() =>
    buildDefaultRoleProfile({ title: '', department: '', country }),
  );
  const [selectedTemplate, setSelectedTemplate] = useState<WorldJobPositionTemplate | null>(null);
  const [showTitleSuggestions, setShowTitleSuggestions] = useState(false);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogDeptFilter, setCatalogDeptFilter] = useState('ALL');
  const [creatingDirect, setCreatingDirect] = useState(false);

  // Active deployed position inline edit modal/panel
  const [editingPosId, setEditingPosId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editAgentName, setEditAgentName] = useState('');
  const [editResponsibilitiesText, setEditResponsibilitiesText] = useState('');
  const [editObjectivesText, setEditObjectivesText] = useState('');
  const [editEscalation, setEditEscalation] = useState(false);
  const [editSchedule, setEditSchedule] = useState<WorkSchedulePreset>({ ...DEFAULT_WORK_SCHEDULE });
  const [editAvatarId, setEditAvatarId] = useState<string>(WORLD_AVATARS_CATALOG[0].id);
  const [editAvatarMode, setEditAvatarMode] = useState<AvatarRenderMode>('realistic_3d');
  const [editAvatarCustomization, setEditAvatarCustomization] = useState<
    AgentAvatarCustomization | undefined
  >(undefined);
  const [editLinkedAgentId, setEditLinkedAgentId] = useState<string | undefined>(undefined);
  const [editRoleProfile, setEditRoleProfile] = useState<AgentRoleProfile>(() =>
    buildDefaultRoleProfile({ title: '', department: '', country }),
  );
  const [savingEdit, setSavingEdit] = useState(false);

  // Org-user accessible Role DNA & Shared RAG customization state
  const [customizingAgentId, setCustomizingAgentId] = useState<string | null>(null);
  const [customizingAgentName, setCustomizingAgentName] = useState('');
  const [customizingRoleProfile, setCustomizingRoleProfile] = useState<AgentRoleProfile>(() =>
    buildDefaultRoleProfile({ title: '', department: '', country }),
  );
  const [customizingSchedule, setCustomizingSchedule] = useState<WorkSchedulePreset>(() => ({
    ...DEFAULT_WORK_SCHEDULE,
  }));
  const [savingRoleCustom, setSavingRoleCustom] = useState(false);

  // World Avatar Picker Modal target
  const [avatarPickerTarget, setAvatarPickerTarget] = useState<
    | {
        mode: 'draft';
        draftId: string;
        currentAvatarId: string;
        currentMode: AvatarRenderMode;
        customization?: AgentAvatarCustomization;
        agentName?: string;
      }
    | {
        mode: 'direct';
        currentAvatarId: string;
        currentMode: AvatarRenderMode;
        customization?: AgentAvatarCustomization;
        agentName?: string;
      }
    | {
        mode: 'edit';
        currentAvatarId: string;
        currentMode: AvatarRenderMode;
        customization?: AgentAvatarCustomization;
        agentName?: string;
      }
    | null
  >(null);

  // HR movement controls
  const [moveAgentId, setMoveAgentId] = useState('');
  const [moveType, setMoveType] = useState<WorkforceMovementType>('transferred');
  const [moveTargetPosId, setMoveTargetPosId] = useState('');
  const [moveReplacementId, setMoveReplacementId] = useState('');
  const [moveReason, setMoveReason] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showActiveAgentsModal, setShowActiveAgentsModal] = useState(false);
  const [archivingAgentId, setArchivingAgentId] = useState<string | null>(null);
  const [orgViewMode, setOrgViewMode] = useState<'cards' | 'tree'>('cards');
  const [collapsedTreeNodes, setCollapsedTreeNodes] = useState<Record<string, boolean>>({});

  const titleDataListId = useId();
  const deptDataListId = useId();

  async function loadPhase2() {
    try {
      const [stateRes, quotaRes, lib3dRes, runtimeRes, p711Res] = await Promise.all([
        apiFetch<Phase2State>(
          `/api/phase2/state?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ quota: OrganizationQuotaStatus; plans?: PlanTierSpec[] }>(
          `/api/phase2/quota-status?organizationId=${encodeURIComponent(organizationId)}`,
        ).catch(() => null),
        apiFetch<{ overrides: Record<string, string> }>('/api/phase2/avatars-3d-library').catch(
          () => ({ overrides: {} }),
        ),
        apiFetch<{ cmsConnections?: CmsConnection[] }>(
          `/api/phase46/state?organizationId=${encodeURIComponent(organizationId)}`,
        ).catch(() => null),
        apiFetch<{ performance?: AgentPerformanceSummary[] }>(
          `/api/phase711/state?organizationId=${encodeURIComponent(organizationId)}`,
        ).catch(() => null),
      ]);
      setPhase2(stateRes);
      if (p711Res?.performance) {
        const nextMap: Record<string, AgentPerformanceSummary> = {};
        for (const p of p711Res.performance) nextMap[p.agentId] = p;
        setPerfMap(nextMap);
      }
      if (quotaRes?.quota) setQuota(quotaRes.quota);
      else if (stateRes.quota) setQuota(stateRes.quota);
      if (quotaRes?.plans) setPlanCatalog(quotaRes.plans);
      if (lib3dRes?.overrides) setCustom3dOverrides(lib3dRes.overrides);
      if (runtimeRes?.cmsConnections) setAvailableConnectors(runtimeRes.cmsConnections);
      if (!moveTargetPosId && stateRes.positions[0]) setMoveTargetPosId(stateRes.positions[0].id);
    } catch {
      // handled gracefully by workspace shell
    }
  }

  useEffect(() => {
    loadPhase2();
  }, [organizationId, agents.length, organization?.planTier, organization?.extraAgentSlots]);

  useEffect(() => {
    if (!moveAgentId && agents[0]) setMoveAgentId(agents[0].id);
  }, [agents, moveAgentId]);

  function closeCompanyModal() {
    setDraftPositions([]);
    setActiveCategoryId(null);
    setExpandedDraftId(null);
  }

  useEffect(() => {
    if (showStripEditModal) {
      const onStripKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setShowStripEditModal(false);
      };
      window.addEventListener('keydown', onStripKeyDown);
      return () => window.removeEventListener('keydown', onStripKeyDown);
    }
    if (showCatalogModal) {
      const onCatalogKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setShowCatalogModal(false);
        }
      };
      window.addEventListener('keydown', onCatalogKeyDown);
      return () => window.removeEventListener('keydown', onCatalogKeyDown);
    }
    if (draftPositions.length === 0 || avatarPickerTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeCompanyModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [draftPositions.length, avatarPickerTarget, showCatalogModal, showStripEditModal]);

  const anyModalOpen =
    draftPositions.length > 0 || showCatalogModal || Boolean(avatarPickerTarget) || showStripEditModal;
  useBodyScrollLock(anyModalOpen);

  function openStripEditModal() {
    setOrgEditName(organization?.name || '');
    setOrgEditSector(organization?.sector || 'Multi-activité');
    setOrgEditCountry(organization?.country || country || 'FR');
    setOrgEditCurrency(organization?.currency || currency || 'EUR');
    setOrgEditTimezone(organization?.timezone || 'Europe/Paris');
    setExtraSlotsInput(1);
    setShowStripEditModal(true);
  }

  async function handleSaveStripOrgEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!orgEditName.trim()) {
      setError('Le nom de l’entreprise ou espace est requis (2 caractères min).');
      return;
    }
    setSavingOrgEdit(true);
    setError(null);
    try {
      await apiFetch(`/api/organizations/${encodeURIComponent(organizationId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: orgEditName.trim(),
          sector: orgEditSector.trim() || 'Multi-activité',
          country: orgEditCountry,
          currency: orgEditCurrency,
          timezone: orgEditTimezone.trim() || 'Europe/Paris',
        }),
      });
      setNotice('Paramètres de l’entreprise, pays par défaut et préférences enregistrés.');
      setShowStripEditModal(false);
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de mettre à jour l’entreprise.');
    } finally {
      setSavingOrgEdit(false);
    }
  }

  const filteredCategories = useMemo(() => {
    const norm = (val: string) =>
      (val || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[,;/\\|.+()&'"’\-_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const q = norm(categorySearch);
    if (!q) return WORLD_COMPANY_CATEGORIES;
    const tokens = q.split(/\s+/).filter(Boolean);
    return WORLD_COMPANY_CATEGORIES.filter((cat) => {
      const hay = norm(
        `${cat.name} ${cat.sectorBadge} ${cat.description} ${cat.positions.map((p) => p.title).join(' ')}`,
      );
      return tokens.some((tok) => hay.includes(tok));
    });
  }, [categorySearch]);

  const matchingDirectPositionsFromCategorySearch = useMemo(() => {
    const q = categorySearch.trim();
    if (q.length < 2) return [];
    return findJobPositionsByQuery(q).slice(0, 8);
  }, [categorySearch]);

  function openCompanyCategory(cat: CompanyCategoryTemplate) {
    setActiveCategoryId(cat.id);
    setCompanyTitle(cat.name);
    const items: DraftPositionItem[] = cat.positions.map((p, idx) => {
      const av = getAvatarByIdOrFallback(p.suggestedAvatarId, idx * 7);
      const firstName = av.name.split(' (')[0];
      return {
        draftId: `${cat.id}-${p.id}-${idx}`,
        selected: true,
        title: p.title,
        department: p.department,
        hierarchyTier: p.hierarchyTier,
        requiresHumanEscalation: p.requiresHumanEscalation,
        requiredSoftware: p.requiredSoftware,
        responsibilities: [...p.responsibilities],
        performanceObjectives: [...p.performanceObjectives],
        kpiTargets: [...p.kpiTargets],
        schedule: { ...p.defaultSchedule },
        avatarId: av.id,
        avatarMode,
        agentName: `${firstName} · ${p.title}`,
        initialMissions: [...p.initialMissions],
        roleProfile: buildDefaultRoleProfile({
          title: p.title,
          department: p.department,
          responsibilities: p.responsibilities,
          country,
          existing: p.roleProfile,
        }),
      };
    });
    setDraftPositions(items);
    setExpandedDraftId(items[0]?.draftId || null);
    setError(null);
    setNotice(null);
  }

  function handleAddCustomDraftPosition() {
    const idx = draftPositions.length;
    const av = getAvatarByIdOrFallback(undefined, idx * 13);
    const firstName = av.name.split(' (')[0];
    const customTitle = `Poste personnalisé #${idx + 1}`;
    const customResp = [
      'Exécuter les missions opérationnelles confiées sur ce poste',
      'Rendre compte des indicateurs clés à la direction',
    ];
    const newDraft: DraftPositionItem = {
      draftId: `custom-draft-${Date.now()}-${idx}`,
      selected: true,
      title: customTitle,
      department: 'Opérations',
      hierarchyTier: 2,
      requiresHumanEscalation: false,
      requiredSoftware: ['Suite Bureautique', 'Notion Workspace'],
      responsibilities: customResp,
      performanceObjectives: ['Atteindre 95% de complétion des livrables dans les délais'],
      kpiTargets: [{ label: 'Respect délais', target: '≥ 95%' }],
      schedule: { ...DEFAULT_WORK_SCHEDULE },
      avatarId: av.id,
      avatarMode,
      agentName: `${firstName} · Poste #${idx + 1}`,
      initialMissions: [
        {
          title: 'Prise de poste & feuille de route',
          objective: 'Structurer le plan d’action initial et les priorités hebdomadaires du poste.',
          triggerType: 'one_off',
          riskClass: 'A',
        },
      ],
      roleProfile: buildDefaultRoleProfile({
        title: customTitle,
        department: 'Opérations',
        responsibilities: customResp,
        country,
      }),
    };
    setDraftPositions((prev) => [newDraft, ...prev]);
    setExpandedDraftId(newDraft.draftId);
  }

  async function handleGenerateCustomBlueprint(e: React.FormEvent) {
    e.preventDefault();
    if (!companyDesc.trim()) return;
    setLoadingBlueprint(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ blueprint: CompanyBlueprintProposal }>(
        '/api/phase2/company-blueprint',
        {
          method: 'POST',
          body: JSON.stringify({ organizationId, description: companyDesc.trim(), country, language }),
        },
      );
      const bp = res.blueprint;
      setActiveCategoryId('custom-ai');
      setCompanyTitle(bp.companyName);
      const items: DraftPositionItem[] = bp.positions.map((pos, idx) => {
        const enriched = buildDefaultEnrichmentForJob({
          title: pos.title,
          department: pos.department,
          responsibilities: pos.responsibilities,
          requiredSoftware: pos.requiredSoftware,
          requiresHumanEscalation: pos.requiresHumanEscalation,
          seedIndex: idx,
        });
        const firstName = enriched.suggestedAvatar.name.split(' (')[0];
        return {
          draftId: `ai-${idx}-${Date.now()}`,
          selected: true,
          title: pos.title,
          department: pos.department,
          hierarchyTier: pos.hierarchyTier,
          requiresHumanEscalation: pos.requiresHumanEscalation,
          requiredSoftware: pos.requiredSoftware,
          responsibilities: enriched.responsibilities,
          performanceObjectives: pos.performanceObjectives || enriched.performanceObjectives,
          kpiTargets: pos.kpiTargets || enriched.kpiTargets,
          schedule: enriched.defaultSchedule,
          avatarId: enriched.suggestedAvatar.id,
          avatarMode,
          agentName: `${firstName} · ${pos.title}`,
          initialMissions: enriched.initialMissions,
          roleProfile: buildDefaultRoleProfile({
            title: pos.title,
            department: pos.department,
            responsibilities: enriched.responsibilities,
            country,
          }),
        };
      });
      setDraftPositions(items);
      setExpandedDraftId(items[0]?.draftId || null);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la génération de l’entreprise.');
    } finally {
      setLoadingBlueprint(false);
    }
  }

  function updateDraft(draftId: string, updater: (item: DraftPositionItem) => DraftPositionItem) {
    setDraftPositions((prev) => prev.map((d) => (d.draftId === draftId ? updater(d) : d)));
  }

  function removeDraft(draftId: string) {
    setDraftPositions((prev) => prev.filter((d) => d.draftId !== draftId));
  }

  async function handleUnlockExtraAgents(
    action: 'extra_slots_credits' | 'extra_slots_order' | 'upgrade_plan',
    additionalSlots = 1,
    targetPlanTier?: string,
  ) {
    setUnlockingQuota(true);
    setError(null);
    try {
      const apiCurrency = currency === 'XOF' || currency === 'XAF' ? 'XOF' : 'EUR';
      const res = await apiFetch<{
        unlocked?: boolean;
        quota?: OrganizationQuotaStatus;
        message?: string;
        paymentUrl?: string;
        order?: { referenceCode: string; status: string; statusNotes?: string };
      }>('/api/phase2/purchase-extra-agents', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          action,
          additionalSlots,
          targetPlanTier,
          currency: apiCurrency,
          paymentRail: 'feexpay',
        }),
      });
      if (res.quota) setQuota(res.quota);
      if (res.unlocked) {
        setNotice(res.message || 'Capacité d’agents augmentée immédiatement.');
        await Promise.all([loadPhase2(), onRefreshWorkspace()]);
        return true;
      } else if (res.paymentUrl) {
        setNotice(
          `Commande ${res.order?.referenceCode || ''} créée. Complétez le paiement pour activer vos +${additionalSlots} agent(s) : ${res.paymentUrl}`,
        );
      } else if (res.order) {
        setNotice(
          `Commande ${res.order.referenceCode} enregistrée (${res.order.statusNotes || res.order.status}).`,
        );
      }
      return false;
    } catch (err: any) {
      if (isActionCancelled(err)) return false;
      setError(err?.message || 'Impossible de débloquer des emplacements supplémentaires.');
      return false;
    } finally {
      setUnlockingQuota(false);
    }
  }

  async function handleQuickArchive(agentId: string) {
    setArchivingAgentId(agentId);
    setError(null);
    try {
      await confirmAndRunAction(
        {
          title: 'Licencier cet agent et libérer son poste',
          description:
            'L’agent recruté et son poste déployé seront supprimés partout dans votre entreprise, libérant immédiatement 1 emplacement. Le métier reste intact dans le catalogue.',
          confirmLabel: 'Confirmer le licenciement',
          tone: 'danger',
          successMessage: 'Agent licencié et emplacement libéré partout.',
        },
        async () => {
          await apiFetch(`/api/agents/${encodeURIComponent(agentId)}?organizationId=${encodeURIComponent(organizationId)}`, {
            method: 'DELETE',
          });
        },
      );
      setNotice('Agent licencié et supprimé partout : 1 emplacement a été libéré immédiatement.');
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du licenciement de l’agent.');
    } finally {
      setArchivingAgentId(null);
    }
  }

  async function handleDeploySelectedCompany() {
    const selected = draftPositions.filter((d) => d.selected);
    if (selected.length === 0) {
      setError('Sélectionnez au moins un poste à recruter.');
      return;
    }
    setDeployingBatch(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        recruitedCount: number;
        missionsCreatedCount: number;
        quota?: OrganizationQuotaStatus;
      }>('/api/phase2/deploy-workforce-batch', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          companyName: companyTitle || 'Mon Entreprise IA',
          avatarMode,
          positions: selected.map((d) => ({
            title: d.title,
            department: d.department,
            hierarchyTier: d.hierarchyTier,
            requiresHumanEscalation: d.requiresHumanEscalation,
            requiredSoftware: d.requiredSoftware,
            responsibilities: d.responsibilities,
            performanceObjectives: d.performanceObjectives,
            kpiTargets: d.kpiTargets,
            schedule: d.schedule,
            avatarId: d.avatarId,
            avatarMode: d.avatarMode || avatarMode,
            avatarCustomization: d.avatarCustomization,
            agentName: d.agentName,
            initialMissions: d.initialMissions,
            roleProfile: d.roleProfile,
          })),
        }),
      });
      if (res.quota) setQuota(res.quota);
      setNotice(
        `${res.recruitedCount} postes et agents déployés avec avatars, horaires, pays, instructions expert et ${res.missionsCreatedCount} missions créées automatiquement ci-dessous.`,
      );
      closeCompanyModal();
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      if (err?.data?.quota) setQuota(err.data.quota);
      setError(err?.message || 'Échec du recrutement collectif.');
    } finally {
      setDeployingBatch(false);
    }
  }

  // Hydrate direct standalone creation preview whenever a template is selected or typed
  function applyDirectTemplate(tmpl: WorldJobPositionTemplate) {
    const enrichment = buildDefaultEnrichmentForJob({
      title: tmpl.title,
      department: tmpl.department,
      responsibilities: tmpl.responsibilities,
      requiredSoftware: tmpl.requiredSoftware,
      requiresHumanEscalation: tmpl.requiresHumanEscalation,
    });
    setDirectTitle(tmpl.title);
    setDirectDept(tmpl.department);
    setDirectTier(tmpl.hierarchyTier);
    setDirectEscalation(tmpl.requiresHumanEscalation);
    setDirectResponsibilitiesText(enrichment.responsibilities.join('\n'));
    setDirectObjectivesText(enrichment.performanceObjectives.join('\n'));
    setDirectAvatarId(enrichment.suggestedAvatar.id);
    setDirectAgentName(`${enrichment.suggestedAvatar.name.split(' (')[0]} · ${tmpl.title}`);
    setDirectMissions(enrichment.initialMissions);
    setDirectRoleProfile(
      buildDefaultRoleProfile({
        title: tmpl.title,
        department: tmpl.department,
        responsibilities: enrichment.responsibilities,
        country: directRoleProfile.interventionCountry || country,
      }),
    );
    setSelectedTemplate(tmpl);
    setShowTitleSuggestions(false);
    setShowCatalogModal(false);
  }

  function recruitDraftIndividually(draft: DraftPositionItem) {
    closeCompanyModal();
    setEntryMode('direct');
    setDirectTitle(draft.title);
    setDirectDept(draft.department);
    setDirectTier(draft.hierarchyTier || 2);
    setDirectEscalation(Boolean(draft.requiresHumanEscalation));
    setDirectResponsibilitiesText(draft.responsibilities.join('\n'));
    setDirectObjectivesText(draft.performanceObjectives.join('\n'));
    setDirectAvatarId(draft.avatarId);
    setDirectAvatarMode(draft.avatarMode || avatarMode);
    setDirectAgentName(draft.agentName);
    setDirectSchedule({ ...draft.schedule });
    setDirectMissions([...draft.initialMissions]);
    setDirectRoleProfile({ ...draft.roleProfile });
    setShowTitleSuggestions(false);
    setNotice(
      `Poste individuel « ${draft.title} » chargé depuis le modèle d’entreprise : ajustez et recrutez-le seul ci-dessous.`,
    );
  }

  useEffect(() => {
    if (!preselectedRecruitIntent) return;
    setEntryMode('direct');
    const exactMatch = WORLD_JOB_POSITIONS.find(
      (p) => p.title.toLowerCase() === preselectedRecruitIntent.title.trim().toLowerCase(),
    );
    if (exactMatch) {
      applyDirectTemplate(exactMatch);
    } else {
      const enrich = buildDefaultEnrichmentForJob({
        title: preselectedRecruitIntent.title,
        department: preselectedRecruitIntent.department,
        responsibilities: preselectedRecruitIntent.responsibilities,
        requiredSoftware: preselectedRecruitIntent.requiredSoftware,
        requiresHumanEscalation: preselectedRecruitIntent.requiresHumanEscalation,
      });
      setDirectTitle(preselectedRecruitIntent.title);
      setDirectDept(preselectedRecruitIntent.department);
      setDirectTier(preselectedRecruitIntent.hierarchyTier || 2);
      setDirectEscalation(preselectedRecruitIntent.requiresHumanEscalation);
      setDirectResponsibilitiesText(enrich.responsibilities.join('\n'));
      setDirectObjectivesText(enrich.performanceObjectives.join('\n'));
      setDirectAvatarId(enrich.suggestedAvatar.id);
      setDirectAgentName(
        `${enrich.suggestedAvatar.name.split(' (')[0]} · ${preselectedRecruitIntent.title}`,
      );
      setDirectMissions(enrich.initialMissions);
      setDirectRoleProfile(
        buildDefaultRoleProfile({
          title: preselectedRecruitIntent.title,
          department: preselectedRecruitIntent.department,
          responsibilities: enrich.responsibilities,
          country: directRoleProfile.interventionCountry || country,
        }),
      );
    }
    if (preselectedRecruitIntent.scheduleStart && preselectedRecruitIntent.scheduleEnd) {
      setDirectSchedule((prev) => ({
        ...prev,
        startTime: preselectedRecruitIntent.scheduleStart!,
        endTime: preselectedRecruitIntent.scheduleEnd!,
      }));
    }
    setNotice(
      `Poste « ${preselectedRecruitIntent.title} » pré-configuré (1 poste = 1 agent). Finalisez son recrutement ci-dessous.`,
    );
    if (onClearRecruitIntent) onClearRecruitIntent();
  }, [preselectedRecruitIntent]);

  function handleDirectTitleInputChange(val: string) {
    setDirectTitle(val);
    setShowTitleSuggestions(true);
    const exact = WORLD_JOB_POSITIONS.find(
      (p) => p.title.toLowerCase() === val.trim().toLowerCase(),
    );
    if (exact) {
      applyDirectTemplate(exact);
    } else if (val.trim().length > 2) {
      const enrich = buildDefaultEnrichmentForJob({
        title: val.trim(),
        department: directDept || 'Opérations',
      });
      setDirectMissions(enrich.initialMissions);
      if (!directResponsibilitiesText) {
        setDirectResponsibilitiesText(enrich.responsibilities.join('\n'));
      }
      if (!directObjectivesText) {
        setDirectObjectivesText(enrich.performanceObjectives.join('\n'));
      }
      setDirectRoleProfile((prev) =>
        buildDefaultRoleProfile({
          title: val.trim(),
          department: directDept || 'Opérations',
          responsibilities: enrich.responsibilities,
          country: prev.interventionCountry || country,
          existing: {
            ...prev,
            expertSystemPrompt: undefined,
            platformAccessGrants: getSuggestedPlatformGrants(val.trim(), directDept || 'Opérations'),
          },
        }),
      );
    }
  }

  async function handleCreateDirectPositionAndAgent(e: React.FormEvent) {
    e.preventDefault();
    if (!directTitle.trim() || !directDept.trim()) return;
    setCreatingDirect(true);
    setError(null);
    setNotice(null);
    try {
      const responsibilities = directResponsibilitiesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const performanceObjectives = directObjectivesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await apiFetch<{
        position: JobPosition;
        agent: AgentRecord;
        createdMissions: MissionRecord[];
        quota?: OrganizationQuotaStatus;
      }>('/api/phase2/positions-with-agent', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          title: directTitle.trim(),
          department: directDept.trim(),
          hierarchyTier: directTier,
          requiresHumanEscalation: directEscalation,
          requiredSoftware: selectedTemplate?.requiredSoftware || ['Suite Bureautique', 'Notion Workspace'],
          responsibilities,
          performanceObjectives,
          schedule: directSchedule,
          avatarId: directAvatarId,
          avatarMode: directAvatarMode,
          avatarCustomization: directAvatarCustomization,
          agentName: directAgentName.trim() || undefined,
          initialMissions: directMissions.length > 0 ? directMissions : undefined,
          roleProfile: directRoleProfile,
        }),
      });

      if (res.quota) setQuota(res.quota);
      setNotice(
        `Poste « ${res.position.title} » + agent « ${res.agent.name} » créés avec contexte pays, instructions expert et ${res.createdMissions.length} missions automatiques.`,
      );
      setDirectTitle('');
      setDirectDept('');
      setDirectAgentName('');
      setDirectAvatarCustomization(undefined);
      setDirectResponsibilitiesText('');
      setDirectObjectivesText('');
      setDirectMissions([]);
      setDirectRoleProfile(buildDefaultRoleProfile({ title: '', department: '', country }));
      setSelectedTemplate(null);
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      if (err?.data?.quota) setQuota(err.data.quota);
      setError(err?.message || 'Erreur lors de la création du poste et de son agent.');
    } finally {
      setCreatingDirect(false);
    }
  }

  function startEditingDeployedPosition(
    pos: JobPosition,
    linkedAgent?: AgentRecord,
    linkedSchedule?: AgentSchedule,
  ) {
    setEditingPosId(pos.id);
    setEditTitle(pos.title);
    setEditDept(pos.department);
    setEditAgentName(linkedAgent?.name || '');
    setEditResponsibilitiesText((pos.responsibilities || []).join('\n'));
    const objectivesFromAgent =
      pos.performanceObjectives ||
      (linkedAgent?.agentOsMemory?.procedures || []).map((p) => p.replace(/^Objectif :\s*/i, ''));
    setEditObjectivesText(objectivesFromAgent.join('\n'));
    setEditEscalation(pos.requiresHumanEscalation);
    setEditLinkedAgentId(linkedAgent?.id);
    const existingProfile = extractAgentRoleProfile(linkedAgent || pos);
    setEditRoleProfile(
      buildDefaultRoleProfile({
        title: pos.title,
        department: pos.department,
        responsibilities: pos.responsibilities,
        country,
        existing: existingProfile,
      }),
    );
    setEditSchedule(
      linkedSchedule
        ? {
            timezone: linkedSchedule.timezone,
            workDays: linkedSchedule.workDays,
            startTime: linkedSchedule.startTime,
            endTime: linkedSchedule.endTime,
            breakStart: linkedSchedule.breakWindows?.[0]?.start || '12:30',
            breakEnd: linkedSchedule.breakWindows?.[0]?.end || '13:30',
            availabilityMode: linkedSchedule.availabilityMode,
          }
        : { ...DEFAULT_WORK_SCHEDULE },
    );
    const existingCustomization =
      linkedAgent?.avatarConfig?.customization || existingProfile?.avatarCustomization;
    const matchedAvatar = WORLD_AVATARS_CATALOG.find(
      (a) =>
        (existingCustomization?.avatarId && a.id === existingCustomization.avatarId) ||
        linkedAgent?.agentOsMemory?.preferences?.some((pref) => pref.includes(a.countryName)),
    );
    setEditAvatarId(matchedAvatar?.id || WORLD_AVATARS_CATALOG[0].id);
    setEditAvatarMode(
      existingCustomization?.renderMode ||
        (linkedAgent?.avatarConfig?.imageUrl?.startsWith('data:image/svg+xml') ? 'cartoon' : 'realistic_3d'),
    );
    setEditAvatarCustomization(existingCustomization);
  }

  async function handleSavePositionEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPosId) return;
    setSavingEdit(true);
    setError(null);
    try {
      await apiFetch(`/api/phase2/positions/${editingPosId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          organizationId,
          title: editTitle.trim(),
          department: editDept.trim(),
          agentName: editAgentName.trim() || undefined,
          requiresHumanEscalation: editEscalation,
          responsibilities: editResponsibilitiesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          performanceObjectives: editObjectivesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          linkedAgentId: editLinkedAgentId,
          avatarId: editAvatarId,
          avatarMode: editAvatarMode,
          avatarCustomization: editAvatarCustomization,
          schedule: editSchedule,
          roleProfile: editRoleProfile,
        }),
      });
      setNotice(`Poste « ${editTitle.trim()} », nom d’agent, pays, instructions, modèle IA et avatar mis à jour.`);
      setEditingPosId(null);
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de modifier le poste.');
    } finally {
      setSavingEdit(false);
    }
  }

  function startCustomizingAgentRole(
    pos: JobPosition,
    linkedAgent: AgentRecord,
    linkedSchedule?: AgentSchedule,
  ) {
    setEditingPosId(null);
    setCustomizingAgentId(linkedAgent.id);
    setCustomizingAgentName(linkedAgent.name || '');
    const existingProfile = extractAgentRoleProfile(linkedAgent || pos);
    setCustomizingRoleProfile(
      buildDefaultRoleProfile({
        title: pos.title,
        department: pos.department,
        responsibilities: pos.responsibilities,
        country,
        existing: existingProfile,
      }),
    );
    setCustomizingSchedule(
      linkedSchedule
        ? {
            timezone: linkedSchedule.timezone || 'Europe/Paris',
            workDays:
              Array.isArray(linkedSchedule.workDays) && linkedSchedule.workDays.length > 0
                ? linkedSchedule.workDays
                : ['mon', 'tue', 'wed', 'thu', 'fri'],
            startTime: linkedSchedule.startTime || '08:30',
            endTime: linkedSchedule.endTime || '17:30',
            breakStart: linkedSchedule.breakWindows?.[0]?.start || '12:30',
            breakEnd: linkedSchedule.breakWindows?.[0]?.end || '13:30',
            availabilityMode: linkedSchedule.availabilityMode || 'business_hours',
          }
        : { ...DEFAULT_WORK_SCHEDULE },
    );
  }

  async function handleSaveAgentRoleCustomization(e: React.FormEvent, linkedAgent: AgentRecord) {
    e.preventDefault();
    setSavingRoleCustom(true);
    setError(null);
    try {
      await apiFetch(`/api/agents/${encodeURIComponent(linkedAgent.id)}/role-profile`, {
        method: 'PATCH',
        body: JSON.stringify({
          organizationId,
          name: customizingAgentName.trim() || linkedAgent.name,
          roleProfile: customizingRoleProfile,
          schedule: customizingSchedule,
        }),
      });
      setNotice(
        `Rôle DNA, horaires (${customizingSchedule.startTime}–${customizingSchedule.endTime}), contexte et RAG mutualisé de « ${customizingAgentName.trim() || linkedAgent.name} » mis à jour (0 crédit consommé).`,
      );
      setCustomizingAgentId(null);
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’enregistrer la personnalisation du rôle.');
    } finally {
      setSavingRoleCustom(false);
    }
  }

  async function handleDeleteDeployedPosition(posId: string, title: string, linkedAgentId?: string) {
    setError(null);
    const hasLinkedAgent = Boolean(linkedAgentId);
    if (!hasLinkedAgent && !isPlatformAdmin) {
      setError('Seul l’administrateur peut supprimer un poste structurel sans agent recruté.');
      return;
    }
    await confirmAndRunAction(
      {
        title: hasLinkedAgent
          ? `Licencier l’agent du poste « ${title} »`
          : `Supprimer le poste « ${title} » (Admin)`,
        description: hasLinkedAgent
          ? 'Licencier cet agent supprime son poste recruté et son agent de partout (organigramme, bureau IA, missions, horaires). Le modèle de poste reste disponible dans le catalogue.'
          : 'Suppression administrative du poste structurel.',
        confirmLabel: hasLinkedAgent ? 'Licencier définitivement' : 'Supprimer le poste',
        tone: 'danger',
        successMessage: hasLinkedAgent
          ? `Agent du poste « ${title} » licencié et supprimé de tous les espaces.`
          : `Poste « ${title} » supprimé.`,
      },
      async () => {
        try {
          const qs = new URLSearchParams({ organizationId });
          if (linkedAgentId) qs.set('linkedAgentId', linkedAgentId);
          await apiFetch(`/api/phase2/positions/${posId}?${qs.toString()}`, {
            method: 'DELETE',
          });
          setNotice(
            hasLinkedAgent
              ? `Agent « ${title} » licencié et supprimé de partout (le poste reste dans le catalogue).`
              : `Poste « ${title} » supprimé de la structure active.`,
          );
          await Promise.all([loadPhase2(), onRefreshWorkspace()]);
        } catch (err: any) {
          setError(err?.message || 'Erreur lors de la suppression.');
        }
      },
    );
  }

  async function handleRunCommunicationAgencyScenario() {
    setRunningScenario(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        director: { name: string };
        teamCount: number;
        report: {
          executiveReport: string;
          verifiedPoints: string[];
          pendingOwnerApprovals: string[];
        };
      }>('/api/phase2/scenario-communication-agency', {
        method: 'POST',
        body: JSON.stringify({ organizationId, language }),
      });
      setScenarioResult({
        directorName: res.director.name,
        teamCount: res.teamCount,
        ...res.report,
      });
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du scénario Agence de Communication.');
    } finally {
      setRunningScenario(false);
    }
  }

  async function handleMovement(e: React.FormEvent) {
    e.preventDefault();
    if (!moveAgentId) return;
    setError(null);
    try {
      await apiFetch('/api/phase2/movements', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          agentId: moveAgentId,
          movementType: moveType,
          toPositionId: moveType === 'transferred' ? moveTargetPosId : null,
          replacementAgentId: moveType === 'substituted' ? moveReplacementId : null,
          reason: moveReason.trim() || 'Ajustement organisationnel',
        }),
      });
      setMoveReason('');
      setNotice('Mouvement RH enregistré avec conservation intégrale des documents et historiques.');
      await Promise.all([loadPhase2(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur mouvement RH.');
    }
  }

  const selectedDraftCount = draftPositions.filter((d) => d.selected).length;
  const activeAgentsCount = quota?.activeAgentsCount ?? agents.filter((a) => a.status !== 'archived').length;
  const totalMaxAgents = quota?.totalMaxAgents ?? 2;
  const remainingSlots = Math.max(0, totalMaxAgents - activeAgentsCount);
  const projectedTotalAgents = activeAgentsCount + selectedDraftCount;
  const modalShortage = Math.max(0, projectedTotalAgents - totalMaxAgents);
  const unitPriceEur = quota?.unitExtraAgentPriceEur ?? 5;
  const unitPriceXof = quota?.unitExtraAgentPriceXof ?? 3250;
  const unitCredits = quota?.unitExtraAgentCredits ?? 15;
  const walletCreditsTotal =
    Number(wallet?.monthlyIncludedCredits || 0) + Number(wallet?.purchasedCredits || 0);
  const modalExtraCostEur = modalShortage * unitPriceEur;
  const modalExtraCostXof = modalShortage * unitPriceXof;
  const modalExtraCredits = modalShortage * unitCredits;

  return (
    <div className="space-y-8 studio-enter">
      {/* Header & Guided Switch */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-display font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Recruter pour mon entreprise ou créer un poste directement'
              : 'Architecture Entreprise, Recrutement Atomique (1 Poste = 1 Agent) & Missions Auto'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Chaque poste créé déploie immédiatement son agent dédié, son avatar culturel, ses horaires et ses missions automatiques — éditables ou supprimables à tout moment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setEntryMode('company')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                entryMode === 'company'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
              Recruter pour mon entreprise
            </button>
            <button
              type="button"
              onClick={() => setEntryMode('direct')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                entryMode === 'direct'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              Créer un poste directement
            </button>
          </div>

          <button
            type="button"
            onClick={handleRunCommunicationAgencyScenario}
            disabled={runningScenario}
            className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-sky-700/40 dark:border-sky-600/40 text-sky-800 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            {runningScenario ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            Modèle Agence Comm
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-sm text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Live Plan Quota & Avatar Style Strip */}
      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>Forfait actif : {quota?.planName || 'Découverte'}</span>
              <span className="font-mono-tabular px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                {activeAgentsCount} / {totalMaxAgents} agent(s)
              </span>
              {(quota?.extraAgentSlots || 0) > 0 && (
                <span className="font-mono-tabular text-[11px] text-emerald-700 dark:text-emerald-400">
                  dont +{quota?.extraAgentSlots} emplacement(s) supplémentaire(s)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {remainingSlots > 0
                ? `${remainingSlots} poste(s) disponible(s) immédiatement · Agent supplémentaire à ${formatCurrencyAmount(unitPriceEur, currency, language, unitPriceXof)}/mois ou ${unitCredits} crédits.`
                : `Limite atteinte (${totalMaxAgents}/${totalMaxAgents}) · Débloquez +1 agent à ${formatCurrencyAmount(unitPriceEur, currency, language, unitPriceXof)} ou passez au forfait supérieur.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
            <button
              type="button"
              onClick={() => {
                setAvatarMode('realistic_3d');
                setDirectAvatarMode('realistic_3d');
              }}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                avatarMode === 'realistic_3d'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              3D Réaliste (540)
            </button>
            <button
              type="button"
              onClick={() => {
                setAvatarMode('cartoon');
                setDirectAvatarMode('cartoon');
              }}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                avatarMode === 'cartoon'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Cartoon (540)
            </button>
          </div>

          <button
            type="button"
            disabled={unlockingQuota}
            onClick={() => handleUnlockExtraAgents('extra_slots_credits', 1)}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Zap className="w-3.5 h-3.5" />
            +1 agent ({unitCredits} cr.)
          </button>

          <WhatsAdsStorefrontButton
            organizationId={organizationId}
            geniisBusinessId={organizationId}
            businessName={organization?.name || 'Mon Entreprise'}
            category={organization?.sector || 'Commerce local'}
            countryCode={organization?.country || country}
            currency={organization?.currency || currency}
            compact
          />

          <button
            type="button"
            onClick={openStripEditModal}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
            Éditer
          </button>

          {onNavigateToPayments && (
            <button
              type="button"
              onClick={onNavigateToPayments}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap"
            >
              Gérer forfait
            </button>
          )}
        </div>
      </div>

      {/* Scenario Executive Report */}
      {scenarioResult && (
        <div className="p-6 rounded-2xl border border-sky-300 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/20 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
              Rapport de direction · {scenarioResult.directorName} ({scenarioResult.teamCount} équipiers exécutés)
            </h2>
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> Exécution réelle terminée
            </span>
          </div>
          <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line">
            {scenarioResult.executiveReport}
          </p>
        </div>
      )}

      {/* MODE 1: COMPANY / AGENCY CATEGORY RECRUITMENT + EDITABLE MATRIX */}
      {entryMode === 'company' && (
        <div className="space-y-6 studio-enter">
          {/* Categories Catalog */}
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Compass className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                  1. Choisissez votre type d’entreprise ou d’agence ({WORLD_COMPANY_CATEGORIES.length} secteurs préconfigurés)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Cliquez sur une catégorie (BTP, Agence Comm, Studio Tournage, École & Répétiteur, Clinique, Finance, Usine…) pour lister immédiatement tous ses postes, attributions, objectifs KPI, horaires et avatars.
                </p>
              </div>
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder="Rechercher entreprise ou poste (Peintre, Carreleur, Maçon, BTP...)"
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                {categorySearch && (
                  <button
                    type="button"
                    onClick={() => setCategorySearch('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {matchingDirectPositionsFromCategorySearch.length > 0 && (
              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5" />
                    Postes individuels correspondants à « {categorySearch.trim()} » ({matchingDirectPositionsFromCategorySearch.length})
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEntryMode('direct');
                      setDirectTitle(categorySearch.trim());
                      setDirectDept('');
                      setShowTitleSuggestions(true);
                    }}
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    Voir tout dans « Créer un poste directement » →
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {matchingDirectPositionsFromCategorySearch.map((tmpl) => (
                    <button
                      key={tmpl.id}
                      type="button"
                      onClick={() => {
                        setEntryMode('direct');
                        applyDirectTemplate(tmpl);
                      }}
                      className="text-left p-2.5 rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-white dark:bg-slate-900 hover:border-emerald-500 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                        {tmpl.title}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {tmpl.department}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredCategories.map((cat) => {
                const Icon = CATEGORY_ICONS[cat.iconName] || Building2;
                const isActive = activeCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => openCompanyCategory(cat)}
                    className={`group text-left p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                      isActive
                        ? 'border-sky-600 ring-2 ring-sky-500/20 bg-sky-50/50 dark:bg-sky-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 hover:border-sky-400 dark:hover:border-sky-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: cat.accentColor }}
                      >
                        <Icon className="w-4.5 h-4.5" />
                      </div>
                      <span className="text-[11px] font-mono-tabular font-semibold text-slate-500 dark:text-slate-400">
                        {cat.positions.length} postes
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-300 transition-colors">
                        {cat.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {cat.sectorBadge}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 pt-0.5">
                        {cat.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom AI Company Blueprint bar */}
            <form
              onSubmit={handleGenerateCustomBlueprint}
              className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                <Sparkles className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                Structure sur mesure :
              </div>
              <input
                type="text"
                value={companyDesc}
                onChange={(e) => setCompanyDesc(e.target.value)}
                placeholder="Décrivez une autre activité spécifique pour générer son organigramme complet..."
                className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={loadingBlueprint || !companyDesc.trim()}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {loadingBlueprint ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Générer sur mesure
              </button>
            </form>
          </div>

          {/* LARGE RESPONSIVE COMPANY RECRUITMENT MODAL (replaces inline card expansion) */}
          {draftPositions.length > 0 &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Recrutement ${companyTitle}`}
                onClick={closeCompanyModal}
                className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto overscroll-contain"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full h-[94dvh] sm:h-auto sm:max-h-[90dvh] sm:my-auto sm:max-w-5xl rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden studio-enter"
                >
                {/* Sticky Modal Header */}
                <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col gap-3 shrink-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                        Structure prête au recrutement · 1 Poste = 1 Agent = Missions Auto
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={companyTitle}
                          onChange={(e) => setCompanyTitle(e.target.value)}
                          aria-label="Nom de votre entreprise"
                          className="text-lg sm:text-xl font-display font-semibold text-slate-900 dark:text-slate-100 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-600 focus:outline-none px-0.5 py-0.5 min-w-[200px]"
                        />
                        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          ({selectedDraftCount}/{draftPositions.length} sélectionnés)
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={closeCompanyModal}
                      aria-label="Fermer la fenêtre de recrutement"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    >
                      <X className="w-4 h-4" />
                      <span className="hidden sm:inline">Fermer</span>
                    </button>
                  </div>

                  {/* Toolbar inside modal header */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftPositions((prev) =>
                            prev.map((d) => ({ ...d, selected: selectedDraftCount < prev.length })),
                          )
                        }
                        className="px-3 py-1.5 font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {selectedDraftCount < draftPositions.length ? 'Tout cocher' : 'Tout décocher'}
                      </button>
                      <button
                        type="button"
                        onClick={handleAddCustomDraftPosition}
                        className="px-3 py-1.5 font-medium rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Ajouter un poste
                      </button>
                    </div>

                    {/* Dual Avatar Mode Toggle inside Modal (keeps all 540 cartoons & 540 3D) */}
                    <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMode('realistic_3d');
                          setDraftPositions((prev) =>
                            prev.map((d) => ({ ...d, avatarMode: 'realistic_3d' })),
                          );
                        }}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          avatarMode === 'realistic_3d'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Avatars 3D Réalistes
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMode('cartoon');
                          setDraftPositions((prev) =>
                            prev.map((d) => ({ ...d, avatarMode: 'cartoon' })),
                          );
                        }}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          avatarMode === 'cartoon'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Avatars Cartoon
                      </button>
                    </div>
                  </div>
                </div>

                {/* Scrollable Positions List inside Modal */}
                <div className="flex-1 overflow-y-auto px-4 sm:px-6 divide-y divide-slate-200 dark:divide-slate-800">
                  {draftPositions.map((draft) => {
                    const av = getAvatarByIdOrFallback(draft.avatarId);
                    const rowMode = draft.avatarMode || avatarMode;
                    const avUrl = getWorldAvatarDataUrl(
                      av,
                      rowMode,
                      custom3dOverrides,
                      draft.avatarCustomization,
                    );
                    const isExpanded = expandedDraftId === draft.draftId;

                    return (
                      <div
                        key={draft.draftId}
                        className={`py-4 transition-opacity ${draft.selected ? 'opacity-100' : 'opacity-50'}`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={draft.selected}
                              onChange={(e) =>
                                updateDraft(draft.draftId, (item) => ({
                                  ...item,
                                  selected: e.target.checked,
                                }))
                              }
                              aria-label={`Inclure le poste ${draft.title}`}
                              className="mt-2 h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600 cursor-pointer shrink-0"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setAvatarPickerTarget({
                                  mode: 'draft',
                                  draftId: draft.draftId,
                                  currentAvatarId: draft.avatarId,
                                  currentMode: rowMode,
                                  customization: draft.avatarCustomization,
                                  agentName: draft.agentName,
                                })
                              }
                              title="Choisir un portrait, teint, tenue ou nom d’agent"
                              className="relative group shrink-0"
                            >
                              <img
                                src={avUrl}
                                alt={av.name}
                                className="w-13 h-13 rounded-full object-cover border-2 border-slate-200 dark:border-slate-700 group-hover:border-sky-600 transition-colors"
                              />
                              <span className="block text-[10px] text-sky-700 dark:text-sky-400 font-medium mt-0.5 text-center">
                                {rowMode === 'realistic_3d' ? '3D' : 'Cartoon'}
                              </span>
                            </button>

                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {draft.title}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                                  · {draft.department} · Niv. {draft.hierarchyTier}
                                </span>
                              </div>
                              <div className="text-xs text-slate-600 dark:text-slate-300">
                                <span className="font-medium">Agent 1:1 :</span> {draft.agentName} ·{' '}
                                <span className="font-mono-tabular">
                                  {draft.schedule.workDays.length}j/sem {draft.schedule.startTime}–{draft.schedule.endTime}
                                </span>{' '}
                                · {draft.initialMissions.length} missions auto
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                KPI : {draft.kpiTargets.map((k) => `${k.label} (${k.target})`).join(' · ')}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0 self-end lg:self-center">
                            <button
                              type="button"
                              onClick={() => recruitDraftIndividually(draft)}
                              title="Extraire et recruter uniquement ce poste individuellement"
                              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 hover:bg-sky-100 dark:hover:bg-sky-900/40 text-sky-800 dark:text-sky-200 inline-flex items-center gap-1"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Poste seul
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDraftId(isExpanded ? null : draft.draftId)
                              }
                              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              {isExpanded ? 'Masquer configuration' : 'Pays, besoins, instructions & accès'}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeDraft(draft.draftId)}
                              title="Retirer ce poste de la liste"
                              className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="mt-4 pl-6 sm:pl-14 grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs studio-enter">
                            <div className="space-y-3">
                              <div>
                                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                                  Intitulé du poste & Nom de l’agent 1:1
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    value={draft.title}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (it) => ({ ...it, title: e.target.value }))
                                    }
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                  />
                                  <input
                                    type="text"
                                    value={draft.agentName}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (it) => ({ ...it, agentName: e.target.value }))
                                    }
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                                  Attributions & responsabilités (une par ligne)
                                </label>
                                <textarea
                                  rows={3}
                                  value={draft.responsibilities.join('\n')}
                                  onChange={(e) =>
                                    updateDraft(draft.draftId, (it) => ({
                                      ...it,
                                      responsibilities: e.target.value.split('\n'),
                                    }))
                                  }
                                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                />
                              </div>

                              <div>
                                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                                  Objectifs de performance précis (un par ligne)
                                </label>
                                <textarea
                                  rows={2}
                                  value={draft.performanceObjectives.join('\n')}
                                  onChange={(e) =>
                                    updateDraft(draft.draftId, (it) => ({
                                      ...it,
                                      performanceObjectives: e.target.value.split('\n'),
                                    }))
                                  }
                                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                />
                              </div>
                            </div>

                            <div className="space-y-3">
                              <div>
                                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                                  Horaires de travail du poste
                                </label>
                                <div className="flex flex-wrap gap-1 mb-2">
                                  {WEEK_DAYS.map((wd) => {
                                    const on = draft.schedule.workDays.includes(wd.id);
                                    return (
                                      <button
                                        key={wd.id}
                                        type="button"
                                        onClick={() =>
                                          updateDraft(draft.draftId, (it) => ({
                                            ...it,
                                            schedule: {
                                              ...it.schedule,
                                              workDays: on
                                                ? it.schedule.workDays.filter((x) => x !== wd.id)
                                                : [...it.schedule.workDays, wd.id],
                                            },
                                          }))
                                        }
                                        className={`px-2 py-1 rounded text-[11px] font-medium border ${
                                          on
                                            ? 'bg-sky-700 border-sky-700 text-white'
                                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                                        }`}
                                      >
                                        {wd.label}
                                      </button>
                                    );
                                  })}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <input
                                    type="time"
                                    value={draft.schedule.startTime}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (it) => ({
                                        ...it,
                                        schedule: { ...it.schedule, startTime: e.target.value },
                                      }))
                                    }
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                                  />
                                  <input
                                    type="time"
                                    value={draft.schedule.endTime}
                                    onChange={(e) =>
                                      updateDraft(draft.draftId, (it) => ({
                                        ...it,
                                        schedule: { ...it.schedule, endTime: e.target.value },
                                      }))
                                    }
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                                  />
                                </div>
                              </div>

                              <div className="pt-1">
                                <div className="font-medium text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                                  <Target className="w-3.5 h-3.5 text-emerald-600" />
                                  Missions créées automatiquement dès validation :
                                </div>
                                <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                                  {draft.initialMissions.map((m, idx) => (
                                    <li key={idx} className="truncate">
                                      • <span className="font-medium text-slate-800 dark:text-slate-200">{m.title}</span> — {m.objective}
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <label className="inline-flex items-center gap-2 pt-1 text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={draft.requiresHumanEscalation}
                                  onChange={(e) =>
                                    updateDraft(draft.draftId, (it) => ({
                                      ...it,
                                      requiresHumanEscalation: e.target.checked,
                                    }))
                                  }
                                  className="rounded border-slate-300"
                                />
                                Escalade humaine obligatoire pour les actions sensibles
                              </label>
                            </div>

                            <div className="lg:col-span-2 pt-1">
                              <RoleConfigFields
                                organizationId={organizationId}
                                agentName={draft.agentName}
                                currency={currency}
                                language={language}
                                title={draft.title}
                                department={draft.department}
                                responsibilities={draft.responsibilities}
                                defaultCountry={country}
                                value={draft.roleProfile}
                                onChange={(nextProfile) =>
                                  updateDraft(draft.draftId, (it) => ({
                                    ...it,
                                    roleProfile: nextProfile,
                                  }))
                                }
                                availableConnectors={availableConnectors}
                                compact
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Sticky Live Quota Gauge, Extra-Agent Pricing & Footer Actions */}
                <div className="px-4 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 shrink-0">
                  {error && (
                    <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {/* Collapsible Active Agents Drawer (Transparency & Slot Freeing) */}
                  {activeAgentsCount > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 p-3 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setShowActiveAgentsModal(!showActiveAgentsModal)}
                          className="flex items-center gap-2 text-left font-medium text-slate-800 dark:text-slate-200 hover:text-sky-700 dark:hover:text-sky-400 transition-colors"
                        >
                          <Users className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                          <span>
                            Agents actuellement en poste ({activeAgentsCount} actif{activeAgentsCount > 1 ? 's' : ''} sur {totalMaxAgents} autorisés)
                          </span>
                          <span className="text-[11px] font-normal text-slate-500">
                            · {showActiveAgentsModal ? 'Masquer' : 'Voir ou libérer des places'}
                          </span>
                          {showActiveAgentsModal ? (
                            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </button>

                        <span className="text-[11px] font-mono-tabular text-emerald-700 dark:text-emerald-400 font-semibold">
                          {remainingSlots} place{remainingSlots > 1 ? 's' : ''} disponible{remainingSlots > 1 ? 's' : ''}
                        </span>
                      </div>

                      {showActiveAgentsModal && (
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            💡 Vous pouvez archiver un agent inutilisé pour libérer immédiatement son emplacement dans votre quota sans effacer ses données ni ses livrables.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                            {agents
                              .filter((a) => a.status !== 'archived')
                              .map((ag) => (
                                <div
                                  key={ag.id}
                                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shadow-xs"
                                >
                                  <div className="min-w-0 flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                                      <UserCircle2 className="w-5 h-5 text-slate-500" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate text-[11px]">
                                        {ag.name}
                                      </div>
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                        {ag.roleTitle || ag.department || 'Agent'}
                                      </div>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={archivingAgentId === ag.id}
                                    onClick={() => handleQuickArchive(ag.id)}
                                    title="Archiver cet agent pour libérer immédiatement son quota"
                                    className="shrink-0 px-2 py-1 text-[10px] font-medium rounded-md border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 disabled:opacity-50 inline-flex items-center gap-1"
                                  >
                                    {archivingAgentId === ag.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Trash2 className="w-3 h-3" />
                                    )}
                                    Archiver
                                  </button>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Live Quota Progress + Cost Breakdown */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <span>Forfait : {quota?.planName || 'Découverte'}</span>
                        <span className="font-mono-tabular text-slate-500">
                          · Actifs {activeAgentsCount} + Sélectionnés {selectedDraftCount} ={' '}
                          <strong
                            className={
                              modalShortage > 0
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {projectedTotalAgents} / {totalMaxAgents} agents
                          </strong>
                        </span>
                      </div>
                      <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {modalShortage > 0
                          ? `Surplus : +${modalShortage} agent(s) · ${formatCurrencyAmount(
                              modalExtraCostEur,
                              currency,
                              language,
                              modalExtraCostXof,
                            )} / mois ou ${modalExtraCredits} cr.`
                          : 'Inclus dans votre forfait actif (0 coût extra)'}
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          modalShortage > 0 ? 'bg-amber-500' : 'bg-emerald-600'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((projectedTotalAgents / Math.max(1, totalMaxAgents)) * 100),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Quota Exceeded Alert + Instant Unlock / Upgrade Controls */}
                  {modalShortage > 0 && (
                    <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/30 space-y-2.5 text-xs">
                      <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold">
                            Votre forfait « {quota?.planName || 'Actuel'} » permet {totalMaxAgents} agent(s) maximum.
                          </span>{' '}
                          Vous avez sélectionné {selectedDraftCount} poste(s) : il manque{' '}
                          <strong className="font-mono-tabular">{modalShortage}</strong> emplacement(s). Décochez des postes ou débloquez la capacité ci-dessous :
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={unlockingQuota || walletCreditsTotal < modalExtraCredits}
                          onClick={() => handleUnlockExtraAgents('extra_slots_credits', modalShortage)}
                          className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          Débloquer +{modalShortage} agent(s) ({modalExtraCredits} cr. · solde {Math.floor(walletCreditsTotal)})
                        </button>

                        <button
                          type="button"
                          disabled={unlockingQuota}
                          onClick={() => handleUnlockExtraAgents('extra_slots_order', modalShortage)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold inline-flex items-center gap-1.5"
                        >
                          <CreditCard className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                          Payer +{modalShortage} agent(s) ({formatCurrencyAmount(modalExtraCostEur, currency, language, modalExtraCostXof)})
                        </button>

                        {quota?.nextPlan && (
                          <button
                            type="button"
                            disabled={unlockingQuota}
                            onClick={() =>
                              handleUnlockExtraAgents('upgrade_plan', 1, quota.nextPlan!.id)
                            }
                            className="px-3 py-1.5 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 font-semibold inline-flex items-center gap-1.5"
                          >
                            <TrendingUp className="w-3.5 h-3.5" />
                            Passer à {quota.nextPlan.name} ({quota.nextPlan.maxAgents} agents ·{' '}
                            {formatCurrencyAmount(
                              quota.nextPlan.monthlyPriceEur,
                              currency,
                              language,
                              quota.nextPlan.monthlyPriceXof,
                            )}
                            /mois)
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Modal Footer Buttons */}
                  <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={closeCompanyModal}
                      className="px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
                    >
                      <X className="w-4 h-4" />
                      Fermer
                    </button>

                    {modalShortage > 0 && walletCreditsTotal >= modalExtraCredits ? (
                      <button
                        type="button"
                        disabled={deployingBatch || unlockingQuota || selectedDraftCount === 0}
                        onClick={async () => {
                          const unlocked = await handleUnlockExtraAgents('extra_slots_credits', modalShortage);
                          if (unlocked) {
                            await handleDeploySelectedCompany();
                          }
                        }}
                        className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-sm"
                      >
                        {unlockingQuota || deployingBatch ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Zap className="w-4 h-4" />
                        )}
                        Débloquer +{modalShortage} agent(s) ({modalExtraCredits} cr.) et Recruter ({selectedDraftCount} postes)
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleDeploySelectedCompany}
                        disabled={deployingBatch || selectedDraftCount === 0 || modalShortage > 0}
                        className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        {deployingBatch ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UserPlus className="w-4 h-4" />
                        )}
                        Recruter pour mon entreprise ({selectedDraftCount} postes · {selectedDraftCount} agents)
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>,
              document.body,
            )}
        </div>
      )}

      {/* MODE 2: DIRECT STANDALONE POSITION + AGENT + SCHEDULE + AVATAR + AUTO-MISSIONS */}
      {entryMode === 'direct' && (
        <form
          onSubmit={handleCreateDirectPositionAndAgent}
          className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 studio-enter"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                Créer un poste directement (déploie Poste + Agent + Avatar + Horaires + Missions)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pas besoin de créer d’abord une entreprise : choisissez parmi {WORLD_JOB_POSITIONS.length}+ postes préexistants (artisanat, BTP, santé, studios 3D, gestion…) ou saisissez votre propre rôle.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCatalogModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 transition-colors shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Catalogue mondial ({WORLD_JOB_POSITIONS.length} postes)
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="text-slate-400 dark:text-slate-500 py-1">Accès rapides :</span>
            {[
              { label: 'Peintre Carreleur', title: 'Peintre Carreleur & Revêtements Mur/Sol' },
              { label: 'Menuisier / Cuisiniste 3D', title: 'Menuisier Bois, Ébéniste & Agenceur Sur-Mesure 3D' },
              { label: 'Mécanicien Auto/Moto', title: 'Mécanicien Automobile Toutes Générations (Thermique, Hybride & EV)' },
              { label: 'Bijoutier Joaillier 3D', title: 'Bijoutier Joaillier, Orfèvre & Sertisseur 3D' },
              { label: 'Coiffeur Visagiste 3D', title: 'Coiffeur Visagiste, Tresseur, Locks & Barbier 3D' },
              { label: 'Comptable Général', title: 'Comptable Général & Fiscaliste' },
              { label: 'Répétiteur pédagogique', title: 'Répétiteur avec explication pédagogique des cours' },
              { label: 'Responsable SEO', title: 'Responsable SEO & Analyste Mots-Clés Mondial' },
            ].map((chip) => {
              const tmpl = WORLD_JOB_POSITIONS.find((p) => p.title === chip.title);
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    if (tmpl) applyDirectTemplate(tmpl);
                    else handleDirectTitleInputChange(chip.title);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-sky-100 dark:hover:bg-sky-900/40 hover:text-sky-800 dark:hover:text-sky-300 border border-slate-200 dark:border-slate-700 transition-colors"
                >
                  + {chip.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Intitulé du poste
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={directTitle}
                      onChange={(e) => handleDirectTitleInputChange(e.target.value)}
                      onFocus={() => setShowTitleSuggestions(true)}
                      placeholder="Ex. : Peintre, Carreleur, Maçon, Mécanicien, Conducteur..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 pr-12"
                    />
                    {directTitle && (
                      <button
                        type="button"
                        onClick={() => {
                          setDirectTitle('');
                          setSelectedTemplate(null);
                          setShowTitleSuggestions(false);
                        }}
                        aria-label="Effacer l’intitulé"
                        className="absolute right-7 top-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                  </div>

                  {showTitleSuggestions && directTitle.trim().length >= 1 && (() => {
                    const matches = findJobPositionsByQuery(
                      directTitle,
                      undefined,
                      directDept || undefined,
                    ).slice(0, 12);
                    return (
                      <div className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl text-xs divide-y divide-slate-100 dark:divide-slate-800">
                        {matches.length === 0 ? (
                          <div className="px-3 py-2.5 text-slate-500">
                            Aucun modèle prédéfini pour « {directTitle.trim()} » — vous pouvez créer ce poste sur mesure ci-dessous.
                          </div>
                        ) : (
                          matches.map((tmpl) => (
                            <button
                              key={tmpl.id}
                              type="button"
                              onClick={() => applyDirectTemplate(tmpl)}
                              className="w-full px-3 py-2 text-left hover:bg-sky-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{tmpl.title}</div>
                                <div className="text-[10px] text-slate-500 truncate">{tmpl.department} · {tmpl.domain}</div>
                              </div>
                              <span className="text-[10px] font-mono-tabular text-slate-500 shrink-0">Niv. {tmpl.hierarchyTier}</span>
                            </button>
                          ))
                        )}
                        <div className="px-3 py-1.5 flex justify-between items-center bg-slate-50 dark:bg-slate-950">
                          <span className="text-[10px] text-slate-400">{matches.length} résultat(s)</span>
                          <button
                            type="button"
                            onClick={() => setShowTitleSuggestions(false)}
                            className="text-sky-700 dark:text-sky-400 text-[11px]"
                          >
                            Fermer
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Département (24 départements mondiaux)
                  </label>
                  <input
                    type="text"
                    list={deptDataListId}
                    value={directDept}
                    onChange={(e) => setDirectDept(e.target.value)}
                    placeholder="Choisir ou saisir un département"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <datalist id={deptDataListId}>
                    {WORLD_DEPARTMENTS.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.description}
                      </option>
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Attributions & rôle du poste (une par ligne)
                  </label>
                  <textarea
                    rows={3}
                    value={directResponsibilitiesText}
                    onChange={(e) => setDirectResponsibilitiesText(e.target.value)}
                    placeholder="Décrivez les attributions principales..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Objectifs de performance & KPI
                  </label>
                  <textarea
                    rows={3}
                    value={directObjectivesText}
                    onChange={(e) => setDirectObjectivesText(e.target.value)}
                    placeholder="Objectifs mesurables..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Niveau hiérarchique
                  </label>
                  <select
                    value={directTier}
                    onChange={(e) => setDirectTier(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value={1}>Niveau 1 (Direction)</option>
                    <option value={2}>Niveau 2 (Responsable)</option>
                    <option value={3}>Niveau 3 (Spécialiste)</option>
                    <option value={4}>Niveau 4 (Opérationnel)</option>
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={directEscalation}
                      onChange={(e) => setDirectEscalation(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Escalade humaine obligatoire
                  </label>
                </div>
              </div>

              <WorkScheduleEditor
                value={directSchedule}
                onChange={setDirectSchedule}
                countryCode={directRoleProfile.interventionCountry}
                compact
              />
            </div>

            {/* Right Preview: Avatar 1:1 + Auto-Missions */}
            <div className="lg:col-span-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-4">
              {(() => {
                const av = applyAvatarCustomization(
                  getAvatarByIdOrFallback(directAvatarId),
                  directAvatarCustomization,
                );
                return (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={getWorldAvatarDataUrl(
                            av,
                            directAvatarMode,
                            custom3dOverrides,
                            directAvatarCustomization,
                          )}
                          alt={av.name}
                          className="w-14 h-14 rounded-full object-cover border-2 border-white dark:border-slate-800 shadow-xs shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {av.name.replace(/\s*\([A-Z]{2}\)$/, '')} ({av.countryName})
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {av.culturalAttire} · Voix {av.voicePersona}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAvatarPickerTarget({
                            mode: 'direct',
                            currentAvatarId: directAvatarId,
                            currentMode: directAvatarMode,
                            customization: directAvatarCustomization,
                            agentName: directAgentName,
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        Avatar, teint & habits
                      </button>
                    </div>

                    <div className="inline-flex rounded-lg p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setDirectAvatarMode('realistic_3d')}
                        className={`px-2.5 py-1 rounded-md font-medium ${
                          directAvatarMode === 'realistic_3d'
                            ? 'bg-sky-700 text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        3D Réaliste
                      </button>
                      <button
                        type="button"
                        onClick={() => setDirectAvatarMode('cartoon')}
                        className={`px-2.5 py-1 rounded-md font-medium ${
                          directAvatarMode === 'cartoon'
                            ? 'bg-sky-700 text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Cartoon
                      </button>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Nom personnalisé de l’agent (optionnel)
                </label>
                <input
                  type="text"
                  value={directAgentName}
                  onChange={(e) => setDirectAgentName(e.target.value)}
                  placeholder="Généré automatiquement depuis l’avatar si vide"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-emerald-600" />
                  Missions initiales créées automatiquement :
                </div>
                {directMissions.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Saisissez un intitulé de poste pour prévisualiser les 3 missions qui seront créées automatiquement.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    {directMissions.map((m, idx) => (
                      <li key={idx} className="leading-snug">
                        • <span className="font-medium text-slate-800 dark:text-slate-200">{m.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {remainingSlots < 1 && (
                <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs space-y-2">
                  <div className="text-amber-900 dark:text-amber-200 font-medium">
                    Quota forfait atteint ({activeAgentsCount}/{totalMaxAgents} agents).
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={unlockingQuota || walletCreditsTotal < unitCredits}
                      onClick={() => handleUnlockExtraAgents('extra_slots_credits', 1)}
                      className="px-2.5 py-1 rounded bg-sky-700 text-white font-semibold disabled:opacity-50"
                    >
                      +1 agent ({unitCredits} cr.)
                    </button>
                    <button
                      type="button"
                      disabled={unlockingQuota}
                      onClick={() => handleUnlockExtraAgents('extra_slots_order', 1)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                    >
                      +1 agent ({formatCurrencyAmount(unitPriceEur, currency, language, unitPriceXof)})
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={creatingDirect || !directTitle.trim() || !directDept.trim() || remainingSlots < 1}
                className="w-full px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white inline-flex items-center justify-center gap-2"
              >
                {creatingDirect ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Créer le poste, son agent et ses missions automatiques
              </button>
            </div>
          </div>

          <RoleConfigFields
            organizationId={organizationId}
            agentName={directAgentName}
            currency={currency}
            language={language}
            title={directTitle || 'Nouveau poste'}
            department={directDept || 'Opérations'}
            responsibilities={directResponsibilitiesText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)}
            defaultCountry={country}
            value={directRoleProfile}
            onChange={setDirectRoleProfile}
            availableConnectors={availableConnectors}
          />
        </form>
      )}

      {/* LIVING ORG ROSTER: 1 POSITION = 1 AGENT = AVATAR = SCHEDULE = AUTOMATIC MISSIONS */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Network className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <div>
              <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                Organigramme Actif, Postes & Missions Automatiques ({phase2.positions.length} postes)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chaque carte regroupe le poste, son agent 1:1, son pays d’intervention, ses accès plateformes, ses horaires et ses missions.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {phase2.positions.length > 0 && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setOrgViewMode('cards')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    orgViewMode === 'cards'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Fiches détaillées
                </button>
                <button
                  type="button"
                  onClick={() => setOrgViewMode('tree')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1 ${
                    orgViewMode === 'tree'
                      ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs font-semibold'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Network className="w-3.5 h-3.5" />
                  Organigramme Arbre
                </button>
              </div>
            )}
            {departmentFilter && onClearDepartmentFilter && (
              <button
                type="button"
                onClick={onClearDepartmentFilter}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100"
              >
                Filtre : {departmentFilter} · Tout afficher ×
              </button>
            )}
            {onNavigateToMissions && (
              <button
                type="button"
                onClick={onNavigateToMissions}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                Ouvrir le Centre des Missions →
              </button>
            )}
          </div>
        </div>

        {phase2.positions.length === 0 ? (
          <div className="py-10 text-center space-y-2 text-sm text-slate-500 dark:text-slate-400">
            <p>Aucun poste actif pour le moment.</p>
            <p className="text-xs">
              Sélectionnez une catégorie d’entreprise ci-dessus (ex. BTP, Agence Comm, Studio Tournage) ou créez un poste directement.
            </p>
          </div>
        ) : orgViewMode === 'tree' ? (
          (() => {
            const visiblePositions = phase2.positions.filter(
              (pos) =>
                !departmentFilter ||
                pos.department.toLowerCase() === departmentFilter.toLowerCase(),
            );
            const posIdSet = new Set(visiblePositions.map((p) => p.id));
            const childrenByParent = new Map<string, JobPosition[]>();
            const rootPositions: JobPosition[] = [];

            for (const p of visiblePositions) {
              if (p.managerPositionId && posIdSet.has(p.managerPositionId)) {
                const list = childrenByParent.get(p.managerPositionId) || [];
                list.push(p);
                childrenByParent.set(p.managerPositionId, list);
              } else {
                rootPositions.push(p);
              }
            }

            // If there are no explicit managerPositionId links, group visually by hierarchyTier
            const hasExplicitParentLinks = visiblePositions.some(
              (p) => p.managerPositionId && posIdSet.has(p.managerPositionId),
            );

            const assignedAgentIdSet = new Set(
              phase2.assignments.filter((a) => a.status === 'active').map((a) => a.agentId),
            );
            const activeOnlyAgents = agents.filter((x) => x.status !== 'archived');

            const renderTreeNode = (pos: JobPosition, depth = 0): React.ReactNode => {
              const activeAssign = phase2.assignments.find(
                (a) => a.positionId === pos.id && a.status === 'active',
              );
              const linkedAgent = activeAssign
                ? activeOnlyAgents.find((x) => x.id === activeAssign.agentId)
                : activeOnlyAgents.find(
                    (x) => !assignedAgentIdSet.has(x.id) && x.roleTitle === pos.title,
                  );
              const linkedSchedule = linkedAgent
                ? schedules.find((s) => s.agentId === linkedAgent.id)
                : undefined;
              const children = childrenByParent.get(pos.id) || [];
              const isCollapsed = Boolean(collapsedTreeNodes[pos.id]);
              const avatarUrl = linkedAgent?.avatarConfig?.imageUrl;

              return (
                <div key={pos.id} className={depth > 0 ? 'pl-5 border-l-2 border-sky-200 dark:border-sky-900 ml-4 space-y-2' : 'space-y-2'}>
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {children.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedTreeNodes((prev) => ({ ...prev, [pos.id]: !prev[pos.id] }))
                          }
                          className="p-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                          title={isCollapsed ? 'Déplier la branche' : 'Replier la branche'}
                        >
                          {isCollapsed ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronUp className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={linkedAgent?.name || pos.title}
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-sky-700 text-white flex items-center justify-center text-xs font-bold shrink-0">
                          {(linkedAgent?.name || pos.title).slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {pos.title}
                          </span>
                          <span className="text-[11px] font-mono-tabular px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                            Niv. {pos.hierarchyTier}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {pos.department}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {linkedAgent ? `${linkedAgent.name} (${linkedAgent.status})` : 'Poste vacant'}
                          {children.length > 0 ? ` · ${children.length} poste(s) rattaché(s)` : ''}
                        </div>
                      </div>
                    </div>
                    {(isPlatformAdmin || linkedAgent) && (
                      <button
                        type="button"
                        onClick={() => {
                          setOrgViewMode('cards');
                          if (isPlatformAdmin) {
                            startEditingDeployedPosition(pos, linkedAgent, linkedSchedule);
                          } else if (linkedAgent) {
                            startCustomizingAgentRole(pos, linkedAgent, linkedSchedule);
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" /> Éditer
                      </button>
                    )}
                  </div>
                  {!isCollapsed && children.map((child) => renderTreeNode(child, depth + 1))}
                </div>
              );
            };

            if (!hasExplicitParentLinks) {
              const tiers = Array.from(new Set(visiblePositions.map((p) => p.hierarchyTier || 1))).sort(
                (a, b) => a - b,
              );
              return (
                <div className="space-y-4">
                  {tiers.map((tier) => {
                    const tierPositions = visiblePositions.filter((p) => (p.hierarchyTier || 1) === tier);
                    const tierCollapsed = Boolean(collapsedTreeNodes[`tier-${tier}`]);
                    return (
                      <div
                        key={tier}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 space-y-3"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedTreeNodes((prev) => ({
                              ...prev,
                              [`tier-${tier}`]: !prev[`tier-${tier}`],
                            }))
                          }
                          className="w-full flex items-center justify-between text-left"
                        >
                          <span className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                            Niveau hiérarchique {tier} ({tierPositions.length} poste{tierPositions.length > 1 ? 's' : ''})
                          </span>
                          {tierCollapsed ? (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          ) : (
                            <ChevronUp className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                        {!tierCollapsed && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pl-3 border-l-2 border-sky-200 dark:border-sky-900">
                            {tierPositions.map((pos) => renderTreeNode(pos, 0))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            }

            return <div className="space-y-3">{rootPositions.map((root) => renderTreeNode(root, 0))}</div>;
          })()
        ) : (
          <div className="space-y-4">
            {phase2.positions
              .filter(
                (pos) =>
                  !departmentFilter ||
                  pos.department.toLowerCase() === departmentFilter.toLowerCase(),
              )
              .map((pos) => {
              const activeAssign = phase2.assignments.find(
                (a) => a.positionId === pos.id && a.status === 'active',
              );
              const activeOnlyAgents = agents.filter((x) => x.status !== 'archived');
              const linkedAgent = activeAssign
                ? activeOnlyAgents.find((x) => x.id === activeAssign.agentId)
                : activeOnlyAgents.find((x) => x.roleTitle === pos.title && !phase2.assignments.some((as) => as.status === 'active' && as.agentId === x.id));
              const linkedSchedule = linkedAgent
                ? schedules.find((s) => s.agentId === linkedAgent.id)
                : undefined;
              const agentMissions = linkedAgent
                ? missions.filter((m) => m.agentId === linkedAgent.id)
                : [];
              const avatarUrl = linkedAgent?.avatarConfig?.imageUrl;
              const isEditingThis = editingPosId === pos.id;
              const isCustomizingThis = Boolean(linkedAgent && customizingAgentId === linkedAgent.id);
              const roleProf = extractAgentRoleProfile(linkedAgent || pos);
              const countrySpec = findCountrySpec(roleProf.interventionCountry);
              const enabledPlatforms = (roleProf.platformAccessGrants || []).filter((g) => g.enabled);
              const managerPos = pos.managerPositionId
                ? phase2.positions.find((p) => p.id === pos.managerPositionId)
                : undefined;
              const perf = linkedAgent ? perfMap[linkedAgent.id] : undefined;
              const remainingTasks =
                perf?.remainingUnfinishedTasks ??
                agentMissions.filter((m) => m.status !== 'completed' && m.status !== 'cancelled').length;
              const rewardText =
                perf?.grantedRewardLabel ||
                (perf?.annualRewardTier === 'or'
                  ? 'Excellence Or'
                  : perf?.annualRewardTier === 'argent'
                    ? 'Tableau Argent'
                    : perf?.annualRewardTier === 'bronze'
                      ? 'Mention Bronze'
                      : perf?.annualRewardTier === 'encouragement'
                        ? 'En progression'
                        : null);

              return (
                <div
                  key={pos.id}
                  className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={linkedAgent?.name || pos.title}
                          className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-sky-700 text-white flex items-center justify-center font-display font-semibold shrink-0">
                          {(linkedAgent?.name || pos.title).slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
                            {pos.title}
                          </h3>
                          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                            · {pos.department} · Niveau {pos.hierarchyTier}
                            {managerPos ? ` · Rattachement : ${managerPos.title}` : ''}
                          </span>
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-300">
                          Agent titulaire :{' '}
                          <span className="font-semibold">{linkedAgent?.name || 'Poste ouvert'}</span>
                          {linkedSchedule && (
                            <span className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                              {' '}
                              · Horaires {linkedSchedule.startTime}–{linkedSchedule.endTime} ({linkedSchedule.workDays.length}j/sem · {linkedSchedule.timezone})
                            </span>
                          )}
                        </div>
                        {linkedAgent && (
                          <div className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                              {(perf?.serviceHoursLogged ?? 0).toFixed(1)}h de service
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans">
                              En cours : <strong>{perf?.activeTaskTitle || 'Disponible'}</strong>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{remainingTasks} non terminée(s)</span>
                            {perf && (perf.overdueTasksCount ?? 0) > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                  {perf.overdueTasksCount} retard ({perf.totalDelayMinutes ?? 0} min)
                                </span>
                              </>
                            )}
                            {perf && (perf.creditBlockedCount ?? 0) > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Crédit épuisé (non pénalisé)</span>
                              </>
                            )}
                            {perf?.globalScore != null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-sky-700 dark:text-sky-400 font-semibold">
                                  Score {perf.globalScore}/100
                                </span>
                              </>
                            )}
                            {rewardText && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                  <Award className="w-3 h-3" /> {rewardText}
                                </span>
                              </>
                            )}
                          </div>
                        )}
                        {(countrySpec || roleProf.interventionCountry || enabledPlatforms.length > 0) && (
                          <div className="text-xs text-sky-800 dark:text-sky-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {(countrySpec || roleProf.interventionCountry) && (
                              <span>
                                Pays d’intervention : <strong>{countrySpec?.name || roleProf.interventionCountry}</strong>
                              </span>
                            )}
                            {enabledPlatforms.length > 0 && (
                              <span>
                                · Accès actifs :{' '}
                                {enabledPlatforms.map((g) => getConnectorSpec(g.provider).label.split(' ')[0]).join(', ')}
                              </span>
                            )}
                          </div>
                        )}
                        {pos.responsibilities?.length > 0 && (
                          <div className="text-xs text-slate-600 dark:text-slate-400">
                            Attributions : {pos.responsibilities.slice(0, 3).join(' · ')}
                          </div>
                        )}
                        {(pos.performanceObjectives?.length || linkedAgent?.agentOsMemory?.procedures?.length) ? (
                          <div className="text-xs text-emerald-700 dark:text-emerald-400">
                            Objectifs :{' '}
                            {(
                              pos.performanceObjectives ||
                              linkedAgent?.agentOsMemory?.procedures ||
                              []
                            )
                              .slice(0, 2)
                              .join(' · ')}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 self-end lg:self-start">
                      {linkedAgent && (
                        <button
                          type="button"
                          onClick={() =>
                            isCustomizingThis
                              ? setCustomizingAgentId(null)
                              : startCustomizingAgentRole(pos, linkedAgent, linkedSchedule)
                          }
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-800 dark:text-sky-200 inline-flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {isCustomizingThis ? 'Fermer l’édition' : 'Personnaliser rôle, horaires & RAG'}
                        </button>
                      )}
                      {isPlatformAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            isEditingThis
                              ? setEditingPosId(null)
                              : startEditingDeployedPosition(pos, linkedAgent, linkedSchedule)
                          }
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {isEditingThis ? 'Fermer' : 'Éditer (Admin)'}
                        </button>
                      )}
                      {(linkedAgent || isPlatformAdmin) && (
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteDeployedPosition(pos.id, pos.title, linkedAgent?.id)
                          }
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {linkedAgent ? 'Licencier l’agent' : 'Supprimer poste'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Position Editor (Admin only) */}
                  {isPlatformAdmin && isEditingThis && (
                    <form
                      onSubmit={handleSavePositionEdit}
                      className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 space-y-4 text-xs studio-enter"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Intitulé du poste
                          </label>
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Nom de l’agent
                          </label>
                          <input
                            type="text"
                            value={editAgentName}
                            onChange={(e) => setEditAgentName(e.target.value)}
                            placeholder="Nom personnalisé de l’agent"
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Département
                          </label>
                          <input
                            type="text"
                            value={editDept}
                            onChange={(e) => setEditDept(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Attributions (une par ligne)
                          </label>
                          <textarea
                            rows={3}
                            value={editResponsibilitiesText}
                            onChange={(e) => setEditResponsibilitiesText(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                            Objectifs de performance
                          </label>
                          <textarea
                            rows={3}
                            value={editObjectivesText}
                            onChange={(e) => setEditObjectivesText(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </div>
                      </div>

                      <RoleConfigFields
                        organizationId={organizationId}
                        agentId={editLinkedAgentId}
                        agentName={editAgentName}
                        currency={currency}
                        language={language}
                        title={editTitle}
                        department={editDept}
                        responsibilities={editResponsibilitiesText
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean)}
                        defaultCountry={country}
                        value={editRoleProfile}
                        onChange={setEditRoleProfile}
                        availableConnectors={availableConnectors}
                        compact
                      />

                      <WorkScheduleEditor
                        value={editSchedule}
                        onChange={setEditSchedule}
                        countryCode={editRoleProfile.interventionCountry}
                        compact
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setAvatarPickerTarget({
                              mode: 'edit',
                              currentAvatarId: editAvatarId,
                              currentMode: editAvatarMode,
                              customization: editAvatarCustomization,
                              agentName: editAgentName,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                        >
                          <UserCircle2 className="w-3.5 h-3.5" /> Avatar, teint & habits ({editAvatarMode === 'realistic_3d' ? '3D' : 'Cartoon'})
                        </button>

                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="px-4 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
                        >
                          {savingEdit ? 'Enregistrement...' : 'Enregistrer modifications'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Inline Org-User Role DNA, Schedules, Context & Shared RAG Customization */}
                  {isCustomizingThis && linkedAgent && (
                    <form
                      onSubmit={(e) => handleSaveAgentRoleCustomization(e, linkedAgent)}
                      className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 space-y-4 text-xs studio-enter"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            Personnalisation du Rôle DNA, Horaires, Contexte & RAG Mutualisé
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Choisissez parmi 50+ rôles experts prêts pour ce poste, configurez les horaires de service, précisez la classe/niveau et activez les packs à 0 crédit.
                          </div>
                        </div>
                        <div className="sm:w-64">
                          <input
                            type="text"
                            value={customizingAgentName}
                            onChange={(e) => setCustomizingAgentName(e.target.value)}
                            placeholder="Nom de l’agent (ex. Professeur Alex)"
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>

                      <WorkScheduleEditor
                        value={customizingSchedule}
                        onChange={setCustomizingSchedule}
                        countryCode={customizingRoleProfile.interventionCountry}
                        compact
                      />

                      <RoleConfigFields
                        organizationId={organizationId}
                        agentId={linkedAgent.id}
                        agentName={customizingAgentName}
                        currency={currency}
                        language={language}
                        title={pos.title}
                        department={pos.department}
                        responsibilities={pos.responsibilities || []}
                        defaultCountry={country}
                        value={customizingRoleProfile}
                        onChange={setCustomizingRoleProfile}
                        availableConnectors={availableConnectors}
                        compact
                      />

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setCustomizingAgentId(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                        >
                          Annuler
                        </button>
                        <button
                          type="submit"
                          disabled={savingRoleCustom}
                          className="px-4 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5"
                        >
                          {savingRoleCustom ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          {savingRoleCustom ? 'Enregistrement...' : 'Enregistrer rôle, horaires & RAG (0 crédit)'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Auto-created Missions directly visible inside the position */}
                  <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                        Missions automatiques du poste ({agentMissions.length})
                      </span>
                      {agentMissions.some((m) => m.status === 'awaiting_approval') && (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Validation humaine attendue
                        </span>
                      )}
                    </div>
                    {agentMissions.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Aucune mission assignée pour le moment.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {agentMissions.slice(0, 6).map((m) => (
                          <div
                            key={m.id}
                            className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {m.title}
                              </span>
                              <span
                                className={`font-mono-tabular text-[11px] shrink-0 ${
                                  m.status === 'completed'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : m.status === 'awaiting_approval'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-sky-700 dark:text-sky-400'
                                }`}
                              >
                                {m.status === 'completed'
                                  ? 'Terminée'
                                  : m.status === 'awaiting_approval'
                                  ? 'À approuver'
                                  : 'Active'}
                              </span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 line-clamp-2">
                              {m.objective}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* HR Movements & Audit */}
      {agents.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleMovement}
            className="lg:col-span-5 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
          >
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Mouvements RH (sans perte d’historique)
              </h3>
            </div>
            <select
              value={moveAgentId}
              onChange={(e) => setMoveAgentId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.status})
                </option>
              ))}
            </select>
            <select
              value={moveType}
              onChange={(e) => setMoveType(e.target.value as WorkforceMovementType)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="transferred">Transférer vers un autre poste</option>
              <option value="substituted">Remplacer par un autre agent</option>
              <option value="suspended">Suspendre temporairement</option>
              <option value="reactivated">Réactiver</option>
              <option value="archived">Archiver (conserve les livrables)</option>
            </select>

            {moveType === 'transferred' && (
              <select
                value={moveTargetPosId}
                onChange={(e) => setMoveTargetPosId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {phase2.positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    Nouveau poste : {p.title}
                  </option>
                ))}
              </select>
            )}

            {moveType === 'substituted' && (
              <select
                value={moveReplacementId}
                onChange={(e) => setMoveReplacementId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Choisir le remplaçant</option>
                {agents
                  .filter((a) => a.id !== moveAgentId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            )}

            <input
              type="text"
              value={moveReason}
              onChange={(e) => setMoveReason(e.target.value)}
              placeholder="Motif du mouvement"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              className="w-full px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
            >
              Valider le mouvement RH
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Historique des recrutements & mouvements ({phase2.movements.length})
              </h3>
            </div>
            {phase2.movements.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 dark:text-slate-400">
                Aucun mouvement enregistré.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {phase2.movements.slice(0, 8).map((mov) => {
                  const ag = agents.find((a) => a.id === mov.agentId);
                  return (
                    <div key={mov.id} className="px-5 py-3 flex items-center justify-between gap-4">
                      <div>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {ag?.name || 'Agent'}
                        </span>{' '}
                        · {mov.movementType} · {mov.reason}
                      </div>
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                        {new Date(mov.createdAt).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* World Job Catalog Modal */}
      {showCatalogModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Catalogue Mondial des Postes"
            onClick={() => setShowCatalogModal(false)}
            className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm overflow-y-auto overscroll-contain"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[88dvh] my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden studio-enter"
            >
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                  Catalogue Mondial des Postes ({WORLD_JOB_POSITIONS.length} rôles préconfigurés)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  24 départements internationaux · Sélectionnez un poste pour remplir automatiquement rôle, KPI et missions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCatalogModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Rechercher par métier, logiciel ou mot-clé (BTP, comptable, répétiteur, tournage, seo)..."
                  className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs">
                <button
                  type="button"
                  onClick={() => setCatalogDeptFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg whitespace-nowrap ${
                    catalogDeptFilter === 'ALL'
                      ? 'bg-sky-700 text-white font-medium'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Tous ({WORLD_JOB_POSITIONS.length})
                </button>
                {WORLD_DEPARTMENTS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setCatalogDeptFilter(d.name)}
                    className={`px-2.5 py-1 rounded-lg whitespace-nowrap ${
                      catalogDeptFilter === d.name
                        ? 'bg-sky-700 text-white font-medium'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {d.code} · {d.name.split(',')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
              {findJobPositionsByQuery(catalogSearch, catalogDeptFilter).map((tmpl) => (
                <div
                  key={tmpl.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-sky-500 transition-colors flex flex-col justify-between gap-2.5 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                        {tmpl.title}
                      </h4>
                      <span className="text-slate-500 font-mono-tabular shrink-0 text-[11px]">
                        Niv. {tmpl.hierarchyTier}
                      </span>
                    </div>
                    <div className="text-sky-700 dark:text-sky-400 text-[11px] font-medium">
                      {tmpl.department} · {tmpl.sector}
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 line-clamp-2 text-[11px]">
                      {tmpl.responsibilities.slice(0, 2).join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 truncate">
                      {tmpl.requiredSoftware.slice(0, 3).join(', ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => applyDirectTemplate(tmpl)}
                      className="px-3 py-1 text-xs font-medium rounded-lg bg-sky-700 text-white hover:bg-sky-800 inline-flex items-center gap-1 shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" /> Sélectionner
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* Strip Edit Modal: Active Organization, Default Country, Avatar Style & Quota */}
      {showStripEditModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Éditer l’entreprise et le forfait actif"
            onClick={() => setShowStripEditModal(false)}
            className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm overflow-y-auto overscroll-contain"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90dvh] my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden studio-enter"
            >
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                    Éditer l’espace, le pays par défaut & le forfait
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Modifiez l’organisation active, son pays réglementaire par défaut, le style d’avatar et votre capacité d’agents.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStripEditModal(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-6 text-xs">
                <form onSubmit={handleSaveStripOrgEdit} className="space-y-4">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                    1. Entreprise / espace de travail actif
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Nom de l’entreprise ou espace
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={orgEditName}
                        onChange={(e) => setOrgEditName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Secteur d’activité
                      </label>
                      <input
                        type="text"
                        value={orgEditSector}
                        onChange={(e) => setOrgEditSector(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Pays d’intervention par défaut (tous pays classés par continent)
                    </label>
                    <CountrySelect
                      value={orgEditCountry}
                      onChange={(code) => {
                        setOrgEditCountry(code);
                        const spec = findCountrySpec(code);
                        if (spec?.currency) setOrgEditCurrency(spec.currency);
                      }}
                      showContinentFilter
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Devise de référence
                      </label>
                      <input
                        type="text"
                        value={orgEditCurrency}
                        onChange={(e) => setOrgEditCurrency(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Fuseau horaire
                      </label>
                      <input
                        type="text"
                        value={orgEditTimezone}
                        onChange={(e) => setOrgEditTimezone(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingOrgEdit || !orgEditName.trim()}
                      className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold"
                    >
                      {savingOrgEdit ? 'Enregistrement...' : 'Enregistrer l’organisation'}
                    </button>
                  </div>
                </form>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                    2. Style d’avatar, capacité & forfait ({quota?.planName || 'Découverte'} · {activeAgentsCount}/{totalMaxAgents} agents)
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Style d’avatar par défaut
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Appliqué aux nouveaux recrutements et prévisualisations.
                      </div>
                    </div>
                    <div className="inline-flex rounded-lg p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMode('realistic_3d');
                          setDirectAvatarMode('realistic_3d');
                        }}
                        className={`px-3 py-1.5 rounded-md font-medium ${
                          avatarMode === 'realistic_3d'
                            ? 'bg-sky-700 text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        3D Réaliste (540)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMode('cartoon');
                          setDirectAvatarMode('cartoon');
                        }}
                        className={`px-3 py-1.5 rounded-md font-medium ${
                          avatarMode === 'cartoon'
                            ? 'bg-sky-700 text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Cartoon (540)
                      </button>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Ajouter des emplacements agents supplémentaires
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={extraSlotsInput}
                        onChange={(e) =>
                          setExtraSlotsInput(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                        }
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                      />
                      <button
                        type="button"
                        disabled={unlockingQuota}
                        onClick={() => handleUnlockExtraAgents('extra_slots_credits', extraSlotsInput)}
                        className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold disabled:opacity-50"
                      >
                        Débloquer +{extraSlotsInput} ({extraSlotsInput * unitCredits} crédits)
                      </button>
                      <button
                        type="button"
                        disabled={unlockingQuota}
                        onClick={() => handleUnlockExtraAgents('extra_slots_order', extraSlotsInput)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                      >
                        Commander +{extraSlotsInput} ({formatCurrencyAmount(extraSlotsInput * unitPriceEur, currency, language, extraSlotsInput * unitPriceXof)})
                      </button>
                    </div>
                  </div>

                  {planCatalog.length > 0 && (
                    <div className="space-y-2">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Changer de forfait
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {planCatalog.map((plan) => {
                          const isCurrent = quota?.planTier === plan.id;
                          return (
                            <div
                              key={plan.id}
                              className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                                isCurrent
                                  ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
                              }`}
                            >
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {plan.name} · {plan.maxAgents} agents
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {formatCurrencyAmount(
                                    plan.monthlyPriceEur,
                                    currency,
                                    language,
                                    plan.monthlyPriceXof,
                                  )}
                                  /mois
                                </div>
                              </div>
                              {isCurrent ? (
                                <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                                  Actif
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={unlockingQuota}
                                  onClick={() =>
                                    handleUnlockExtraAgents('upgrade_plan', 1, plan.id)
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-[11px]"
                                >
                                  Activer
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* World Avatar Picker Modal */}
      <WorldAvatarPickerModal
        open={Boolean(avatarPickerTarget)}
        organizationId={organizationId}
        selectedAvatarId={avatarPickerTarget?.currentAvatarId}
        initialMode={avatarPickerTarget?.currentMode || avatarMode}
        initialCustomization={avatarPickerTarget?.customization}
        initialAgentName={avatarPickerTarget?.agentName}
        custom3dOverrides={custom3dOverrides}
        onClose={() => setAvatarPickerTarget(null)}
        onSelect={(av, chosenMode, _resolvedUrl, chosenCustomization, chosenAgentName) => {
          if (!avatarPickerTarget) return;
          if (avatarPickerTarget.mode === 'draft') {
            updateDraft(avatarPickerTarget.draftId, (it) => ({
              ...it,
              avatarId: av.id,
              avatarMode: chosenMode,
              avatarCustomization: chosenCustomization,
              agentName:
                chosenAgentName?.trim() || `${av.name.split(' (')[0]} · ${it.title}`,
            }));
          } else if (avatarPickerTarget.mode === 'direct') {
            setDirectAvatarId(av.id);
            setDirectAvatarMode(chosenMode);
            setDirectAvatarCustomization(chosenCustomization);
            if (chosenAgentName?.trim()) {
              setDirectAgentName(chosenAgentName.trim());
            } else if (!directAgentName || directAgentName.includes(' · ')) {
              setDirectAgentName(`${av.name.split(' (')[0]} · ${directTitle || 'Agent'}`);
            }
          } else if (avatarPickerTarget.mode === 'edit') {
            setEditAvatarId(av.id);
            setEditAvatarMode(chosenMode);
            setEditAvatarCustomization(chosenCustomization);
            if (chosenAgentName?.trim()) {
              setEditAgentName(chosenAgentName.trim());
            }
          }
        }}
      />
    </div>
  );
};
