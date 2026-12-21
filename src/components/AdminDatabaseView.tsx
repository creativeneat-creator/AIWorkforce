import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  CloudUpload,
  Code2,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  FileArchive,
  HardDrive,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Play,
  Radio,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import { apiFetch, downloadAuthenticatedBinary, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';

export interface CloudflareStorageStatus {
  isConfigured: boolean;
  activeDriver: 'supabase' | 'cloudflare_r2';
  accountIdMasked?: string;
  bucketName?: string;
  publicUrl?: string;
  migrationCompleted: boolean;
  migrationStats?: {
    migratedAt: string;
    threadsCount: number;
    messagesCount: number;
    filesCount: number;
    totalBytes: number;
  };
  lastError?: string | null;
}

export interface DualStorageProviderSummary {
  id: 'backblaze_b2' | 'cloudflare_r2';
  label: string;
  enabled: boolean;
  isConfigured: boolean;
  source: 'admin_panel' | 'env' | 'none';
  bucketName?: string;
  publicUrl?: string;
  endpointOrAccountMasked?: string;
  region?: string;
  accessKeyMasked?: string;
}

export interface MigrationB2ToR2Stats {
  migratedAt: string;
  migratedCount: number;
  skippedCount: number;
  deletedFromB2Count: number;
  failedCount: number;
  totalBytes: number;
  sourceFreedBytes: number;
  errors: string[];
  switchedPrimaryToR2: boolean;
}

export interface DualStorageStatus {
  primaryProvider: 'backblaze_b2' | 'cloudflare_r2' | null;
  activeUploadProvider: 'backblaze_b2' | 'cloudflare_r2' | null;
  supabaseMediaBlocked: boolean;
  providers: {
    backblaze_b2: DualStorageProviderSummary;
    cloudflare_r2: DualStorageProviderSummary;
  };
  lastB2ToR2Migration?: MigrationB2ToR2Stats | null;
  legacyCloudflare: CloudflareStorageStatus;
}

interface ServerHealth {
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
    pgActiveSource?: string | null;
    pgIgnoredWarnings?: { name: string; reason: string }[];
    hasSupabaseAccessToken: boolean;
    hasGeminiKey: boolean;
    hasR2Storage: boolean;
    supabaseProjectRef: string | null;
  };
  responseTimes7d?: {
    date: string;
    requestCount: number;
    avgMs: number;
    p95Ms: number;
    errorCount: number;
  }[];
}

interface PgTestResult {
  ok: boolean;
  source: string;
  latencyMs: number;
  host?: string;
  database?: string;
  user?: string;
  version?: string;
  message: string;
  ignoredWarnings?: { name: string; reason: string }[];
}

interface TableStatusItem {
  table: string;
  category: string;
  status: 'present' | 'missing' | 'error';
  rowCount?: number;
  error?: string;
}

interface DatabaseStatus {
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

interface SyncExecutionResult {
  success: boolean;
  modeExecuted: 'direct_postgres_ddl' | 'supabase_management_api' | 'data_seeding_and_schema_probe';
  ddlExecuted: boolean;
  message: string;
  logs: string[];
  tablesStatus: {
    totalExpected: number;
    presentCount: number;
    missingCount: number;
    probeLatencyMs: number;
  };
  details: {
    defaultSettingsSeeded: boolean;
    defaultFaqsSeeded: number;
    defaultLocalPagesSeeded: number;
    securitySettingsSeeded: boolean;
  };
}

export interface AdminDatabaseViewProps {
  organizationId: string;
  onRefreshWorkspace?: () => void;
}

export const AdminDatabaseView: React.FC<AdminDatabaseViewProps> = ({
  organizationId,
  onRefreshWorkspace,
}) => {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [testingPg, setTestingPg] = useState(false);
  const [pgTestResult, setPgTestResult] = useState<PgTestResult | null>(null);
  const [serverHealth, setServerHealth] = useState<ServerHealth | null>(null);
  const [dbStatus, setDbStatus] = useState<DatabaseStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<SyncExecutionResult | null>(null);

  // Dual Storage (Backblaze B2 default + Cloudflare R2) State
  const [dualStatus, setDualStatus] = useState<DualStorageStatus | null>(null);
  const [cfStatus, setCfStatus] = useState<CloudflareStorageStatus | null>(null);
  const [cfLoading, setCfLoading] = useState(false);
  const [cfSaving, setCfSaving] = useState(false);
  const [b2Saving, setB2Saving] = useState(false);
  const [cfMigrating, setCfMigrating] = useState(false);
  const [b2Migrating, setB2Migrating] = useState(false);
  const [togglingProvider, setTogglingProvider] = useState<string | null>(null);
  const [cfMessage, setCfMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showCfForm, setShowCfForm] = useState(false);
  const [showB2Form, setShowB2Form] = useState(false);
  const [deleteB2SourceAfterMigrate, setDeleteB2SourceAfterMigrate] = useState(false);
  const [switchPrimaryAfterMigrate, setSwitchPrimaryAfterMigrate] = useState(true);
  // Cloudflare R2 form
  const [cfAccountId, setCfAccountId] = useState('');
  const [cfAccessKeyId, setCfAccessKeyId] = useState('');
  const [cfSecretAccessKey, setCfSecretAccessKey] = useState('');
  const [cfBucketName, setCfBucketName] = useState('aiworkforce-media');
  const [cfPublicUrl, setCfPublicUrl] = useState('');
  // Backblaze B2 form
  const [b2Endpoint, setB2Endpoint] = useState('https://s3.us-west-004.backblazeb2.com');
  const [b2Region, setB2Region] = useState('');
  const [b2KeyId, setB2KeyId] = useState('');
  const [b2AppKey, setB2AppKey] = useState('');
  const [b2BucketName, setB2BucketName] = useState('');
  const [b2PublicUrl, setB2PublicUrl] = useState('');

  // Sync inputs
  const [showOverrideInputs, setShowOverrideInputs] = useState(false);
  const [customPgUrl, setCustomPgUrl] = useState('');
  const [customMgmtToken, setCustomMgmtToken] = useState('');
  const [seedDefaults, setSeedDefaults] = useState(true);

  // SQL Script Viewer & Copy
  const [sqlScript, setSqlScript] = useState<string>('');
  const [showSqlViewer, setShowSqlViewer] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Table filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'present' | 'missing'>('all');

  const fetchStatus = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiFetch(`/api/admin/database/status?organizationId=${encodeURIComponent(organizationId)}`);
      if (res.error) {
        throw new Error(res.error);
      }
      setServerHealth(res.server);
      setDbStatus(res.database);
    } catch (err: any) {
      setError(err?.message || 'Erreur lors de la récupération de l’état de la base.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  const loadSqlScript = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/admin/database/sql-script?organizationId=${encodeURIComponent(organizationId)}`);
      if (res.sql) {
        setSqlScript(res.sql);
      }
    } catch (err) {
      console.error('Failed to load SQL script', err);
    }
  }, [organizationId]);

  const fetchCloudflareStatus = useCallback(async () => {
    try {
      setCfLoading(true);
      const res = await apiFetch<DualStorageStatus>(
        `/api/admin/storage/dual?organizationId=${encodeURIComponent(organizationId)}`
      );
      if (res && !('error' in (res as any))) {
        setDualStatus(res);
        setCfStatus(res.legacyCloudflare);
        if (res.providers.cloudflare_r2.bucketName) setCfBucketName(res.providers.cloudflare_r2.bucketName);
        if (res.providers.cloudflare_r2.publicUrl) setCfPublicUrl(res.providers.cloudflare_r2.publicUrl);
        if (res.providers.backblaze_b2.bucketName) setB2BucketName(res.providers.backblaze_b2.bucketName);
        if (res.providers.backblaze_b2.publicUrl) setB2PublicUrl(res.providers.backblaze_b2.publicUrl);
        if (res.providers.backblaze_b2.endpointOrAccountMasked) {
          setB2Endpoint(res.providers.backblaze_b2.endpointOrAccountMasked);
        }
        if (res.providers.backblaze_b2.region) setB2Region(res.providers.backblaze_b2.region);
      }
    } catch {
      // non-blocking
    } finally {
      setCfLoading(false);
    }
  }, [organizationId]);

  const handleSaveBackblaze = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!b2Endpoint.trim() || !b2KeyId.trim() || !b2AppKey.trim() || !b2BucketName.trim()) {
      setCfMessage({
        type: 'error',
        text: 'Veuillez renseigner les 4 champs obligatoires Backblaze B2 : Endpoint S3, Key ID, Application Key et Bucket.',
      });
      return;
    }
    try {
      setB2Saving(true);
      setCfMessage(null);
      const res = await apiFetch<DualStorageStatus>('/api/admin/storage/backblaze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          endpoint: b2Endpoint.trim(),
          region: b2Region.trim() || undefined,
          accessKeyId: b2KeyId.trim(),
          secretAccessKey: b2AppKey.trim(),
          bucketName: b2BucketName.trim(),
          publicUrl: b2PublicUrl.trim() || undefined,
        }),
      });
      if ((res as any)?.error) {
        throw new Error((res as any).error);
      }
      setDualStatus(res);
      setCfStatus(res.legacyCloudflare);
      setB2AppKey('');
      setShowB2Form(false);
      setCfMessage({
        type: 'success',
        text: 'Backblaze B2 validé et activé ! Tous les nouveaux médias lourds (images, logos, audios, vidéos) iront désormais sur Backblaze B2.',
      });
    } catch (err: any) {
      setCfMessage({
        type: 'error',
        text: err?.message || 'Erreur lors de la validation des identifiants Backblaze B2.',
      });
    } finally {
      setB2Saving(false);
    }
  };

  const handleToggleProvider = async (provider: 'backblaze_b2' | 'cloudflare_r2', enabled: boolean) => {
    try {
      setTogglingProvider(provider);
      setCfMessage(null);
      const res = await apiFetch<DualStorageStatus>('/api/admin/storage/provider-toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, provider, enabled }),
      });
      if ((res as any)?.error) throw new Error((res as any).error);
      setDualStatus(res);
      setCfStatus(res.legacyCloudflare);
      const label = provider === 'backblaze_b2' ? 'Backblaze B2' : 'Cloudflare R2';
      setCfMessage({
        type: 'success',
        text: `${label} est maintenant ${enabled ? 'activé' : 'désactivé'}.`,
      });
    } catch (err: any) {
      setCfMessage({
        type: 'error',
        text: err?.message || 'Impossible de modifier le statut du fournisseur.',
      });
    } finally {
      setTogglingProvider(null);
    }
  };

  const handleSetPrimaryProvider = async (provider: 'backblaze_b2' | 'cloudflare_r2') => {
    try {
      setTogglingProvider(`primary:${provider}`);
      setCfMessage(null);
      const res = await apiFetch<DualStorageStatus>('/api/admin/storage/primary-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, provider }),
      });
      if ((res as any)?.error) throw new Error((res as any).error);
      setDualStatus(res);
      setCfStatus(res.legacyCloudflare);
      setCfMessage({
        type: 'success',
        text: `Les nouveaux uploads iront désormais en priorité sur ${provider === 'backblaze_b2' ? 'Backblaze B2' : 'Cloudflare R2'}.`,
      });
    } catch (err: any) {
      setCfMessage({
        type: 'error',
        text: err?.message || 'Impossible de changer le fournisseur principal.',
      });
    } finally {
      setTogglingProvider(null);
    }
  };

  const handleMigrateB2ToR2 = async () => {
    try {
      await confirmAndRunAction(
        {
          title: 'Transférer les médias de Backblaze B2 vers Cloudflare R2',
          description: deleteB2SourceAfterMigrate
            ? 'Chaque fichier de Backblaze B2 sera copié sur Cloudflare R2, vérifié par empreinte SHA-256, puis SUPPRIMÉ de Backblaze B2 pour libérer l’espace.'
            : 'Chaque fichier de Backblaze B2 sera copié sur Cloudflare R2 et vérifié par empreinte SHA-256. Les copies B2 seront conservées par sécurité.',
          successMessage: 'Transfert Backblaze B2 → Cloudflare R2 terminé !',
        },
        async () => {
          setB2Migrating(true);
          setCfMessage(null);
          const res = await apiFetch<{ stats: MigrationB2ToR2Stats; status: DualStorageStatus }>(
            '/api/admin/storage/migrate-b2-to-r2',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                organizationId,
                deleteSource: deleteB2SourceAfterMigrate,
                switchPrimaryToR2: switchPrimaryAfterMigrate,
              }),
            },
          );
          if ((res as any)?.error) throw new Error((res as any).error);
          setDualStatus(res.status);
          setCfStatus(res.status.legacyCloudflare);
          const s = res.stats;
          setCfMessage({
            type: s.failedCount > 0 ? 'error' : 'success',
            text: `Transfert terminé : ${s.migratedCount} fichier(s) copié(s) (${(s.totalBytes / (1024 * 1024)).toFixed(2)} Mo)${s.deletedFromB2Count > 0 ? `, ${s.deletedFromB2Count} supprimé(s) de B2` : ''}${s.failedCount > 0 ? `, ${s.failedCount} erreur(s)` : ''}.`,
          });
        },
      );
    } catch (err: any) {
      if (!isActionCancelled(err)) {
        setCfMessage({
          type: 'error',
          text: err?.message || 'Erreur lors du transfert Backblaze B2 → Cloudflare R2.',
        });
      }
    } finally {
      setB2Migrating(false);
    }
  };

  const handleSaveCloudflare = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!cfAccountId.trim() || !cfAccessKeyId.trim() || !cfSecretAccessKey.trim() || !cfBucketName.trim()) {
      setCfMessage({
        type: 'error',
        text: 'Veuillez renseigner les 4 champs obligatoires : Account ID, Access Key, Secret Key et Bucket Name.',
      });
      return;
    }
    try {
      setCfSaving(true);
      setCfMessage(null);
      const res = await apiFetch('/api/admin/storage/cloudflare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          accountId: cfAccountId.trim(),
          accessKeyId: cfAccessKeyId.trim(),
          secretAccessKey: cfSecretAccessKey.trim(),
          bucketName: cfBucketName.trim(),
          publicUrl: cfPublicUrl.trim() || undefined,
        }),
      });
      if (res.error) {
        throw new Error(res.error);
      }
      setCfMessage({
        type: 'success',
        text: 'Clés Cloudflare R2 validées avec succès ! Le stockage est prêt pour la migration 1-clic.',
      });
      setCfSecretAccessKey('');
      setShowCfForm(false);
      await fetchCloudflareStatus();
    } catch (err: any) {
      setCfMessage({
        type: 'error',
        text: err?.message || 'Erreur lors de la validation des identifiants Cloudflare R2.',
      });
    } finally {
      setCfSaving(false);
    }
  };

  const handleMigrateToCloudflare = async () => {
    try {
      await confirmAndRunAction(
        {
          title: 'Migrer tous les chats et médias vers Cloudflare R2',
          description:
            'Cette action va compresser toutes les conversations (.json.gz) et copier tous les fichiers médias vers votre bucket Cloudflare R2. Dès la fin de la migration, le pilote R2 sera activé et Supabase ne recevra plus aucun nouveau chat, éliminant tout coût d’egress.',
          successMessage: 'Migration vers Cloudflare R2 achevée avec succès !',
        },
        async () => {
          setCfMigrating(true);
          setCfMessage(null);
          const res = await apiFetch('/api/admin/storage/migrate-to-cloudflare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ organizationId }),
          });
          if (res.error) {
            throw new Error(res.error);
          }
          const stats = res.stats;
          setCfMessage({
            type: 'success',
            text: `Migration réussie ! ${stats?.threadsCount || 0} conversations et ${stats?.filesCount || 0} médias transférés (${Math.round((stats?.totalBytes || 0) / 1024)} Ko compressés). Le pilote Cloudflare R2 est désormais actif à 100%.`,
          });
          await fetchCloudflareStatus();
        }
      );
    } catch (err: any) {
      if (!isActionCancelled(err)) {
        setCfMessage({
          type: 'error',
          text: err?.message || 'Erreur lors de la migration vers Cloudflare R2.',
        });
      }
    } finally {
      setCfMigrating(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    loadSqlScript();
    fetchCloudflareStatus();
  }, [fetchStatus, loadSqlScript, fetchCloudflareStatus]);

  const handleCopySql = async () => {
    try {
      await confirmAndRunAction(
        {
          title: `Copier le script SQL (${dbStatus?.totalExpectedTables || 77} tables)`,
          description: 'Confirmez la copie du script SQL de migration dans votre presse-papiers.',
          successMessage: 'Script SQL copié dans le presse-papiers.',
        },
        async () => {
          let textToCopy = sqlScript;
          if (!textToCopy) {
            const res = await apiFetch(`/api/admin/database/sql-script?organizationId=${encodeURIComponent(organizationId)}`);
            textToCopy = res.sql || '';
            setSqlScript(textToCopy);
          }
          await navigator.clipboard.writeText(textToCopy);
          setCopyFeedback(`Script SQL (${dbStatus?.totalExpectedTables || 77} tables) copié dans le presse-papier !`);
          setTimeout(() => setCopyFeedback(null), 3500);
        },
      );
    } catch (err) {
      if (isActionCancelled(err)) return;
      setCopyFeedback('Erreur lors de la copie du script.');
      setTimeout(() => setCopyFeedback(null), 3000);
    }
  };

  const handleDownloadSql = () => {
    void downloadAuthenticatedBinary(
      `/api/admin/database/sql-script?organizationId=${encodeURIComponent(organizationId)}&download=true`,
      '000_all_in_one_supabase_setup.sql',
    ).catch((err) => {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de télécharger le script SQL.');
    });
  };

  const handleExecuteSync = async () => {
    try {
      setSyncing(true);
      setError(null);
      setSyncResult(null);

      const body: any = {
        organizationId,
        seedDefaults,
      };
      if (customPgUrl.trim()) body.pgConnectionString = customPgUrl.trim();
      if (customMgmtToken.trim()) body.managementToken = customMgmtToken.trim();

      const res = await apiFetch('/api/admin/database/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.error) {
        throw new Error(res.error);
      }

      setSyncResult(res);
      await fetchStatus();
      if (onRefreshWorkspace) onRefreshWorkspace();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Échec de la synchronisation.');
    } finally {
      setSyncing(false);
    }
  };

  const handleTestPgConnection = async () => {
    try {
      setTestingPg(true);
      setError(null);
      const res = await apiFetch<PgTestResult>('/api/admin/database/test-connection', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          pgConnectionString: customPgUrl.trim() || undefined,
        }),
        confirmTitle: 'Tester la connexion PostgreSQL directe',
        confirmDescription:
          'Vérifier la connectivité TLS/SQL vers votre instance PostgreSQL (Supabase) avec l’URI détectée.',
        successMessage: 'Test PostgreSQL terminé.',
      });
      setPgTestResult(res);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setPgTestResult({
        ok: false,
        source: customPgUrl.trim() ? 'URL manuelle' : 'Environnement',
        latencyMs: 0,
        message: err?.message || 'Échec du test PostgreSQL.',
      });
    } finally {
      setTestingPg(false);
    }
  };

  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (d > 0) return `${d}j ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  };

  // Group tables by category
  const categories = Array.from(new Set((dbStatus?.tables || []).map((t) => t.category)));

  // Filter tables
  const filteredTables = (dbStatus?.tables || []).filter((tbl) => {
    const matchesCategory = selectedCategory === 'all' || tbl.category === selectedCategory;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'present' && tbl.status === 'present') ||
      (statusFilter === 'missing' && tbl.status !== 'present');
    const matchesSearch =
      !searchQuery.trim() ||
      tbl.table.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tbl.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesStatus && matchesSearch;
  });

  const heapPercentage = serverHealth
    ? Math.min(100, Math.round((serverHealth.memoryUsageMb.heapUsed / serverHealth.memoryUsageMb.heapTotal) * 100))
    : 0;

  const coveragePercent = dbStatus
    ? Math.round((dbStatus.presentTablesCount / (dbStatus.totalExpectedTables || 75)) * 100)
    : 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Top Banner / Header */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white rounded-2xl p-6 sm:p-8 shadow-xl border border-slate-700/60 relative overflow-hidden">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-1/4 -mb-16 w-60 h-60 bg-sky-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                <Database className="w-3.5 h-3.5 text-indigo-300" />
                Administration Système · Supabase & Base de données
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Serveur Actif
              </span>
              <span className="text-xs text-slate-400">
                Propriété du groupe Genuis Box · Développé par Genuis Box
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white">
              Base de données & Synchronisation Supabase
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Supervisez la santé en temps réel du serveur Node.js, l’intégrité des {dbStatus?.totalExpectedTables || 75} tables de la plateforme Geniis, et déclenchez la synchronisation automatique des schémas DDL et données par défaut en 1 clic.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={fetchStatus}
              disabled={loading || syncing}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-600 transition shadow-sm disabled:opacity-50"
              title="Rafraîchir les métriques serveur et statut tables"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Rafraîchir
            </button>

            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-sky-300 text-xs font-semibold border border-sky-500/30 transition shadow-sm"
              title="Copier le script SQL complet de migration pour le coller dans Supabase SQL Editor"
            >
              <Copy className="w-4 h-4" />
              Copier SQL ({dbStatus?.totalExpectedTables || 75} tables)
            </button>

            <button
              type="button"
              onClick={handleTestPgConnection}
              disabled={testingPg || syncing}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-amber-300 text-xs font-semibold border border-amber-500/30 transition shadow-sm disabled:opacity-50"
              title="Tester la connexion directe PostgreSQL avant de lancer la synchro"
            >
              <Zap className={`w-4 h-4 ${testingPg ? 'animate-pulse' : ''}`} />
              {testingPg ? 'Test SQL...' : 'Tester PostgreSQL'}
            </button>

            <button
              type="button"
              onClick={handleExecuteSync}
              disabled={syncing}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-semibold shadow-lg shadow-emerald-900/30 transition transform active:scale-95 disabled:opacity-60"
            >
              {syncing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Synchronisation en cours...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Exécuter Synchro
                </>
              )}
            </button>
          </div>
        </div>

        {copyFeedback && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in slide-in-from-top-1">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{copyFeedback}</span>
          </div>
        )}

        {pgTestResult && (
          <div
            className={`mt-4 p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
              pgTestResult.ok
                ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-200'
                : 'bg-amber-950/80 border-amber-500/50 text-amber-200'
            }`}
          >
            <div className="space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                {pgTestResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                Test PostgreSQL ({pgTestResult.source}) : {pgTestResult.message}
              </div>
              {pgTestResult.version && (
                <div className="text-[11px] opacity-85 font-mono">
                  {pgTestResult.version} · Base: {pgTestResult.database} · Utilisateur: {pgTestResult.user} · Latence: {pgTestResult.latencyMs} ms
                </div>
              )}
            </div>
            <button type="button" onClick={() => setPgTestResult(null)} className="text-xs opacity-75 hover:opacity-100">
              Fermer
            </button>
          </div>
        )}

        {serverHealth?.environment.pgIgnoredWarnings && serverHealth.environment.pgIgnoredWarnings.length > 0 && (
          <div className="mt-4 p-3 rounded-xl bg-sky-950/70 border border-sky-500/40 text-sky-200 text-xs flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Détection intelligente PostgreSQL :</span>{' '}
              {serverHealth.environment.pgIgnoredWarnings.map((w) => `${w.name} (${w.reason})`).join(' · ')} —{' '}
              {serverHealth.environment.pgActiveSource
                ? `utilisation automatique de ${serverHealth.environment.pgActiveSource}.`
                : 'renseignez DATABASE_URL au format postgresql://.'}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-950/80 border border-red-500/50 text-red-200 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
            <div className="space-y-1">
              <span className="font-semibold">Notification Système :</span>
              <p>{error}</p>
            </div>
          </div>
        )}
      </div>

      {/* Synchronisation Result Banner (if just executed) */}
      {syncResult && (
        <div
          className={`p-5 rounded-2xl border transition shadow-md ${
            syncResult.success
              ? 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
              : 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  syncResult.success
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-600 text-white'
                }`}
              >
                {syncResult.success ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Résultat de l’exécution Synchro : {syncResult.message}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Mode : <span className="font-semibold text-slate-800 dark:text-slate-200">{syncResult.modeExecuted}</span> · DDL Exécuté : {syncResult.ddlExecuted ? 'Oui' : 'Contrôle & Injection'} · Tables détectées : {syncResult.tablesStatus.presentCount}/{syncResult.tablesStatus.totalExpected}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSyncResult(null)}
              className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 self-start sm:self-auto"
            >
              Fermer
            </button>
          </div>

          {syncResult.logs && syncResult.logs.length > 0 && (
            <div className="mt-3 bg-slate-950 text-slate-200 rounded-xl p-3 text-xs font-mono space-y-1 max-h-48 overflow-y-auto border border-slate-800">
              <div className="text-[10px] text-slate-400 border-b border-slate-800 pb-1 mb-1 font-sans flex items-center gap-1.5">
                <Terminal className="w-3 h-3 text-sky-400" />
                Journal d’exécution console :
              </div>
              {syncResult.logs.map((line, idx) => (
                <div
                  key={idx}
                  className={`leading-relaxed ${
                    line.includes('[Erreur') || line.includes('Échec')
                      ? 'text-red-400'
                      : line.includes('[PostgreSQL]') || line.includes('succès')
                      ? 'text-emerald-400'
                      : line.includes('[Info')
                      ? 'text-sky-300'
                      : 'text-slate-300'
                  }`}
                >
                  {line}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main 2-Column Grid: Server Health & Database Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Server Health & Environment */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/50 flex items-center justify-center text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800">
                <Server className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  État du Serveur Node.js
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Santé système, mémoire, environnement & connecteurs
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              En ligne
            </span>
          </div>

          {serverHealth ? (
            <div className="space-y-4">
              {/* Quick Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Code2 className="w-3 h-3 text-sky-500" />
                    Runtime
                  </div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                    Node {serverHealth.nodeVersion}
                  </div>
                  <div className="text-[10px] text-slate-400">{serverHealth.platform} ({serverHealth.arch})</div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-indigo-500" />
                    Uptime
                  </div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                    {formatUptime(serverHealth.uptimeSeconds)}
                  </div>
                  <div className="text-[10px] text-slate-400">Serveur actif</div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Cpu className="w-3 h-3 text-emerald-500" />
                    CPU
                  </div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                    {serverHealth.cpuCount} cœurs
                  </div>
                  <div className="text-[10px] text-slate-400">Multi-tâches</div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <HardDrive className="w-3 h-3 text-amber-500" />
                    Mémoire RSS
                  </div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                    {serverHealth.memoryUsageMb.rss} Mo
                  </div>
                  <div className="text-[10px] text-slate-400">Heap: {serverHealth.memoryUsageMb.heapUsed} Mo</div>
                </div>
              </div>

              {/* Memory Bar */}
              <div className="space-y-1.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">Consommation Heap V8</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {serverHealth.memoryUsageMb.heapUsed} Mo / {serverHealth.memoryUsageMb.heapTotal} Mo ({heapPercentage}%)
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      heapPercentage > 85 ? 'bg-red-500' : heapPercentage > 60 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${heapPercentage}%` }}
                  />
                </div>
              </div>

              {/* Environment Checklist */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Services & Variables d’Environnement :
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-slate-400" />
                      Supabase URL
                    </span>
                    {serverHealth.environment.hasSupabaseUrl ? (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Connecté
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400">Non renseigné</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                      Service Role Key
                    </span>
                    {serverHealth.environment.hasSupabaseServiceRole ? (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Présente
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400">Non renseignée</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-slate-400" />
                      Direct PostgreSQL (DDL)
                    </span>
                    {serverHealth.environment.hasPgConnectionString ? (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> {serverHealth.environment.pgActiveSource || 'Configuré'}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">Optionnel (URL UI)</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-slate-400" />
                      Gemini Multimodal IA
                    </span>
                    {serverHealth.environment.hasGeminiKey ? (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Opérationnel
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400">Inactif</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400">Chargement des métriques serveur...</div>
          )}
        </div>

        {/* Card 2: Database Health & Supabase Probing */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  État de la Base de Données Supabase
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  PostgREST, {dbStatus?.totalExpectedTables || 75} tables plateformes et synchronisation
                </p>
              </div>
            </div>
            {dbStatus && (
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 ${
                  dbStatus.isFullySynced
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                }`}
              >
                {dbStatus.isFullySynced ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    100% Synchronisé
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                    {dbStatus.missingTablesCount} tables en attente
                  </>
                )}
              </span>
            )}
          </div>

          {dbStatus ? (
            <div className="space-y-4">
              {/* Probing Latency & Mode */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Mode Persistance</div>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-1 capitalize truncate">
                    {dbStatus.mode === 'supabase_postgres' ? 'Supabase PostgREST' : 'Mode Résilient'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {dbStatus.configured ? 'Base Supabase liée' : 'Mémoire isolée'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Temps de Réponse</div>
                  <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {dbStatus.probeLatencyMs} ms
                  </div>
                  <div className="text-[10px] text-slate-400">Sonde PostgREST</div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Tables Présentes</div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                    {dbStatus.presentTablesCount} / {dbStatus.totalExpectedTables}
                  </div>
                  <div className="text-[10px] text-slate-400">{coveragePercent}% couverture</div>
                </div>
              </div>

              {/* Progress Coverage Bar */}
              <div className="space-y-1.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">Déploiement des {dbStatus?.totalExpectedTables || 75} Tables</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {dbStatus.presentTablesCount} actives · {dbStatus.missingTablesCount} en attente
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      coveragePercent === 100
                        ? 'bg-emerald-500'
                        : coveragePercent > 50
                        ? 'bg-sky-500'
                        : 'bg-amber-500'
                    }`}
                    style={{ width: `${coveragePercent}%` }}
                  />
                </div>
              </div>

              {/* Direct DDL Execution Accordion */}
              <div className="p-3.5 rounded-xl border border-indigo-100 dark:border-indigo-950/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Options de Synchronisation & Connexion DDL
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOverrideInputs(!showOverrideInputs)}
                    className="text-xs text-indigo-600 dark:text-indigo-400 font-medium hover:underline flex items-center gap-1"
                  >
                    {showOverrideInputs ? 'Masquer' : 'Paramètres avancés'}
                    {showOverrideInputs ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {showOverrideInputs && (
                  <div className="space-y-3 pt-2 border-t border-indigo-200/50 dark:border-indigo-900/50 text-xs animate-in fade-in">
                    <div>
                      <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                        URL de Connexion Directe PostgreSQL (optionnelle pour DDL instantané) :
                      </label>
                      <input
                        type="password"
                        placeholder="postgres://postgres.[ref]:[mdp]@aws-0-[region].pooler.supabase.com:6543/postgres"
                        value={customPgUrl}
                        onChange={(e) => setCustomPgUrl(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                        Trouvable dans Supabase Dashboard → Settings → Database → Connection string (URI).
                      </p>
                    </div>

                    <div>
                      <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                        Jeton d'accès API Supabase Management (sbp_...) :
                      </label>
                      <input
                        type="password"
                        placeholder="sbp_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        value={customMgmtToken}
                        onChange={(e) => setCustomMgmtToken(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        id="seedDefaultsCheck"
                        checked={seedDefaults}
                        onChange={(e) => setSeedDefaults(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <label htmlFor="seedDefaultsCheck" className="text-slate-700 dark:text-slate-300 font-medium">
                        Injecter les données par défaut (Site, 500+ Avatars, SEO, FAQs, Sécurité)
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400">Chargement de l’état de la base...</div>
          )}
        </div>
      </div>

      {/* Dual External Object Storage: Backblaze B2 (default) & Cloudflare R2 */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 flex items-center justify-center text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 shadow-2xs">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Stockage Médias Externe · Backblaze B2 &amp; Cloudflare R2
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aucun média lourd (images, logos, audios, vidéos, PDF) ne va dans Supabase. Backblaze B2 est actif par défaut, transfert vérifié vers Cloudflare R2 en 1 clic.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dualStatus?.activeUploadProvider === 'backblaze_b2' ? (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-rose-500" />
                Uploads actifs : Backblaze B2
              </span>
            ) : dualStatus?.activeUploadProvider === 'cloudflare_r2' ? (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-emerald-500" />
                Uploads actifs : Cloudflare R2
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                En attente de clés B2 ou R2
              </span>
            )}
          </div>
        </div>

        {cfMessage && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
              cfMessage.type === 'success'
                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50/80 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
            }`}
          >
            {cfMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span className="flex-1">{cfMessage.text}</span>
            <button
              type="button"
              onClick={() => setCfMessage(null)}
              className="text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* Dual Provider Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Backblaze B2 Card */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-rose-500" />
                  Backblaze B2 (Défaut)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Bucket : <span className="font-mono text-slate-700 dark:text-slate-200">{dualStatus?.providers.backblaze_b2.bucketName || 'Non configuré'}</span>
                  {dualStatus?.providers.backblaze_b2.region ? ` (${dualStatus.providers.backblaze_b2.region})` : ''}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                  Clé : {dualStatus?.providers.backblaze_b2.accessKeyMasked || 'En attente'}
                  {dualStatus?.providers.backblaze_b2.publicUrl ? ` · CDN : ${dualStatus.providers.backblaze_b2.publicUrl}` : ' · URL signée directe (sans domaine)'}
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${
                  dualStatus?.providers.backblaze_b2.enabled
                    ? dualStatus?.providers.backblaze_b2.isConfigured
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                    : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                }`}
              >
                {dualStatus?.providers.backblaze_b2.enabled
                  ? dualStatus?.providers.backblaze_b2.isConfigured
                    ? 'Activé & prêt'
                    : 'Activé (clés à ajouter)'
                  : 'Désactivé'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={togglingProvider === 'backblaze_b2'}
                onClick={() => handleToggleProvider('backblaze_b2', !(dualStatus?.providers.backblaze_b2.enabled ?? true))}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                  dualStatus?.providers.backblaze_b2.enabled
                    ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {dualStatus?.providers.backblaze_b2.enabled ? 'Désactiver Backblaze' : 'Activer Backblaze'}
              </button>

              {dualStatus?.providers.backblaze_b2.isConfigured && dualStatus?.primaryProvider !== 'backblaze_b2' && (
                <button
                  type="button"
                  disabled={togglingProvider === 'primary:backblaze_b2'}
                  onClick={() => handleSetPrimaryProvider('backblaze_b2')}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold"
                >
                  Définir comme principal
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowB2Form(!showB2Form)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
              >
                <KeyRound className="w-3 h-3 text-rose-500" />
                {showB2Form ? 'Masquer clés B2' : 'Configurer B2'}
              </button>
            </div>
          </div>

          {/* Cloudflare R2 Card */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-orange-500" />
                  Cloudflare R2
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Bucket : <span className="font-mono text-slate-700 dark:text-slate-200">{dualStatus?.providers.cloudflare_r2.bucketName || 'Non configuré'}</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                  Compte : {dualStatus?.providers.cloudflare_r2.endpointOrAccountMasked || 'En attente de clés'}
                  {dualStatus?.providers.cloudflare_r2.publicUrl ? ` · CDN : ${dualStatus.providers.cloudflare_r2.publicUrl}` : ''}
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${
                  dualStatus?.providers.cloudflare_r2.enabled
                    ? dualStatus?.providers.cloudflare_r2.isConfigured
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                    : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                }`}
              >
                {dualStatus?.providers.cloudflare_r2.enabled
                  ? dualStatus?.providers.cloudflare_r2.isConfigured
                    ? 'Activé & prêt'
                    : 'Activé (clés à ajouter)'
                  : 'Désactivé (réserve)'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={togglingProvider === 'cloudflare_r2'}
                onClick={() => handleToggleProvider('cloudflare_r2', !(dualStatus?.providers.cloudflare_r2.enabled ?? false))}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                  dualStatus?.providers.cloudflare_r2.enabled
                    ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {dualStatus?.providers.cloudflare_r2.enabled ? 'Désactiver Cloudflare' : 'Activer Cloudflare'}
              </button>

              {dualStatus?.providers.cloudflare_r2.isConfigured && dualStatus?.primaryProvider !== 'cloudflare_r2' && (
                <button
                  type="button"
                  disabled={togglingProvider === 'primary:cloudflare_r2'}
                  onClick={() => handleSetPrimaryProvider('cloudflare_r2')}
                  className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-semibold"
                >
                  Définir comme principal
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowCfForm(!showCfForm)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
              >
                <KeyRound className="w-3 h-3 text-orange-500" />
                {showCfForm ? 'Masquer clés R2' : 'Configurer R2'}
              </button>
            </div>
          </div>
        </div>

        {/* Backblaze B2 -> Cloudflare R2 Verified Transfer Action Box */}
        <div className="p-4 rounded-xl border border-orange-200/80 dark:border-orange-950/60 bg-gradient-to-r from-rose-50/60 via-amber-50/40 to-orange-50/60 dark:from-rose-950/20 dark:via-amber-950/10 dark:to-orange-950/20 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <CloudUpload className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                Transférer les médias : Backblaze B2 → Cloudflare R2
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                Copie chaque fichier depuis Backblaze B2 vers Cloudflare R2 avec vérification d’intégrité SHA-256, met à jour la référence en base sans casser aucun lien, et libère optionnellement l’espace sur Backblaze.
              </p>
            </div>

            <button
              type="button"
              disabled={
                b2Migrating ||
                !dualStatus?.providers.backblaze_b2.isConfigured ||
                !dualStatus?.providers.cloudflare_r2.isConfigured
              }
              onClick={handleMigrateB2ToR2}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 hover:from-rose-700 hover:to-orange-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              {b2Migrating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Transfert B2 → R2 en cours...
                </>
              ) : (
                <>
                  <ArrowRight className="w-4 h-4" />
                  Transférer B2 → Cloudflare R2
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={switchPrimaryAfterMigrate}
                onChange={(e) => setSwitchPrimaryAfterMigrate(e.target.checked)}
                className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              Basculer les nouveaux uploads vers Cloudflare R2 après le transfert
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteB2SourceAfterMigrate}
                onChange={(e) => setDeleteB2SourceAfterMigrate(e.target.checked)}
                className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              Supprimer les fichiers sources de Backblaze après vérification SHA-256
            </label>
          </div>

          {dualStatus?.lastB2ToR2Migration && (
            <div className="text-[11px] text-slate-600 dark:text-slate-400 border-t border-orange-200/60 dark:border-orange-900/40 pt-2">
              Dernier transfert ({new Date(dualStatus.lastB2ToR2Migration.migratedAt).toLocaleString('fr-FR')}) :{' '}
              <strong>{dualStatus.lastB2ToR2Migration.migratedCount}</strong> fichier(s) copié(s) (
              {(dualStatus.lastB2ToR2Migration.totalBytes / (1024 * 1024)).toFixed(2)} Mo)
              {dualStatus.lastB2ToR2Migration.deletedFromB2Count > 0
                ? ` · ${dualStatus.lastB2ToR2Migration.deletedFromB2Count} supprimé(s) de B2`
                : ''}
              {dualStatus.lastB2ToR2Migration.failedCount > 0
                ? ` · ${dualStatus.lastB2ToR2Migration.failedCount} échec(s)`
                : ''}
            </div>
          )}
        </div>

        {/* Backblaze B2 Credentials Form */}
        {showB2Form && (
          <form
            onSubmit={handleSaveBackblaze}
            className="p-4 rounded-xl border border-rose-200/80 dark:border-rose-900/50 bg-slate-50/70 dark:bg-slate-800/40 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-rose-500" />
                Identifiants &amp; Bucket Backblaze B2 (S3 Compatible)
              </span>
              <span className="text-[11px] text-slate-400">
                Console Backblaze → Buckets &amp; Application Keys
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  Endpoint S3 Backblaze <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="https://s3.eu-central-003.backblazeb2.com"
                  value={b2Endpoint}
                  onChange={(e) => setB2Endpoint(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  Nom du Bucket B2 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="ex: geniis-media-b2"
                  value={b2BucketName}
                  onChange={(e) => setB2BucketName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  B2 Key ID (Access Key) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="ex: 003a1b2c3d4e5f..."
                  value={b2KeyId}
                  onChange={(e) => setB2KeyId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  B2 Application Key (Secret) <span className="text-red-500">*</span>
                </label>
                <input
                  type="password"
                  placeholder="Jamais affichée en clair"
                  value={b2AppKey}
                  onChange={(e) => setB2AppKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  URL Publique / Domaine CDN Cloudflare devant B2 (Optionnel — à remplir quand tu auras un domaine)
                </label>
                <input
                  type="url"
                  placeholder="ex: https://media.ton-domaine.com"
                  value={b2PublicUrl}
                  onChange={(e) => setB2PublicUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowB2Form(false)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold"
              >
                Fermer
              </button>
              <button
                type="submit"
                disabled={b2Saving}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {b2Saving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Validation B2...
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Tester &amp; Enregistrer Backblaze B2
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Cloudflare Credentials Form */}
        {showCfForm && (
          <form
            onSubmit={handleSaveCloudflare}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 space-y-4 text-xs studio-enter"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-orange-500" />
                Identifiants &amp; Bucket Cloudflare R2
              </span>
              <span className="text-[11px] text-slate-400">
                dash.cloudflare.com → R2 Object Storage → Manage R2 API Tokens
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  Cloudflare Account ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="ex: 7a8b9c1d2e3f405162738495a6b7c8d9"
                  value={cfAccountId}
                  onChange={(e) => setCfAccountId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  Nom du Bucket R2 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="ex: aiworkforce-media"
                  value={cfBucketName}
                  onChange={(e) => setCfBucketName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  R2 Access Key ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="ex: 9c4b1a8d2e5f60718293a4b5c6d7e8f9"
                  value={cfAccessKeyId}
                  onChange={(e) => setCfAccessKeyId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  R2 Secret Access Key <span className="text-red-500">*</span>
                </label>
                <input
                  type="password"
                  placeholder="Jamais affichée en clair"
                  value={cfSecretAccessKey}
                  onChange={(e) => setCfSecretAccessKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  URL Publique du Bucket R2 (Optionnelle)
                </label>
                <input
                  type="url"
                  placeholder="ex: https://pub-xxxxxxxx.r2.dev ou https://media.mon-domaine.com"
                  value={cfPublicUrl}
                  onChange={(e) => setCfPublicUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCfForm(false)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold"
              >
                Fermer
              </button>
              <button
                type="submit"
                disabled={cfSaving}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {cfSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Validation de l'accès R2...
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Tester &amp; Enregistrer Cloudflare R2
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Optional legacy chat archive migration */}
        {dualStatus?.providers.cloudflare_r2.isConfigured && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Archiver également les conversations compressées (.json.gz) vers Cloudflare R2 :</span>
            <button
              type="button"
              disabled={cfMigrating}
              onClick={handleMigrateToCloudflare}
              className="px-3 py-1.5 rounded-lg border border-orange-200 dark:border-orange-900 bg-orange-50/70 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {cfMigrating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileArchive className="w-3.5 h-3.5" />}
              Archiver chats vers R2
            </button>
          </div>
        )}
      </div>

      {/* 7-Day Server Response Latency Telemetry */}
      {serverHealth?.responseTimes7d && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Temps de réponse moyens du serveur (7 derniers jours)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Latence HTTP réelle mesurée sur les requêtes API (moyenne, P95 et volume quotidien)
                </p>
              </div>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {serverHealth.responseTimes7d.reduce((acc, d) => acc + d.requestCount, 0)} requêtes mesurées
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {(() => {
              const rows = serverHealth.responseTimes7d || [];
              const maxAvg = Math.max(10, ...rows.map((r) => r.p95Ms || r.avgMs || 0));
              return rows.map((day) => {
                const heightPct = day.requestCount > 0 ? Math.max(12, Math.round((day.avgMs / maxAvg) * 100)) : 6;
                return (
                  <div
                    key={day.date}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div className="font-mono text-[11px] text-slate-500">{day.date.slice(5)}</div>
                    <div className="h-16 flex items-end gap-1.5 pt-1">
                      <div
                        className={`w-full rounded-t transition-all ${
                          day.avgMs > 600
                            ? 'bg-amber-500'
                            : day.requestCount > 0
                              ? 'bg-emerald-500'
                              : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                        style={{ height: `${heightPct}%` }}
                        title={`Moyenne ${day.avgMs} ms · P95 ${day.p95Ms} ms`}
                      />
                    </div>
                    <div className="space-y-0.5">
                      <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {day.requestCount > 0 ? `${day.avgMs} ms` : '—'}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        P95: {day.requestCount > 0 ? `${day.p95Ms}ms` : '—'} · {day.requestCount} req
                      </div>
                      {day.errorCount > 0 && (
                        <div className="text-[10px] text-red-600 dark:text-red-400 font-mono">
                          {day.errorCount} err 5xx
                        </div>
                      )}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* SQL Migration Script Hub Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/50 flex items-center justify-center text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800">
              <Code2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Script SQL Complet Idempotent · {dbStatus?.totalExpectedTables || 75} Tables Supabase
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Fichier unique : <span className="font-mono text-purple-600 dark:text-purple-400">000_all_in_one_supabase_setup.sql</span> (Tables, RLS, Indexes, Triggers, Notifications Schema Cache)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSqlViewer(!showSqlViewer)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
            >
              {showSqlViewer ? 'Masquer aperçu' : 'Voir le script SQL'}
              {showSqlViewer ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold transition"
            >
              <Copy className="w-3.5 h-3.5" />
              Copier tout le SQL
            </button>

            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5" />
              Télécharger .sql
            </button>
          </div>
        </div>

        {/* 3 Steps Guide for manual Supabase dashboard run */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold">1</span>
              Copier le Script
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Cliquez sur le bouton "Copier tout le SQL" ci-dessus pour récupérer les {dbStatus?.totalExpectedTables || 75} définitions complètes.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold">2</span>
              Ouvrir Supabase SQL Editor
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Rendez-vous dans votre projet Supabase → Section <strong>SQL Editor</strong> → Collez le script et cliquez sur <strong>Run</strong>.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold">3</span>
              Exécuter Synchro
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Revenez sur cette page et cliquez sur "Exécuter Synchro" ou "Rafraîchir" : toutes les tables passent au vert.
            </p>
          </div>
        </div>

        {/* Collapsible SQL Viewer */}
        {showSqlViewer && (
          <div className="pt-2 animate-in fade-in">
            <div className="bg-slate-950 text-slate-200 rounded-xl p-4 font-mono text-xs max-h-96 overflow-y-auto border border-slate-800 space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-[11px] text-slate-400">
                <span>000_all_in_one_supabase_setup.sql ({sqlScript ? `${Math.round(sqlScript.length / 1024)} Ko` : 'Chargement...'})</span>
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="text-sky-400 hover:text-sky-300 font-sans flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" />
                  Copier
                </button>
              </div>
              <pre className="whitespace-pre-wrap leading-relaxed select-all">
                {sqlScript || 'Chargement du contenu SQL...'}
              </pre>
            </div>
          </div>
        )}
      </div>

      {/* 57 Platform Tables Explorer */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Inventaire Détaillé des {dbStatus?.totalExpectedTables || 75} Tables Plateforme
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Filtrage par domaine métier, statut de présence et compteurs de lignes
              </p>
            </div>
          </div>

          {/* Search Bar & Status Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px]">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Rechercher une table..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-medium transition ${
                  statusFilter === 'all'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Toutes ({dbStatus?.totalExpectedTables || 75})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('present')}
                className={`px-3 py-1.5 rounded-lg font-medium transition ${
                  statusFilter === 'present'
                    ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                Présentes ({dbStatus?.presentTablesCount || 0})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('missing')}
                className={`px-3 py-1.5 rounded-lg font-medium transition ${
                  statusFilter === 'missing'
                    ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                En attente ({dbStatus?.missingTablesCount || 0})
              </button>
            </div>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1 rounded-full text-xs font-medium transition ${
              selectedCategory === 'all'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Toutes les catégories
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                selectedCategory === cat
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Tables Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
          {filteredTables.map((tbl) => {
            const isPresent = tbl.status === 'present';
            return (
              <div
                key={tbl.table}
                className={`p-3.5 rounded-xl border transition-all ${
                  isPresent
                    ? 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-emerald-500/50'
                    : 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    public.{tbl.table}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                      isPresent
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {isPresent ? 'Présente' : 'En attente'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                  <span className="truncate">{tbl.category}</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300 shrink-0">
                    {isPresent
                      ? typeof tbl.rowCount === 'number'
                        ? `${tbl.rowCount} ligne${tbl.rowCount > 1 ? 's' : ''}`
                        : 'Active'
                      : 'Fallback mémoire'}
                  </span>
                </div>

                {!isPresent && (
                  <div className="mt-2 text-[10px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>Créée lors de l'exécution du script SQL</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {filteredTables.length === 0 && (
          <div className="text-center py-10 text-xs text-slate-500 dark:text-slate-400">
            Aucune table ne correspond aux critères sélectionnés.
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDatabaseView;
