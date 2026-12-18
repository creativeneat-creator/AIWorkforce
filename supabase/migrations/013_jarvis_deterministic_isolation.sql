-- ============================================================================
-- Migration 013 : Jarvis Déterministe — Isolation Strictement Cloisonnée (RLS + FTS)
-- Espace 1 (Public RAG) : lecture publique, zéro donnée organisation/utilisateur
-- Espace 2 (Continuité Privée) : RLS stricte par auth.uid() = user_id
-- ============================================================================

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
  ON public.jarvis_user_continuity
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users upsert own jarvis continuity" ON public.jarvis_user_continuity;
CREATE POLICY "Users insert own jarvis continuity"
  ON public.jarvis_user_continuity
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own jarvis continuity" ON public.jarvis_user_continuity;
CREATE POLICY "Users update own jarvis continuity"
  ON public.jarvis_user_continuity
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own jarvis continuity" ON public.jarvis_user_continuity;
CREATE POLICY "Users delete own jarvis continuity"
  ON public.jarvis_user_continuity
  FOR DELETE
  USING (auth.uid() = user_id);

NOTIFY pgrst, 'reload schema';
