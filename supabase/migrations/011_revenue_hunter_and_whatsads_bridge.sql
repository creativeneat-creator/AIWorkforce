-- Migration 011: Revenue Hunter Agent, Access Requests, and WhatsAds Native Bridge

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

NOTIFY pgrst, 'reload schema';
