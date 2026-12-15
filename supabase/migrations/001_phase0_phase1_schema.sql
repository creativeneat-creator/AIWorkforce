-- Geniis (Groupe Genuis Box) — Phase 0 & Phase 1 PostgreSQL / Supabase Migration
-- Multi-tenant, RLS-enabled, Cloudflare R2 asset-aware, auditable UAIE schema

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. User Profiles (synced with Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'fr' CHECK (preferred_language IN ('fr', 'en', 'es', 'pt', 'de')),
  ui_mode TEXT NOT NULL DEFAULT 'simple' CHECK (ui_mode IN ('simple', 'expert')),
  theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
  timezone TEXT NOT NULL DEFAULT 'Europe/Paris',
  currency TEXT NOT NULL DEFAULT 'EUR',
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Organizations (Multi-tenant Root)
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sector TEXT NOT NULL DEFAULT 'general',
  country TEXT NOT NULL DEFAULT 'FR',
  default_language TEXT NOT NULL DEFAULT 'fr' CHECK (default_language IN ('fr', 'en', 'es', 'pt', 'de')),
  timezone TEXT NOT NULL DEFAULT 'Europe/Paris',
  currency TEXT NOT NULL DEFAULT 'EUR',
  plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'starter', 'pro', 'business', 'business_plus', 'enterprise')),
  digital_twin_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

-- 3. Universal Profession Engine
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

-- 4. Skill Engine & Versioning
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

-- 5. UAIE Agents & Versions (Agent OS)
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

-- 6. Universal Work Schedule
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

-- 7. Universal Permission Center (NL Compiler + A->E Matrix)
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

-- 8. Mission Autopilot & Steps (with External Action Deduplication)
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

-- 9. Cloudflare R2 Storage Assets (Media, PDFs, Avatars, Deliverables)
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

-- 10. Traceable Financial & Credit Ledger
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

-- 11. Immutable Audit Logs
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

-- Indexes
CREATE INDEX IF NOT EXISTS idx_org_members_user ON public.organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_agents_org ON public.agents(organization_id);
CREATE INDEX IF NOT EXISTS idx_permissions_agent ON public.permission_policies(agent_id);
CREATE INDEX IF NOT EXISTS idx_missions_org_status ON public.missions(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_assets_org_cat ON public.storage_assets(organization_id, category);
CREATE INDEX IF NOT EXISTS idx_audit_org_time ON public.audit_logs(organization_id, created_at DESC);

-- Enable Row Level Security (Multi-Tenant Isolation)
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

-- Basic RLS Policies (authenticated members of organization)
DROP POLICY IF EXISTS "Users manage own profile" ON public.user_profiles;
CREATE POLICY "Users manage own profile" ON public.user_profiles
  FOR ALL USING (auth.uid() = id);

DROP POLICY IF EXISTS "Members read organizations" ON public.organizations;
CREATE POLICY "Members read organizations" ON public.organizations
  FOR SELECT USING (
    owner_user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = organizations.id AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Owners write organizations" ON public.organizations;
CREATE POLICY "Owners write organizations" ON public.organizations
  FOR ALL USING (owner_user_id = auth.uid());

DROP POLICY IF EXISTS "Members access org agents" ON public.agents;
CREATE POLICY "Members access org agents" ON public.agents
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = agents.organization_id AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Members access org permissions" ON public.permission_policies;
CREATE POLICY "Members access org permissions" ON public.permission_policies
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = permission_policies.organization_id AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Members access org missions" ON public.missions;
CREATE POLICY "Members access org missions" ON public.missions
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = missions.organization_id AND m.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Members access org assets" ON public.storage_assets;
CREATE POLICY "Members access org assets" ON public.storage_assets
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = storage_assets.organization_id AND m.user_id = auth.uid()
    )
  );

-- Auto-create user_profiles row on Supabase Auth signup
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
