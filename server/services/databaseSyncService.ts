import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import pg from 'pg';
import {
  extractSupabaseProjectRef,
  getIntegrationReadiness,
  getPgConnectionStringFromEnv,
  getPgEnvDiagnostics,
  getSupabaseAdmin,
  getSupabaseConfig,
  isValidPgUrlScheme,
  normalizePgConnectionString,
} from './supabase.ts';
import { siteSeoStore } from './siteSeoStore.ts';
import { authSecurityStore } from './authSecurityStore.ts';
import { adminPlatformStore } from './adminPlatformStore.ts';

export interface TableCategoryInfo {
  category: string;
  tables: string[];
}

export const PLATFORM_TABLE_CATEGORIES: TableCategoryInfo[] = [
  {
    category: 'Core & IAM (13 tables)',
    tables: [
      'user_profiles',
      'organizations',
      'organization_members',
      'professions',
      'skills',
      'agents',
      'agent_schedules',
      'permission_policies',
      'missions',
      'storage_assets',
      'credit_wallets',
      'credit_ledger',
      'audit_logs',
    ],
  },
  {
    category: 'Entreprise, Équipes & RH (5 tables)',
    tables: [
      'job_positions',
      'agent_assignments',
      'workforce_movements',
      'avatar_profiles',
      'organization_team_members',
    ],
  },
  {
    category: 'Éducation & Répétiteur (7 tables)',
    tables: [
      'student_profiles',
      'tutor_sessions',
      'teacher_classes',
      'teacher_assessments',
      'gradebook_entries',
      'tutor_teacher_links',
      'student_parent_notes',
    ],
  },
  {
    category: 'Studios, CMS & Appareils (7 tables)',
    tables: [
      'creative_artifacts',
      'cms_connections',
      'companion_devices',
      'software_action_logs',
      'mission_handoffs',
      'seo_audits',
      'dev_patches',
    ],
  },
  {
    category: 'Réseau, Paiements & BYOM (6 tables)',
    tables: [
      'shared_workforce_resources',
      'payment_orders',
      'digital_twin_scenarios',
      'organization_secrets_vault',
      'byom_provider_configs',
      'workstyle_workflows',
    ],
  },
  {
    category: 'Auto-Expansion & Support (2 tables)',
    tables: ['agent_expansion_proposals', 'support_tickets'],
  },
  {
    category: 'Auth, OTP, 2FA & Démos (9 tables)',
    tables: [
      'platform_oauth_configs',
      'platform_email_provider_configs',
      'platform_auth_security_settings',
      'email_otp_challenges',
      'user_canonical_emails',
      'user_2fa_configs',
      'demo_accounts_registry',
      'disposable_email_domains_custom',
      'auth_security_events',
    ],
  },
  {
    category: 'Identité Site & Genuis SEO (9 tables)',
    tables: [
      'site_global_settings',
      'site_faqs',
      'seo_local_pages',
      'seo_keyword_opportunities',
      'seo_competitors',
      'seo_ga4_snapshots',
      'site_analytics_events',
      'seo_audit_snapshots',
      'site_contact_messages',
    ],
  },
  {
    category: 'Super-Admin, Extensions & Facturation (10 tables)',
    tables: [
      'platform_plans',
      'platform_credit_packs',
      'platform_tax_rules',
      'platform_billing_settings',
      'platform_invoices',
      'platform_extensions',
      'platform_software_catalog',
      'platform_help_articles',
      'support_ticket_replies',
      'platform_secrets_vault',
    ],
  },
  {
    category: 'Catalogue IA Direct & Finance Split (3 tables)',
    tables: [
      'platform_ai_models',
      'platform_ai_provider_configs',
      'platform_ai_finance_ledger',
    ],
  },
  {
    category: 'Bureau Collaboratif & Chat IA (4 tables)',
    tables: [
      'agent_desk_threads',
      'agent_desk_messages',
      'agent_desk_tasks',
      'agent_desk_goals',
    ],
  },
  {
    category: 'Grand RAG, Clauses, Packs Mutualisés & Cache IA (3 tables)',
    tables: [
      'agent_intelligence_cache',
      'enterprise_clauses_and_norms',
      'shared_knowledge_packs',
    ],
  },
  {
    category: 'Hub 3000+ Intégrations, Essaims, Sandbox, Voix & Talent Store (11 tables)',
    tables: [
      'org_integrations',
      'integration_execution_logs',
      'proactive_job_queue',
      'cloud_sandbox_runs',
      'agent_swarm_runs',
      'memory_graph_nodes',
      'memory_graph_edges',
      'rag_vector_embeddings',
      'talent_store_listings',
      'talent_store_installs',
      'voice_call_logs',
    ],
  },
  {
    category: 'Chasseur Clients, Accès & Pont WhatsAds (5 tables)',
    tables: [
      'revenue_hunter_profiles',
      'revenue_lead_opportunities',
      'agent_access_requests',
      'whatsads_bridge_connections',
      'whatsads_bridge_campaigns',
    ],
  },
  {
    category: 'Assistant Jarvis & Continuité (2 tables)',
    tables: [
      'jarvis_public_knowledge',
      'jarvis_user_continuity',
    ],
  },
  {
    category: 'Pont Genuis SEO & Notifications (3 tables)',
    tables: [
      'genuis_seo_site_links',
      'genuis_seo_outbox',
      'user_notifications',
    ],
  },
];

export const ALL_PLATFORM_TABLES: string[] = PLATFORM_TABLE_CATEGORIES.flatMap((c) => c.tables);

export interface TableStatusItem {
  table: string;
  category: string;
  status: 'present' | 'missing' | 'error';
  rowCount?: number;
  error?: string;
}

export interface ServerResponseTimeDay {
  date: string;
  label: string;
  requestsCount: number;
  avgResponseMs: number;
  p95ResponseMs: number;
  errorCount: number;
}

export interface ServerHealthSummary {
  nodeVersion: string;
  platform: string;
  arch: string;
  cpuCount: number;
  uptimeSeconds: number;
  memoryUsageMb: {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
  };
  serverTime: string;
  responseTimes7d: ServerResponseTimeDay[];
  environment: {
    nodeEnv: string;
    hasSupabaseUrl: boolean;
    hasSupabaseServiceRole: boolean;
    hasSupabaseAnonKey: boolean;
    hasPgConnectionString: boolean;
    pgActiveSource: string | null;
    pgIgnoredWarnings: { name: string; reason: string }[];
    hasSupabaseAccessToken: boolean;
    hasGeminiKey: boolean;
    hasR2Storage: boolean;
    supabaseProjectRef: string | null;
  };
}

const gMetrics = globalThis as typeof globalThis & {
  __uawResponseBuckets?: Map<string, { latencies: number[]; errorCount: number }>;
};

function getResponseBuckets(): Map<string, { latencies: number[]; errorCount: number }> {
  if (!gMetrics.__uawResponseBuckets) {
    gMetrics.__uawResponseBuckets = new Map();
  }
  return gMetrics.__uawResponseBuckets;
}

export function recordServerHttpLatency(durationMs: number, isError = false): void {
  const dayKey = new Date().toISOString().slice(0, 10);
  const map = getResponseBuckets();
  let bucket = map.get(dayKey);
  if (!bucket) {
    bucket = { latencies: [], errorCount: 0 };
    map.set(dayKey, bucket);
  }
  bucket.latencies.push(Math.max(1, Math.round(durationMs)));
  if (bucket.latencies.length > 2000) {
    bucket.latencies.shift();
  }
  if (isError) {
    bucket.errorCount += 1;
  }
  if (map.size > 14) {
    const oldest = Array.from(map.keys()).sort()[0];
    if (oldest) map.delete(oldest);
  }
}

export function getServerResponseTimes7d(): ServerResponseTimeDay[] {
  const map = getResponseBuckets();
  const out: ServerResponseTimeDay[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' });
    const bucket = map.get(key);
    if (!bucket || bucket.latencies.length === 0) {
      out.push({
        date: key,
        label,
        requestsCount: 0,
        avgResponseMs: 0,
        p95ResponseMs: 0,
        errorCount: 0,
      });
    } else {
      const sorted = [...bucket.latencies].sort((a, b) => a - b);
      const avg = Math.round(sorted.reduce((acc, v) => acc + v, 0) / sorted.length);
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || avg;
      out.push({
        date: key,
        label,
        requestsCount: sorted.length,
        avgResponseMs: avg,
        p95ResponseMs: p95,
        errorCount: bucket.errorCount,
      });
    }
  }
  return out;
}

export interface DatabaseStatusSummary {
  configured: boolean;
  mode: 'supabase_postgres' | 'session_preview_unconfigured';
  totalExpectedTables: number;
  presentTablesCount: number;
  missingTablesCount: number;
  probeLatencyMs: number;
  isFullySynced: boolean;
  tables: TableStatusItem[];
  ddlExecutionCapabilities: {
    directPgConfigured: boolean;
    managementApiConfigured: boolean;
    oneTimePgSupported: boolean;
    oneTimeManagementApiSupported: boolean;
  };
}

export async function getAllInOneSqlScript(): Promise<string> {
  const sqlPath = path.resolve(process.cwd(), 'supabase/migrations/000_all_in_one_supabase_setup.sql');
  try {
    return await fs.readFile(sqlPath, 'utf-8');
  } catch (err: any) {
    throw new Error(`Impossible de lire le fichier SQL de migration : ${err?.message || 'fichier manquant'}`);
  }
}

export async function getServerHealth(): Promise<ServerHealthSummary> {
  const mem = process.memoryUsage();
  const supa = getSupabaseConfig();
  const pgDiag = getPgEnvDiagnostics();
  const readiness = getIntegrationReadiness();

  return {
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    cpuCount: os.cpus().length,
    uptimeSeconds: Math.floor(process.uptime()),
    memoryUsageMb: {
      rss: Math.round(mem.rss / (1024 * 1024)),
      heapTotal: Math.round(mem.heapTotal / (1024 * 1024)),
      heapUsed: Math.round(mem.heapUsed / (1024 * 1024)),
      external: Math.round(mem.external / (1024 * 1024)),
    },
    serverTime: new Date().toISOString(),
    responseTimes7d: getServerResponseTimes7d(),
    environment: {
      nodeEnv: process.env.NODE_ENV || 'development',
      hasSupabaseUrl: Boolean(supa.url),
      hasSupabaseServiceRole: Boolean(supa.serviceRoleKey),
      hasSupabaseAnonKey: Boolean(supa.anonKey),
      hasPgConnectionString: Boolean(pgDiag.connectionString),
      pgActiveSource: pgDiag.activeSource,
      pgIgnoredWarnings: pgDiag.ignoredVars,
      hasSupabaseAccessToken: Boolean(process.env.SUPABASE_ACCESS_TOKEN?.trim()),
      hasGeminiKey: readiness.geminiReady,
      hasR2Storage: readiness.r2StorageReady,
      supabaseProjectRef: extractSupabaseProjectRef(supa.url),
    },
  };
}

export async function checkAllTablesStatus(): Promise<{
  tables: TableStatusItem[];
  presentCount: number;
  missingCount: number;
  probeLatencyMs: number;
}> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    const list: TableStatusItem[] = ALL_PLATFORM_TABLES.map((t) => {
      const cat = PLATFORM_TABLE_CATEGORIES.find((c) => c.tables.includes(t))?.category || 'Général';
      return {
        table: t,
        category: cat,
        status: 'missing',
        error: 'Supabase non configuré (session locale)',
      };
    });
    return { tables: list, presentCount: 0, missingCount: list.length, probeLatencyMs: 0 };
  }

  const start = Date.now();
  const results = await Promise.all(
    ALL_PLATFORM_TABLES.map(async (tbl): Promise<TableStatusItem> => {
      const cat = PLATFORM_TABLE_CATEGORIES.find((c) => c.tables.includes(tbl))?.category || 'Général';
      try {
        const { count, error } = await admin
          .from(tbl)
          .select('*', { count: 'exact', head: true });

        if (error) {
          const msg = `${error.message || ''} ${error.details || ''}`.toLowerCase();
          const isMissing =
            error.code === '42P01' ||
            error.code === 'PGRST205' ||
            error.code === 'PGRST204' ||
            msg.includes('does not exist') ||
            msg.includes('schema cache') ||
            msg.includes('could not find');
          return {
            table: tbl,
            category: cat,
            status: isMissing ? 'missing' : 'error',
            error: error.message || 'Erreur requête table',
          };
        }
        return {
          table: tbl,
          category: cat,
          status: 'present',
          rowCount: typeof count === 'number' ? count : 0,
        };
      } catch (err: any) {
        return {
          table: tbl,
          category: cat,
          status: 'error',
          error: err?.message || 'Erreur inspection table',
        };
      }
    }),
  );

  const probeLatencyMs = Date.now() - start;
  const presentCount = results.filter((r) => r.status === 'present').length;
  const missingCount = results.length - presentCount;

  return { tables: results, presentCount, missingCount, probeLatencyMs };
}

export async function getDatabaseStatusSummary(): Promise<DatabaseStatusSummary> {
  const readiness = getIntegrationReadiness();
  const supa = getSupabaseConfig();
  const tableCheck = await checkAllTablesStatus();
  const directPgConfigured = Boolean(getPgConnectionStringFromEnv());
  const managementApiConfigured = Boolean(
    process.env.SUPABASE_ACCESS_TOKEN?.trim() && extractSupabaseProjectRef(supa.url),
  );

  return {
    configured: readiness.supabaseDbReady,
    mode: readiness.persistenceMode,
    totalExpectedTables: ALL_PLATFORM_TABLES.length,
    presentTablesCount: tableCheck.presentCount,
    missingTablesCount: tableCheck.missingCount,
    probeLatencyMs: tableCheck.probeLatencyMs,
    isFullySynced: tableCheck.presentCount === ALL_PLATFORM_TABLES.length,
    tables: tableCheck.tables,
    ddlExecutionCapabilities: {
      directPgConfigured,
      managementApiConfigured,
      oneTimePgSupported: true,
      oneTimeManagementApiSupported: Boolean(extractSupabaseProjectRef(supa.url)),
    },
  };
}

export interface SyncExecutionParams {
  pgConnectionString?: string;
  managementToken?: string;
  seedDefaults?: boolean;
}

export interface SyncExecutionResult {
  ok: boolean;
  success: boolean;
  ddlExecuted: boolean;
  modeExecuted: 'direct_postgres_ddl' | 'supabase_management_api' | 'data_seeding_and_schema_probe';
  message: string;
  tablesBefore: { present: number; missing: number };
  tablesAfter: { present: number; missing: number };
  tablesStatus: {
    totalExpected: number;
    presentCount: number;
    missingCount: number;
    probeLatencyMs: number;
  };
  executionTimeMs: number;
  logs: string[];
  manualSqlRequired?: boolean;
}

export interface PgConnectionTestResult {
  ok: boolean;
  source: string;
  latencyMs: number;
  host?: string;
  database?: string;
  user?: string;
  version?: string;
  message: string;
  ignoredWarnings: { name: string; reason: string }[];
}

function isPgTlsCertificateError(err: any): boolean {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'CERT_HAS_EXPIRED' ||
    msg.includes('self-signed certificate') ||
    msg.includes('certificate in certificate chain') ||
    msg.includes('unable to verify the first certificate')
  );
}

function buildPgClientOptions(
  rawNormalizedUrl: string,
  timeoutMs: number,
  forceRelaxedSsl = false,
): {
  config: pg.ClientConfig;
  parsedHost: string;
  usedRelaxedSsl: boolean;
  canRetryRelaxedSsl: boolean;
} {
  let parsedHost = 'hôte PostgreSQL';
  let hostname = '';
  let sslMode = '';
  let cleanedUrl = rawNormalizedUrl;

  try {
    const u = new URL(rawNormalizedUrl);
    hostname = u.hostname.toLowerCase();
    parsedHost = `${u.hostname}${u.port ? `:${u.port}` : ''}`;
    sslMode = (u.searchParams.get('sslmode') || '').trim().toLowerCase();

    // Remove sslmode / sslrootcert query params when configuring TLS explicitly,
    // because pg@8 (pg-connection-string) otherwise overrides config.ssl with {}.
    const sslParams = ['sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat'];
    let mutated = false;
    for (const param of sslParams) {
      if (u.searchParams.has(param)) {
        u.searchParams.delete(param);
        mutated = true;
      }
    }
    if (mutated) {
      cleanedUrl = u.toString();
    }
  } catch {
    // Keep normalized string as-is
  }

  const isLocalhost =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    rawNormalizedUrl.includes('localhost') ||
    rawNormalizedUrl.includes('127.0.0.1');

  const envSelfSigned = (process.env.PG_ALLOW_SELF_SIGNED || '').trim().toLowerCase();
  const explicitStrict = envSelfSigned === 'false' || envSelfSigned === '0' || envSelfSigned === 'no';
  const explicitAllowSelfSigned =
    envSelfSigned === 'true' || envSelfSigned === '1' || envSelfSigned === 'yes';

  const isManagedCloudPgHost =
    hostname.endsWith('.supabase.co') ||
    hostname.endsWith('.supabase.com') ||
    hostname.endsWith('.pooler.supabase.com') ||
    hostname.endsWith('.render.com') ||
    hostname.endsWith('.neon.tech') ||
    hostname.endsWith('.amazonaws.com');

  if (isLocalhost || sslMode === 'disable') {
    return {
      config: {
        connectionString: cleanedUrl,
        ssl: false,
        connectionTimeoutMillis: timeoutMs,
      },
      parsedHost,
      usedRelaxedSsl: false,
      canRetryRelaxedSsl: false,
    };
  }

  const useRelaxedSsl =
    !explicitStrict &&
    (forceRelaxedSsl || explicitAllowSelfSigned || sslMode === 'no-verify' || isManagedCloudPgHost);

  return {
    config: {
      connectionString: cleanedUrl,
      ssl: { rejectUnauthorized: !useRelaxedSsl },
      connectionTimeoutMillis: timeoutMs,
    },
    parsedHost,
    usedRelaxedSsl: useRelaxedSsl,
    canRetryRelaxedSsl: !useRelaxedSsl && !explicitStrict,
  };
}

async function connectPgClientWithTlsFallback(
  normalizedUrl: string,
  timeoutMs: number,
  onTlsRetry?: () => void,
): Promise<{ client: pg.Client; parsedHost: string }> {
  const primaryOpts = buildPgClientOptions(normalizedUrl, timeoutMs, false);
  const primaryClient = new pg.Client(primaryOpts.config);
  try {
    await primaryClient.connect();
    return { client: primaryClient, parsedHost: primaryOpts.parsedHost };
  } catch (err: any) {
    await primaryClient.end().catch(() => null);
    if (primaryOpts.canRetryRelaxedSsl && isPgTlsCertificateError(err)) {
      onTlsRetry?.();
      const retryOpts = buildPgClientOptions(normalizedUrl, timeoutMs, true);
      const retryClient = new pg.Client(retryOpts.config);
      try {
        await retryClient.connect();
        return { client: retryClient, parsedHost: retryOpts.parsedHost };
      } catch (retryErr) {
        await retryClient.end().catch(() => null);
        throw retryErr;
      }
    }
    throw err;
  }
}

export async function testDatabaseConnection(overridePgUrl?: string): Promise<PgConnectionTestResult> {
  const diag = getPgEnvDiagnostics();
  const rawCandidate = overridePgUrl?.trim() ? overridePgUrl.trim() : diag.connectionString;
  const source = overridePgUrl?.trim() ? 'URL manuelle saisie' : diag.activeSource || 'Environnement';

  if (!rawCandidate) {
    return {
      ok: false,
      source,
      latencyMs: 0,
      message:
        diag.ignoredVars.length > 0
          ? `Aucune URI PostgreSQL valide détectée. Variable ignorée : ${diag.ignoredVars
              .map((w) => `${w.name} (${w.reason})`)
              .join(', ')}. Renseignez DATABASE_URL avec postgres:// ou postgresql://.`
          : 'Aucune variable DATABASE_URL / POSTGRES_URL valide trouvée.',
      ignoredWarnings: diag.ignoredVars,
    };
  }

  if (!isValidPgUrlScheme(rawCandidate)) {
    return {
      ok: false,
      source,
      latencyMs: 0,
      message: 'L’URL de connexion PostgreSQL doit commencer par postgres:// ou postgresql://',
      ignoredWarnings: diag.ignoredVars,
    };
  }

  const normalized = normalizePgConnectionString(rawCandidate);
  let parsedHost = buildPgClientOptions(normalized, 12000).parsedHost;
  let client: pg.Client | null = null;

  const t0 = Date.now();
  try {
    const connected = await connectPgClientWithTlsFallback(normalized, 12000);
    client = connected.client;
    parsedHost = connected.parsedHost;
    const res = await client.query<{ version: string; db: string; usr: string }>(
      'SELECT version() AS version, current_database() AS db, current_user AS usr;',
    );
    const latencyMs = Date.now() - t0;
    const row = res.rows[0];
    return {
      ok: true,
      source,
      latencyMs,
      host: parsedHost,
      database: row?.db || 'postgres',
      user: row?.usr || 'postgres',
      version: (row?.version || 'PostgreSQL').split(',')[0],
      message: `Connexion PostgreSQL réussie en ${latencyMs} ms sur ${parsedHost} (base « ${row?.db || 'postgres'} »).`,
      ignoredWarnings: diag.ignoredVars,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - t0;
    return {
      ok: false,
      source,
      latencyMs,
      host: parsedHost,
      message: `Échec de connexion PostgreSQL (${parsedHost}) : ${err?.message || 'Délai dépassé ou identifiants refusés'}`,
      ignoredWarnings: diag.ignoredVars,
    };
  } finally {
    await client?.end().catch(() => null);
  }
}

export async function executeDatabaseSync(params: SyncExecutionParams = {}): Promise<SyncExecutionResult> {
  const start = Date.now();
  const logs: string[] = [];
  logs.push(`[${new Date().toISOString()}] Démarrage de la synchronisation de base de données...`);

  const pgDiag = getPgEnvDiagnostics();
  if (pgDiag.ignoredVars.length > 0) {
    for (const warn of pgDiag.ignoredVars) {
      logs.push(`[Info Env] Variable ${warn.name} ignorée automatiquement : ${warn.reason}.`);
    }
  }
  if (pgDiag.activeSource) {
    logs.push(`[Info Env] Chaîne PostgreSQL active détectée via ${pgDiag.activeSource}.`);
  }

  const initialCheck = await checkAllTablesStatus();
  logs.push(
    `[Diagnostic initial] Tables détectées : ${initialCheck.presentCount}/${ALL_PLATFORM_TABLES.length} (Manquantes : ${initialCheck.missingCount})`,
  );

  const sqlScript = await getAllInOneSqlScript();
  logs.push(`[Script SQL] 000_all_in_one_supabase_setup.sql chargé (${sqlScript.length} octets).`);

  const supa = getSupabaseConfig();
  const rawTargetPgUrl = (params.pgConnectionString?.trim() || pgDiag.connectionString).trim();
  const envMgmtToken = (process.env.SUPABASE_ACCESS_TOKEN || '').trim();
  const targetMgmtToken = (params.managementToken?.trim() || envMgmtToken).trim();
  const projectRef = extractSupabaseProjectRef(supa.url);

  let modeExecuted: SyncExecutionResult['modeExecuted'] = 'data_seeding_and_schema_probe';
  let ddlSuccess = false;

  // 1. Direct Postgres execution
  if (rawTargetPgUrl) {
    if (!isValidPgUrlScheme(rawTargetPgUrl)) {
      throw new Error('L’URL de connexion PostgreSQL doit commencer par postgres:// ou postgresql://');
    }
    const targetPgUrl = normalizePgConnectionString(rawTargetPgUrl);
    logs.push('[Exécution DDL] Tentative d’exécution directe via client PostgreSQL natif (TLS & mot de passe normalisés)...');
    let client: pg.Client | null = null;

    try {
      const connected = await connectPgClientWithTlsFallback(targetPgUrl, 15000, () => {
        logs.push('[PostgreSQL TLS] Chaîne de certificats cloud détectée, bascule TLS compatible activée.');
      });
      client = connected.client;
      logs.push(`[PostgreSQL] Connexion établie avec succès sur ${connected.parsedHost}.`);
      await client.query(sqlScript);
      logs.push(`[PostgreSQL] Migration SQL exécutée avec succès (${ALL_PLATFORM_TABLES.length} tables, index, RLS & triggers).`);
      try {
        await client.query("NOTIFY pgrst, 'reload schema';");
        logs.push('[PostgreSQL] Signal PostgREST envoyé : NOTIFY pgrst, reload schema.');
      } catch (e: any) {
        logs.push(`[PostgreSQL] Notification schema cache facultative : ${e?.message}`);
      }
      ddlSuccess = true;
      modeExecuted = 'direct_postgres_ddl';
    } catch (pgErr: any) {
      logs.push(`[PostgreSQL Erreur] Échec d'exécution directe : ${pgErr?.message || pgErr}`);
      throw new Error(`Erreur PostgreSQL : ${pgErr?.message || 'Échec de connexion'}`);
    } finally {
      await client?.end().catch(() => null);
    }
  } else if (targetMgmtToken && projectRef) {
    // 2. Supabase Management API execution
    logs.push(`[Management API] Exécution via API Supabase pour le projet ${projectRef}...`);
    try {
      const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${targetMgmtToken}`,
        },
        body: JSON.stringify({ query: sqlScript }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Management API code ${res.status}: ${text}`);
      }
      logs.push('[Management API] Requête SQL globale exécutée avec succès par Supabase.');
      ddlSuccess = true;
      modeExecuted = 'supabase_management_api';
    } catch (apiErr: any) {
      logs.push(`[Management API Erreur] ${apiErr?.message || apiErr}`);
      throw new Error(`Échec API Supabase : ${apiErr?.message}`);
    }
  } else {
    // 3. Fallback: Seeding on existing tables + notifying user of manual copy/paste option
    logs.push(
      '[Info DDL] Aucune chaîne de connexion directe (DATABASE_URL) ni jeton Supabase Management fournis.',
    );
    logs.push(
      '[Info DDL] Exécution du contrôle d’état et synchronisation des paramètres par défaut en cours...',
    );
  }

  // Idempotent Data Seeding on present tables
  if (params.seedDefaults !== false) {
    logs.push('[Synchronisation Données] Vérification et injection des données par défaut...');
    try {
      await siteSeoStore.getAdminSettings();
      logs.push('[Synchronisation Données] Réglages globaux du site vérifiés.');
    } catch (e: any) {
      logs.push(`[Synchronisation Données] site_global_settings : ${e?.message}`);
    }
    try {
      await authSecurityStore.getSecuritySettings();
      logs.push('[Synchronisation Données] Paramètres sécurité et comptes démo vérifiés.');
    } catch (e: any) {
      logs.push(`[Synchronisation Données] platform_auth_security_settings : ${e?.message}`);
    }
    try {
      await adminPlatformStore.seedDefaultsToSupabaseIfEmpty();
      logs.push('[Synchronisation Données] Forfaits, extensions, packs et logiciels Super-Admin vérifiés.');
    } catch (e: any) {
      logs.push(`[Synchronisation Données] platform_admin_state : ${e?.message}`);
    }
  }

  const finalCheck = await checkAllTablesStatus();
  logs.push(
    `[Diagnostic final] Tables prêtes : ${finalCheck.presentCount}/${ALL_PLATFORM_TABLES.length} (Manquantes : ${finalCheck.missingCount})`,
  );

  const executionTimeMs = Date.now() - start;
  const isFullySynced = finalCheck.presentCount === ALL_PLATFORM_TABLES.length;

  let message = '';
  if (ddlSuccess && isFullySynced) {
    message = `Base de données Supabase entièrement synchronisée avec succès (${finalCheck.presentCount} tables opérationnelles).`;
  } else if (ddlSuccess) {
    message = `DDL exécuté. ${finalCheck.presentCount}/${ALL_PLATFORM_TABLES.length} tables prêtes. Rechargez si nécessaire.`;
  } else if (isFullySynced) {
    message = `Toutes les ${finalCheck.presentCount} tables de la plateforme sont déjà présentes et synchronisées.`;
  } else {
    message = `Synchronisation de base terminée. Pour créer les ${finalCheck.missingCount} tables manquantes, copiez le script SQL dans Supabase SQL Editor ou fournissez l'URL de connexion PostgreSQL directe.`;
  }

  return {
    ok: ddlSuccess || isFullySynced,
    success: ddlSuccess || isFullySynced,
    ddlExecuted: ddlSuccess,
    modeExecuted,
    message,
    tablesBefore: { present: initialCheck.presentCount, missing: initialCheck.missingCount },
    tablesAfter: { present: finalCheck.presentCount, missing: finalCheck.missingCount },
    tablesStatus: {
      totalExpected: ALL_PLATFORM_TABLES.length,
      presentCount: finalCheck.presentCount,
      missingCount: finalCheck.missingCount,
      probeLatencyMs: finalCheck.probeLatencyMs,
    },
    executionTimeMs,
    logs,
    manualSqlRequired: !isFullySynced && !ddlSuccess,
  };
}

let bootstrapPromise: Promise<void> | null = null;

export async function ensureSupabaseSchemaBootstrapped(): Promise<void> {
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = (async () => {
    const readiness = getIntegrationReadiness();
    if (!readiness.supabaseDbReady) {
      return;
    }
    const pgConn = getPgConnectionStringFromEnv();
    try {
      console.log('⚡ Synchronisation automatique du schéma Supabase au démarrage...');
      const result = await executeDatabaseSync({
        pgConnectionString: pgConn || undefined,
        seedDefaults: true,
      });
      console.log(
        `✅ Base Supabase synchronisée : ${result.tablesStatus.presentCount}/${result.tablesStatus.totalExpected} tables prêtes (${result.executionTimeMs} ms).`,
      );
    } catch (err: any) {
      console.warn('⚠️ Synchronisation automatique Supabase reportée:', err?.message || err);
    }
  })();
  return bootstrapPromise;
}
