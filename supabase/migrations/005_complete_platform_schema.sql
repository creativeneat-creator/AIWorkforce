-- Geniis (Groupe Genuis Box) — Complete Platform Overhaul & Extended Modules (Migration 005)
-- Fixes is_org_member idempotently and adds: Encrypted Secrets Vault, BYOM Providers,
-- SEO Audits (30+ checks), Dev Patch Proposals, Workstyle Learning (11 steps),
-- Agent Self-Expansion Queue, Support Tickets, Parent Notes, Class Archiving/Sharing, and Admin Flag.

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

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.avatar_profiles
  ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE public.teacher_classes
  ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS shared_teacher_emails TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- 1. Encrypted Server-Side Vault (CMS tokens + External BYOM API keys)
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

-- 2. BYOM External Model Provider Configs (never Gemini keys; external providers only)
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

-- 3. Technical SEO Audits (30+ deterministic checks + UAIE remediation)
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

-- 4. Developer Workspace Patches (Snapshots, Diffs & Verification)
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

-- 5. Workstyle Learning & Browser Companion Workflows (11-step extraction)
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

-- 6. Self-Expansion Engine Proposals (Requires explicit human validation)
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

-- 7. Support Tickets & Back-Office Triage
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

-- 8. Parent Supervision Notes (Phase 3 Tutor -> Parent Communication)
CREATE TABLE IF NOT EXISTS public.student_parent_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL DEFAULT 'Parent / Tuteur',
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.organization_secrets_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.byom_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dev_patches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workstyle_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_expansion_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_parent_notes ENABLE ROW LEVEL SECURITY;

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
