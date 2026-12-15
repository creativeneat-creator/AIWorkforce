-- Universal AI Workforce Platform — Migration 008
-- Grand RAG Hiérarchique, Clauses & Directives Patronales, et Système de Cache Persistant d'Intelligence

-- 1. Table de Cache d'Intelligence Persistant par Agent & Modèle
-- Évite le gaspillage de crédits sur les questions identiques ou sémantiquement similaires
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

CREATE INDEX IF NOT EXISTS idx_ai_cache_lookup ON public.agent_intelligence_cache(organization_id, agent_id, model_id, prompt_hash);
CREATE INDEX IF NOT EXISTS idx_ai_cache_hits ON public.agent_intelligence_cache(organization_id, hit_count DESC);
CREATE INDEX IF NOT EXISTS idx_ai_cache_keywords ON public.agent_intelligence_cache USING GIN(similarity_keywords);

-- 2. Table du Grand RAG d'Entreprise : Clauses, Normes, Directives Patron & Livrables de Référence (Gold Standards)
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

CREATE INDEX IF NOT EXISTS idx_enterprise_clauses_org ON public.enterprise_clauses_and_norms(organization_id, priority ASC);
CREATE INDEX IF NOT EXISTS idx_enterprise_clauses_cat ON public.enterprise_clauses_and_norms(organization_id, category);

-- Sécurité RLS étanche : aucune fuite entre organisations concurrentes
ALTER TABLE public.agent_intelligence_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enterprise_clauses_and_norms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cache_org_member" ON public.agent_intelligence_cache;
CREATE POLICY "cache_org_member" ON public.agent_intelligence_cache
  FOR ALL USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS "clauses_org_member" ON public.enterprise_clauses_and_norms;
CREATE POLICY "clauses_org_member" ON public.enterprise_clauses_and_norms
  FOR ALL USING (public.is_org_member(organization_id));

-- Notification PostgREST schema reload
NOTIFY pgrst, 'reload schema';
