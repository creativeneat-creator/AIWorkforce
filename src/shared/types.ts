export type SupportedLanguage =
  | 'fr'
  | 'en'
  | 'es'
  | 'pt'
  | 'de'
  | 'it'
  | 'nl'
  | 'ar'
  | 'ber'
  | 'he'
  | 'fa'
  | 'tr'
  | 'sw'
  | 'yo'
  | 'wo'
  | 'fon'
  | 'ee'
  | 'ff'
  | 'ha'
  | 'ig'
  | 'ln'
  | 'rw'
  | 'lg'
  | 'mg'
  | 'am'
  | 'om'
  | 'so'
  | 'ny'
  | 'sn'
  | 'zu'
  | 'xh'
  | 'af'
  | 'ak'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'hi'
  | 'bn'
  | 'ta'
  | 'te'
  | 'ur'
  | 'id'
  | 'ms'
  | 'vi'
  | 'th'
  | 'tl'
  | 'ru'
  | 'pl'
  | 'uk'
  | 'ro'
  | 'el';

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  'fr',
  'en',
  'es',
  'pt',
  'de',
  'it',
  'nl',
  'ar',
  'ber',
  'he',
  'fa',
  'tr',
  'sw',
  'yo',
  'wo',
  'fon',
  'ee',
  'ff',
  'ha',
  'ig',
  'ln',
  'rw',
  'lg',
  'mg',
  'am',
  'om',
  'so',
  'ny',
  'sn',
  'zu',
  'xh',
  'af',
  'ak',
  'zh',
  'ja',
  'ko',
  'hi',
  'bn',
  'ta',
  'te',
  'ur',
  'id',
  'ms',
  'vi',
  'th',
  'tl',
  'ru',
  'pl',
  'uk',
  'ro',
  'el',
];
export type UiMode = 'simple' | 'expert';
export type ThemeMode = 'light' | 'dark';
export type RiskClass = 'A' | 'B' | 'C' | 'D' | 'E';
export type AutonomyLevel = 1 | 2 | 3 | 4 | 5;
export type AccessLevel =
  | 'read'
  | 'create'
  | 'update'
  | 'delete'
  | 'publish'
  | 'execute'
  | 'admin';

export type PermissionScopeType =
  | 'organization'
  | 'team'
  | 'project'
  | 'application'
  | 'software'
  | 'folder'
  | 'api'
  | 'operation';

export type AgentStatus = 'draft' | 'active' | 'paused' | 'suspended' | 'archived';
export type ModelTier = 'fast' | 'balanced' | 'reasoning' | 'multimodal';
export type TriggerType = 'one_off' | 'recurring' | 'conditional' | 'continuous' | 'multi_agent';
export type MissionStatus =
  | 'queued'
  | 'awaiting_approval'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type AssetCategory = 'media' | 'pdf' | 'avatar' | 'document' | 'deliverable' | 'copy';
export type PlanTier = 'free' | 'starter' | 'pro' | 'business' | 'business_plus' | 'enterprise';

export type NavSectionId =
  | 'overview'
  | 'agent_desk'
  | 'delegation_absence'
  | 'agent_training'
  | 'workforce'
  | 'team'
  | 'missions'
  | 'control'
  | 'tutor'
  | 'teacher'
  | 'creative'
  | 'vertical_studio'
  | 'seo_studio'
  | 'dev_studio'
  | 'runtime'
  | 'network'
  | 'payments'
  | 'byom'
  | 'storage'
  | 'integrations'
  | 'nextgen_hub'
  | 'revenue_hunter'
  | 'admin_backoffice'
  | 'admin_database'
  | 'site_settings'
  | 'genuis_seo'
  | 'help'
  | 'settings';

export interface IntegrationReadiness {
  supabaseAuthReady: boolean;
  supabaseDbReady: boolean;
  r2StorageReady: boolean;
  geminiReady: boolean;
  persistenceMode: 'supabase_postgres' | 'session_preview_unconfigured';
  missingEnvVars: string[];
}

export type AvatarRenderMode = 'realistic_3d' | 'cartoon';

export interface Organization {
  id: string;
  ownerUserId: string;
  name: string;
  slug: string;
  sector: string;
  country: string;
  defaultLanguage: SupportedLanguage;
  timezone: string;
  currency: string;
  planTier: PlanTier;
  extraAgentSlots?: number;
  createdAt: string;
}

export interface OrganizationQuotaStatus {
  organizationId: string;
  planTier: PlanTier;
  planName: string;
  baseMaxAgents: number;
  extraAgentSlots: number;
  totalMaxAgents: number;
  activeAgentsCount: number;
  remainingSlots: number;
  unitExtraAgentPriceEur: number;
  unitExtraAgentPriceXof: number;
  unitExtraAgentCredits: number;
  nextPlan: {
    id: PlanTier;
    name: string;
    maxAgents: number;
    monthlyPriceEur: number;
    monthlyPriceXof: number;
  } | null;
}

export type PlanFeatureKey =
  | 'vaultEnabled'
  | 'exportsEnabled'
  | 'tutorEducationEnabled'
  | 'enterpriseWorkforceEnabled'
  | 'studioCreationEnabled'
  | 'seoAuditEnabled'
  | 'sharedNetworkEnabled'
  | 'schedulerAutopilotEnabled'
  | 'byomAllowed'
  | 'digitalTwinAllowed'
  | 'prioritySupport'
  | 'exportWatermarkEnabled'
  | 'sponsorBannerEnabled';

export interface PlanModuleEntitlements {
  vaultEnabled: boolean;
  exportsEnabled: boolean;
  tutorEducationEnabled: boolean;
  enterpriseWorkforceEnabled: boolean;
  studioCreationEnabled: boolean;
  seoAuditEnabled: boolean;
  sharedNetworkEnabled: boolean;
  schedulerAutopilotEnabled: boolean;
  byomAllowed: boolean;
  digitalTwinAllowed: boolean;
  prioritySupport: boolean;
  exportWatermarkEnabled: boolean;
  sponsorBannerEnabled: boolean;
  companionDevicesMax: number; // -1 = illimité, 0 = désactivé
  storageQuotaMb: number; // -1 = illimité
  dailyMissionCap: number; // 0 = illimité
  allowedAiModelTiers: Array<'best_value_power' | 'affordable_elite' | 'premium_frontier'>;
}

export interface PlanCustomOption {
  id: string;
  label: string;
  enabled: boolean;
  linkedFeature?: PlanFeatureKey | 'none';
  valueBadge?: string;
}

export interface FreeTierEconomyConfig {
  earnedCreditsEnabled: boolean;
  signupBaseCredits: number;
  emailVerifiedBonus: number;
  appInstallBonus: number;
  referralBonus: number;
  preferCacheOnFreePlan: boolean;
  allowFreeTierUserKeyOrLocal: boolean;
  freeWatermarkText: string;
  sponsorCardEnabled: boolean;
  sponsorCardBadge: string;
  sponsorCardTitle: string;
  sponsorCardText: string;
  sponsorCardCtaLabel: string;
  sponsorCardUrl: string;
  microPassEnabled: boolean;
  microPassLabel: string;
  microPassDurationHours: number;
  microPassPriceEur: number;
  microPassPriceXof: number;
  microPassCreditsGranted: number;
  revenueHunterAddonEnabled?: boolean;
  revenueHunterAddonLabel?: string;
  revenueHunterAddonDurationDays?: number;
  revenueHunterAddonPriceEur?: number;
  revenueHunterAddonPriceXof?: number;
}

export interface PlanTierSpec {
  id: PlanTier;
  name: string;
  badge?: string;
  isPopular?: boolean;
  monthlyPriceEur: number;
  monthlyPriceXof: number;
  monthlyPriceUsd?: number;
  maxAgents: number;
  monthlyIncludedCredits: number;
  maxOrganizations: number;
  byomAllowed: boolean;
  digitalTwinAllowed: boolean;
  highlights: string[];
  entitlements?: PlanModuleEntitlements;
  customOptions?: PlanCustomOption[];
}

export interface RevenueHunterEntitlement {
  hasAccess: boolean;
  mode: 'included_in_plan' | 'standalone_addon' | 'micro_pass' | 'available_as_addon';
  planName: string;
  standaloneActive: boolean;
  standaloneExpiresAt: string | null;
  standaloneEnabled: boolean;
  addonLabel: string;
  addonDurationDays: number;
  addonPriceEur: number;
  addonPriceXof: number;
}

export interface OrganizationPlanRuntime {
  planTier: string;
  planSpec: PlanTierSpec;
  entitlements: PlanModuleEntitlements;
  economyConfig: FreeTierEconomyConfig;
  microPassActive: boolean;
  microPassExpiresAt: string | null;
  microPassLabel: string | null;
  dailyUsed: number;
  claimedBonuses: string[];
  minPaidPlanPriceEur?: number;
  minPaidPlanPriceXof?: number;
  minPaidPlanPriceUsd?: number;
}

export interface ProfessionDefinition {
  id: string;
  organizationId?: string | null;
  title: string;
  slug: string;
  domain: string;
  category: string;
  description: string;
  isRegulated: boolean;
  guardrailPolicy?: string | null;
  responsibilities: string[];
  tasks: string[];
  skillsRequired: string[];
  toolsRequired: string[];
  softwareRequired: string[];
  defaultPermissions: string[];
  expectedDeliverables: string[];
  workMethods: string[];
  version: number;
  visibility: 'system' | 'private' | 'shared_pending' | 'shared_approved';
  createdAt: string;
}

export interface SkillDefinition {
  id: string;
  organizationId?: string | null;
  name: string;
  category: string;
  description: string;
  riskClass: RiskClass;
  triggerConditions: string[];
  inputsSchema: string[];
  outputsSchema: string[];
  executionSteps: string[];
  failureModes: string[];
  version: number;
  isShared: boolean;
  createdAt: string;
}

export interface CustomNeedField {
  id: string;
  label: string;
  value: string;
}

export interface AgentPlatformAccessGrant {
  connectorId?: string;
  provider: CmsProvider;
  label: string;
  scopes: string[];
  requireHumanApproval: boolean;
  enabled: boolean;
}

export interface AgentAvatarCustomization {
  avatarId?: string;
  renderMode?: AvatarRenderMode;
  skinTone?: string;
  attireType?: 'suit' | 'blazer' | 'traditional' | 'lab_coat' | 'safety_vest' | 'chef_apron' | 'tech_casual' | 'creative' | 'hijab_pro';
  culturalAttire?: string;
  hairStyle?: 'short' | 'fade' | 'afro' | 'curly' | 'braids' | 'long' | 'bun' | 'hijab';
  hairColor?: string;
  palettePrimary?: string;
  paletteAccent?: string;
  customImageUrl?: string;
}

export interface AgentAiModelPreference {
  mode: 'auto' | 'admin_catalog' | 'user_byom';
  catalogModelId?: string;
  byomConfigId?: string;
  dualBrainEnabled?: boolean;
  secondaryCatalogModelId?: string;
  estimatedMonthlyMissions?: number;
}

export interface TocSyllabusRecord {
  id: string;
  title: string;
  subject?: string;
  chapters: string[];
  createdAt: string;
}

export interface SharedKnowledgePack {
  id: string;
  roleFamily: string;
  countryCode: string;
  levelOrSector: string;
  subject?: string | null;
  language: string;
  title: string;
  summary: string;
  chapters: string[];
  keyReferences: string[];
  sourceType: 'official_seed' | 'ai_first_comer' | 'community_approved' | 'community_pending';
  status: 'active' | 'pending_review' | 'rejected';
  usageCount: number;
  contributedByOrgId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentRoleProfile {
  interventionCountry?: string;
  specificContext?: Record<string, string>;
  customNeeds?: CustomNeedField[];
  expertSystemPrompt?: string;
  userInstructions?: string;
  selectedBlueprintId?: string;
  selectedBlueprintTitle?: string;
  sharedPackIds?: string[];
  tocSyllabi?: TocSyllabusRecord[];
  platformAccessGrants?: AgentPlatformAccessGrant[];
  aiModelPreference?: AgentAiModelPreference;
  avatarCustomization?: AgentAvatarCustomization;
}

export interface AgentMemoryOS {
  facts: string[];
  procedures: string[];
  preferences: string[];
  roleProfile?: AgentRoleProfile;
}

export interface AgentRecord {
  id: string;
  organizationId: string;
  professionId?: string | null;
  name: string;
  roleTitle: string;
  department: string;
  missionSummary: string;
  autonomyLevel: AutonomyLevel;
  riskCeiling: RiskClass;
  preferredModelTier: ModelTier;
  status: AgentStatus;
  avatarConfig: {
    style: '2D' | '3D' | 'editorial' | 'monogram';
    accentColor: string;
    voicePersona?: string;
    imageUrl?: string;
    customization?: AgentAvatarCustomization;
  };
  agentOsMemory: AgentMemoryOS;
  roleProfile?: AgentRoleProfile;
  version: number;
  createdAt: string;
}

export interface AgentSchedule {
  id: string;
  organizationId: string;
  agentId: string;
  timezone: string;
  workDays: string[];
  startTime: string;
  endTime: string;
  breakWindows: { start: string; end: string }[];
  availabilityMode: 'business_hours' | 'continuous' | 'on_demand' | 'scheduled_only';
  machineExecBudgetMin: number;
  exceptions: { date: string; reason: string }[];
  priority: number;
  updatedAt: string;
}

export interface PermissionPolicy {
  id: string;
  organizationId: string;
  agentId: string;
  naturalLanguageRule: string;
  compiledSummary: string;
  accessLevels: AccessLevel[];
  scopeType: PermissionScopeType;
  scopeTarget: string;
  riskClass: RiskClass;
  requiresExplicitApproval: boolean;
  expiresAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export interface MissionStep {
  index: number;
  title: string;
  actionType: 'internal_analysis' | 'document_draft' | 'external_action' | 'human_checkpoint';
  riskClass: RiskClass;
  requiresApproval: boolean;
  status: 'pending' | 'awaiting_approval' | 'completed' | 'blocked' | 'skipped';
  output?: string;
}

export interface MissionRecord {
  id: string;
  organizationId: string;
  agentId: string;
  title: string;
  objective: string;
  triggerType: TriggerType;
  status: MissionStatus;
  riskClass: RiskClass;
  deduplicationKey: string;
  steps: MissionStep[];
  resultSummary?: string | null;
  deliverableAssetIds: string[];
  modelUsed?: string | null;
  creditsSpent: number;
  interventionCountry?: string | null;
  dueAt?: string | null;
  resumeAt?: string | null;
  blockerCategory?: 'credit_exhausted' | 'missing_access' | 'human_approval' | 'external_error' | 'meeting_pause' | null;
  penalizeAgent?: boolean;
  delayMinutes?: number;
  loggedMinutes?: number;
  createdAt: string;
}

export interface StorageAsset {
  id: string;
  organizationId: string;
  agentId?: string | null;
  missionId?: string | null;
  category: AssetCategory;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  r2Bucket: string;
  r2ObjectKey: string;
  sha256Checksum: string;
  visibility: 'private' | 'organization' | 'public';
  signedUrl?: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  organizationId: string;
  actorType: 'human' | 'agent' | 'system';
  actorId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  riskClass: RiskClass;
  decision: 'allowed' | 'approved' | 'blocked' | 'pending_approval' | 'failed';
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CreditWallet {
  organizationId: string;
  purchasedCredits: number;
  monthlyIncludedCredits: number;
  updatedAt: string;
}

export interface CreditLedgerEntry {
  id: string;
  organizationId: string;
  resourceType:
    | 'ai_reasoning'
    | 'multimedia'
    | 'execution'
    | 'browsing'
    | 'storage_r2'
    | 'purchase'
    | 'plan_grant';
  deltaCredits: number;
  byomExternal: boolean;
  description: string;
  idempotencyKey?: string | null;
  createdAt: string;
}

// --- Phase 2: AI Company Builder, Universal Recruitment Engine & Avatar Studio ---

export interface KpiTarget {
  label: string;
  target: string;
}

export interface WorkSchedulePreset {
  timezone: string;
  workDays: string[];
  startTime: string;
  endTime: string;
  breakStart: string;
  breakEnd: string;
  availabilityMode: 'business_hours' | 'continuous' | 'on_demand' | 'scheduled_only';
}

export interface AutoMissionSeed {
  title: string;
  objective: string;
  triggerType: TriggerType;
  riskClass: RiskClass;
}

export interface CompanyPositionTemplate {
  id: string;
  title: string;
  department: string;
  hierarchyTier: 1 | 2 | 3 | 4 | 5;
  requiresHumanEscalation: boolean;
  requiredSoftware: string[];
  responsibilities: string[];
  performanceObjectives: string[];
  kpiTargets: KpiTarget[];
  defaultSchedule: WorkSchedulePreset;
  suggestedAvatarId?: string;
  initialMissions: AutoMissionSeed[];
  roleProfile?: AgentRoleProfile;
}

export interface CompanyCategoryTemplate {
  id: string;
  name: string;
  sectorBadge: string;
  iconName: string;
  description: string;
  defaultTimezone: string;
  accentColor: string;
  positions: CompanyPositionTemplate[];
}

export interface JobPosition {
  id: string;
  organizationId: string;
  title: string;
  department: string;
  professionId?: string | null;
  headcountTarget: number;
  managerPositionId?: string | null;
  hierarchyTier: number;
  requiresHumanEscalation: boolean;
  requiredSoftware: string[];
  responsibilities: string[];
  performanceObjectives?: string[];
  kpiTargets?: KpiTarget[];
  roleProfile?: AgentRoleProfile;
  status: 'open' | 'filled' | 'paused' | 'archived';
  createdAt: string;
}

export interface AgentAssignment {
  id: string;
  organizationId: string;
  positionId: string;
  agentId: string;
  teamName: string;
  managerAgentId?: string | null;
  isPrimary: boolean;
  status: 'active' | 'substituted' | 'suspended' | 'archived';
  assignedAt: string;
  endedAt?: string | null;
}

export type WorkforceMovementType =
  | 'recruited'
  | 'assigned'
  | 'transferred'
  | 'substituted'
  | 'suspended'
  | 'reactivated'
  | 'archived';

export interface WorkforceMovement {
  id: string;
  organizationId: string;
  agentId: string;
  movementType: WorkforceMovementType;
  fromPositionId?: string | null;
  toPositionId?: string | null;
  replacementAgentId?: string | null;
  reason: string;
  createdAt: string;
}

export interface AvatarProfile {
  id: string;
  organizationId: string;
  agentId?: string | null;
  displayName: string;
  visualStyle: '2D' | '3D' | 'stylized' | 'professional' | 'monogram';
  palettePrimary: string;
  paletteAccent: string;
  culturalAttire: string;
  skinTone?: string;
  hairStyle?: string;
  hairColor?: string;
  attireType?: string;
  voicePersona: string;
  spokenLanguages: string[];
  personalityTraits: string[];
  professionalIdentity: string;
  imageUrl?: string | null;
  createdAt: string;
}

export interface CompanyBlueprintProposal {
  companyName: string;
  summary: string;
  departments: string[];
  positions: {
    title: string;
    department: string;
    headcount: number;
    hierarchyTier: number;
    reportsToTitle?: string | null;
    requiresHumanEscalation: boolean;
    requiredSoftware: string[];
    responsibilities: string[];
    performanceObjectives?: string[];
    kpiTargets?: KpiTarget[];
    recommendedAutonomy: AutonomyLevel;
    recommendedRiskCeiling: RiskClass;
  }[];
  collaborationRules: string[];
}

// --- Phase 3: AI Home Tutor & AI Teacher Assistant (professions) ---

export interface StudentProfile {
  id: string;
  organizationId: string;
  fullName: string;
  country: string;
  curriculum: string;
  gradeLevel: string;
  isMinor: boolean;
  parentSupervisionEnabled: boolean;
  targetSubjects: string[];
  createdAt: string;
}

export interface TutorMessage {
  id?: string;
  role: 'student' | 'tutor';
  content: string;
  hintLevel?: number;
  imageAttachmentName?: string;
  deliverableFiles?: DeskDeliverableFile[];
  smartDelegation?: DeskSmartDelegationInfo | null;
  createdAt: string;
}

export interface TutorSession {
  id: string;
  organizationId: string;
  studentId: string;
  subject: string;
  topic: string;
  mode: 'socratic' | 'quiz' | 'research_outline';
  messages: TutorMessage[];
  masteryNotes: string[];
  nextReviewAt?: string | null;
  createdAt: string;
}

export interface StudentParentNote {
  id: string;
  organizationId: string;
  studentId: string;
  authorName: string;
  note: string;
  createdAt: string;
}

export interface AdaptiveQuizQuestion {
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
}

export interface TeacherClass {
  id: string;
  organizationId: string;
  name: string;
  country: string;
  gradeLevel: string;
  subject: string;
  gradingScale: number;
  archived?: boolean;
  sharedTeacherEmails?: string[];
  createdAt: string;
}

export interface TeacherAssessment {
  id: string;
  organizationId: string;
  classId: string;
  title: string;
  maxScore: number;
  weight: number;
  rubric: { criterion: string; maxPoints: number }[];
  lessonPlan?: string | null;
  createdAt: string;
}

export interface GradebookEntry {
  id: string;
  organizationId: string;
  classId: string;
  assessmentId: string;
  studentName: string;
  aiSuggestedScore?: number | null;
  humanFinalScore?: number | null;
  isConfirmedByHuman: boolean;
  uncertaintyFlags: string[];
  extractedText?: string | null;
  factualFeedback?: string | null;
  remediationPlan?: string | null;
  r2AssetId?: string | null;
  createdAt: string;
}

export interface TutorTeacherLink {
  id: string;
  organizationId: string;
  studentId: string;
  classId: string;
  consentGranted: boolean;
  shareProgressOnly: boolean;
  consentedAt?: string | null;
  revokedAt?: string | null;
}

// --- Phase 4: Universal Creative, SEO & Dev Engine ---

export type CreativeModality =
  | 'image_svg'
  | 'graphic_design'
  | 'video_storyboard'
  | 'audio_script'
  | 'presentation'
  | 'document'
  | 'advertising'
  | 'seo_audit'
  | 'dev_code';

export interface CreativeArtifact {
  id: string;
  organizationId: string;
  agentId?: string | null;
  modality: CreativeModality;
  title: string;
  brief: string;
  sourceSpec: string;
  exportFormat: 'svg' | 'html' | 'md' | 'json' | 'txt';
  exportContent: string;
  verificationStatus: 'verified' | 'needs_review';
  r2AssetId?: string | null;
  modelUsed?: string | null;
  createdAt: string;
}

export interface SeoCheckItem {
  id: string;
  category: 'technique' | 'meta' | 'contenu' | 'social' | 'securite' | 'indexation';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  observedValue: string;
  recommendation: string;
}

export interface SeoAuditReport {
  id: string;
  organizationId: string;
  targetUrl: string;
  httpStatus: number;
  scorePercent: number;
  checks: SeoCheckItem[];
  summary: string;
  jsonLdSuggested?: string | null;
  createdAt: string;
}

export interface DevPatchProposal {
  id: string;
  organizationId: string;
  agentId?: string | null;
  title: string;
  filePath: string;
  originalContent: string;
  proposedContent: string;
  unifiedDiff: string;
  testCommand?: string | null;
  testResult?: string | null;
  status: 'proposed' | 'applied' | 'reverted';
  createdAt: string;
}

// --- Phase 5 & 6: Software Control, CMS, Companion & Workstyle 11-Step Learning ---

export type CmsProvider =
  | 'wordpress'
  | 'shopify'
  | 'webflow'
  | 'ghost'
  | 'woocommerce'
  | 'prestashop'
  | 'facebook'
  | 'instagram'
  | 'linkedin'
  | 'x_twitter'
  | 'tiktok'
  | 'youtube'
  | 'whatsapp'
  | 'telegram'
  | 'email_smtp'
  | 'github_repo'
  | 'custom_app_hosting'
  | 'google_workspace'
  | 'notion'
  | 'powerbi_api'
  | 'bigquery_sql'
  | 'metabase_bi'
  | 'wazuh_siem'
  | 'cloudflare_sec'
  | 'owasp_scanner'
  | 'traccar_gps'
  | 'wialon_fleet'
  | 'mqtt_iot_gps'
  | 'custom_rest';

export type SitePermissionCategory = 'read' | 'draft' | 'publish' | 'forbidden';

export interface AgentSitePermissionItem {
  id: string;
  category: SitePermissionCategory;
  label: string;
  description: string;
  granted: boolean;
  requiredForRole: boolean;
  isSensitive: boolean;
}

export type SiteAutonomyLevel = 'assistant' | 'semi_autonomous' | 'autopilot';

export interface SiteDetectedStack {
  url: string;
  normalizedUrl: string;
  detectedCms: 'wordpress' | 'shopify' | 'prestashop' | 'webflow' | 'ghost' | 'woocommerce' | 'custom_rest' | 'unknown';
  cmsLabel: string;
  framework: string;
  serverHeader?: string;
  httpStatus: number;
  latencyMs: number;
  hasWaf: boolean;
  wafProvider?: string | null;
  hasRestApi: boolean;
  restEndpoint?: string | null;
  hasSitemap: boolean;
  sitemapUrl?: string | null;
  hasRss: boolean;
  rssUrl?: string | null;
  adminUrl?: string | null;
  formsCount?: number;
  scanMode?: 'live_http' | 'heuristic_fallback';
  discoveredEndpoints: string[];
  detectedPlugins: string[];
  pageTitle: string;
  metaDescription?: string;
}

export interface SiteDryRunResult {
  success: boolean;
  testedAt: string;
  latencyMs: number;
  readTested: boolean;
  writeSandboxTested: boolean;
  reportSummary: string;
  warningMessage?: string | null;
  verifiedCapabilities: string[];
  nextActions: string[];
}

export interface SiteAutopilotAnalysisPayload {
  siteUrl: string;
  agentId?: string | null;
  agentName?: string | null;
  agentRole?: string | null;
  roleSynthesis: string;
  stack: SiteDetectedStack;
  permissionsMatrix: AgentSitePermissionItem[];
  recommendedAutonomyLevel: SiteAutonomyLevel;
  setupInstructions: {
    title: string;
    description: string;
    credentialLabel: string;
    credentialPlaceholder: string;
    quickHelpLink?: string;
    webhookSnippet?: string;
    steps: string[];
  };
}

export interface CmsConnection {
  id: string;
  organizationId: string;
  provider: CmsProvider;
  label: string;
  siteUrl: string;
  username?: string | null;
  authSecretMasked?: string | null;
  status: 'configured' | 'connected' | 'error';
  lastVerifiedAt?: string | null;
  lastError?: string | null;
  createdAt: string;
  assignedAgentId?: string | null;
  assignedAgentName?: string | null;
  detectedStack?: SiteDetectedStack | null;
  permissionsMatrix?: AgentSitePermissionItem[];
  autonomyLevel?: SiteAutonomyLevel;
  dryRunResult?: SiteDryRunResult | null;
}

export type IntegrationLayer = 'native_api' | 'extension' | 'gui_automation' | 'controlled_script';

export interface SoftwareActionLog {
  id: string;
  organizationId: string;
  deviceId?: string | null;
  agentId?: string | null;
  softwareName: string;
  integrationLayer: IntegrationLayer;
  actionSummary: string;
  proposedCommand?: string | null;
  riskClass: RiskClass;
  status: 'awaiting_approval' | 'verified_executed' | 'blocked' | 'cancelled';
  verificationNotes?: string | null;
  createdAt: string;
}

export type RuntimePlatform =
  | 'windows'
  | 'macos'
  | 'linux'
  | 'android'
  | 'ios'
  | 'web'
  | 'tablet';

export interface DetectedSoftwareItem {
  id?: string;
  name: string;
  category: string;
  version: string;
  layerSupported: IntegrationLayer;
  installPath?: string | null;
  executableOrBundle?: string | null;
  selectedForAgent?: boolean;
  supportsFullWorkflow?: boolean;
}

export type DevicePermissionCategory = 'apps' | 'folders' | 'automation' | 'forbidden';

export interface AgentDevicePermissionItem {
  id: string;
  category: DevicePermissionCategory;
  label: string;
  description: string;
  granted: boolean;
  requiredForRole: boolean;
  isSensitive: boolean;
}

export type DeviceAutonomyMode = 'assistant' | 'semi_autonomous' | 'absence_delegation';
export type DeviceDelegationScope = 'selected_apps' | 'full_workspace';

export interface DeviceDelegationMandate {
  active: boolean;
  scope: DeviceDelegationScope;
  grantedAt?: string | null;
  expiresAt?: string | null;
  durationLabel?: string | null;
  autoSnapshotEnabled: boolean;
  emergencyFreezeKey: string;
  revokedAt?: string | null;
  reason?: string | null;
}

export type AbsenceAccessDomain =
  | 'cms_websites'
  | 'social_publishing'
  | 'whatsads_campaigns'
  | 'messaging_crm'
  | 'pc_mobile_software'
  | 'vault_documents'
  | 'seo_dev_patches'
  | 'proactive_missions';

export type AbsenceAccessLevel = 'read_only' | 'draft_and_prepare' | 'full_execute';

export interface AbsenceMissionAccessGrant {
  domain: AbsenceAccessDomain;
  label: string;
  description: string;
  enabled: boolean;
  level: AbsenceAccessLevel;
  riskCap: RiskClass;
  linkedResourceIds?: string[];
  examples?: string[];
}

export type AbsenceRedLineKey =
  | 'no_account_deletion'
  | 'no_password_change'
  | 'no_bulk_client_export'
  | 'no_irreversible_bank_wire';

export interface OrgAbsenceDelegationMandate {
  id: string;
  organizationId: string;
  active: boolean;
  targetScope: 'single_agent' | 'selected_agents' | 'all_agents';
  agentId?: string | null;
  agentName?: string | null;
  selectedAgentIds?: string[];
  delegationType: 'supervisor_agent' | 'full_autopilot' | 'hybrid_risk';
  supervisorAgentId?: string | null;
  supervisorAgentName?: string | null;
  deviceScope?: 'none' | 'selected_apps' | 'full_workspace';
  syncDevices?: boolean;
  cmsAutopilotMode?: 'keep' | 'semi_autonomous' | 'autopilot';
  grantedAccessModules?: AbsenceMissionAccessGrant[];
  allowVaultUploadAndExport?: boolean;
  allowWhatsAdsSpend?: boolean;
  blackoutRedLines?: AbsenceRedLineKey[];
  durationLabel: string;
  durationMinutes: number;
  startsAt: string;
  expiresAt: string;
  maxBudgetMinor: number;
  reason: string;
  emergencyFreezeKey: string;
  grantedByUserId?: string | null;
  revokedAt?: string | null;
  updatedAt?: string | null;
}

export interface AbsenceIntendanceReport {
  mandateId: string | null;
  periodStart: string;
  periodEnd: string;
  actionsCount: number;
  approvedByDelegationCount: number;
  softwareActionsCount: number;
  missionsCompletedCount: number;
  campaignsPreparedCount: number;
  estimatedCreditsUsed: number;
  syncedDevicesCount: number;
  syncedConnectorsCount: number;
  recentEvents: Array<{
    id: string;
    action: string;
    actorId: string;
    riskClass: RiskClass;
    decision: string;
    createdAt: string;
    summary: string;
  }>;
}

export interface DeviceTimelineEntry {
  id: string;
  softwareName: string;
  actionSummary: string;
  status: 'completed' | 'awaiting_approval' | 'blocked' | 'rolled_back';
  snapshotAvailable: boolean;
  snapshotNote?: string | null;
  duringAbsence?: boolean;
  createdAt: string;
}

export interface DeviceDryRunResult {
  success: boolean;
  testedAt: string;
  companionReachable: boolean;
  latencyMs: number;
  reportSummary: string;
  warningMessage?: string | null;
  verifiedCapabilities: string[];
  nextActions: string[];
}

export interface DeviceAutopilotAnalysisPayload {
  deviceName: string;
  platform: RuntimePlatform;
  osVersion: string;
  scanSource: 'live_companion' | 'browser_os_profile';
  agentId?: string | null;
  agentName?: string | null;
  agentRole?: string | null;
  roleSynthesis: string;
  osSupportNote: string;
  detectedSoftware: DetectedSoftwareItem[];
  recommendedAppNames: string[];
  recommendedFolders: string[];
  permissionsMatrix: AgentDevicePermissionItem[];
  recommendedAutonomyMode: DeviceAutonomyMode;
}

export interface CompanionDevice {
  id: string;
  organizationId: string;
  deviceName: string;
  platform: RuntimePlatform;
  osVersion: string;
  companionVersion: string;
  bridgeMode: 'local_companion' | 'mobile_official_api' | 'cloud_relay';
  detectedSoftware: DetectedSoftwareItem[];
  capabilities: string[];
  restrictionPolicy: string;
  status: 'online' | 'idle' | 'offline';
  lastHeartbeatAt: string;
  createdAt: string;
  assignedAgentId?: string | null;
  assignedAgentName?: string | null;
  autonomyMode?: DeviceAutonomyMode;
  permissionsMatrix?: AgentDevicePermissionItem[];
  allowedFolders?: string[];
  delegationMandate?: DeviceDelegationMandate | null;
  actionTimeline?: DeviceTimelineEntry[];
  dryRunResult?: DeviceDryRunResult | null;
  scanSource?: 'live_companion' | 'browser_os_profile';
}

export interface MissionHandoff {
  id: string;
  organizationId: string;
  missionId?: string | null;
  fromDeviceId?: string | null;
  toDeviceId?: string | null;
  checkpointSummary: string;
  stateSnapshot: Record<string, unknown>;
  status: 'ready' | 'resumed';
  createdAt: string;
}

export interface WorkstyleStep {
  stepNumber: number;
  phase: string;
  title: string;
  detail: string;
  humanConfirmed: boolean;
}

export interface WorkstyleWorkflow {
  id: string;
  organizationId: string;
  agentId?: string | null;
  title: string;
  sourceObservation: string;
  steps: WorkstyleStep[];
  status: 'draft' | 'validated' | 'active';
  createdAt: string;
}

// --- Phase 7-12: Network, Self-Expansion, BYOM, Payments, Digital Twin & Back-Office ---

export interface SharedWorkforceResource {
  id: string;
  sourceOrganizationId: string;
  creatorAttribution: string;
  resourceType: 'profession' | 'skill' | 'procedure' | 'platform_avatar_3d';
  title: string;
  domain: string;
  description: string;
  payload: Record<string, unknown>;
  version: number;
  licenseType: 'free_community' | 'organization_share' | 'paid_marketplace';
  moderationStatus: 'pending_review' | 'approved' | 'rejected';
  moderationNotes?: string | null;
  installCount: number;
  createdAt: string;
}

export interface ExpansionProposal {
  id: string;
  organizationId: string;
  proposalType: 'new_role' | 'new_skill' | 'workflow_optimization';
  title: string;
  rationale: string;
  proposedPayload: Record<string, unknown>;
  status: 'pending_approval' | 'approved' | 'rejected';
  createdAt: string;
}

export interface AgentPerformanceSummary {
  agentId: string;
  agentName: string;
  roleTitle: string;
  department?: string;
  status: AgentStatus;
  totalMissions: number;
  completedMissions: number;
  awaitingApprovalMissions: number;
  inProgressTasks?: number;
  remainingUnfinishedTasks?: number;
  failedOrCancelledMissions: number;
  softwareActionsBlocked: number;
  creditBlockedCount?: number;
  creditsSpent: number;
  serviceHoursLogged?: number;
  scheduleSummary?: string;
  activeTaskTitle?: string | null;
  overdueTasksCount?: number;
  totalDelayMinutes?: number;
  onTimeRatePercent?: number | null;
  hasSufficientData: boolean;
  completionRatePercent: number | null;
  globalScore?: number | null;
  annualRewardTier?: 'or' | 'argent' | 'bronze' | 'encouragement' | 'non_evalue';
  grantedRewardLabel?: string | null;
  grantedRewardNote?: string | null;
  grantedRewardAt?: string | null;
}

export type PaymentRail = 'feexpay' | 'bank_transfer' | 'crypto';

export interface PaymentOrder {
  id: string;
  organizationId: string;
  rail: PaymentRail;
  planOrPack: string;
  creditsToGrant: number;
  amount: number;
  currency: string;
  referenceCode: string;
  gatewayTransactionId?: string | null;
  cryptoNetwork?: string | null;
  cryptoTxHash?: string | null;
  proofR2AssetId?: string | null;
  status:
    | 'pending_gateway_setup'
    | 'awaiting_verification'
    | 'pending_admin_verification'
    | 'confirmed'
    | 'failed'
    | 'cancelled';
  statusNotes?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
}

export interface FeexPayGatewayInfo {
  isConfigured: boolean;
  shopId: string | null;
  isSandbox: boolean;
  supportedMethods: ('mobile_money' | 'card')[];
  supportedCurrencies: string[];
  availableOperatorsByCountry: Array<{
    country: string;
    code: string;
    prefix: string;
    operators: string[];
  }>;
}

export interface PaymentGatewayReadiness {
  feexpayConfigured: boolean;
  feexpayShopId?: string | null;
  feexpayIsSandbox?: boolean;
  bankTransferConfigured: boolean;
  cryptoTreasuryConfigured: boolean;
  missingSecrets: string[];
}

export interface DigitalTwinDirectorView {
  role: string;
  directorName: string;
  stance: string;
  keyMetric: string;
}

export interface DigitalTwinScenario {
  id: string;
  organizationId: string;
  name: string;
  targetMissionVolume: number;
  simulatedHeadcountDelta: number;
  projectedWeeklyHours: number;
  projectedMonthlyCredits: number;
  advisorSummary: string;
  bottlenecks: string[];
  directorDebate?: DigitalTwinDirectorView[];
  createdAt: string;
}

export type ByomProvider =
  | 'deepseek'
  | 'openai'
  | 'anthropic'
  | 'mistral'
  | 'qwen'
  | 'cohere'
  | 'ollama_compatible';

export interface ByomProviderConfig {
  id: string;
  organizationId: string;
  provider: ByomProvider;
  label: string;
  modelName: string;
  endpointUrl?: string | null;
  keyMasked?: string | null;
  isDefault: boolean;
  status: 'configured' | 'verified' | 'error';
  lastTestedAt?: string | null;
  createdAt: string;
}

export interface SupportTicketAttachment {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  originalBytes?: number;
  storageProvider: 'cloudflare_r2' | 'memory_preview';
  r2ObjectKey?: string;
}

export interface SupportTicket {
  id: string;
  organizationId: string;
  subject: string;
  category: 'general' | 'billing' | 'security' | 'technical' | 'profession' | 'education';
  professionTarget?: string | null;
  professionTargetType?: 'agent' | 'profession' | 'poste' | 'other' | null;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  description: string;
  attachments?: SupportTicketAttachment[];
  isReadByAdmin?: boolean;
  isReadByUser?: boolean;
  creatorEmail?: string | null;
  creatorName?: string | null;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminResponse?: string | null;
  createdAt: string;
  updatedAt: string;
}

// --- Phase 13: Hardened Auth, Social OAuth (Google/Facebook/X), 6-Digit Email OTP, Anti-Abuse Shield, 2FA & Demos ---

export type OAuthProviderId = 'google' | 'facebook' | 'x';

export interface OAuthProviderConfigPublic {
  provider: OAuthProviderId;
  enabled: boolean;
  clientId: string;
  secretMasked: string;
  hasSecret: boolean;
  scopes: string;
  callbackUrl: string;
  source: 'admin_vault' | 'env' | 'unconfigured';
  updatedAt?: string;
}

export type EmailProviderType = 'smtp' | 'resend' | 'brevo' | 'sendgrid' | 'custom_http';

export interface EmailProviderConfigPublic {
  id: string;
  providerType: EmailProviderType;
  label: string;
  fromEmail: string;
  fromName: string;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpSecure?: boolean;
  smtpUser?: string | null;
  endpointUrl?: string | null;
  secretMasked: string;
  isActive: boolean;
  lastTestedAt?: string | null;
  lastTestStatus?: string | null;
  createdAt: string;
}

export interface AuthSecuritySettings {
  otpRequiredOnSignup: boolean;
  otpRequiredOnLogin: boolean;
  otpExpiryMinutes: number;
  otpMaxAttempts: number;
  otpResendCooldownSeconds: number;
  otpLockoutMinutes: number;
  blockDisposableEmails: boolean;
  blockFakeAndTestEmails: boolean;
  blockDuplicateCanonicalEmails: boolean;
  verifyMxRecords: boolean;
  twoFactorPolicy: 'optional' | 'recommended' | 'required_non_admin';
  updatedAt: string;
}

export type DemoKey = 'admin' | 'enterprise' | 'individual';
export type DemoAccountStatus = 'active' | 'archived' | 'deleted';

export interface DemoAccountRecord {
  demoKey: DemoKey;
  displayName: string;
  roleLabel: string;
  description: string;
  demoEmail: string;
  userId?: string | null;
  organizationId?: string | null;
  status: DemoAccountStatus;
  archivedAt?: string | null;
  deletedAt?: string | null;
  resetCount: number;
  updatedAt: string;
}

export type TwoFactorMethod = 'none' | 'totp' | 'email_otp';

export interface UserTwoFactorStatus {
  enabled: boolean;
  method: TwoFactorMethod;
  verifiedAt?: string | null;
  recoveryCodesRemaining: number;
  policy: AuthSecuritySettings['twoFactorPolicy'];
  isPlatformAdmin: boolean;
}

export interface EmailValidationResult {
  valid: boolean;
  normalizedEmail: string;
  canonicalEmail: string;
  canonicalHash: string;
  domain: string;
  reasonCode?:
    | 'invalid_syntax'
    | 'disposable_domain'
    | 'fake_or_test_email'
    | 'duplicate_canonical'
    | 'no_mx_record'
    | 'typo_suggestion';
  message: string;
  suggestion?: string;
}

export interface CustomEmailDomainRule {
  domain: string;
  action: 'block' | 'allow';
  reason?: string | null;
  createdAt: string;
}

export interface AuthSecurityEventRecord {
  id: string;
  eventType: string;
  emailMasked?: string | null;
  provider?: string | null;
  ipAddress?: string | null;
  riskReason?: string | null;
  createdAt: string;
}

// --- Phase 14: Complete Site Identity, SEO Settings, Contact Inbox & Genuis SEO War Room ---

export interface SocialLinksConfig {
  facebookUrl: string;
  xUrl: string;
  linkedinUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  tiktokUrl: string;
  telegramUrl: string;
  whatsappChannelUrl: string;
}

export interface SiteLegalTextsConfig {
  legalNoticeIntro: string;
  legalPublisherDetails: string;
  legalHostingDetails: string;
  privacySummary: string;
  privacyDataRetention: string;
  termsSummary: string;
  termsGovernance: string;
  aboutHeadline: string;
  aboutMission: string;
  aboutVision: string;
}

export interface SiteSeoConfig {
  metaTitle: string;
  metaDescription: string;
  targetKeywords: string[];
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  twitterHandle: string;
  schemaJsonLdEnabled: boolean;
  autoPilotMinorGaps: boolean;
  autoPilotMinScore: number;
  robotsTxt: string;
  sitemapExtraPaths: string[];
  ga4MeasurementId: string;
  gscVerificationTag: string;
  gscPropertyUrl: string;
  genuisAnalyticsEnabled: boolean;
  indexNowKey: string;
  brandDisplayMode?: 'logo_only' | 'name_only' | 'logo_and_name';
  brandLogoSize?: 'compact' | 'standard' | 'large';
}

export type AppInstallerPlatform = 'windows' | 'macos' | 'android' | 'ios' | 'linux';

export interface AppInstallerEntry {
  platform: AppInstallerPlatform;
  mode: 'uploaded_file' | 'external_url' | 'auto_fallback';
  fileName?: string;
  fileSizeBytes?: number;
  fileUrl?: string;
  externalUrl?: string;
  version?: string;
  sha256?: string;
  releaseNotes?: string;
  updatedAt?: string;
}

export interface SitePublicSettings {
  id: string;
  siteName: string;
  slogan: string;
  logoUrl: string;
  logoUrlLight?: string;
  logoUrlDark?: string;
  faviconUrl: string;
  companyLegalName: string;
  developerCreditName: string;
  copyrightTemplate: string;
  renderedCopyright: string;
  siteDescription: string;
  defaultTheme: ThemeMode;
  contactPhone1: string;
  contactPhone2: string;
  supportEmail: string;
  whatsappNumber: string;
  physicalAddress: string;
  supportHours: string;
  dpoEmail: string;
  legalEmail: string;
  supportSla: string;
  hotlineAvailability: string;
  withdrawalSla: string;
  withdrawalFee: string;
  bankBeneficiary: string;
  bankName: string;
  bankIban: string;
  bankBic: string;
  socialLinks: SocialLinksConfig;
  aboutHeroUrl: string;
  aboutGallery: string[];
  legalTexts: SiteLegalTextsConfig;
  seoConfig: SiteSeoConfig;
  appInstallers?: Partial<Record<AppInstallerPlatform, AppInstallerEntry>>;
  updatedAt: string;
}

export interface SiteAdminSettings extends SitePublicSettings {
  serpapiKeyMasked: string;
  hasSerpapiKey: boolean;
  gscTokenMasked: string;
  hasGscToken: boolean;
}

export interface SiteFaqItem {
  id: string;
  question: string;
  answer: string;
  countryCode: string;
  category: string;
  sourceKeyword?: string | null;
  published: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface SeoLocalPage {
  id: string;
  countryCode: string;
  slug: string;
  serviceFocus: string;
  title: string;
  h1: string;
  metaDescription: string;
  heroSummary: string;
  highlights: string[];
  primaryKeyword: string;
  faqIds: string[];
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SeoPeriodWindow = '7d' | '30d' | '90d_seasonal' | 'forecast_30d';

export type SeoKeywordStatus = 'pending' | 'local_page' | 'meta_injected' | 'faq_created' | 'ignored';

export interface SeoKeywordOpportunity {
  id: string;
  keyword: string;
  countryCode: string;
  serviceCategory: string;
  periodWindow: SeoPeriodWindow;
  source: string;
  volumeScore: number;
  difficultyScore: number;
  opportunityScore: number;
  trendLabel: string;
  intent: string;
  recommendedAction: string;
  status: SeoKeywordStatus;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeoCompetitorRecord {
  id: string;
  url: string;
  name: string;
  countryCode: string;
  lastTitle: string;
  lastH1: string;
  lastMetaDesc: string;
  ttfbMs: number;
  hasSchema: boolean;
  extractedKeywords: string[];
  strengths: string[];
  weaknesses: string[];
  overlapKeywords: string[];
  anticipatedMoves: string[];
  counterKeywords: string[];
  lastAuditedAt?: string | null;
  createdAt: string;
}

export interface SeoGa4Snapshot {
  id: string;
  periodDays: number;
  sessions: number;
  users: number;
  pageviews: number;
  conversions: number;
  bounceRate: number;
  avgDurationSec?: number;
  topCountry?: string;
  createdAt: string;
}

export interface SeoStrategicDecision {
  id: string;
  severity: 'HIGH' | 'MEDIUM';
  title: string;
  description: string;
  actionHint: string;
  actionType:
    | 'verify_analytics'
    | 'open_ga4_detail'
    | 'create_faq_from_keyword'
    | 'compress_media'
    | 'ping_indexnow'
    | 'configure_gsc'
    | 'inject_local_page';
  actionLabel: string;
  keywordId?: string;
}

export interface SeoWarRoomCheckStatus {
  id: string;
  label: string;
  detail: string;
  ok: boolean;
  settingsTab: 'identity' | 'seo' | 'analytics' | 'faq' | 'legal';
}

export interface SeoDynamicProbeCheck {
  id: string;
  category: 'technical' | 'speed' | 'indexability' | 'security' | 'media';
  path: string;
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'healed';
  detail: string;
  httpStatus?: number;
  ttfbMs?: number;
  autoHealed?: boolean;
}

export interface SeoAutoHealEvent {
  id: string;
  anomalyCode: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  actionTaken: string;
  beforeValue?: string;
  afterValue?: string;
  createdAt: string;
}

export interface SeoCruxFieldReport {
  available: boolean;
  source: 'google_crux_api' | 'pagespeed_loading_experience' | 'local_rum_fallback';
  reason?: string;
  originUrl?: string;
  lcpP75Ms: number | null;
  inpP75Ms: number | null;
  clsP75: number | null;
  ttfbP75Ms: number | null;
  fcpP75Ms: number | null;
  goodSharePct?: {
    lcp: number | null;
    inp: number | null;
    cls: number | null;
  };
  fetchedAt: string;
}

export interface SeoPageSpeedOpportunity {
  id: string;
  title: string;
  savingsMs?: number;
  displayValue?: string;
  score: number | null;
}

export interface SeoPageSpeedReport {
  available: boolean;
  strategy: 'mobile' | 'desktop';
  source: 'google_psi_v5' | 'local_benchmark';
  reason?: string;
  testedUrl: string;
  categories: {
    performance: number | null;
    seo: number | null;
    accessibility: number | null;
    bestPractices: number | null;
  };
  labVitals: {
    lcpMs: number | null;
    inpMs: number | null;
    clsScore: number | null;
    fcpMs: number | null;
    ttfbMs: number | null;
    speedIndexMs: number | null;
  };
  opportunities: SeoPageSpeedOpportunity[];
  fetchedAt: string;
}

export interface SeoGoogleTrendItem {
  id: string;
  title: string;
  countryCode: string;
  sectorMatch: string;
  relevanceScore: number;
  velocityBadge: string;
  approxTraffic?: string;
  source: 'google_trends_rss' | 'serpapi_trends' | 'google_suggest_rising';
  suggestedAngle: string;
  relatedArticleTitle?: string;
  publishedAt?: string;
  alreadyCovered?: boolean;
}

export interface SeoTrendsReport {
  countryCode: string;
  domainItems: SeoGoogleTrendItem[];
  countryRisingItems: SeoGoogleTrendItem[];
  sourcesUsed: string[];
  warnings: string[];
  fetchedAt: string;
}

export interface SeoAuditSnapshot {
  id: string;
  globalScore: number;
  techScore: number;
  speedScore: number;
  indexabilityScore: number;
  lcpMs: number | null;
  inpMs: number | null;
  clsScore: number | null;
  ttfbMs: number | null;
  heavyMediaCount: number;
  decisions: SeoStrategicDecision[];
  checks: SeoWarRoomCheckStatus[];
  dynamicChecks?: SeoDynamicProbeCheck[];
  autoHealedEvents?: SeoAutoHealEvent[];
  pageSpeed?: SeoPageSpeedReport | null;
  cruxField?: SeoCruxFieldReport | null;
  allGreenPass?: boolean;
  createdAt: string;
}

export interface SeoGscSnapshot {
  id: string;
  periodDays: number;
  clicks: number;
  impressions: number;
  ctrPercent: number;
  avgPosition: number;
  indexedPages: number;
  topQuery?: string;
  createdAt: string;
}

export interface BotCrawlLogItem {
  id: string;
  botName: string;
  path: string;
  httpStatus: number;
  responseMs: number;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
}

export interface SiteTelemetryEventRecord {
  id: string;
  sessionId: string;
  visitorId: string;
  eventType: string;
  actionLabel?: string;
  path: string;
  pageTitle?: string;
  countryCode: string;
  countryName?: string;
  region?: string;
  city: string;
  district?: string;
  ipAddress?: string;
  isp?: string;
  connectionType?: string;
  downlinkMbps?: number | null;
  rttMs?: number | null;
  browser?: string;
  os?: string;
  deviceType?: string;
  screenResolution?: string;
  language?: string;
  currency?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  targetAudience?: string;
  goalName?: string;
  ageRange?: string;
  serviceName: string;
  prevPath?: string;
  durationSec: number;
  scrollDepth: number;
  lcpMs?: number | null;
  clsScore?: number | null;
  inpMs?: number | null;
  ttfbMs?: number | null;
  isBot: boolean;
  botName?: string;
  httpStatus: number;
  responseMs: number;
  createdAt: string;
}

export interface SiteGeoStat {
  countryCode: string;
  countryName: string;
  region: string;
  city: string;
  district: string;
  visits: number;
  uniqueVisitors: number;
  actions: number;
  conversions: number;
  avgDurationSec: number;
}

export interface SitePageStat {
  path: string;
  pageviews: number;
  uniqueVisitors: number;
  avgDurationSec: number;
  totalDurationSec: number;
  avgScrollDepth: number;
  entrances: number;
  exits: number;
  exitRatePct: number;
  actions: number;
}

export interface SiteFunnelStep {
  id: string;
  label: string;
  goalName: string;
  count: number;
  conversionRatePct: number;
}

export interface SiteTimeBucket {
  label: string;
  visits: number;
  pageviews: number;
  actions: number;
  conversions: number;
}

export type AnalyticsPeriodWindow = '1h' | '01d' | '24h' | '7d' | '30d' | '90d' | '1y' | 'all' | 'custom';

export interface GenuisAnalyticsReport {
  periodWindow: AnalyticsPeriodWindow;
  startDate?: string;
  endDate?: string;
  countryFilter: string;
  totals: {
    impressions: number;
    visits: number;
    totalVisitors: number;
    uniqueVisitors: number;
    newVisitors: number;
    returningVisitors: number;
    returningRatePct: number;
    sessions: number;
    engagedSessions: number;
    engagementRatePct: number;
    pageviews: number;
    actions: number;
    conversions: number;
    conversionRatePct: number;
    avgDurationSec: number;
    avgScrollDepth: number;
    bounceRatePct: number;
  };
  countriesMap: {
    countryCode: string;
    countryName: string;
    visits: number;
    uniqueVisitors: number;
    avgDurationSec: number;
    conversions: number;
    sharePercent: number;
  }[];
  geoHierarchy: SiteGeoStat[];
  pagesBreakdown: SitePageStat[];
  impressionsBreakdown: {
    targetKey: string;
    label: string;
    impressions: number;
    clicks: number;
    ctrPct: number;
  }[];
  actionsBreakdown: { eventType: string; actionLabel: string; count: number; lastSeenAt: string }[];
  goalsBreakdown: {
    goalName: string;
    label: string;
    completions: number;
    uniqueVisitors: number;
    conversionRatePct: number;
  }[];
  navigationFlows: { flow: string; count: number }[];
  visitorLoyalty: { label: string; count: number; sharePercent: number }[];
  browsers: { label: string; count: number; sharePercent: number }[];
  operatingSystems: { label: string; count: number; sharePercent: number }[];
  devices: { label: string; count: number; sharePercent: number }[];
  connections: { label: string; count: number; avgDownlinkMbps: number | null; avgRttMs: number | null }[];
  referrers: { label: string; count: number; sharePercent: number }[];
  campaigns: { source: string; medium: string; campaign: string; count: number }[];
  targets: { label: string; count: number; sharePercent: number }[];
  ageRanges: { label: string; count: number; sharePercent: number }[];
  funnel: SiteFunnelStep[];
  timeseries: SiteTimeBucket[];
  recentVisits: SiteTelemetryEventRecord[];
  previousTotals?: {
    impressions: number;
    visits: number;
    uniqueVisitors: number;
    pageviews: number;
    actions: number;
    conversions: number;
  };
}

export interface GenuisSearchConsoleReport {
  rum: {
    sampleCount: number;
    avgLcpMs: number | null;
    avgInpMs: number | null;
    avgClsScore: number | null;
    avgTtfbMs: number | null;
  };
  crawlers: {
    totalBotHits: number;
    uniqueBots: number;
    avgResponseMs: number;
    error4xx5xxCount: number;
    byBot: { botName: string; hits: number; lastSeenAt: string; avgResponseMs: number }[];
    recentLogs: BotCrawlLogItem[];
  };
  urlCoverage: {
    path: string;
    source: 'core' | 'local_seo' | 'legal' | 'observed';
    status: 'indexed_ready' | 'crawled' | 'error_404' | 'pending';
    humanViews: number;
    botHits: number;
    lastHttpStatus: number | null;
    avgLcpMs: number | null;
    avgInpMs: number | null;
    avgClsScore: number | null;
    avgTtfbMs: number | null;
    lastSeenAt: string | null;
  }[];
  entryQueries: {
    query: string;
    source: string;
    visits: number;
    avgDurationSec: number;
    conversions: number;
  }[];
  gscSnapshots: SeoGscSnapshot[];
}

export interface SiteBehaviorSummary {
  sessions7d: number;
  pageviews7d: number;
  avgDurationSec: number;
  cities: { label: string; count: number }[];
  services: { label: string; count: number; sharePercent: number }[];
  paths: { flow: string; count: number }[];
  botsSummary: { botName: string; hits: number }[];
  recentBotLogs: BotCrawlLogItem[];
}

export interface SiteContactMessage {
  id: string;
  senderName: string;
  senderEmail: string;
  sourceChannel: string;
  subject: string;
  message: string;
  status: 'new' | 'in_progress' | 'resolved';
  adminNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

// --- Phase 15: Direct 1st-Party AI Models Catalog, Role-Fit Engine & Just-in-Time Split Ledger ---

export type DirectAiProvider =
  | 'deepseek'
  | 'google'
  | 'mistral'
  | 'qwen'
  | 'openai'
  | 'anthropic'
  | 'cohere';

export type AiModelPriorityTier = 'best_value_power' | 'affordable_elite' | 'premium_frontier';

export type AiRoleDomain =
  | 'coding'
  | 'finance_tax'
  | 'legal'
  | 'pedagogy'
  | 'marketing_social'
  | 'creative_media'
  | 'support_ops'
  | 'general';

export interface AdminAiModelSpec {
  id: string;
  provider: DirectAiProvider;
  providerLabel: string;
  modelId: string;
  displayName: string;
  priorityTier: AiModelPriorityTier;
  priorityRank: number;
  isEnabled: boolean;
  isDefaultPlatform: boolean;
  isDualBrainPrepCandidate?: boolean;
  wholesaleInputPer1MTokensEur: number;
  wholesaleOutputPer1MTokensEur: number;
  markupPercent: number;
  avgTokensPerMissionInput: number;
  avgTokensPerMissionOutput: number;
  overrideMissionPriceEur?: number | null;
  overrideMissionCredits?: number | null;
  eurPerCredit: number;
  reliabilityByDomain: Record<AiRoleDomain, number>;
  roleSkillsByDomain: Partial<Record<AiRoleDomain, string[]>>;
  strengthsSummary: string;
  limitationsNote?: string;
  updatedAt: string;
}

export interface AdminProviderConnectionPublic {
  provider: DirectAiProvider;
  label: string;
  directApiBaseUrl: string;
  billingDashboardUrl: string;
  hasKey: boolean;
  keyMasked: string;
  keySource: 'admin_vault' | 'env' | 'unconfigured';
  status: 'configured' | 'verified' | 'error' | 'unconfigured';
  lastTestedAt?: string | null;
  lastError?: string | null;
  autoReserveEnabled: boolean;
  providerReserveBalanceEur: number;
  prepaidBalanceEur?: number;
  lowBalanceThresholdEur?: number;
  remainingBalanceEur?: number;
  isLowBalanceAlert?: boolean;
  notes?: string;
}

export interface AdminFinanceLedgerEntry {
  id: string;
  organizationId: string;
  missionId?: string | null;
  agentName?: string | null;
  provider: DirectAiProvider | 'byom';
  modelId: string;
  modelDisplayName: string;
  tokensInput: number;
  tokensOutput: number;
  creditsCharged: number;
  grossClientAmountEur: number;
  supplierReserveEur: number;
  netProfitEur: number;
  settlementStatus: 'reserved_pending_topup' | 'settled_to_supplier' | 'byom_zero_cost';
  settledAt?: string | null;
  createdAt: string;
}

export interface AdminFinanceProviderBreakdown {
  provider: DirectAiProvider | 'byom';
  label: string;
  executionsCount: number;
  grossClientAmountEur: number;
  supplierReservePendingEur: number;
  supplierSettledEur: number;
  netProfitEur: number;
}

export interface AdminFinanceSummary {
  totalExecutions: number;
  totalGrossClientEur: number;
  totalSupplierReservePendingEur: number;
  totalSupplierSettledEur: number;
  totalNetProfitEur: number;
  averageMarginPercent: number;
  byProvider: AdminFinanceProviderBreakdown[];
  recentEntries: AdminFinanceLedgerEntry[];
}

export interface AiModelUsageStat {
  modelId: string;
  displayName: string;
  provider: DirectAiProvider | 'byom';
  providerLabel: string;
  priorityTier: AiModelPriorityTier;
  missionsCount: number;
  sharePercent: number;
  tokensInput: number;
  tokensOutput: number;
  totalTokens: number;
  avgLatencyMs: number;
  successRatePercent: number;
  grossClientEur: number;
  supplierReserveEur: number;
  netProfitEur: number;
  marginPercent: number;
  reliabilityByDomain: Record<AiRoleDomain, number>;
}

export interface AiModelsCatalogStatsPayload {
  totalMissions: number;
  totalTokensInput: number;
  totalTokensOutput: number;
  totalClientSpendEur: number;
  totalSupplierCostEur: number;
  totalProfitEur: number;
  averageMarginPercent: number;
  modelStats: AiModelUsageStat[];
  domainBenchmarks: {
    domain: AiRoleDomain;
    label: string;
    avgReliability: number;
    topModelName: string;
  }[];
}

// --- User Profile & Team Management in Organization Settings ---

export interface UserProfileDetails {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  jobTitle?: string;
  avatarUrl?: string;
  country?: string;
  city?: string;
  bio?: string;
  companyName?: string;
  notifyMissions?: boolean;
  notifySecurity?: boolean;
  notifyApprovals?: boolean;
  securityKeys?: { id: string; label: string; registeredAt: string; type: string }[];
  isPlatformAdmin?: boolean;
  updatedAt?: string;
}

export type TeamMemberRole = 'owner' | 'admin' | 'manager' | 'viewer';

export interface TeamMemberRecord {
  id: string;
  organizationId: string;
  userId?: string;
  fullName: string;
  email: string;
  role: TeamMemberRole;
  department?: string;
  avatarUrl?: string;
  status: 'active' | 'invited' | 'suspended';
  invitedAt: string;
  lastActiveAt?: string | null;
}

// --- Interactive Agent Desk, Group Meetings, Multimodal Chat & Time-Horizon Goals ---

export type WorkHorizon = 'day' | 'week' | 'month' | 'year';

export type AgentInteractionMode =
  | 'enterprise_employee'
  | 'tutor_pedagogical'
  | 'teacher_assistant'
  | 'creative_studio'
  | 'specialist_regulated';

export type DeskAttachmentCategory =
  | 'image'
  | 'pdf'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'audio'
  | 'video'
  | 'text'
  | 'other';

export interface DeskChatAttachment {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  category: DeskAttachmentCategory;
  previewDataUrl?: string | null;
  fileUrl?: string | null;
  storageBackend?: 'r2' | 'local_file' | null;
  r2ObjectKey?: string | null;
  extractedSummary?: string | null;
}

export type DeskTaskStatus =
  | 'planned'
  | 'in_progress'
  | 'paused_for_meeting'
  | 'awaiting_approval'
  | 'blocked'
  | 'completed'
  | 'rejected';

export type DeskDeliverableFormat =
  | 'pdf'
  | 'docx'
  | 'xlsx'
  | 'pptx'
  | 'png'
  | 'svg'
  | 'zip'
  | 'html'
  | 'md'
  | 'csv';

export interface DeskDeliverablePreviewPayload {
  sections?: { heading?: string; body: string }[];
  headers?: string[];
  rows?: (string | number | boolean | null)[][];
  slides?: { title: string; bullets: string[] }[];
  codeFiles?: { path: string; language?: string; content: string }[];
  imageDataUrl?: string;
}

export interface DeskDeliverableFile {
  id: string;
  fileKey: string;
  filename: string;
  format: DeskDeliverableFormat;
  mimeType: string;
  sizeBytes: number;
  viewUrl: string;
  downloadUrl: string;
  previewUrl: string;
  previewTitle: string;
  previewKind: 'document' | 'table' | 'slides' | 'image' | 'code_zip' | 'text';
  previewSummary?: string;
  previewPayload?: DeskDeliverablePreviewPayload;
  createdAt: string;
}

export interface DeskTaskProgressReport {
  accomplished: string;
  ongoingPercent: number;
  resumeAt?: string | null;
  blockerCategory?:
    | 'credit_exhausted'
    | 'missing_access'
    | 'human_approval'
    | 'external_error'
    | 'meeting_pause'
    | null;
  blockerReason?: string | null;
  requiredUserAction?: string | null;
  penalizeAgent?: boolean;
}

export interface DeskLinkPrompt {
  kind: 'site' | 'device' | 'both';
  reason: string;
  siteSuggestedUrl?: string | null;
}

export interface DeskTaskSiteAction {
  connectionId: string;
  connectionLabel: string;
  provider: CmsProvider;
  actionType: 'publish_post' | 'create_draft' | 'update_catalog' | 'sync_webhook' | 'github_commit';
  title: string;
  contentHtml: string;
  publishMode: 'draft' | 'publish';
  impactSummary: string;
  executionStatus: 'pending_approval' | 'executed' | 'rolled_back' | 'failed';
  remoteResourceId?: string | null;
  remoteUrl?: string | null;
  executedAt?: string | null;
  rolledBackAt?: string | null;
  error?: string | null;
}

export interface DeskTaskStep {
  id: string;
  threadId: string;
  messageId: string;
  agentId: string;
  agentName: string;
  agentRole?: string;
  order: number;
  title: string;
  description: string;
  status: DeskTaskStatus;
  justification: string;
  deliverable: string;
  requiresApproval: boolean;
  approvalQuestion?: string | null;
  horizon?: WorkHorizon | null;
  verifiedByBoss: boolean;
  verifiedAt?: string | null;
  bossFeedback?: string | null;
  siteAction?: DeskTaskSiteAction | null;
  dueAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  resumeAt?: string | null;
  loggedMinutes?: number;
  delayMinutes?: number;
  blockerCategory?:
    | 'credit_exhausted'
    | 'missing_access'
    | 'human_approval'
    | 'external_error'
    | 'meeting_pause'
    | null;
  penalizeAgent?: boolean;
  progressReport?: DeskTaskProgressReport | null;
  deliverableFiles?: DeskDeliverableFile[];
  createdAt: string;
  updatedAt: string;
}

export interface AgentWorkGoal {
  id: string;
  organizationId: string;
  agentId: string;
  horizon: WorkHorizon;
  title: string;
  description: string;
  targetMetric?: string;
  progressPercent: number;
  status: 'active' | 'achieved' | 'at_risk' | 'paused';
  dueLabel?: string;
  lastAgentNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeskSmartDelegationInfo {
  kind: 'image_generation' | 'code_execution' | 'creative_design' | 'svg_pedagogical';
  status: 'completed' | 'proposal' | 'free_svg_provided';
  isFreePlan: boolean;
  title: string;
  creditCost?: number;
  delegatedAgentName?: string;
  delegatedAgentRole?: string;
  delegatedPrompt?: string;
  svgMarkup?: string;
  hdRequested?: boolean;
  hdAvailable?: boolean;
  theoryOnlyChosen?: boolean;
  insufficientCreditsNotice?: string;
  confirmationQuestion?: string;
  openFashionAtelier?: boolean;
  fashionAtelierTab?: 'styliste_3d' | 'catalogue_10k' | 'metrage_patron' | 'visagisme' | 'compcard';
}

export interface AgentChatJarvisClientAction {
  kind: 'open_section' | 'open_whatsads' | 'open_absence_modal';
  section?: NavSectionId;
  agentId?: string;
  label?: string;
}

export interface AgentChatJarvisCommandState {
  commandId: string;
  intent: 'enable_absence' | 'disable_absence' | 'configure_delegation';
  targetScope: 'single_agent' | 'all_agents';
  targetAgentId?: string | null;
  targetAgentName?: string | null;
  delegationType?: 'supervisor_agent' | 'full_autopilot' | 'hybrid_risk' | null;
  supervisorAgentId?: string | null;
  supervisorAgentName?: string | null;
  durationMinutes?: number | null;
  durationLabel?: string | null;
  endDateIso?: string | null;
  reason?: string | null;
  followupActions?: AgentChatJarvisClientAction[];
  missingSlots: Array<'target_agent' | 'duration' | 'delegation_mode' | 'supervisor_agent'>;
  language: SupportedLanguage;
  createdAt: string;
}

export interface DeskChatMessage {
  id: string;
  threadId: string;
  senderType: 'user' | 'agent' | 'system';
  senderAgentId?: string | null;
  senderName: string;
  senderRole?: string | null;
  senderAvatarUrl?: string | null;
  content: string;
  detectedLanguage?: SupportedLanguage;
  attachments: DeskChatAttachment[];
  deliverableFiles?: DeskDeliverableFile[];
  linkPrompt?: DeskLinkPrompt | null;
  smartDelegation?: DeskSmartDelegationInfo | null;
  jarvisActionExecution?: {
    status: 'needs_info' | 'executed' | 'cancelled';
    actionType: string;
    summary: string;
    targetAgentId?: string | null;
    targetAgentName?: string | null;
    clientActions?: AgentChatJarvisClientAction[];
    quickReplies?: string[];
  } | null;
  taskIds: string[];
  modelUsed?: string | null;
  createdAt: string;
}

export interface DeskChatThread {
  id: string;
  organizationId: string;
  type: 'direct' | 'meeting';
  title: string;
  topic?: string;
  participantAgentIds: string[];
  interactionMode: AgentInteractionMode;
  scheduledAt?: string | null;
  meetingStatus?: 'scheduled' | 'active' | 'closed' | null;
  agendaItems?: string[];
  meetingStartedAt?: string | null;
  meetingClosedAt?: string | null;
  meetingSummary?: string | null;
  meetingDecisions?: string[];
  reportReaderAgentIds?: string[];
  meetingMinutesFiles?: DeskDeliverableFile[];
  pendingJarvisCommand?: AgentChatJarvisCommandState | null;
  messages: DeskChatMessage[];
  tasks: DeskTaskStep[];
  createdAt: string;
  updatedAt: string;
}

export interface EnterpriseMemoryEntry {
  id: string;
  organizationId: string;
  sourceType: 'meeting_minutes' | 'boss_order' | 'task_outcome' | 'mission_result';
  sourceId?: string | null;
  title: string;
  content: string;
  tags: string[];
  allowedAgentIds: string[];
  createdBy?: string;
  createdAt: string;
}

// --- Super-Admin A-Z Command Center Types ---

export interface AdminPlanSpec {
  id: string;
  name: string;
  badge?: string;
  monthlyPriceEur: number;
  monthlyPriceXof: number;
  monthlyPriceUsd: number;
  annualDiscountPercent: number;
  maxAgents: number;
  monthlyIncludedCredits: number;
  maxOrganizations: number;
  byomAllowed: boolean;
  digitalTwinAllowed: boolean;
  highlights: string[];
  entitlements?: PlanModuleEntitlements;
  customOptions?: PlanCustomOption[];
  isActive: boolean;
  isPopular?: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface CreditPackConfig {
  id: string;
  label: string;
  credits: number;
  bonusCredits: number;
  amountXof: number;
  amountEur: number;
  amountUsd: number;
  badge?: string;
  isActive: boolean;
  sortOrder: number;
}

export interface CreditPackSpec {
  id: string;
  label: string;
  credits: number;
  bonusCredits?: number;
  amountXof: number;
  amountEur: number;
  amountUsd?: number;
  badge?: string;
  isActive?: boolean;
  sortOrder?: number;
}
export type { SupportedCurrency } from '../lib/localeCurrency';

export interface TaxRuleSpec {
  id: string;
  countryCode: string;
  countryName: string;
  taxName: string;
  ratePercent: number;
  appliesToIndividuals: boolean;
  appliesToBusinesses: boolean;
  isActive: boolean;
  notes?: string;
}

export interface BillingIssuerSettings {
  companyName: string;
  taxId: string;
  address: string;
  country: string;
  email: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  defaultCurrency: 'EUR' | 'XOF' | 'USD';
  legalFooter: string;
}

export interface AdminGatewayOverrides {
  feexpayEnabled?: boolean;
  feexpayShopId?: string;
  feexpayApiKeyMasked?: string;
  bankTransferEnabled?: boolean;
  bankAccountHolder?: string;
  bankName?: string;
  bankIban?: string;
  bankBic?: string;
  cryptoEnabled?: boolean;
  cryptoNetwork?: string;
  cryptoAddress?: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  organizationId: string;
  organizationName: string;
  customerEmail?: string;
  paymentOrderId?: string | null;
  type: 'invoice' | 'credit_note';
  description: string;
  subtotal: number;
  taxName: string;
  taxRatePercent: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  status: 'draft' | 'issued' | 'paid' | 'refunded' | 'cancelled';
  issuedAt: string;
  paidAt?: string | null;
  duplicateEmailedAt?: string | null;
  notes?: string;
}

export interface ManagedExtensionSpec {
  id: string;
  provider: string;
  category: 'social' | 'messaging' | 'website_app' | 'productivity' | 'data_bi' | 'cybersecurity' | 'gps_tracking';
  label: string;
  shortDesc: string;
  defaultUrlPlaceholder: string;
  usernameLabel: string;
  secretLabel: string;
  setupSteps: string[];
  availableScopes: string[];
  isActive: boolean;
  isBuiltIn?: boolean;
  updatedAt: string;
}

export interface ManagedSoftwareSpec {
  id: string;
  name: string;
  category: string;
  platforms: RuntimePlatform[];
  preferredLayer: IntegrationLayer;
  fallbackLayer: IntegrationLayer;
  nativeProtocol: string;
  defaultRiskClass: RiskClass;
  isActive: boolean;
  isBuiltIn?: boolean;
  updatedAt: string;
}

export interface SupportReplyMessage {
  id: string;
  ticketId: string;
  authorName: string;
  authorRole: 'admin' | 'user';
  content: string;
  isInternalNote?: boolean;
  createdAt: string;
}

export interface AdminSupportTicketView extends SupportTicket {
  organizationName?: string;
  replies: SupportReplyMessage[];
}

export interface HelpArticleSpec {
  id: string;
  title: string;
  category: string;
  body: string;
  isPublished: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  country?: string;
  city?: string;
  jobTitle?: string;
  companyName?: string;
  isPlatformAdmin: boolean;
  isSuspended: boolean;
  twoFactorEnabled: boolean;
  organizationsCount: number;
  primaryOrgId?: string | null;
  primaryOrgName?: string | null;
  planTier: string;
  planName: string;
  agentsCount: number;
  activeAgentsCount: number;
  missionsCount: number;
  totalCreditsSpent: number;
  modelsUsed: string[];
  seniorityDays: number;
  seniorityLabel: string;
  authProvider?: string;
  emailVerified?: boolean;
  walletCredits: number;
  createdAt: string;
  lastSignInAt?: string | null;
}

export interface AdminUserFullDetails {
  user: AdminUserSummary & {
    bio?: string;
    avatarUrl?: string;
    notifyMissions?: boolean;
    notifySecurity?: boolean;
    notifyApprovals?: boolean;
    twoFactorMethod?: string;
    twoFactorVerifiedAt?: string | null;
  };
  organizations: Array<{
    id: string;
    name: string;
    role: string;
    sector: string;
    country: string;
    currency: string;
    planTier: string;
    planName: string;
    extraAgentSlots: number;
    monthlyCredits: number;
    purchasedCredits: number;
    totalCredits: number;
    agentsCount: number;
    createdAt: string;
  }>;
  agents: Array<{
    id: string;
    organizationId: string;
    organizationName: string;
    name: string;
    roleTitle: string;
    department: string;
    status: string;
    autonomyLevel: number;
    riskCeiling: string;
    preferredModelTier: string;
    workDays: string[];
    startTime: string;
    endTime: string;
    availabilityMode: string;
    timezone: string;
    createdAt: string;
  }>;
  modelsUsed: Array<{
    model: string;
    missionsCount: number;
    deskMessagesCount: number;
    creditsSpent: number;
  }>;
  byomConfigs: Array<{
    id: string;
    organizationName: string;
    provider: string;
    label: string;
    modelName: string;
    isDefault: boolean;
    status: string;
  }>;
  workFrequency: {
    totalMissions: number;
    completedMissions: number;
    awaitingApprovalMissions: number;
    totalDeskMessages: number;
    totalDeskTasks: number;
    activeDaysLast30d: number;
    avgMissionsPerWeek: number;
    avgDeskMessagesPerWeek: number;
    lastActivityAt: string | null;
    storageAssetsCount: number;
    storageBytes: number;
  };
  recentMissions: Array<{
    id: string;
    title: string;
    status: string;
    modelUsed: string | null;
    creditsSpent: number;
    createdAt: string;
  }>;
  recentCreditLedger: Array<{
    id: string;
    resourceType: string;
    deltaCredits: number;
    description: string;
    createdAt: string;
  }>;
  recentPaymentOrders: Array<{
    id: string;
    rail: string;
    planOrPack: string;
    amount: number;
    currency: string;
    status: string;
    createdAt: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    actorType: string;
    decision: string;
    createdAt: string;
  }>;
}

export interface AdminTeamSummary {
  id: string;
  name: string;
  slug: string;
  sector: string;
  country: string;
  currency: string;
  planTier: string;
  extraAgentSlots: number;
  ownerUserId: string;
  ownerEmail?: string;
  membersCount: number;
  agentsCount: number;
  activeAgentsCount: number;
  walletMonthlyCredits: number;
  walletPurchasedCredits: number;
  createdAt: string;
}

export interface AdminSuperOverviewStats {
  totalUsers: number;
  totalOrganizations: number;
  totalActiveAgents: number;
  openTicketsCount: number;
  unreadContactMessagesCount: number;
  pendingPaymentsCount: number;
  pendingResourcesCount: number;
  activePlansCount: number;
  activeExtensionsCount: number;
  activeSoftwareCount: number;
  totalInvoicesPaidAmountEur: number;
}

// --- Grand RAG Hiérarchique, Clauses Patronales & Cache d'Intelligence Persistant ---

export type EnterpriseClauseCategory =
  | 'directive_patron'
  | 'charte_ethique'
  | 'tarification_cgv'
  | 'process_metier'
  | 'style_communication'
  | 'livrable_reference';

export interface EnterpriseClause {
  id: string;
  organizationId: string;
  title: string;
  category: EnterpriseClauseCategory;
  content: string;
  priority: 1 | 2 | 3;
  appliesToAllAgents: boolean;
  assignedAgentIds: string[];
  isStrictEnforcement: boolean;
  referenceDeliverableId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgentIntelligenceCacheEntry {
  id: string;
  organizationId: string;
  agentId?: string | null;
  modelId: string;
  promptHash: string;
  normalizedPrompt: string;
  responseText: string;
  tokensInput: number;
  tokensOutput: number;
  creditsSaved: number;
  hitCount: number;
  similarityKeywords: string[];
  scope: 'agent' | 'organization' | 'global';
  lastHitAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentIntelligenceCacheStats {
  totalEntries: number;
  totalHits: number;
  totalCreditsSaved: number;
  totalTokensSaved: number;
  hitRatePercent: number;
  avgLatencySavedMs: number;
  recentEntries: AgentIntelligenceCacheEntry[];
}

export interface GlobalRagRule {
  id: string;
  title: string;
  domain: string;
  content: string;
  priority: 1 | 2 | 3;
  isActive: boolean;
  updatedAt: string;
}

export type OmnichannelChannel =
  | 'whatsapp'
  | 'email'
  | 'slack'
  | 'telegram'
  | 'instagram'
  | 'facebook'
  | 'linkedin'
  | 'x_twitter'
  | 'wordpress'
  | 'shopify'
  | 'prestashop'
  | 'custom_connector';

export interface OmnichannelMessageRecord {
  id: string;
  organizationId: string;
  channel: OmnichannelChannel;
  direction: 'inbound' | 'outbound';
  senderOrTarget: string;
  subject?: string | null;
  content: string;
  agentId?: string | null;
  agentName?: string | null;
  threadId?: string | null;
  replySentText?: string | null;
  deliveryMode: 'live_api' | 'smtp_live' | 'connector_webhook' | 'sandbox_preview';
  riskClass: RiskClass;
  actionTriggeredSummary?: string | null;
  siteActionApplied?: boolean;
  deviceActionQueued?: boolean;
  requiresApproval?: boolean;
  createdAt: string;
}

export interface OmnichannelDispatchResult {
  record: OmnichannelMessageRecord;
  replyText: string;
  deliveredExternally: boolean;
  deliveryNote: string;
  siteActionOutcome?: string | null;
  deviceActionOutcome?: string | null;
  cacheHit?: boolean;
}

// --- Moteur de Gratuité Intelligente (Free Pool) & Crédits Ciblés par Modèle ---

export type FreePoolProviderId =
  | 'google_free'
  | 'groq'
  | 'openrouter_free'
  | 'nvidia_nim'
  | 'github_models'
  | 'cohere_trial'
  | 'cerebras_trial';

export type FreePoolDurationType = 'permanent_daily' | 'monthly_limit' | 'trial_days';

export interface FreePoolProviderConfig {
  provider: FreePoolProviderId;
  label: string;
  description: string;
  portalUrl: string;
  apiBaseUrl: string;
  envVarHint: string;
  isEnabled: boolean;
  hasKey: boolean;
  keyMasked: string;
  keySource: 'admin_vault' | 'env' | 'unconfigured';
  status: 'unconfigured' | 'configured' | 'verified' | 'error' | 'exhausted' | 'expired';
  lastTestedAt?: string | null;
  lastError?: string | null;
  durationType: FreePoolDurationType;
  trialStartAt?: string | null;
  trialDurationDays?: number | null;
  dailyRequestLimit: number;
  monthlyRequestLimit: number;
  dailyTokenLimit: number;
  priorityOrder: number;
  notes?: string;
}

export interface FreePoolModelSpec {
  id: string;
  provider: FreePoolProviderId;
  modelId: string;
  displayName: string;
  isEnabled: boolean;
  priorityRank: number;
  domains: AiRoleDomain[];
  bestForSummary: string;
  contextWindowK: number;
  maxOutputTokens: number;
  updatedAt: string;
}

export interface FreePoolGlobalConfig {
  engineEnabled: boolean;
  autoFailoverEnabled: boolean;
  fallbackToPlatformKeyWhenUnconfigured: boolean;
  userDailyFairUseCap: number;
  publicStatusMessage: string;
  updatedAt: string;
}

export interface FreePoolProviderTelemetry {
  provider: FreePoolProviderId;
  requestsToday: number;
  requestsThisMonth: number;
  tokensToday: number;
  tokensThisMonth: number;
  errorsToday: number;
  failoversOutToday: number;
  dailyCapacityRemainingPercent: number;
  monthlyCapacityRemainingPercent: number;
  trialDaysRemaining: number | null;
  isAvailableNow: boolean;
  unavailableReason?: string | null;
  nextResetAt: string;
}

export interface FreePoolFailoverEvent {
  id: string;
  at: string;
  fromProvider: FreePoolProviderId;
  fromModelId: string;
  toProvider?: FreePoolProviderId | null;
  toModelId?: string | null;
  reason: string;
  domain: AiRoleDomain;
}

export interface FreePoolTelemetrySummary {
  dayKey: string;
  monthKey: string;
  totalRequestsToday: number;
  totalRequestsThisMonth: number;
  totalTokensToday: number;
  totalDailyCapacityRequests: number;
  totalRemainingRequestsToday: number;
  globalRemainingPercent: number;
  activeReadyProvidersCount: number;
  totalEnabledProvidersCount: number;
  failoversToday: number;
  lastFailoverAt?: string | null;
  recentFailovers: FreePoolFailoverEvent[];
  byProvider: Record<FreePoolProviderId, FreePoolProviderTelemetry>;
}

export interface AdminFreePoolStatePayload {
  global: FreePoolGlobalConfig;
  providers: FreePoolProviderConfig[];
  models: FreePoolModelSpec[];
  telemetry: FreePoolTelemetrySummary;
}

export interface ModelTargetedCreditAllocation {
  modelCatalogId: string;
  modelId: string;
  displayName: string;
  provider: DirectAiProvider;
  creditsRemaining: number;
  totalPurchased: number;
  updatedAt: string;
}

export interface UserFreeAvailabilityStatus {
  planTier: string;
  isFreeTier: boolean;
  microPassActive: boolean;
  microPassExpiresAt: string | null;
  availabilityLevel: 'optimal' | 'moderate' | 'busy' | 'unavailable';
  availabilityLabel: string;
  availabilityDetail: string;
  dailyUsed: number;
  dailyCap: number;
  dailyRemaining: number;
  freeEngineOperational: boolean;
  modelCreditsTotal: number;
  modelCreditBalances: ModelTargetedCreditAllocation[];
  phoneStepUpRequired?: boolean;
  phoneStepUpReason?: string | null;
  phoneVerified?: boolean;
  softDegraded?: boolean;
  clusterEffectiveUsed?: number;
  clusterEffectiveCap?: number;
}

// --- Bouclier Anti-Abus Multi-Couches, Séparation Parents/Écoles & Twilio Phone OTP ---

export type AntiAbuseSignalSource =
  | 'device_hash'
  | 'storage_anchor'
  | 'ip_asn_vpn'
  | 'subnet_velocity'
  | 'watermark_relay'
  | 'enterprise_dna'
  | 'chat_continuity'
  | 'file_sha256'
  | 'phone_otp_shared'
  | 'rapid_automation';

export type AntiAbuseRiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface AntiAbuseSignalEvidence {
  source: AntiAbuseSignalSource;
  label: string;
  weight: number;
  detail: string;
  detectedAt: string;
  relatedOrgId?: string | null;
}

export interface AntiAbuseGlobalConfig {
  enabled: boolean;
  shadowThrottlingEnabled: boolean;
  watermarkingEnabled: boolean;
  semanticDnaEnabled: boolean;
  pedagogicalCohortExemptionEnabled: boolean;
  twilioStepUpEnabled: boolean;
  blockVoipNumbers: boolean;
  stepUpRiskThreshold: number;
  shadowThrottleRiskThreshold: number;
  maxAccountsPerVerifiedPhone: number;
  maxSmsPerDevicePer24h: number;
  updatedAt: string;
}

export interface TwilioAdminConfigPublic {
  isConfigured: boolean;
  source: 'admin_vault' | 'env' | 'unconfigured';
  accountSidMasked: string;
  hasAuthToken: boolean;
  fromNumber: string;
  verifyServiceSidMasked: string;
  status: 'unconfigured' | 'configured' | 'verified' | 'error';
  lastTestedAt?: string | null;
  lastError?: string | null;
}

export interface AntiAbuseClusterRecord {
  clusterId: string;
  riskScore: number;
  riskLevel: AntiAbuseRiskLevel;
  clusterDailyUsed: number;
  clusterDailyCap: number;
  linkedOrgIds: string[];
  linkedOrgNames: string[];
  linkedEmailsMasked: string[];
  signalSources: AntiAbuseSignalSource[];
  topReason: string;
  isWhitelisted: boolean;
  whitelistNote?: string;
  softDegraded: boolean;
  phoneStepUpForced: boolean;
  phoneVerifiedCount: number;
  watermarkRelayHits: number;
  pedagogicalCohortExemptions: number;
  createdAt: string;
  updatedAt: string;
}

export interface AntiAbuseOrgAssessment {
  organizationId: string;
  organizationName: string;
  userId: string;
  emailMasked: string;
  planTier: string;
  trustScore: number;
  riskScore: number;
  riskLevel: AntiAbuseRiskLevel;
  clusterId: string;
  phoneVerified: boolean;
  phoneHashMasked?: string | null;
  stepUpRequired: boolean;
  stepUpReason?: string | null;
  shadowThrottled: boolean;
  softDegraded: boolean;
  pedagogicalCohortExemptions: number;
  signals: AntiAbuseSignalEvidence[];
  deviceHashesCount: number;
  lastIpMasked?: string | null;
  lastAsnType: 'residential_mobile' | 'vpn_datacenter' | 'shared_campus' | 'unknown';
  updatedAt: string;
}

export interface AdminAntiAbuseRadarPayload {
  config: AntiAbuseGlobalConfig;
  twilio: TwilioAdminConfigPublic;
  stats: {
    monitoredOrgsCount: number;
    activeClustersCount: number;
    multiAccountClustersCount: number;
    stepUpPendingCount: number;
    phoneVerifiedOrgsCount: number;
    watermarkRelayDetections: number;
    shadowThrottledRequestsToday: number;
    pedagogicalCohortExemptionsToday: number;
    whitelistedClustersCount: number;
  };
  clusters: AntiAbuseClusterRecord[];
  assessments: AntiAbuseOrgAssessment[];
}

// ==================== 3,000+ NATIVE INTEGRATIONS HUB ====================

export type IntegrationAuthProtocol = 'oauth2' | 'api_key' | 'webhook' | 'mcp_rest';

export interface IntegrationCatalogItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  authProtocol: IntegrationAuthProtocol;
  baseUrl?: string;
  testEndpoint?: string;
  authHeaderName?: string;
  authPrefix?: string;
  setupSteps: string[];
  fieldGuides?: {
    baseUrlHelp?: string;
    baseUrlLink?: string;
    baseUrlLinkLabel?: string;
    secretHelp?: string;
    secretLink?: string;
    secretLinkLabel?: string;
    webhookHelp?: string;
    webhookLink?: string;
    webhookLinkLabel?: string;
  };
  popular?: boolean;
  regions: string[];
  capabilities: string[];
}

export interface ConnectedOrgIntegration {
  id: string;
  organizationId: string;
  catalogId: string;
  slug: string;
  name: string;
  category: string;
  authProtocol: IntegrationAuthProtocol;
  baseUrl?: string | null;
  webhookInboundUrl: string;
  webhookOutboundUrl?: string | null;
  status: 'active' | 'paused' | 'error';
  hasSecret: boolean;
  lastTestedAt?: string | null;
  lastTestStatus?: 'ok' | 'error' | null;
  lastTestMessage?: string | null;
  triggersCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationExecutionLog {
  id: string;
  organizationId: string;
  integrationId: string;
  integrationName: string;
  direction: 'outbound_action' | 'inbound_webhook' | 'health_ping';
  httpStatus?: number | null;
  success: boolean;
  summary: string;
  durationMs: number;
  createdAt: string;
}

export interface IntegrationRecipe {
  id: string;
  title: string;
  summary: string;
  triggerAppSlug: string;
  actionAppSlugs: string[];
  category: string;
  estimatedSetupSeconds: number;
}

// ==================== CLOUD SANDBOX & EXECUTION ====================

export type SandboxRuntimeLanguage = 'javascript' | 'python' | 'web_probe';

export interface CloudSandboxRunResult {
  id: string;
  organizationId: string;
  agentId?: string | null;
  language: SandboxRuntimeLanguage;
  title: string;
  status: 'completed' | 'failed' | 'timeout';
  exitCode: number;
  stdout: string;
  stderr: string;
  resultJson?: unknown;
  durationMs: number;
  runtimeEngine: string;
  createdAt: string;
}

// ==================== AGENTIC SWARMS & PROACTIVE QUEUE ====================

export type ProactiveJobStatus = 'pending' | 'running' | 'completed' | 'failed' | 'paused';

export type NextGenBillingMode = 'eco_zero_cost' | 'byom_zero_cost' | 'paid_credits';

export interface NextGenEconomyPolicy {
  organizationId: string;
  planTier: PlanTier;
  planName: string;
  isFreePlan: boolean;
  microPassActive: boolean;
  availableCredits: number;
  hasPersonalGeminiByomKey: boolean;
  hasAnyByomConnector: boolean;
  liveVoiceDefaultMode: 'eco_browser' | 'gemini_live_byom' | 'gemini_live_paid';
  liveVoiceGeminiAllowed: boolean;
  liveVoiceMaxSeconds: number;
  liveVoiceCreditsPerMinute: number;
  liveVoiceBlockReason?: string | null;
  ragDefaultMode: 'eco_sparse' | 'gemini_embedding_2';
  proactiveMinCronMinutes: number;
  proactiveMaxActiveJobsFree: number;
  swarmsDailyFreeLimit: number;
  swarmsUsedToday: number;
}

export interface ProactiveJobRecord {
  id: string;
  organizationId: string;
  agentId?: string | null;
  jobType: 'scheduled_briefing' | 'swarm_workflow' | 'integration_sync' | 'webhook_dispatch' | 'custom_mission';
  title: string;
  payload: Record<string, unknown>;
  executionMode?: 'eco_only' | 'standard_paid';
  cronMinutes?: number | null;
  nextRunAt: string;
  lastRunAt?: string | null;
  lockedByInstance?: string | null;
  lockedUntil?: string | null;
  status: ProactiveJobStatus;
  retryCount: number;
  lastResultSummary?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SwarmStepTrace {
  stepIndex: number;
  roleTitle: string;
  agentName: string;
  status: 'completed' | 'awaiting_approval' | 'failed';
  summary: string;
  outputExcerpt: string;
  durationMs: number;
  riskClass: RiskClass;
  creditsCharged?: number;
  modelDisplayName?: string;
}

export interface AgentSwarmRunRecord {
  id: string;
  organizationId: string;
  templateId: string;
  title: string;
  objective: string;
  status: 'completed' | 'awaiting_approval' | 'failed';
  steps: SwarmStepTrace[];
  finalDeliverableMarkdown: string;
  dispatchedChannels: string[];
  billingMode?: NextGenBillingMode;
  creditsCharged?: number;
  totalDurationMs: number;
  createdAt: string;
}

// ==================== VECTOR RAG & LONG-TERM MEMORY GRAPH ====================

export interface SemanticSearchHit {
  id: string;
  sourceType: 'clause' | 'memory' | 'document' | 'knowledge_pack';
  title: string;
  excerpt: string;
  similarityScore: number;
  vectorBackend: 'gemini-embedding-2' | 'hybrid-lexical-sparse';
}

export type MemoryGraphNodeType = 'client' | 'student' | 'policy' | 'product' | 'supplier' | 'agent' | 'topic';

export interface MemoryGraphNode {
  id: string;
  organizationId: string;
  nodeType: MemoryGraphNodeType;
  label: string;
  attributes: Record<string, string>;
  confidence: number;
  updatedAt: string;
}

export interface MemoryGraphEdge {
  id: string;
  organizationId: string;
  sourceNodeId: string;
  targetNodeId: string;
  relation: string;
  weight: number;
  evidence?: string;
  createdAt: string;
}

// ==================== TALENT STORE MARKETPLACE ====================

export interface TalentStoreListing {
  id: string;
  authorOrgId: string;
  authorName: string;
  authorLocation: string;
  title: string;
  roleTitle: string;
  department: string;
  sector: string;
  description: string;
  expertSystemPrompt: string;
  recommendedIntegrations: string[];
  languages: SupportedLanguage[];
  monthlyPriceEur: number;
  creatorRoyaltyPercent: number;
  installCount: number;
  rating: number;
  verified: boolean;
  createdAt: string;
}

// ==================== VOICE & TELEPHONY ====================

export interface VoiceCallLogRecord {
  id: string;
  organizationId: string;
  agentId?: string | null;
  agentName?: string | null;
  channel: 'gemini_live_duplex' | 'eco_browser_duplex' | 'twilio_outbound_call' | 'twilio_inbound_call';
  targetNumber?: string | null;
  voiceName: string;
  status: 'active' | 'completed' | 'failed';
  transcriptExcerpt?: string | null;
  durationSeconds: number;
  billingMode?: NextGenBillingMode;
  creditsCharged?: number;
  createdAt: string;
}

export interface RenderReadinessReport {
  portBoundEnv: boolean;
  effectivePort: number;
  nodeVersion: string;
  websocketServerReady: boolean;
  durableQueueBackend: 'supabase_postgres' | 'in_memory_fallback';
  r2ObjectStorageReady: boolean;
  geminiLiveReady: boolean;
  embeddingsReady: boolean;
  twilioVoiceReady: boolean;
  renderBlueprintPresent: boolean;
  warnings: string[];
}

// ==================== REVENUE HUNTER & WHATSADS NATIVE BRIDGE ====================

export type WhatsAdsChannelType =
  | 'whatsapp_status'
  | 'whatsapp_channel'
  | 'tiktok'
  | 'youtube'
  | 'facebook'
  | 'instagram'
  | 'telegram'
  | 'web_partner';

export interface RevenueHunterObjection {
  id: string;
  topic: string;
  reason: string;
  relanceCondition: string;
  status: 'active_pivot' | 'ready_to_repropose' | 'resolved';
  organicActionsCount: number;
  createdAt: string;
}

export interface RevenueHunterOrganicAction {
  id: string;
  title: string;
  channel: string;
  actionScript: string;
  expectedImpact: string;
  status: 'ready' | 'done';
  createdAt: string;
}

export interface RevenueHunterCompetitorDuel {
  id: string;
  competitorName: string;
  competitorUrl?: string | null;
  detectedWeaknesses: string;
  counterOffer: string;
  adHeadline: string;
  adBody: string;
  recommendedChannel: WhatsAdsChannelType;
  createdAt: string;
}

export interface RevenueHunterProfile {
  id: string;
  organizationId: string;
  activated: boolean;
  activeAgentId?: string | null;
  activeAgentName?: string | null;
  companyOfferSummary: string;
  idealCustomerProfile: string;
  valueProposition: string;
  targetCountries: string[];
  targetCities: string[];
  targetSectors: string[];
  competitorNames: string[];
  competitorUrls: string[];
  businessPainPoints?: string[];
  objections?: RevenueHunterObjection[];
  organicPlaybook?: RevenueHunterOrganicAction[];
  competitorDuels?: RevenueHunterCompetitorDuel[];
  lastScanAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RevenueLeadOpportunity {
  id: string;
  organizationId: string;
  sourceType: 'intent_signal' | 'competitor_intercept' | 'social_radar' | 'inbound_whatsads';
  leadName: string;
  companyOrHandle: string;
  channel: string;
  country: string;
  city?: string | null;
  intentScore: number;
  needSummary: string;
  competitorWeakness?: string | null;
  recommendedPitch: string;
  recommendedWhatsAdsChannel: WhatsAdsChannelType;
  status: 'new' | 'contacted' | 'whatsads_targeted' | 'won' | 'dismissed';
  estimatedValueMinor?: number | null;
  wonRevenueMinor?: number | null;
  createdAt: string;
}

export interface AgentAccessRequest {
  id: string;
  organizationId: string;
  agentId?: string | null;
  agentName: string;
  requestedTool: string;
  scopeDescription: string;
  reason: string;
  riskClass: RiskClass;
  status: 'pending' | 'approved' | 'revoked';
  grantedByUserId?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface WhatsAdsConnectionStatus {
  connected: boolean;
  authMode: 'oauth2' | 'bridge_token' | 'none';
  baseUrl: string;
  advertiserId?: string | null;
  accountLabel?: string | null;
  walletBalanceMinor: number;
  currency: string;
  scopes: string[];
  oauthConfiguredOnServer: boolean;
  hmacWebhookReady: boolean;
  callbackUrl: string;
  webhookUrl: string;
  connectedAt?: string | null;
  lastSyncedAt?: string | null;
}

export interface WhatsAdsWorthPrediction {
  estimatedViews: number;
  estimatedClicks: number;
  confidenceScore: number;
}

export interface WhatsAdsAutopilotProposal {
  id: string;
  campaignId?: string | null;
  campaignTitle?: string | null;
  proposalType: string;
  summary: string;
  reason?: string | null;
  recommendedAction?: string | null;
  estimatedImpact?: string | null;
  status: 'pending_approval' | 'approved' | 'rejected' | 'applied';
  createdAt: string;
  decidedAt?: string | null;
}

export interface WhatsAdsBridgeCampaign {
  id: string;
  organizationId: string;
  draftId?: string | null;
  intentId?: string | null;
  whatsadsCampaignId?: string | null;
  title: string;
  objective: string;
  channelType: WhatsAdsChannelType;
  billingModel: 'CPV' | 'CPC' | 'CPA';
  targetCountries: string[];
  targetCity?: string | null;
  ageBracket?: string | null;
  gender?: string | null;
  interest?: string | null;
  headline: string;
  bodyText: string;
  mediaUrl?: string | null;
  studioSource: 'whatsads_ai_studio' | 'geniis_agent_creative';
  aiStudioAssetId?: string | null;
  estimatedCostMinor: number;
  currency: string;
  worthPrediction?: WhatsAdsWorthPrediction | null;
  status: 'draft_prepared' | 'checkout_opened' | 'submitted_for_approval' | 'approved' | 'rejected' | 'paused';
  checkoutUrl?: string | null;
  whatsadsStatsUrl?: string | null;
  impressions: number;
  worthVerifiedViews: number;
  clicks: number;
  leadsCaptured: number;
  spentMinor: number;
  lastWebhookAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAdsStudioRenderResult {
  source: 'whatsads_ai_studio' | 'geniis_studio_blueprint';
  assetId?: string | null;
  mediaUrl?: string | null;
  previewSvgDataUrl?: string | null;
  adaptedAspectRatio: string;
  channelType: WhatsAdsChannelType;
  headline: string;
  bodyText: string;
  visualPrompt: string;
  message: string;
}

export function buildWhatsAdsUtmUrl(params: {
  baseUrl?: string | null;
  path?: string;
  organizationId?: string | null;
  agentRole?: string | null;
}): string {
  const safeBase = (params.baseUrl || 'https://whatsads.onrender.com').trim().replace(/\/+$/, '');
  const cleanPath = params.path
    ? params.path.startsWith('/')
      ? params.path
      : `/${params.path}`
    : '/';
  try {
    const u = new URL(`${safeBase}${cleanPath}`);
    u.searchParams.set('utm_source', 'geniis');
    u.searchParams.set('utm_medium', 'bridge_agent');
    if (params.organizationId) {
      u.searchParams.set('geniis_org', params.organizationId);
    }
    u.searchParams.set('geniis_agent', params.agentRole || 'revenue_hunter');
    return u.toString();
  } catch {
    return safeBase;
  }
}
