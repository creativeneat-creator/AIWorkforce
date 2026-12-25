-- ============================================================================
-- Geniis (Groupe Genuis Box)
-- SCRIPT SQL COMPLET & IDEMPOTENT POUR SUPABASE (Phases 0 à 14)
-- Copiez-collez l'intégralité de ce script dans Supabase -> SQL Editor -> Run
-- Ou lancez-le automatiquement depuis Admin -> Base de données & Synchro
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==================== 1. PHASE 0 & 1 : CORE MULTI-TENANT ====================

CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'fr',
  ui_mode TEXT NOT NULL DEFAULT 'simple' CHECK (ui_mode IN ('simple', 'expert')),
  theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
  timezone TEXT NOT NULL DEFAULT 'Europe/Paris',
  currency TEXT NOT NULL DEFAULT 'EUR',
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS job_title TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'FR',
  ADD COLUMN IF NOT EXISTS city TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS notify_missions BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notify_security BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notify_approvals BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sector TEXT NOT NULL DEFAULT 'general',
  country TEXT NOT NULL DEFAULT 'FR',
  default_language TEXT NOT NULL DEFAULT 'fr',
  timezone TEXT NOT NULL DEFAULT 'Europe/Paris',
  currency TEXT NOT NULL DEFAULT 'EUR',
  plan_tier TEXT NOT NULL DEFAULT 'free',
  extra_agent_slots INTEGER NOT NULL DEFAULT 0,
  digital_twin_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS extra_agent_slots INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS absence_mandate JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.organizations
  DROP CONSTRAINT IF EXISTS organizations_plan_tier_check;

CREATE TABLE IF NOT EXISTS public.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'manager', 'member', 'tutor', 'teacher', 'student', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, user_id)
);

CREATE OR REPLACE FUNCTION public.is_org_member(org_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = org_id AND o.owner_user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = org_id AND m.user_id = auth.uid()
  );
$$;

CREATE TABLE IF NOT EXISTS public.professions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  domain TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'business',
  description TEXT NOT NULL,
  is_regulated BOOLEAN NOT NULL DEFAULT FALSE,
  guardrail_policy TEXT,
  responsibilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  skills_required JSONB NOT NULL DEFAULT '[]'::jsonb,
  tools_required JSONB NOT NULL DEFAULT '[]'::jsonb,
  software_required JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_deliverables JSONB NOT NULL DEFAULT '[]'::jsonb,
  work_methods JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('system', 'private', 'shared_pending', 'shared_approved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  description TEXT NOT NULL,
  risk_class TEXT NOT NULL DEFAULT 'A' CHECK (risk_class IN ('A', 'B', 'C', 'D', 'E')),
  trigger_conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
  inputs_schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  outputs_schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  execution_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  failure_modes JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  is_shared BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  profession_id UUID REFERENCES public.professions(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  role_title TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Opérations',
  mission_summary TEXT NOT NULL,
  autonomy_level INTEGER NOT NULL DEFAULT 2 CHECK (autonomy_level BETWEEN 1 AND 5),
  risk_ceiling TEXT NOT NULL DEFAULT 'B' CHECK (risk_ceiling IN ('A', 'B', 'C', 'D', 'E')),
  preferred_model_tier TEXT NOT NULL DEFAULT 'balanced' CHECK (preferred_model_tier IN ('fast', 'balanced', 'reasoning', 'multimodal')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'paused', 'suspended', 'archived')),
  avatar_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  agent_os_memory JSONB NOT NULL DEFAULT '{"facts":[],"procedures":[],"preferences":[]}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL UNIQUE REFERENCES public.agents(id) ON DELETE CASCADE,
  timezone TEXT NOT NULL DEFAULT 'Europe/Paris',
  work_days TEXT[] NOT NULL DEFAULT ARRAY['mon','tue','wed','thu','fri'],
  start_time TEXT NOT NULL DEFAULT '09:00',
  end_time TEXT NOT NULL DEFAULT '18:00',
  break_windows JSONB NOT NULL DEFAULT '[{"start":"12:30","end":"13:30"}]'::jsonb,
  availability_mode TEXT NOT NULL DEFAULT 'business_hours' CHECK (availability_mode IN ('business_hours', 'continuous', 'on_demand', 'scheduled_only')),
  machine_exec_budget_min INTEGER NOT NULL DEFAULT 120,
  exceptions JSONB NOT NULL DEFAULT '[]'::jsonb,
  priority INTEGER NOT NULL DEFAULT 5 CHECK (priority BETWEEN 1 AND 10),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.permission_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  natural_language_rule TEXT NOT NULL,
  compiled_summary TEXT NOT NULL,
  access_levels TEXT[] NOT NULL DEFAULT ARRAY['read'],
  scope_type TEXT NOT NULL DEFAULT 'project' CHECK (scope_type IN ('organization', 'team', 'project', 'application', 'software', 'folder', 'api', 'operation')),
  scope_target TEXT NOT NULL,
  risk_class TEXT NOT NULL DEFAULT 'B' CHECK (risk_class IN ('A', 'B', 'C', 'D', 'E')),
  requires_explicit_approval BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.missions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  objective TEXT NOT NULL,
  trigger_type TEXT NOT NULL DEFAULT 'one_off' CHECK (trigger_type IN ('one_off', 'recurring', 'conditional', 'continuous', 'multi_agent')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'awaiting_approval', 'running', 'paused', 'completed', 'failed', 'cancelled')),
  risk_class TEXT NOT NULL DEFAULT 'B' CHECK (risk_class IN ('A', 'B', 'C', 'D', 'E')),
  deduplication_key TEXT UNIQUE,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  result_summary TEXT,
  deliverable_asset_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  model_used TEXT,
  credits_spent NUMERIC(12, 4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.storage_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  mission_id UUID REFERENCES public.missions(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('media', 'pdf', 'avatar', 'document', 'deliverable', 'copy')),
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  r2_bucket TEXT NOT NULL,
  r2_object_key TEXT NOT NULL UNIQUE,
  sha256_checksum TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'organization', 'public')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.credit_wallets (
  organization_id UUID PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  purchased_credits NUMERIC(14, 4) NOT NULL DEFAULT 100.0000,
  monthly_included_credits NUMERIC(14, 4) NOT NULL DEFAULT 50.0000,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('ai_reasoning', 'multimedia', 'execution', 'browsing', 'storage_r2', 'purchase', 'plan_grant')),
  delta_credits NUMERIC(14, 4) NOT NULL,
  byom_external BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('human', 'agent', 'system')),
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  risk_class TEXT NOT NULL DEFAULT 'A' CHECK (risk_class IN ('A', 'B', 'C', 'D', 'E')),
  decision TEXT NOT NULL CHECK (decision IN ('allowed', 'approved', 'blocked', 'pending_approval', 'failed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==================== 2. PHASE 2 & 3 : RECRUTEMENT, AVATARS & EDTECH ====================

CREATE TABLE IF NOT EXISTS public.job_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  profession_id UUID REFERENCES public.professions(id) ON DELETE SET NULL,
  headcount_target INTEGER NOT NULL DEFAULT 1 CHECK (headcount_target >= 1),
  manager_position_id UUID REFERENCES public.job_positions(id) ON DELETE SET NULL,
  hierarchy_tier INTEGER NOT NULL DEFAULT 2 CHECK (hierarchy_tier BETWEEN 1 AND 5),
  requires_human_escalation BOOLEAN NOT NULL DEFAULT FALSE,
  required_software TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  responsibilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'filled', 'paused', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  position_id UUID NOT NULL REFERENCES public.job_positions(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  team_name TEXT NOT NULL DEFAULT 'Général',
  manager_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'substituted', 'suspended', 'archived')),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.workforce_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('recruited', 'assigned', 'transferred', 'substituted', 'suspended', 'reactivated', 'archived')),
  from_position_id UUID REFERENCES public.job_positions(id) ON DELETE SET NULL,
  to_position_id UUID REFERENCES public.job_positions(id) ON DELETE SET NULL,
  replacement_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  reason TEXT NOT NULL DEFAULT '',
  performed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.avatar_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  visual_style TEXT NOT NULL DEFAULT '2D' CHECK (visual_style IN ('2D', '3D', 'stylized', 'professional', 'monogram')),
  palette_primary TEXT NOT NULL DEFAULT '#0F4C81',
  palette_accent TEXT NOT NULL DEFAULT '#38BDF8',
  cultural_attire TEXT NOT NULL DEFAULT 'standard',
  voice_persona TEXT NOT NULL DEFAULT 'neutre-clair',
  spoken_languages TEXT[] NOT NULL DEFAULT ARRAY['fr'],
  personality_traits TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  professional_identity TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.avatar_profiles
  ADD COLUMN IF NOT EXISTS image_url TEXT;

CREATE TABLE IF NOT EXISTS public.student_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'FR',
  curriculum TEXT NOT NULL DEFAULT 'Programme National',
  grade_level TEXT NOT NULL DEFAULT 'Lycée',
  is_minor BOOLEAN NOT NULL DEFAULT TRUE,
  parent_supervision_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  target_subjects TEXT[] NOT NULL DEFAULT ARRAY['Mathématiques', 'Français'],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tutor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'socratic' CHECK (mode IN ('socratic', 'quiz', 'research_outline')),
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  mastery_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  next_review_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.teacher_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'FR',
  grade_level TEXT NOT NULL,
  subject TEXT NOT NULL,
  grading_scale NUMERIC(6, 2) NOT NULL DEFAULT 20.00,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  shared_teacher_emails TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.teacher_classes
  ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS shared_teacher_emails TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE TABLE IF NOT EXISTS public.teacher_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.teacher_classes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  max_score NUMERIC(6, 2) NOT NULL DEFAULT 20.00,
  weight NUMERIC(6, 2) NOT NULL DEFAULT 1.00,
  rubric JSONB NOT NULL DEFAULT '[]'::jsonb,
  lesson_plan TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.gradebook_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.teacher_classes(id) ON DELETE CASCADE,
  assessment_id UUID NOT NULL REFERENCES public.teacher_assessments(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  ai_suggested_score NUMERIC(6, 2),
  human_final_score NUMERIC(6, 2),
  is_confirmed_by_human BOOLEAN NOT NULL DEFAULT FALSE,
  uncertainty_flags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  extracted_text TEXT,
  factual_feedback TEXT,
  remediation_plan TEXT,
  r2_asset_id UUID REFERENCES public.storage_assets(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tutor_teacher_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.teacher_classes(id) ON DELETE CASCADE,
  consent_granted BOOLEAN NOT NULL DEFAULT FALSE,
  share_progress_only BOOLEAN NOT NULL DEFAULT TRUE,
  consented_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

-- ==================== 3. PHASES 4 À 11 : STUDIOS, RUNTIME, RÉSEAU, PAIEMENTS & VAULT ====================

CREATE TABLE IF NOT EXISTS public.creative_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  modality TEXT NOT NULL,
  title TEXT NOT NULL,
  brief TEXT NOT NULL,
  source_spec TEXT NOT NULL DEFAULT '',
  export_format TEXT NOT NULL DEFAULT 'html',
  export_content TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'verified',
  r2_asset_id UUID REFERENCES public.storage_assets(id) ON DELETE SET NULL,
  model_used TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cms_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'wordpress',
  label TEXT NOT NULL,
  site_url TEXT NOT NULL,
  username TEXT,
  auth_secret_masked TEXT,
  status TEXT NOT NULL DEFAULT 'configured',
  last_verified_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.cms_connections
  ADD COLUMN IF NOT EXISTS assigned_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS detected_stack JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS permissions_matrix JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS autonomy_level TEXT NOT NULL DEFAULT 'assistant',
  ADD COLUMN IF NOT EXISTS dry_run_result JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS auth_payload_encrypted TEXT;

CREATE TABLE IF NOT EXISTS public.companion_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  device_name TEXT NOT NULL,
  platform TEXT NOT NULL,
  os_version TEXT NOT NULL DEFAULT '',
  companion_version TEXT NOT NULL DEFAULT '1.0.0',
  bridge_mode TEXT NOT NULL DEFAULT 'cloud_relay',
  detected_software JSONB NOT NULL DEFAULT '[]'::jsonb,
  capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  restriction_policy TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'online',
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.companion_devices
  ADD COLUMN IF NOT EXISTS assigned_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS autonomy_mode TEXT NOT NULL DEFAULT 'assistant',
  ADD COLUMN IF NOT EXISTS permissions_matrix JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS allowed_folders JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS delegation_mandate JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS action_timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS dry_run_result JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS scan_source TEXT NOT NULL DEFAULT 'browser_os_profile',
  ADD COLUMN IF NOT EXISTS token_hash TEXT;

CREATE TABLE IF NOT EXISTS public.software_action_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  device_id UUID REFERENCES public.companion_devices(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  software_name TEXT NOT NULL,
  integration_layer TEXT NOT NULL DEFAULT 'native_api',
  action_summary TEXT NOT NULL,
  proposed_command TEXT,
  risk_class TEXT NOT NULL DEFAULT 'B',
  status TEXT NOT NULL DEFAULT 'awaiting_approval',
  verification_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mission_handoffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  mission_id UUID REFERENCES public.missions(id) ON DELETE CASCADE,
  from_device_id UUID REFERENCES public.companion_devices(id) ON DELETE SET NULL,
  to_device_id UUID REFERENCES public.companion_devices(id) ON DELETE SET NULL,
  checkpoint_summary TEXT NOT NULL,
  state_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'ready',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shared_workforce_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  creator_attribution TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  title TEXT NOT NULL,
  domain TEXT NOT NULL,
  description TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  license_type TEXT NOT NULL DEFAULT 'organization_share',
  moderation_status TEXT NOT NULL DEFAULT 'pending_review',
  moderation_notes TEXT,
  install_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID,
  rail TEXT NOT NULL,
  plan_or_pack TEXT NOT NULL,
  credits_to_grant NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount NUMERIC(12,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'XOF',
  reference_code TEXT NOT NULL UNIQUE,
  gateway_transaction_id TEXT,
  crypto_network TEXT,
  crypto_tx_hash TEXT,
  proof_r2_asset_id UUID REFERENCES public.storage_assets(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'awaiting_verification',
  status_notes TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.digital_twin_scenarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_mission_volume INTEGER NOT NULL DEFAULT 20,
  simulated_headcount_delta INTEGER NOT NULL DEFAULT 0,
  projected_weekly_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
  projected_monthly_credits NUMERIC(10,2) NOT NULL DEFAULT 0,
  advisor_summary TEXT NOT NULL DEFAULT '',
  bottlenecks JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.organization_secrets_vault (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  secret_kind TEXT NOT NULL CHECK (secret_kind IN ('cms_token', 'byom_api_key')),
  target_id TEXT NOT NULL,
  encrypted_payload TEXT NOT NULL,
  iv_hex TEXT NOT NULL,
  auth_tag_hex TEXT NOT NULL,
  key_masked TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, secret_kind, target_id)
);

CREATE TABLE IF NOT EXISTS public.byom_provider_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'anthropic', 'mistral', 'ollama_compatible')),
  label TEXT NOT NULL,
  model_name TEXT NOT NULL,
  endpoint_url TEXT,
  key_masked TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'configured' CHECK (status IN ('configured', 'verified', 'error')),
  last_tested_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seo_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  target_url TEXT NOT NULL,
  http_status INTEGER NOT NULL DEFAULT 0,
  score_percent INTEGER NOT NULL DEFAULT 0,
  checks JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT NOT NULL DEFAULT '',
  json_ld_suggested TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.dev_patches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  file_path TEXT NOT NULL,
  original_content TEXT NOT NULL DEFAULT '',
  proposed_content TEXT NOT NULL DEFAULT '',
  unified_diff TEXT NOT NULL DEFAULT '',
  test_command TEXT,
  test_result TEXT,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'applied', 'reverted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.workstyle_workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  source_observation TEXT NOT NULL,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'validated', 'active')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_expansion_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  proposal_type TEXT NOT NULL CHECK (proposal_type IN ('new_role', 'new_skill', 'workflow_optimization')),
  title TEXT NOT NULL,
  rationale TEXT NOT NULL,
  proposed_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_email TEXT,
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'billing', 'security', 'technical', 'profession', 'education')),
  profession_target TEXT,
  profession_target_type TEXT,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  description TEXT NOT NULL,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_read_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  is_read_by_user BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  admin_response TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS created_by_email TEXT;
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS profession_target TEXT;
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS profession_target_type TEXT;
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS attachments JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS is_read_by_admin BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS is_read_by_user BOOLEAN NOT NULL DEFAULT TRUE;
DO $$
BEGIN
  ALTER TABLE public.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_category_check;
  ALTER TABLE public.support_tickets
    ADD CONSTRAINT support_tickets_category_check
    CHECK (category IN ('general', 'billing', 'security', 'technical', 'profession', 'education'));
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.student_parent_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL DEFAULT 'Parent / Tuteur',
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==================== 4. PHASE 13 : AUTH OAUTH, OTP, 2FA & DÉMOS ====================

CREATE TABLE IF NOT EXISTS public.platform_oauth_configs (
  provider TEXT PRIMARY KEY CHECK (provider IN ('google', 'facebook', 'x')),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  client_id TEXT NOT NULL DEFAULT '',
  encrypted_client_secret TEXT NOT NULL DEFAULT '',
  iv_hex TEXT NOT NULL DEFAULT '',
  auth_tag_hex TEXT NOT NULL DEFAULT '',
  secret_masked TEXT NOT NULL DEFAULT '',
  scopes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_email_provider_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_type TEXT NOT NULL CHECK (provider_type IN ('smtp', 'resend', 'brevo', 'sendgrid', 'custom_http')),
  label TEXT NOT NULL,
  from_email TEXT NOT NULL,
  from_name TEXT NOT NULL DEFAULT 'Geniis',
  smtp_host TEXT,
  smtp_port INTEGER DEFAULT 587,
  smtp_secure BOOLEAN DEFAULT FALSE,
  smtp_user TEXT,
  endpoint_url TEXT,
  encrypted_secret TEXT NOT NULL DEFAULT '',
  iv_hex TEXT NOT NULL DEFAULT '',
  auth_tag_hex TEXT NOT NULL DEFAULT '',
  secret_masked TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  last_tested_at TIMESTAMPTZ,
  last_test_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_auth_security_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  otp_required_on_signup BOOLEAN NOT NULL DEFAULT TRUE,
  otp_required_on_login BOOLEAN NOT NULL DEFAULT FALSE,
  otp_expiry_minutes INTEGER NOT NULL DEFAULT 10 CHECK (otp_expiry_minutes BETWEEN 2 AND 30),
  otp_max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (otp_max_attempts BETWEEN 3 AND 10),
  otp_resend_cooldown_seconds INTEGER NOT NULL DEFAULT 60 CHECK (otp_resend_cooldown_seconds BETWEEN 30 AND 300),
  otp_lockout_minutes INTEGER NOT NULL DEFAULT 15 CHECK (otp_lockout_minutes BETWEEN 5 AND 120),
  block_disposable_emails BOOLEAN NOT NULL DEFAULT TRUE,
  block_fake_and_test_emails BOOLEAN NOT NULL DEFAULT TRUE,
  block_duplicate_canonical_emails BOOLEAN NOT NULL DEFAULT TRUE,
  verify_mx_records BOOLEAN NOT NULL DEFAULT TRUE,
  two_factor_policy TEXT NOT NULL DEFAULT 'optional' CHECK (two_factor_policy IN ('optional', 'recommended', 'required_non_admin')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_auth_security_settings (id) VALUES ('global')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.email_otp_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  canonical_email_hash TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup_verify', 'login_2fa', 'email_change', 'password_reset')),
  code_hmac_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  requester_ip TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_canonical_emails (
  canonical_hash TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  raw_email TEXT NOT NULL,
  domain TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_2fa_configs (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  method TEXT NOT NULL DEFAULT 'none' CHECK (method IN ('none', 'totp', 'email_otp')),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  encrypted_totp_secret TEXT NOT NULL DEFAULT '',
  iv_hex TEXT NOT NULL DEFAULT '',
  auth_tag_hex TEXT NOT NULL DEFAULT '',
  recovery_codes_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_used_totp_step BIGINT,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.demo_accounts_registry (
  demo_key TEXT PRIMARY KEY CHECK (demo_key IN ('admin', 'enterprise', 'individual')),
  display_name TEXT NOT NULL,
  role_label TEXT NOT NULL,
  demo_email TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  archived_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  reset_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.disposable_email_domains_custom (
  domain TEXT PRIMARY KEY,
  action TEXT NOT NULL DEFAULT 'block' CHECK (action IN ('block', 'allow')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.auth_security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  email_masked TEXT,
  provider TEXT,
  ip_address TEXT,
  risk_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==================== 5. PHASE 14 : IDENTITÉ SITE & GENUIS SEO WAR ROOM ====================

CREATE TABLE IF NOT EXISTS public.site_global_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  site_name TEXT NOT NULL DEFAULT 'Geniis',
  slogan TEXT NOT NULL DEFAULT 'Équipes et assistants IA spécialisés dans tous les métiers du monde',
  logo_url TEXT NOT NULL DEFAULT '',
  favicon_url TEXT NOT NULL DEFAULT '',
  company_legal_name TEXT NOT NULL DEFAULT 'Geniis · Groupe Genuis Box',
  developer_credit_name TEXT NOT NULL DEFAULT 'Genuis Box',
  copyright_template TEXT NOT NULL DEFAULT '© {year} {siteName} · Propriété du groupe Genuis Box · Développé par {developerCreditName}',
  site_description TEXT NOT NULL DEFAULT 'Geniis (Groupe Genuis Box) : plateforme mondiale d’équipes intelligentes pour entreprises et particuliers, tous les métiers par secteur, apprentissage adaptatif et coffre documentaire sécurisé.',
  default_theme TEXT NOT NULL DEFAULT 'light' CHECK (default_theme IN ('light', 'dark')),
  contact_phone_1 TEXT NOT NULL DEFAULT '+229 01 00 00 00',
  contact_phone_2 TEXT NOT NULL DEFAULT '+33 1 86 95 00 00',
  support_email TEXT NOT NULL DEFAULT 'support@geniis.app',
  whatsapp_number TEXT NOT NULL DEFAULT '+229 01 00 00 00',
  physical_address TEXT NOT NULL DEFAULT 'Cotonou · Paris · Montréal · Bureaux internationaux',
  support_hours TEXT NOT NULL DEFAULT 'Lun – Sam · 08h00 – 20h00 UTC',
  dpo_email TEXT NOT NULL DEFAULT 'dpo@geniis.app',
  legal_email TEXT NOT NULL DEFAULT 'legal@geniis.app',
  support_sla TEXT NOT NULL DEFAULT 'Réponse garantie sous 2h ouvrées',
  hotline_availability TEXT NOT NULL DEFAULT 'Assistance continue 7j/7',
  withdrawal_sla TEXT NOT NULL DEFAULT 'Traitement sous 24h à 48h ouvrées',
  withdrawal_fee TEXT NOT NULL DEFAULT '0% frais plateforme (hors réseau)',
  bank_beneficiary TEXT NOT NULL DEFAULT 'Geniis Treasury',
  bank_name TEXT NOT NULL DEFAULT 'Banque Atlantique / SEPA Partner',
  bank_iban TEXT NOT NULL DEFAULT 'FR76 3000 6000 0112 3456 7890 189',
  bank_bic TEXT NOT NULL DEFAULT 'BNPAFRPPXXX',
  social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
  about_hero_url TEXT NOT NULL DEFAULT '/src/assets/images/ai_world_professions_1797196758031.jpg',
  about_gallery JSONB NOT NULL DEFAULT '[]'::jsonb,
  legal_texts JSONB NOT NULL DEFAULT '{}'::jsonb,
  seo_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  serpapi_key_enc TEXT NOT NULL DEFAULT '',
  serpapi_key_iv TEXT NOT NULL DEFAULT '',
  serpapi_key_tag TEXT NOT NULL DEFAULT '',
  serpapi_key_masked TEXT NOT NULL DEFAULT '',
  gsc_token_enc TEXT NOT NULL DEFAULT '',
  gsc_token_iv TEXT NOT NULL DEFAULT '',
  gsc_token_tag TEXT NOT NULL DEFAULT '',
  gsc_token_masked TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.site_global_settings (id) VALUES ('default')
ON CONFLICT (id) DO NOTHING;

UPDATE public.site_global_settings
SET
  site_name = 'Geniis',
  company_legal_name = 'Geniis · Groupe Genuis Box',
  support_email = CASE WHEN support_email = 'support@universalworkforce.app' THEN 'support@geniis.app' ELSE support_email END,
  dpo_email = CASE WHEN dpo_email = 'dpo@universalworkforce.app' THEN 'dpo@geniis.app' ELSE dpo_email END,
  legal_email = CASE WHEN legal_email = 'legal@universalworkforce.app' THEN 'legal@geniis.app' ELSE legal_email END,
  bank_beneficiary = CASE WHEN bank_beneficiary = 'Universal AI Workforce Treasury' THEN 'Geniis Treasury' ELSE bank_beneficiary END
WHERE id = 'default'
  AND site_name IN ('Universal AI Workforce', 'Universal AI Workforce Platform');

CREATE TABLE IF NOT EXISTS public.site_faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'ALL',
  category TEXT NOT NULL DEFAULT 'Général',
  source_keyword TEXT,
  published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seo_local_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code TEXT NOT NULL,
  slug TEXT NOT NULL,
  service_focus TEXT NOT NULL DEFAULT 'Équipes IA',
  title TEXT NOT NULL,
  h1 TEXT NOT NULL,
  meta_description TEXT NOT NULL,
  hero_summary TEXT NOT NULL,
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  primary_keyword TEXT NOT NULL,
  faq_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (country_code, slug)
);

CREATE TABLE IF NOT EXISTS public.seo_keyword_opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  keyword TEXT NOT NULL,
  country_code TEXT NOT NULL,
  service_category TEXT NOT NULL,
  period_window TEXT NOT NULL DEFAULT '30d' CHECK (period_window IN ('7d', '30d', '90d_seasonal', 'forecast_30d')),
  source TEXT NOT NULL DEFAULT 'google_suggest',
  volume_score INTEGER NOT NULL DEFAULT 50,
  difficulty_score INTEGER NOT NULL DEFAULT 30,
  opportunity_score INTEGER NOT NULL DEFAULT 70,
  trend_label TEXT NOT NULL DEFAULT '+12% · Demande soutenue',
  intent TEXT NOT NULL DEFAULT 'commercial',
  recommended_action TEXT NOT NULL DEFAULT 'Créer une page locale ou FAQ SEO',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'local_page', 'meta_injected', 'faq_created', 'ignored')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seo_competitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url TEXT NOT NULL,
  name TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'FR',
  last_title TEXT NOT NULL DEFAULT '',
  last_h1 TEXT NOT NULL DEFAULT '',
  last_meta_desc TEXT NOT NULL DEFAULT '',
  ttfb_ms INTEGER NOT NULL DEFAULT 0,
  has_schema BOOLEAN NOT NULL DEFAULT FALSE,
  extracted_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
  weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
  overlap_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  anticipated_moves JSONB NOT NULL DEFAULT '[]'::jsonb,
  counter_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_audited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seo_ga4_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_days INTEGER NOT NULL DEFAULT 7,
  sessions INTEGER NOT NULL DEFAULT 0,
  users INTEGER NOT NULL DEFAULT 0,
  pageviews INTEGER NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  bounce_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.site_analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL,
  path TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'FR',
  city TEXT NOT NULL DEFAULT 'Paris',
  service_name TEXT NOT NULL DEFAULT 'landing',
  prev_path TEXT,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  scroll_depth INTEGER NOT NULL DEFAULT 0,
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  bot_name TEXT,
  http_status INTEGER NOT NULL DEFAULT 200,
  response_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.seo_audit_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  global_score INTEGER NOT NULL DEFAULT 92,
  tech_score INTEGER NOT NULL DEFAULT 96,
  speed_score INTEGER NOT NULL DEFAULT 90,
  indexability_score INTEGER NOT NULL DEFAULT 94,
  lcp_ms INTEGER,
  inp_ms INTEGER,
  cls_score NUMERIC(4,3) DEFAULT 0,
  ttfb_ms INTEGER,
  heavy_media_count INTEGER NOT NULL DEFAULT 0,
  decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  checks JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.site_contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  source_channel TEXT NOT NULL DEFAULT 'contact_form',
  subject TEXT NOT NULL DEFAULT 'Demande d’information',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved')),
  admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==================== 6. INDEXES DE PERFORMANCE ====================

CREATE INDEX IF NOT EXISTS idx_org_members_user ON public.organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_agents_org ON public.agents(organization_id);
CREATE INDEX IF NOT EXISTS idx_permissions_agent ON public.permission_policies(agent_id);
CREATE INDEX IF NOT EXISTS idx_missions_org_status ON public.missions(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_assets_org_cat ON public.storage_assets(organization_id, category);
CREATE INDEX IF NOT EXISTS idx_audit_org_time ON public.audit_logs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_positions_org ON public.job_positions(organization_id);
CREATE INDEX IF NOT EXISTS idx_assignments_org ON public.agent_assignments(organization_id);
CREATE INDEX IF NOT EXISTS idx_movements_org ON public.workforce_movements(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gradebook_class ON public.gradebook_entries(class_id);
CREATE INDEX IF NOT EXISTS idx_otp_canonical_purpose ON public.email_otp_challenges(canonical_email_hash, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_sec_events_time ON public.auth_security_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seo_kw_status_country ON public.seo_keyword_opportunities(status, country_code, opportunity_score DESC);
CREATE INDEX IF NOT EXISTS idx_site_analytics_created ON public.site_analytics_events(created_at DESC, is_bot);

-- ==================== 7. ROW LEVEL SECURITY (RLS) IDEMPOTENT ====================

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permission_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storage_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avatar_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gradebook_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tutor_teacher_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creative_artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companion_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.software_action_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_workforce_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_twin_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_secrets_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.byom_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dev_patches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workstyle_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_expansion_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_parent_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_oauth_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_email_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_auth_security_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_canonical_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_2fa_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_accounts_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disposable_email_domains_custom ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_global_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_local_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_keyword_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_competitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_ga4_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_audit_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own profile" ON public.user_profiles;
CREATE POLICY "Users manage own profile" ON public.user_profiles FOR ALL USING (auth.uid() = id);

DROP POLICY IF EXISTS "Members read organizations" ON public.organizations;
CREATE POLICY "Members read organizations" ON public.organizations FOR SELECT USING (
  owner_user_id = auth.uid() OR public.is_org_member(organizations.id)
);

DROP POLICY IF EXISTS "Owners write organizations" ON public.organizations;
CREATE POLICY "Owners write organizations" ON public.organizations FOR ALL USING (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "Members access org agents" ON public.agents;
CREATE POLICY "Members access org agents" ON public.agents FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access org permissions" ON public.permission_policies;
CREATE POLICY "Members access org permissions" ON public.permission_policies FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access org missions" ON public.missions;
CREATE POLICY "Members access org missions" ON public.missions FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access org assets" ON public.storage_assets;
CREATE POLICY "Members access org assets" ON public.storage_assets FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access job_positions" ON public.job_positions;
CREATE POLICY "Members access job_positions" ON public.job_positions FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access agent_assignments" ON public.agent_assignments;
CREATE POLICY "Members access agent_assignments" ON public.agent_assignments FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access workforce_movements" ON public.workforce_movements;
CREATE POLICY "Members access workforce_movements" ON public.workforce_movements FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access avatar_profiles" ON public.avatar_profiles;
CREATE POLICY "Members access avatar_profiles" ON public.avatar_profiles FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access student_profiles" ON public.student_profiles;
CREATE POLICY "Members access student_profiles" ON public.student_profiles FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access tutor_sessions" ON public.tutor_sessions;
CREATE POLICY "Members access tutor_sessions" ON public.tutor_sessions FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access teacher_classes" ON public.teacher_classes;
CREATE POLICY "Members access teacher_classes" ON public.teacher_classes FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access teacher_assessments" ON public.teacher_assessments;
CREATE POLICY "Members access teacher_assessments" ON public.teacher_assessments FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access gradebook_entries" ON public.gradebook_entries;
CREATE POLICY "Members access gradebook_entries" ON public.gradebook_entries FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Members access tutor_teacher_links" ON public.tutor_teacher_links;
CREATE POLICY "Members access tutor_teacher_links" ON public.tutor_teacher_links FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "creative_artifacts_org_member" ON public.creative_artifacts;
CREATE POLICY "creative_artifacts_org_member" ON public.creative_artifacts FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "cms_connections_org_member" ON public.cms_connections;
CREATE POLICY "cms_connections_org_member" ON public.cms_connections FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "companion_devices_org_member" ON public.companion_devices;
CREATE POLICY "companion_devices_org_member" ON public.companion_devices FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "software_action_logs_org_member" ON public.software_action_logs;
CREATE POLICY "software_action_logs_org_member" ON public.software_action_logs FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "mission_handoffs_org_member" ON public.mission_handoffs;
CREATE POLICY "mission_handoffs_org_member" ON public.mission_handoffs FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "shared_resources_read_approved_or_owner" ON public.shared_workforce_resources;
CREATE POLICY "shared_resources_read_approved_or_owner" ON public.shared_workforce_resources FOR SELECT USING (
  moderation_status = 'approved' OR public.is_org_member(source_organization_id)
);

DROP POLICY IF EXISTS "shared_resources_owner_write" ON public.shared_workforce_resources;
CREATE POLICY "shared_resources_owner_write" ON public.shared_workforce_resources FOR INSERT WITH CHECK (public.is_org_member(source_organization_id));

DROP POLICY IF EXISTS "shared_resources_owner_update" ON public.shared_workforce_resources;
CREATE POLICY "shared_resources_owner_update" ON public.shared_workforce_resources FOR UPDATE USING (public.is_org_member(source_organization_id));

DROP POLICY IF EXISTS "payment_orders_org_member" ON public.payment_orders;
CREATE POLICY "payment_orders_org_member" ON public.payment_orders FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "digital_twin_org_member" ON public.digital_twin_scenarios;
CREATE POLICY "digital_twin_org_member" ON public.digital_twin_scenarios FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "vault_org_member" ON public.organization_secrets_vault;
CREATE POLICY "vault_org_member" ON public.organization_secrets_vault FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "byom_org_member" ON public.byom_provider_configs;
CREATE POLICY "byom_org_member" ON public.byom_provider_configs FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "seo_audits_org_member" ON public.seo_audits;
CREATE POLICY "seo_audits_org_member" ON public.seo_audits FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "dev_patches_org_member" ON public.dev_patches;
CREATE POLICY "dev_patches_org_member" ON public.dev_patches FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "workstyle_org_member" ON public.workstyle_workflows;
CREATE POLICY "workstyle_org_member" ON public.workstyle_workflows FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "expansion_org_member" ON public.agent_expansion_proposals;
CREATE POLICY "expansion_org_member" ON public.agent_expansion_proposals FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "tickets_org_member" ON public.support_tickets;
CREATE POLICY "tickets_org_member" ON public.support_tickets FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "parent_notes_org_member" ON public.student_parent_notes;
CREATE POLICY "parent_notes_org_member" ON public.student_parent_notes FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "Users manage own 2fa config" ON public.user_2fa_configs;
CREATE POLICY "Users manage own 2fa config" ON public.user_2fa_configs FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Public read published FAQs" ON public.site_faqs;
CREATE POLICY "Public read published FAQs" ON public.site_faqs FOR SELECT USING (published = TRUE);

DROP POLICY IF EXISTS "Public read published local SEO pages" ON public.seo_local_pages;
CREATE POLICY "Public read published local SEO pages" ON public.seo_local_pages FOR SELECT USING (published = TRUE);

-- ==================== 8. PHASE 15 : PERSISTANCE TOTALE SUPER-ADMIN, ÉQUIPES & BUREAU IA ====================

CREATE TABLE IF NOT EXISTS public.organization_team_members (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'manager', 'member', 'viewer')),
  department TEXT NOT NULL DEFAULT 'Général',
  avatar_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended')),
  invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ,
  UNIQUE (organization_id, email)
);

CREATE TABLE IF NOT EXISTS public.platform_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  badge TEXT NOT NULL DEFAULT '',
  monthly_price_eur NUMERIC(12, 2) NOT NULL DEFAULT 0,
  monthly_price_xof NUMERIC(12, 2) NOT NULL DEFAULT 0,
  monthly_price_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  annual_discount_percent INTEGER NOT NULL DEFAULT 0,
  max_agents INTEGER NOT NULL DEFAULT 15,
  monthly_included_credits NUMERIC(12, 2) NOT NULL DEFAULT 50,
  max_organizations INTEGER NOT NULL DEFAULT 1,
  byom_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  digital_twin_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_credit_packs (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  credits INTEGER NOT NULL DEFAULT 50,
  bonus_credits INTEGER NOT NULL DEFAULT 0,
  amount_xof NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_eur NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  badge TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_tax_rules (
  id TEXT PRIMARY KEY,
  country_code TEXT NOT NULL,
  country_name TEXT NOT NULL,
  tax_name TEXT NOT NULL,
  rate_percent NUMERIC(6, 2) NOT NULL DEFAULT 0,
  applies_to_individuals BOOLEAN NOT NULL DEFAULT TRUE,
  applies_to_businesses BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_billing_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  billing_issuer JSONB NOT NULL DEFAULT '{}'::jsonb,
  gateway_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_invoices (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  organization_id TEXT NOT NULL,
  organization_name TEXT NOT NULL,
  customer_email TEXT,
  payment_order_id TEXT,
  invoice_type TEXT NOT NULL DEFAULT 'invoice' CHECK (invoice_type IN ('invoice', 'credit_note')),
  description TEXT NOT NULL,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax_name TEXT NOT NULL DEFAULT 'Exonéré (0%)',
  tax_rate_percent NUMERIC(6, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'EUR',
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('draft', 'issued', 'paid', 'cancelled', 'refunded')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS public.platform_extensions (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'website_app',
  label TEXT NOT NULL,
  short_desc TEXT NOT NULL DEFAULT '',
  default_url_placeholder TEXT NOT NULL DEFAULT '',
  username_label TEXT NOT NULL DEFAULT 'Identifiant',
  secret_label TEXT NOT NULL DEFAULT 'Clé API',
  setup_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  available_scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_built_in BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_software_catalog (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  platforms JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_layer TEXT NOT NULL DEFAULT 'native_api',
  fallback_layer TEXT NOT NULL DEFAULT 'extension',
  native_protocol TEXT NOT NULL DEFAULT '',
  default_risk_class TEXT NOT NULL DEFAULT 'B',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_built_in BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_help_articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Général',
  body TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.support_ticket_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL DEFAULT 'user' CHECK (author_role IN ('admin', 'user')),
  content TEXT NOT NULL,
  is_internal_note BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_secrets_vault (
  scope_id TEXT NOT NULL,
  secret_kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  encrypted_payload TEXT NOT NULL,
  iv_hex TEXT NOT NULL,
  auth_tag_hex TEXT NOT NULL,
  key_masked TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (scope_id, secret_kind, target_id)
);

CREATE TABLE IF NOT EXISTS public.platform_ai_models (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_label TEXT NOT NULL,
  model_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  priority_tier TEXT NOT NULL DEFAULT 'best_value_power',
  priority_rank INTEGER NOT NULL DEFAULT 1,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_default_platform BOOLEAN NOT NULL DEFAULT FALSE,
  is_dual_brain_prep_candidate BOOLEAN NOT NULL DEFAULT FALSE,
  spec JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_ai_provider_configs (
  provider TEXT PRIMARY KEY,
  key_masked TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'unconfigured',
  last_tested_at TIMESTAMPTZ,
  last_error TEXT,
  auto_reserve_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.platform_ai_finance_ledger (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  mission_id TEXT,
  agent_name TEXT,
  provider TEXT NOT NULL,
  model_id TEXT NOT NULL,
  model_display_name TEXT NOT NULL,
  tokens_input INTEGER NOT NULL DEFAULT 0,
  tokens_output INTEGER NOT NULL DEFAULT 0,
  credits_charged NUMERIC(12, 4) NOT NULL DEFAULT 0,
  gross_client_amount_eur NUMERIC(12, 5) NOT NULL DEFAULT 0,
  supplier_reserve_eur NUMERIC(12, 5) NOT NULL DEFAULT 0,
  net_profit_eur NUMERIC(12, 5) NOT NULL DEFAULT 0,
  settlement_status TEXT NOT NULL DEFAULT 'reserved_pending_topup',
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_desk_threads (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  thread_type TEXT NOT NULL CHECK (thread_type IN ('direct', 'meeting')),
  title TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '',
  participant_agent_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  interaction_mode TEXT NOT NULL DEFAULT 'enterprise_employee',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_desk_messages (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  thread_id TEXT NOT NULL REFERENCES public.agent_desk_threads(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('user', 'agent', 'system')),
  sender_agent_id TEXT,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL DEFAULT '',
  sender_avatar_url TEXT,
  content TEXT NOT NULL DEFAULT '',
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  task_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  model_used TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_desk_tasks (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  thread_id TEXT NOT NULL REFERENCES public.agent_desk_threads(id) ON DELETE CASCADE,
  message_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  agent_role TEXT NOT NULL DEFAULT '',
  task_order INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('planned', 'in_progress', 'awaiting_approval', 'completed', 'rejected')),
  justification TEXT NOT NULL DEFAULT '',
  deliverable TEXT NOT NULL DEFAULT '',
  requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  approval_question TEXT,
  horizon TEXT,
  verified_by_boss BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  boss_feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_desk_goals (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id TEXT NOT NULL,
  horizon TEXT NOT NULL CHECK (horizon IN ('day', 'week', 'month', 'year')),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  target_metric TEXT,
  progress_percent INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'achieved', 'paused')),
  due_label TEXT NOT NULL DEFAULT '',
  last_agent_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.agent_intelligence_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  agent_id TEXT,
  model_id TEXT NOT NULL,
  prompt_hash TEXT NOT NULL,
  normalized_prompt TEXT NOT NULL,
  response_text TEXT NOT NULL,
  tokens_input INTEGER NOT NULL DEFAULT 0,
  tokens_output INTEGER NOT NULL DEFAULT 0,
  credits_saved NUMERIC(10, 4) NOT NULL DEFAULT 0,
  hit_count INTEGER NOT NULL DEFAULT 1,
  similarity_keywords TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  scope TEXT NOT NULL DEFAULT 'agent' CHECK (scope IN ('agent', 'organization', 'global')),
  last_hit_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, agent_id, model_id, prompt_hash)
);

CREATE TABLE IF NOT EXISTS public.enterprise_clauses_and_norms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'directive_patron',
    'charte_ethique',
    'tarification_cgv',
    'process_metier',
    'style_communication',
    'livrable_reference'
  )),
  content TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 1 CHECK (priority BETWEEN 1 AND 3),
  applies_to_all_agents BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_agent_ids TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  is_strict_enforcement BOOLEAN NOT NULL DEFAULT TRUE,
  reference_deliverable_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.shared_knowledge_packs (
  id TEXT PRIMARY KEY,
  role_family TEXT NOT NULL,
  country_code TEXT NOT NULL,
  level_or_sector TEXT NOT NULL,
  subject TEXT,
  language TEXT NOT NULL DEFAULT 'fr',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  chapters JSONB NOT NULL DEFAULT '[]'::JSONB,
  key_references JSONB NOT NULL DEFAULT '[]'::JSONB,
  source_type TEXT NOT NULL DEFAULT 'official_seed' CHECK (source_type IN (
    'official_seed',
    'ai_first_comer',
    'community_approved',
    'community_pending'
  )),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending_review', 'rejected')),
  usage_count INTEGER NOT NULL DEFAULT 0,
  contributed_by_org_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_team_members_org ON public.organization_team_members(organization_id);
CREATE INDEX IF NOT EXISTS idx_ticket_replies_ticket ON public.support_ticket_replies(ticket_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_desk_threads_org ON public.agent_desk_threads(organization_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_desk_messages_thread ON public.agent_desk_messages(thread_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_desk_tasks_thread ON public.agent_desk_tasks(thread_id, task_order ASC);
CREATE INDEX IF NOT EXISTS idx_desk_goals_org_agent ON public.agent_desk_goals(organization_id, agent_id);
CREATE INDEX IF NOT EXISTS idx_ai_ledger_created ON public.platform_ai_finance_ledger(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_cache_lookup ON public.agent_intelligence_cache(organization_id, agent_id, model_id, prompt_hash);
CREATE INDEX IF NOT EXISTS idx_enterprise_clauses_org ON public.enterprise_clauses_and_norms(organization_id, priority ASC);
CREATE INDEX IF NOT EXISTS idx_shared_packs_lookup ON public.shared_knowledge_packs(role_family, country_code, status);

ALTER TABLE public.organization_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_credit_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_tax_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_billing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_extensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_software_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_help_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_secrets_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_ai_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_ai_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_ai_finance_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_desk_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_desk_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_desk_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_desk_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_intelligence_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enterprise_clauses_and_norms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_knowledge_packs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "team_members_org_member" ON public.organization_team_members;
CREATE POLICY "team_members_org_member" ON public.organization_team_members FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "desk_threads_org_member" ON public.agent_desk_threads;
CREATE POLICY "desk_threads_org_member" ON public.agent_desk_threads FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "desk_messages_org_member" ON public.agent_desk_messages;
CREATE POLICY "desk_messages_org_member" ON public.agent_desk_messages FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "desk_tasks_org_member" ON public.agent_desk_tasks;
CREATE POLICY "desk_tasks_org_member" ON public.agent_desk_tasks FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "desk_goals_org_member" ON public.agent_desk_goals;
CREATE POLICY "desk_goals_org_member" ON public.agent_desk_goals FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "cache_org_member" ON public.agent_intelligence_cache;
CREATE POLICY "cache_org_member" ON public.agent_intelligence_cache FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "clauses_org_member" ON public.enterprise_clauses_and_norms;
CREATE POLICY "clauses_org_member" ON public.enterprise_clauses_and_norms FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "shared_packs_public_read" ON public.shared_knowledge_packs;
CREATE POLICY "shared_packs_public_read" ON public.shared_knowledge_packs FOR SELECT USING (status = 'active');

DROP POLICY IF EXISTS "Public read active platform plans" ON public.platform_plans;
CREATE POLICY "Public read active platform plans" ON public.platform_plans FOR SELECT USING (is_active = TRUE);

DROP POLICY IF EXISTS "Public read active help articles" ON public.platform_help_articles;
CREATE POLICY "Public read active help articles" ON public.platform_help_articles FOR SELECT USING (is_published = TRUE);

-- ==================== 8B. HUB 3,000+ INTÉGRATIONS, SANDBOX CLOUD, ESSAIMS, GRAPHE MÉMOIRE & TALENT STORE ====================

CREATE TABLE IF NOT EXISTS public.org_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  catalog_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  auth_protocol TEXT NOT NULL DEFAULT 'api_key',
  base_url TEXT,
  webhook_inbound_url TEXT NOT NULL,
  webhook_outbound_url TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  vault_secret_ref TEXT,
  has_secret BOOLEAN NOT NULL DEFAULT FALSE,
  last_tested_at TIMESTAMPTZ,
  last_test_status TEXT,
  last_test_message TEXT,
  triggers_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_org_integrations_org ON public.org_integrations (organization_id, slug);

CREATE TABLE IF NOT EXISTS public.integration_execution_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  integration_id TEXT NOT NULL,
  integration_name TEXT NOT NULL,
  direction TEXT NOT NULL,
  http_status INTEGER,
  success BOOLEAN NOT NULL DEFAULT TRUE,
  summary TEXT NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_int_logs_org ON public.integration_execution_logs (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.proactive_job_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  agent_id TEXT,
  job_type TEXT NOT NULL,
  title TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  execution_mode TEXT NOT NULL DEFAULT 'eco_only',
  cron_minutes INTEGER,
  next_run_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_run_at TIMESTAMPTZ,
  locked_by_instance TEXT,
  locked_until TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending',
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_result_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_proactive_jobs_due ON public.proactive_job_queue (status, next_run_at);

CREATE TABLE IF NOT EXISTS public.cloud_sandbox_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  agent_id TEXT,
  language TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  exit_code INTEGER NOT NULL DEFAULT 0,
  stdout TEXT NOT NULL DEFAULT '',
  stderr TEXT NOT NULL DEFAULT '',
  result_json JSONB,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  runtime_engine TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sandbox_runs_org ON public.cloud_sandbox_runs (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.agent_swarm_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  template_id TEXT NOT NULL,
  title TEXT NOT NULL,
  objective TEXT NOT NULL,
  status TEXT NOT NULL,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  final_deliverable_markdown TEXT NOT NULL DEFAULT '',
  dispatched_channels JSONB NOT NULL DEFAULT '[]'::jsonb,
  billing_mode TEXT NOT NULL DEFAULT 'eco_zero_cost',
  credits_charged NUMERIC NOT NULL DEFAULT 0,
  total_duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_swarm_runs_org ON public.agent_swarm_runs (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.memory_graph_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  node_type TEXT NOT NULL,
  label TEXT NOT NULL,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  confidence NUMERIC NOT NULL DEFAULT 0.9,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mem_nodes_org ON public.memory_graph_nodes (organization_id, node_type);

CREATE TABLE IF NOT EXISTS public.memory_graph_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  source_node_id UUID NOT NULL REFERENCES public.memory_graph_nodes(id) ON DELETE CASCADE,
  target_node_id UUID NOT NULL REFERENCES public.memory_graph_nodes(id) ON DELETE CASCADE,
  relation TEXT NOT NULL,
  weight NUMERIC NOT NULL DEFAULT 1.0,
  evidence TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mem_edges_org ON public.memory_graph_edges (organization_id);

CREATE TABLE IF NOT EXISTS public.rag_vector_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_ref_id TEXT NOT NULL,
  title TEXT NOT NULL,
  chunk_text TEXT NOT NULL,
  embedding_vector JSONB NOT NULL DEFAULT '[]'::jsonb,
  vector_backend TEXT NOT NULL DEFAULT 'gemini-embedding-2',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rag_vectors_org ON public.rag_vector_embeddings (organization_id, source_type);

CREATE TABLE IF NOT EXISTS public.talent_store_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_org_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_location TEXT NOT NULL,
  title TEXT NOT NULL,
  role_title TEXT NOT NULL,
  department TEXT NOT NULL,
  sector TEXT NOT NULL,
  description TEXT NOT NULL,
  expert_system_prompt TEXT NOT NULL,
  recommended_integrations JSONB NOT NULL DEFAULT '[]'::jsonb,
  languages JSONB NOT NULL DEFAULT '["fr","en"]'::jsonb,
  monthly_price_eur NUMERIC NOT NULL DEFAULT 0,
  creator_royalty_percent INTEGER NOT NULL DEFAULT 75,
  install_count INTEGER NOT NULL DEFAULT 0,
  rating NUMERIC NOT NULL DEFAULT 4.9,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.talent_store_installs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id TEXT NOT NULL,
  buyer_org_id TEXT NOT NULL,
  installed_agent_id TEXT NOT NULL,
  monthly_price_eur NUMERIC NOT NULL DEFAULT 0,
  creator_royalty_eur NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_talent_installs_org ON public.talent_store_installs (buyer_org_id);

CREATE TABLE IF NOT EXISTS public.voice_call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  agent_id TEXT,
  agent_name TEXT,
  channel TEXT NOT NULL,
  target_number TEXT,
  voice_name TEXT NOT NULL DEFAULT 'Zephyr',
  status TEXT NOT NULL DEFAULT 'completed',
  transcript_excerpt TEXT,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  billing_mode TEXT NOT NULL DEFAULT 'eco_zero_cost',
  credits_charged NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_voice_calls_org ON public.voice_call_logs (organization_id, created_at DESC);

ALTER TABLE public.proactive_job_queue ADD COLUMN IF NOT EXISTS execution_mode TEXT NOT NULL DEFAULT 'eco_only';
ALTER TABLE public.agent_swarm_runs ADD COLUMN IF NOT EXISTS billing_mode TEXT NOT NULL DEFAULT 'eco_zero_cost';
ALTER TABLE public.agent_swarm_runs ADD COLUMN IF NOT EXISTS credits_charged NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.voice_call_logs ADD COLUMN IF NOT EXISTS billing_mode TEXT NOT NULL DEFAULT 'eco_zero_cost';
ALTER TABLE public.voice_call_logs ADD COLUMN IF NOT EXISTS credits_charged NUMERIC NOT NULL DEFAULT 0;

ALTER TABLE public.org_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_execution_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proactive_job_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloud_sandbox_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_swarm_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_graph_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_graph_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rag_vector_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_store_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.talent_store_installs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_call_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "talent_store_public_read" ON public.talent_store_listings;
CREATE POLICY "talent_store_public_read" ON public.talent_store_listings FOR SELECT USING (TRUE);

-- ==================== 8 TER. REVENUE HUNTER & WHATSADS NATIVE BRIDGE ====================

CREATE TABLE IF NOT EXISTS public.revenue_hunter_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL UNIQUE,
  activated BOOLEAN NOT NULL DEFAULT FALSE,
  active_agent_id TEXT,
  active_agent_name TEXT,
  company_offer_summary TEXT NOT NULL DEFAULT '',
  ideal_customer_profile TEXT NOT NULL DEFAULT '',
  value_proposition TEXT NOT NULL DEFAULT '',
  target_countries JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_cities JSONB NOT NULL DEFAULT '[]'::jsonb,
  target_sectors JSONB NOT NULL DEFAULT '[]'::jsonb,
  competitor_names JSONB NOT NULL DEFAULT '[]'::jsonb,
  competitor_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  business_pain_points JSONB NOT NULL DEFAULT '[]'::jsonb,
  objections JSONB NOT NULL DEFAULT '[]'::jsonb,
  organic_playbook JSONB NOT NULL DEFAULT '[]'::jsonb,
  competitor_duels JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_scan_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.revenue_hunter_profiles ADD COLUMN IF NOT EXISTS business_pain_points JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.revenue_hunter_profiles ADD COLUMN IF NOT EXISTS objections JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.revenue_hunter_profiles ADD COLUMN IF NOT EXISTS organic_playbook JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.revenue_hunter_profiles ADD COLUMN IF NOT EXISTS competitor_duels JSONB NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS idx_rev_hunter_org ON public.revenue_hunter_profiles (organization_id);

CREATE TABLE IF NOT EXISTS public.revenue_lead_opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  lead_name TEXT NOT NULL,
  company_or_handle TEXT NOT NULL,
  channel TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'FR',
  city TEXT,
  intent_score INTEGER NOT NULL DEFAULT 80,
  need_summary TEXT NOT NULL,
  competitor_weakness TEXT,
  recommended_pitch TEXT NOT NULL,
  recommended_whatsads_channel TEXT NOT NULL DEFAULT 'whatsapp_status',
  status TEXT NOT NULL DEFAULT 'new',
  estimated_value_minor BIGINT NOT NULL DEFAULT 0,
  won_revenue_minor BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.revenue_lead_opportunities ADD COLUMN IF NOT EXISTS estimated_value_minor BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.revenue_lead_opportunities ADD COLUMN IF NOT EXISTS won_revenue_minor BIGINT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_rev_leads_org ON public.revenue_lead_opportunities (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.agent_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  agent_id TEXT,
  agent_name TEXT NOT NULL,
  requested_tool TEXT NOT NULL,
  scope_description TEXT NOT NULL,
  reason TEXT NOT NULL,
  risk_class TEXT NOT NULL DEFAULT 'C',
  status TEXT NOT NULL DEFAULT 'pending',
  granted_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_agent_access_req_org ON public.agent_access_requests (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.whatsads_bridge_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL UNIQUE,
  auth_mode TEXT NOT NULL DEFAULT 'none',
  base_url TEXT NOT NULL DEFAULT 'https://whatsads.onrender.com',
  advertiser_id TEXT,
  account_label TEXT,
  wallet_balance_minor BIGINT NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'XOF',
  scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  token_expires_at TIMESTAMPTZ,
  autopilot_proposals JSONB NOT NULL DEFAULT '[]'::jsonb,
  connected_at TIMESTAMPTZ,
  last_synced_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.whatsads_bridge_connections ADD COLUMN IF NOT EXISTS advertiser_id TEXT;
ALTER TABLE public.whatsads_bridge_connections ADD COLUMN IF NOT EXISTS token_expires_at TIMESTAMPTZ;
ALTER TABLE public.whatsads_bridge_connections ADD COLUMN IF NOT EXISTS autopilot_proposals JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS public.whatsads_bridge_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  draft_id TEXT,
  intent_id TEXT,
  whatsads_campaign_id TEXT,
  title TEXT NOT NULL,
  objective TEXT NOT NULL DEFAULT 'LEAD_GENERATION',
  channel_type TEXT NOT NULL DEFAULT 'whatsapp_status',
  billing_model TEXT NOT NULL DEFAULT 'CPV',
  target_countries JSONB NOT NULL DEFAULT '["BJ"]'::jsonb,
  target_city TEXT,
  age_bracket TEXT,
  gender TEXT,
  interest TEXT,
  headline TEXT NOT NULL,
  body_text TEXT NOT NULL,
  media_url TEXT,
  studio_source TEXT NOT NULL DEFAULT 'whatsads_ai_studio',
  ai_studio_asset_id TEXT,
  estimated_cost_minor BIGINT NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'XOF',
  worth_prediction JSONB,
  status TEXT NOT NULL DEFAULT 'draft_prepared',
  checkout_url TEXT,
  whatsads_stats_url TEXT,
  impressions BIGINT NOT NULL DEFAULT 0,
  worth_verified_views BIGINT NOT NULL DEFAULT 0,
  clicks BIGINT NOT NULL DEFAULT 0,
  leads_captured BIGINT NOT NULL DEFAULT 0,
  spent_minor BIGINT NOT NULL DEFAULT 0,
  last_webhook_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.whatsads_bridge_campaigns ADD COLUMN IF NOT EXISTS intent_id TEXT;
ALTER TABLE public.whatsads_bridge_campaigns ADD COLUMN IF NOT EXISTS worth_prediction JSONB;
CREATE INDEX IF NOT EXISTS idx_wa_bridge_camp_org ON public.whatsads_bridge_campaigns (organization_id, created_at DESC);

ALTER TABLE public.revenue_hunter_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revenue_lead_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_access_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsads_bridge_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsads_bridge_campaigns ENABLE ROW LEVEL SECURITY;

-- ==================== 8B. JARVIS DÉTERMINISTE (ISOLATION & CONTINUITÉ) ====================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS public.jarvis_public_knowledge (
  id TEXT PRIMARY KEY,
  node_id TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  keywords TEXT[] NOT NULL DEFAULT '{}',
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(excerpt, ''))
  ) STORED,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jarvis_public_fts
  ON public.jarvis_public_knowledge USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_jarvis_public_trgm
  ON public.jarvis_public_knowledge USING GIN (title gin_trgm_ops);

ALTER TABLE public.jarvis_public_knowledge ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read jarvis_public_knowledge" ON public.jarvis_public_knowledge;
CREATE POLICY "Public read jarvis_public_knowledge"
  ON public.jarvis_public_knowledge
  FOR SELECT
  USING (true);

CREATE TABLE IF NOT EXISTS public.jarvis_user_continuity (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL,
  last_section TEXT,
  last_step_label TEXT,
  draft_agent_role TEXT,
  fluency_score INTEGER NOT NULL DEFAULT 80,
  preferred_voice_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  custom_macros JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, organization_id)
);

ALTER TABLE public.jarvis_user_continuity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own jarvis continuity" ON public.jarvis_user_continuity;
CREATE POLICY "Users select own jarvis continuity"
  ON public.jarvis_user_continuity FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own jarvis continuity" ON public.jarvis_user_continuity;
CREATE POLICY "Users insert own jarvis continuity"
  ON public.jarvis_user_continuity FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own jarvis continuity" ON public.jarvis_user_continuity;
CREATE POLICY "Users update own jarvis continuity"
  ON public.jarvis_user_continuity FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own jarvis continuity" ON public.jarvis_user_continuity;
CREATE POLICY "Users delete own jarvis continuity"
  ON public.jarvis_user_continuity FOR DELETE USING (auth.uid() = user_id);

-- ==================== 9. TRIGGER UTILISATEUR & DONNÉES INITIALES ====================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name)
  VALUES (NEW.id, COALESCE(NEW.email, ''), COALESCE(NEW.raw_user_meta_data->>'full_name', ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

INSERT INTO public.demo_accounts_registry (demo_key, display_name, role_label, demo_email, status)
VALUES
  ('admin', 'Démo Administrateur', 'Administrateur Plateforme', 'demo.admin@workforce.demo', 'active'),
  ('enterprise', 'Démo Entreprise', 'Directeur Organisation', 'demo.entreprise@workforce.demo', 'active'),
  ('individual', 'Démo Particulier', 'Compte Personnel', 'demo.particulier@workforce.demo', 'active')
ON CONFLICT (demo_key) DO NOTHING;

-- ============================================================================
-- Migration 014 : Pont bidirectionnel Geniis <-> Genuis SEO & Centre de Notifications
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.genuis_seo_site_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  cms_connection_id TEXT NOT NULL UNIQUE,
  genuis_seo_site_id TEXT,
  site_url TEXT NOT NULL,
  provider TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  tracking_key TEXT,
  tracking_status TEXT NOT NULL DEFAULT 'pending_verification',
  tracking_snippet_installed BOOLEAN NOT NULL DEFAULT FALSE,
  global_score INTEGER,
  tech_score INTEGER,
  speed_score INTEGER,
  indexability_score INTEGER,
  geo_ai_score INTEGER,
  last_lcp_ms INTEGER,
  last_inp_ms INTEGER,
  last_cls_score NUMERIC(6, 3),
  last_ttfb_ms INTEGER,
  visits_7d INTEGER,
  visits_delta_pct NUMERIC(7, 2),
  open_critical_issues INTEGER NOT NULL DEFAULT 0,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  last_synced_at TIMESTAMPTZ,
  last_audit_at TIMESTAMPTZ,
  last_error TEXT,
  deep_links_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_genuis_seo_links_org
  ON public.genuis_seo_site_links (organization_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_genuis_seo_links_ext
  ON public.genuis_seo_site_links (genuis_seo_site_id)
  WHERE genuis_seo_site_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.genuis_seo_outbox (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  cms_connection_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 8,
  next_retry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_error TEXT,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_genuis_seo_outbox_due
  ON public.genuis_seo_outbox (status, next_retry_at ASC)
  WHERE status IN ('pending', 'failed_retry');

CREATE INDEX IF NOT EXISTS idx_genuis_seo_outbox_org
  ON public.genuis_seo_outbox (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id TEXT NOT NULL,
  user_id TEXT,
  category TEXT NOT NULL DEFAULT 'seo',
  severity TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  cta_label TEXT,
  cta_action_json JSONB,
  dedup_key TEXT,
  read_at TIMESTAMPTZ,
  dismissed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_notif_org_created
  ON public.user_notifications (organization_id, created_at DESC)
  WHERE dismissed_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_notif_org_dedup
  ON public.user_notifications (organization_id, dedup_key)
  WHERE dedup_key IS NOT NULL;

ALTER TABLE public.genuis_seo_site_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genuis_seo_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

-- Droits d'accès PostgREST / Supabase (protégés par RLS)
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON public.site_global_settings, public.site_faqs, public.seo_local_pages, public.platform_plans, public.platform_help_articles TO anon;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role, authenticated;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO postgres, service_role, authenticated;

-- Rafraîchissement immédiat du cache PostgREST (évite l'erreur PGRST205 schema cache)
NOTIFY pgrst, 'reload schema';

