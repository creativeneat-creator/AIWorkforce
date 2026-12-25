-- ============================================================================
-- Migration 014 : Pont bidirectionnel Geniis <-> Genuis SEO & Centre de Notifications
-- Tables ajoutées :
--   1. genuis_seo_site_links  : liaison CMS Geniis -> site Genuis SEO + KPI mis en cache
--   2. genuis_seo_outbox      : file d'attente fiable (retry exponentiel) pour sync sortante
--   3. user_notifications     : centre de notifications persistant (cloche + alertes SEO)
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

-- Activation RLS (accès maîtrisé côté serveur via clé service_role après contrôle org)
ALTER TABLE public.genuis_seo_site_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.genuis_seo_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
