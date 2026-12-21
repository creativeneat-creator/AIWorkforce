-- Geniis (Groupe Genuis Box) — Phases 4, 5 & 6 Migration
-- Creative/SEO/Dev Studio, Software Control & CMS Connectors, Cross-Platform Runtime

create table if not exists public.creative_artifacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agent_id uuid references public.agents(id) on delete set null,
  modality text not null,
  title text not null,
  brief text not null,
  source_spec text not null default '',
  export_format text not null default 'html',
  export_content text not null default '',
  verification_status text not null default 'verified',
  r2_asset_id uuid references public.storage_assets(id) on delete set null,
  model_used text,
  created_at timestamptz not null default now()
);

create table if not exists public.cms_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null default 'wordpress',
  label text not null,
  site_url text not null,
  username text,
  auth_secret_masked text,
  status text not null default 'configured',
  last_verified_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

alter table public.cms_connections
  add column if not exists assigned_agent_id uuid references public.agents(id) on delete set null,
  add column if not exists detected_stack jsonb not null default '{}'::jsonb,
  add column if not exists permissions_matrix jsonb not null default '[]'::jsonb,
  add column if not exists autonomy_level text not null default 'assistant',
  add column if not exists dry_run_result jsonb not null default '{}'::jsonb,
  add column if not exists auth_payload_encrypted text;

create table if not exists public.companion_devices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  device_name text not null,
  platform text not null,
  os_version text not null default '',
  companion_version text not null default '1.0.0',
  bridge_mode text not null default 'cloud_relay',
  detected_software jsonb not null default '[]'::jsonb,
  capabilities jsonb not null default '[]'::jsonb,
  restriction_policy text not null default '',
  status text not null default 'online',
  last_heartbeat_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.companion_devices
  add column if not exists assigned_agent_id uuid references public.agents(id) on delete set null,
  add column if not exists autonomy_mode text not null default 'assistant',
  add column if not exists permissions_matrix jsonb not null default '[]'::jsonb,
  add column if not exists allowed_folders jsonb not null default '[]'::jsonb,
  add column if not exists delegation_mandate jsonb not null default '{}'::jsonb,
  add column if not exists action_timeline jsonb not null default '[]'::jsonb,
  add column if not exists dry_run_result jsonb not null default '{}'::jsonb,
  add column if not exists scan_source text not null default 'browser_os_profile',
  add column if not exists token_hash text;

create table if not exists public.software_action_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  device_id uuid references public.companion_devices(id) on delete set null,
  agent_id uuid references public.agents(id) on delete set null,
  software_name text not null,
  integration_layer text not null default 'native_api',
  action_summary text not null,
  proposed_command text,
  risk_class text not null default 'B',
  status text not null default 'awaiting_approval',
  verification_notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.mission_handoffs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  mission_id uuid references public.missions(id) on delete cascade,
  from_device_id uuid references public.companion_devices(id) on delete set null,
  to_device_id uuid references public.companion_devices(id) on delete set null,
  checkpoint_summary text not null,
  state_snapshot jsonb not null default '{}'::jsonb,
  status text not null default 'ready',
  created_at timestamptz not null default now()
);

alter table public.creative_artifacts enable row level security;
alter table public.cms_connections enable row level security;
alter table public.companion_devices enable row level security;
alter table public.software_action_logs enable row level security;
alter table public.mission_handoffs enable row level security;

drop policy if exists "creative_artifacts_org_member" on public.creative_artifacts;
create policy "creative_artifacts_org_member" on public.creative_artifacts
  for all using (public.is_org_member(organization_id));

drop policy if exists "cms_connections_org_member" on public.cms_connections;
create policy "cms_connections_org_member" on public.cms_connections
  for all using (public.is_org_member(organization_id));

drop policy if exists "companion_devices_org_member" on public.companion_devices;
create policy "companion_devices_org_member" on public.companion_devices
  for all using (public.is_org_member(organization_id));

drop policy if exists "software_action_logs_org_member" on public.software_action_logs;
create policy "software_action_logs_org_member" on public.software_action_logs
  for all using (public.is_org_member(organization_id));

drop policy if exists "mission_handoffs_org_member" on public.mission_handoffs;
create policy "mission_handoffs_org_member" on public.mission_handoffs
  for all using (public.is_org_member(organization_id));
