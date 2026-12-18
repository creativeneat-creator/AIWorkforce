-- ============================================================================
-- Migration 012 : Délégation & Absence Unifiée + Accès Missions en Absence
-- Idempotent : peut être exécuté sans danger plusieurs fois.
-- ============================================================================

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS absence_mandate JSONB NOT NULL DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';
