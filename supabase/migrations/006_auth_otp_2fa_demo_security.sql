-- Geniis (Groupe Genuis Box) — Migration 006
-- OAuth Providers (Google, Facebook, X), Hardened 6-Digit Email OTP, Multi-Provider Email Dispatcher,
-- Email Shield (Disposable / Fake / Test / Duplicate Canonical), Internal TOTP 2FA, & Demo Accounts Lifecycle

-- 1. Platform OAuth Providers Configuration (Encrypted Client Secrets)
CREATE TABLE IF NOT EXISTS public.platform_oauth_configs (
  provider TEXT PRIMARY KEY CHECK (provider IN ('google', 'facebook', 'x')),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  client_id TEXT NOT NULL DEFAULT '',
  encrypted_client_secret TEXT NOT NULL DEFAULT '',
  iv_hex TEXT NOT NULL DEFAULT '',
  auth_tag_hex TEXT NOT NULL DEFAULT '',
  secret_masked TEXT NOT NULL DEFAULT '',
  scopes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Platform Email Transactional / SMTP Providers (Multiple providers, Admin switchable)
CREATE TABLE IF NOT EXISTS public.platform_email_provider_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_type TEXT NOT NULL CHECK (provider_type IN ('smtp', 'resend', 'brevo', 'sendgrid', 'custom_http')),
  label TEXT NOT NULL,
  from_email TEXT NOT NULL,
  from_name TEXT NOT NULL DEFAULT 'Geniis',
  smtp_host TEXT,
  smtp_port INTEGER DEFAULT 587,
  smtp_secure BOOLEAN DEFAULT FALSE,
  smtp_user TEXT,
  endpoint_url TEXT,
  encrypted_secret TEXT NOT NULL DEFAULT '',
  iv_hex TEXT NOT NULL DEFAULT '',
  auth_tag_hex TEXT NOT NULL DEFAULT '',
  secret_masked TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  last_tested_at TIMESTAMPTZ,
  last_test_status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Global Auth, OTP, Email Shield & 2FA Policy Settings (2FA optional for Admin by design)
CREATE TABLE IF NOT EXISTS public.platform_auth_security_settings (
  id TEXT PRIMARY KEY DEFAULT 'global',
  otp_required_on_signup BOOLEAN NOT NULL DEFAULT TRUE,
  otp_required_on_login BOOLEAN NOT NULL DEFAULT FALSE,
  otp_expiry_minutes INTEGER NOT NULL DEFAULT 10 CHECK (otp_expiry_minutes BETWEEN 2 AND 30),
  otp_max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (otp_max_attempts BETWEEN 3 AND 10),
  otp_resend_cooldown_seconds INTEGER NOT NULL DEFAULT 60 CHECK (otp_resend_cooldown_seconds BETWEEN 30 AND 300),
  otp_lockout_minutes INTEGER NOT NULL DEFAULT 15 CHECK (otp_lockout_minutes BETWEEN 5 AND 120),
  block_disposable_emails BOOLEAN NOT NULL DEFAULT TRUE,
  block_fake_and_test_emails BOOLEAN NOT NULL DEFAULT TRUE,
  block_duplicate_canonical_emails BOOLEAN NOT NULL DEFAULT TRUE,
  verify_mx_records BOOLEAN NOT NULL DEFAULT TRUE,
  two_factor_policy TEXT NOT NULL DEFAULT 'optional' CHECK (two_factor_policy IN ('optional', 'recommended', 'required_non_admin')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_auth_security_settings (id) VALUES ('global')
ON CONFLICT (id) DO NOTHING;

-- 4. Hardened 6-Digit Email OTP Challenges (HMAC-SHA256 only, zero plaintext)
CREATE TABLE IF NOT EXISTS public.email_otp_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  canonical_email_hash TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup_verify', 'login_2fa', 'email_change', 'password_reset')),
  code_hmac_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  requester_ip TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_canonical_purpose ON public.email_otp_challenges(canonical_email_hash, purpose, created_at DESC);

-- 5. Canonical Email Registry (Anti-duplicate +alias / Gmail dot normalization)
CREATE TABLE IF NOT EXISTS public.user_canonical_emails (
  canonical_hash TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  raw_email TEXT NOT NULL,
  domain TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Internal 2FA Configuration (TOTP RFC 6238 + Email OTP Fallback + Hashed Recovery Codes)
CREATE TABLE IF NOT EXISTS public.user_2fa_configs (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  method TEXT NOT NULL DEFAULT 'none' CHECK (method IN ('none', 'totp', 'email_otp')),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  encrypted_totp_secret TEXT NOT NULL DEFAULT '',
  iv_hex TEXT NOT NULL DEFAULT '',
  auth_tag_hex TEXT NOT NULL DEFAULT '',
  recovery_codes_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_used_totp_step BIGINT,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Demo Accounts Registry (Admin, Entreprise, Particulier — Active, Archived/Reversible, or Hard Deleted)
CREATE TABLE IF NOT EXISTS public.demo_accounts_registry (
  demo_key TEXT PRIMARY KEY CHECK (demo_key IN ('admin', 'enterprise', 'individual')),
  display_name TEXT NOT NULL,
  role_label TEXT NOT NULL,
  demo_email TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
  archived_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  reset_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Admin Custom Email Domain Rules (Extra blocklist or allowlist overrides)
CREATE TABLE IF NOT EXISTS public.disposable_email_domains_custom (
  domain TEXT PRIMARY KEY,
  action TEXT NOT NULL DEFAULT 'block' CHECK (action IN ('block', 'allow')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Authentication & Anti-Abuse Security Event Log
CREATE TABLE IF NOT EXISTS public.auth_security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  email_masked TEXT,
  provider TEXT,
  ip_address TEXT,
  risk_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_sec_events_time ON public.auth_security_events(created_at DESC);

-- RLS Policies (Server uses service_role; users can only read/manage their own 2FA config)
ALTER TABLE public.platform_oauth_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_email_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_auth_security_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_otp_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_canonical_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_2fa_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_accounts_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disposable_email_domains_custom ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_security_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own 2fa config" ON public.user_2fa_configs;
CREATE POLICY "Users manage own 2fa config" ON public.user_2fa_configs
  FOR ALL USING (auth.uid() = user_id);

NOTIFY pgrst, 'reload schema';
