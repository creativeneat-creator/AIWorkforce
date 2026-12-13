export type SupportedLanguage =
  | 'fr'
  | 'en'
  | 'es'
  | 'pt'
  | 'de'
  | 'it'
  | 'ar'
  | 'sw'
  | 'yo'
  | 'wo'
  | 'zh'
  | 'ja'
  | 'hi'
  | 'id';

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  'fr',
  'en',
  'es',
  'pt',
  'de',
  'it',
  'ar',
  'sw',
  'yo',
  'wo',
  'zh',
  'ja',
  'hi',
  'id',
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
  | 'workforce'
  | 'missions'
  | 'control'
  | 'tutor'
  | 'teacher'
  | 'creative'
  | 'seo_studio'
  | 'dev_studio'
  | 'runtime'
  | 'network'
  | 'payments'
  | 'byom'
  | 'storage'
  | 'admin_backoffice'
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
  createdAt: string;
}

export interface PlanTierSpec {
  id: PlanTier;
  name: string;
  monthlyPriceEur: number;
  monthlyPriceXof: number;
  maxAgents: number;
  monthlyIncludedCredits: number;
  maxOrganizations: number;
  byomAllowed: boolean;
  digitalTwinAllowed: boolean;
  highlights: string[];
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

export interface AgentMemoryOS {
  facts: string[];
  procedures: string[];
  preferences: string[];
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
  };
  agentOsMemory: AgentMemoryOS;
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
  role: 'student' | 'tutor';
  content: string;
  hintLevel?: number;
  imageAttachmentName?: string;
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

export type CmsProvider = 'wordpress' | 'shopify' | 'webflow' | 'ghost' | 'custom_rest';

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
  name: string;
  category: string;
  version: string;
  layerSupported: IntegrationLayer;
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
  resourceType: 'profession' | 'skill' | 'procedure';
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
  status: AgentStatus;
  totalMissions: number;
  completedMissions: number;
  awaitingApprovalMissions: number;
  failedOrCancelledMissions: number;
  softwareActionsBlocked: number;
  creditsSpent: number;
  hasSufficientData: boolean;
  completionRatePercent: number | null;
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

export interface PaymentGatewayReadiness {
  feexpayConfigured: boolean;
  bankTransferConfigured: boolean;
  cryptoTreasuryConfigured: boolean;
  missingSecrets: string[];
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
  createdAt: string;
}

export type ByomProvider = 'openai' | 'anthropic' | 'mistral' | 'ollama_compatible';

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

export interface SupportTicket {
  id: string;
  organizationId: string;
  subject: string;
  category: 'general' | 'billing' | 'security' | 'technical' | 'education';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  description: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminResponse?: string | null;
  createdAt: string;
  updatedAt: string;
}
