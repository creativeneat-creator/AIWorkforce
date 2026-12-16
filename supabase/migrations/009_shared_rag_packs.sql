-- Geniis (Groupe Genuis Box) — Migration 009
-- Packs de Savoirs Mutualisés (Shared RAG : Indexé 1 fois, Servi 10 000 fois à 0 crédit)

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

CREATE INDEX IF NOT EXISTS idx_shared_packs_lookup ON public.shared_knowledge_packs(role_family, country_code, status);
CREATE INDEX IF NOT EXISTS idx_shared_packs_level ON public.shared_knowledge_packs(level_or_sector);

ALTER TABLE public.shared_knowledge_packs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shared_packs_public_read" ON public.shared_knowledge_packs;
CREATE POLICY "shared_packs_public_read" ON public.shared_knowledge_packs
  FOR SELECT USING (status = 'active');

GRANT SELECT ON public.shared_knowledge_packs TO anon, authenticated;
GRANT ALL ON public.shared_knowledge_packs TO service_role;

NOTIFY pgrst, 'reload schema';
