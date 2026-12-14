import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import pg from 'pg';
import {
  extractSupabaseProjectRef,
  getIntegrationReadiness,
  getPgConnectionStringFromEnv,
  getSupabaseAdmin,
  getSupabaseConfig,
} from './supabase.ts';
import { siteSeoStore } from './siteSeoStore.ts';
import { authSecurityStore } from './authSecurityStore.ts';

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
    category: 'Entreprise & RH (4 tables)',
    tables: ['job_positions', 'agent_assignments', 'workforce_movements', 'avatar_profiles'],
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
];

export const ALL_PLATFORM_TABLES: string[] = PLATFORM_TABLE_CATEGORIES.flatMap((c) => c.tables);

export interface TableStatusItem {
  table: string;
  category: string;
  status: 'present' | 'missing' | 'error';
  rowCount?: number;
  error?: string;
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
  environment: {
    nodeEnv: string;
    hasSupabaseUrl: boolean;
    hasSupabaseServiceRole: boolean;
    hasSupabaseAnonKey: boolean;
    hasPgConnectionString: boolean;
    hasSupabaseAccessToken: boolean;
    hasGeminiKey: boolean;
    hasR2Storage: boolean;
    supabaseProjectRef: string | null;
  };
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
  const pgConn = getPgConnectionStringFromEnv();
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
    environment: {
      nodeEnv: process.env.NODE_ENV || 'development',
      hasSupabaseUrl: Boolean(supa.url),
      hasSupabaseServiceRole: Boolean(supa.serviceRoleKey),
      hasSupabaseAnonKey: Boolean(supa.anonKey),
      hasPgConnectionString: Boolean(pgConn),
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
          .select('*', { count: 'exact' })
          .limit(1);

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

export async function executeDatabaseSync(params: SyncExecutionParams = {}): Promise<SyncExecutionResult> {
  const start = Date.now();
  const logs: string[] = [];
  logs.push(`[${new Date().toISOString()}] Démarrage de la synchronisation de base de données...`);

  const initialCheck = await checkAllTablesStatus();
  logs.push(
    `[Diagnostic initial] Tables détectées : ${initialCheck.presentCount}/${ALL_PLATFORM_TABLES.length} (Manquantes : ${initialCheck.missingCount})`,
  );

  const sqlScript = await getAllInOneSqlScript();
  logs.push(`[Script SQL] 000_all_in_one_supabase_setup.sql chargé (${sqlScript.length} octets).`);

  const supa = getSupabaseConfig();
  const envPgUrl = getPgConnectionStringFromEnv();
  const targetPgUrl = (params.pgConnectionString?.trim() || envPgUrl).trim();
  const envMgmtToken = (process.env.SUPABASE_ACCESS_TOKEN || '').trim();
  const targetMgmtToken = (params.managementToken?.trim() || envMgmtToken).trim();
  const projectRef = extractSupabaseProjectRef(supa.url);

  let modeExecuted: SyncExecutionResult['modeExecuted'] = 'data_seeding_and_schema_probe';
  let ddlSuccess = false;

  // 1. Direct Postgres execution
  if (targetPgUrl) {
    if (!targetPgUrl.startsWith('postgres://') && !targetPgUrl.startsWith('postgresql://')) {
      throw new Error('L’URL de connexion PostgreSQL doit commencer par postgres:// ou postgresql://');
    }
    logs.push('[Exécution DDL] Tentative d’exécution directe via client PostgreSQL natif...');
    const isLocalhost = targetPgUrl.includes('localhost') || targetPgUrl.includes('127.0.0.1');
    const client = new pg.Client({
      connectionString: targetPgUrl,
      ssl: isLocalhost ? false : { rejectUnauthorized: false },
      connectionTimeoutMillis: 15000,
    });

    try {
      await client.connect();
      logs.push('[PostgreSQL] Connexion établie avec succès au serveur de base de données.');
      await client.query(sqlScript);
      logs.push('[PostgreSQL] Migration SQL exécutée avec succès (57 tables, index, RLS & triggers).');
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
      await client.end().catch(() => null);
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
