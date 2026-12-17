-- Migration 010: Next-Gen Capabilities (3,000+ Integrations, Cloud Sandbox, Swarms, Memory Graph, Vector RAG, Talent Store, Voice Calls)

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

NOTIFY pgrst, 'reload schema';
