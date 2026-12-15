-- Geniis (Groupe Genuis Box) — Migration 007
-- Complete Site Identity, Branding, Contacts, GA4, Search Console, robots.txt, Sitemap,
-- Dynamic FAQ, Legal/About Pages, Contact Inbox & Genuis SEO War Room Laboratory

-- 1. Global Site Settings & Admin SEO Configuration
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

-- 2. Dynamic Public FAQ Items (synced to LandingPage & JSON-LD FAQPage)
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

-- 3. Local Country x Sector SEO Pages (/secteur/:country/:slug)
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

-- 4. Genuis SEO Keyword Radar Opportunities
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

CREATE INDEX IF NOT EXISTS idx_seo_kw_status_country ON public.seo_keyword_opportunities(status, country_code, opportunity_score DESC);

-- 5. Competitor Spy & Predictive Anticipation Registry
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

-- 6. GA4 Snapshots for Cross-Verification with Genuis Analytics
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

-- 7. Genuis Analytics Visits & Bot Crawl Logs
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

CREATE INDEX IF NOT EXISTS idx_site_analytics_created ON public.site_analytics_events(created_at DESC, is_bot);

-- 8. Full SEO War Room Audit Snapshots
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

-- 9. Public Contact Form Messages Inbox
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

-- RLS Policies (Server uses service_role; public read for non-secret FAQs & Local Pages)
ALTER TABLE public.site_global_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_faqs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_local_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_keyword_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_competitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_ga4_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seo_audit_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published FAQs" ON public.site_faqs;
CREATE POLICY "Public read published FAQs" ON public.site_faqs
  FOR SELECT USING (published = TRUE);

DROP POLICY IF EXISTS "Public read published local SEO pages" ON public.seo_local_pages;
CREATE POLICY "Public read published local SEO pages" ON public.seo_local_pages
  FOR SELECT USING (published = TRUE);

NOTIFY pgrst, 'reload schema';
