-- Geniis (Groupe Genuis Box) — Phase 2 & Phase 3 PostgreSQL / Supabase Migration
-- Covers: AI Company Builder, Universal Recruitment Engine, Org Chart & Escalation, Avatar Studio,
-- AI Home Tutor, AI Teacher Assistant, Deterministic Gradebook, and Consent-Gated Tutor<->Teacher Link

-- 1. Job Positions (Universal Recruitment Engine)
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

-- 2. Agent Assignments (Multi-agent per role / multi-team support)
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

-- 3. Workforce Movements (Transfer, Substitute, Suspend, Reactivate, Archive without losing deliverables)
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

-- 4. Global Inclusive Avatar Profiles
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Phase 3 — Student Profiles & AI Home Tutor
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

-- 6. Phase 3 — AI Teacher Assistant, OCR Grading & Deterministic Gradebook
CREATE TABLE IF NOT EXISTS public.teacher_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'FR',
  grade_level TEXT NOT NULL,
  subject TEXT NOT NULL,
  grading_scale NUMERIC(6, 2) NOT NULL DEFAULT 20.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

-- 7. Consent-Gated Tutor <-> Teacher Link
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

-- Indexes & RLS
CREATE INDEX IF NOT EXISTS idx_positions_org ON public.job_positions(organization_id);
CREATE INDEX IF NOT EXISTS idx_assignments_org ON public.agent_assignments(organization_id);
CREATE INDEX IF NOT EXISTS idx_movements_org ON public.workforce_movements(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gradebook_class ON public.gradebook_entries(class_id);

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

DROP POLICY IF EXISTS "Members access job_positions" ON public.job_positions;
CREATE POLICY "Members access job_positions" ON public.job_positions FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = job_positions.organization_id AND m.user_id = auth.uid())
);
DROP POLICY IF EXISTS "Members access agent_assignments" ON public.agent_assignments;
CREATE POLICY "Members access agent_assignments" ON public.agent_assignments FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = agent_assignments.organization_id AND m.user_id = auth.uid())
);
DROP POLICY IF EXISTS "Members access workforce_movements" ON public.workforce_movements;
CREATE POLICY "Members access workforce_movements" ON public.workforce_movements FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = workforce_movements.organization_id AND m.user_id = auth.uid())
);
DROP POLICY IF EXISTS "Members access avatar_profiles" ON public.avatar_profiles;
CREATE POLICY "Members access avatar_profiles" ON public.avatar_profiles FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = avatar_profiles.organization_id AND m.user_id = auth.uid())
);
DROP POLICY IF EXISTS "Members access student_profiles" ON public.student_profiles;
CREATE POLICY "Members access student_profiles" ON public.student_profiles FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = student_profiles.organization_id AND m.user_id = auth.uid())
);
DROP POLICY IF EXISTS "Members access tutor_sessions" ON public.tutor_sessions;
CREATE POLICY "Members access tutor_sessions" ON public.tutor_sessions FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = tutor_sessions.organization_id AND m.user_id = auth.uid())
);
DROP POLICY IF EXISTS "Members access teacher_classes" ON public.teacher_classes;
CREATE POLICY "Members access teacher_classes" ON public.teacher_classes FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = teacher_classes.organization_id AND m.user_id = auth.uid())
);
DROP POLICY IF EXISTS "Members access teacher_assessments" ON public.teacher_assessments;
CREATE POLICY "Members access teacher_assessments" ON public.teacher_assessments FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = teacher_assessments.organization_id AND m.user_id = auth.uid())
);
DROP POLICY IF EXISTS "Members access gradebook_entries" ON public.gradebook_entries;
CREATE POLICY "Members access gradebook_entries" ON public.gradebook_entries FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = gradebook_entries.organization_id AND m.user_id = auth.uid())
);
DROP POLICY IF EXISTS "Members access tutor_teacher_links" ON public.tutor_teacher_links;
CREATE POLICY "Members access tutor_teacher_links" ON public.tutor_teacher_links FOR ALL USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id = tutor_teacher_links.organization_id AND m.user_id = auth.uid())
);
