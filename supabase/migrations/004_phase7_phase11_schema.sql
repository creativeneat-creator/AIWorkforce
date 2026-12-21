-- Geniis (Groupe Genuis Box) — Phases 7 to 11 Migration
-- Shared Workforce Network, Marketplace, Multi-Rail Payments (FeexPay / Crypto / Bank Transfer), Digital Twin

create table if not exists public.shared_workforce_resources (
  id uuid primary key default gen_random_uuid(),
  source_organization_id uuid not null references public.organizations(id) on delete cascade,
  creator_attribution text not null,
  resource_type text not null, -- 'profession' | 'skill' | 'procedure'
  title text not null,
  domain text not null,
  description text not null,
  payload jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  license_type text not null default 'organization_share',
  moderation_status text not null default 'pending_review', -- 'pending_review' | 'approved' | 'rejected'
  moderation_notes text,
  install_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid,
  rail text not null, -- 'feexpay' | 'bank_transfer' | 'crypto'
  plan_or_pack text not null,
  credits_to_grant numeric(12,2) not null default 0,
  amount numeric(12,2) not null,
  currency text not null default 'XOF',
  reference_code text not null unique,
  gateway_transaction_id text,
  crypto_network text,
  crypto_tx_hash text,
  proof_r2_asset_id uuid references public.storage_assets(id) on delete set null,
  status text not null default 'awaiting_verification',
  status_notes text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.digital_twin_scenarios (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  target_mission_volume integer not null default 20,
  simulated_headcount_delta integer not null default 0,
  projected_weekly_hours numeric(10,2) not null default 0,
  projected_monthly_credits numeric(10,2) not null default 0,
  advisor_summary text not null default '',
  bottlenecks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.shared_workforce_resources enable row level security;
alter table public.payment_orders enable row level security;
alter table public.digital_twin_scenarios enable row level security;

drop policy if exists "shared_resources_read_approved_or_owner" on public.shared_workforce_resources;
create policy "shared_resources_read_approved_or_owner" on public.shared_workforce_resources
  for select using (
    moderation_status = 'approved'
    or public.is_org_member(source_organization_id)
  );

drop policy if exists "shared_resources_owner_write" on public.shared_workforce_resources;
create policy "shared_resources_owner_write" on public.shared_workforce_resources
  for insert with check (public.is_org_member(source_organization_id));

drop policy if exists "shared_resources_owner_update" on public.shared_workforce_resources;
create policy "shared_resources_owner_update" on public.shared_workforce_resources
  for update using (public.is_org_member(source_organization_id));

drop policy if exists "payment_orders_org_member" on public.payment_orders;
create policy "payment_orders_org_member" on public.payment_orders
  for all using (public.is_org_member(organization_id));

drop policy if exists "digital_twin_org_member" on public.digital_twin_scenarios;
create policy "digital_twin_org_member" on public.digital_twin_scenarios
  for all using (public.is_org_member(organization_id));
