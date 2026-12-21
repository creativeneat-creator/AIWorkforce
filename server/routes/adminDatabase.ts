import express, { type Response } from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  executeDatabaseSync,
  getAllInOneSqlScript,
  getDatabaseStatusSummary,
  getServerHealth,
  testDatabaseConnection,
} from '../services/databaseSyncService.ts';

export const adminDatabaseRouter = express.Router();

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || 'preview-user';
}

async function requireAdmin(req: AuthenticatedRequest, orgId?: string) {
  const userId = getActorId(req);
  const email = (req.authUser?.email || '').toLowerCase();
  const demoKey = req.platformSession?.demoKey;

  if (
    email === 'demo.entreprise@workforce.demo' ||
    email === 'demo.particulier@workforce.demo' ||
    demoKey === 'enterprise' ||
    demoKey === 'individual'
  ) {
    throw new Error('Espace réservé exclusivement aux administrateurs de la plateforme.');
  }

  if (!req.isPreviewSession && req.authUser && orgId) {
    await repository.assertOrganizationAccess(req.authUser.id, orgId);
  }
  await repository.assertAdminAuthority(userId, orgId || 'preview-org-default');
}

// GET /api/admin/database/status
adminDatabaseRouter.get('/admin/database/status', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
    await requireAdmin(req, orgId);

    const [server, database] = await Promise.all([
      getServerHealth(),
      getDatabaseStatusSummary(),
    ]);

    res.json({ server, database });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé au panneau base de données.' });
  }
});

// POST /api/admin/database/test-connection
adminDatabaseRouter.post('/admin/database/test-connection', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { organizationId, pgConnectionString } = req.body || {};
    await requireAdmin(req, organizationId ? String(organizationId) : undefined);

    const result = await testDatabaseConnection(
      typeof pgConnectionString === 'string' ? pgConnectionString.trim() : undefined,
    );
    res.status(200).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors du test de connexion PostgreSQL.' });
  }
});

// GET /api/admin/database/sql-script
adminDatabaseRouter.get('/admin/database/sql-script', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
    await requireAdmin(req, orgId);

    const sql = await getAllInOneSqlScript();
    const download = req.query.download === 'true';

    if (download) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="000_all_in_one_supabase_setup.sql"');
      res.send(sql);
      return;
    }

    res.json({
      filename: '000_all_in_one_supabase_setup.sql',
      sql,
      bytes: Buffer.byteLength(sql, 'utf-8'),
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Impossible de récupérer le script SQL.' });
  }
});

// POST /api/admin/database/sync
adminDatabaseRouter.post('/admin/database/sync', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { organizationId, pgConnectionString, managementToken, seedDefaults } = req.body || {};
    await requireAdmin(req, organizationId ? String(organizationId) : undefined);

    const result = await executeDatabaseSync({
      pgConnectionString: typeof pgConnectionString === 'string' ? pgConnectionString.trim() : undefined,
      managementToken: typeof managementToken === 'string' ? managementToken.trim() : undefined,
      seedDefaults: Boolean(seedDefaults ?? true),
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la synchronisation de la base de données.' });
  }
});

// GET /api/admin/storage/cloudflare
adminDatabaseRouter.get('/admin/storage/cloudflare', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
    await requireAdmin(req, orgId);

    const { hydrateStorageConfigFromVault, getCloudflareStatus } = await import('../services/cloudflareStore.ts');
    await hydrateStorageConfigFromVault();
    res.json(getCloudflareStatus());
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé au stockage Cloudflare.' });
  }
});

// POST /api/admin/storage/cloudflare
adminDatabaseRouter.post('/admin/storage/cloudflare', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { organizationId, accountId, accessKeyId, secretAccessKey, bucketName, publicUrl } = req.body || {};
    await requireAdmin(req, organizationId ? String(organizationId) : undefined);

    if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
      res.status(400).json({ error: 'Tous les paramètres Cloudflare R2 sont obligatoires (Account ID, Access Key, Secret Key, Bucket).' });
      return;
    }

    const { updateCloudflareConfig } = await import('../services/cloudflareStore.ts');
    const updated = await updateCloudflareConfig({
      accountId: String(accountId),
      accessKeyId: String(accessKeyId),
      secretAccessKey: String(secretAccessKey),
      bucketName: String(bucketName),
      publicUrl: publicUrl ? String(publicUrl) : undefined,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lors de la configuration de Cloudflare R2.' });
  }
});

// POST /api/admin/storage/migrate-to-cloudflare
adminDatabaseRouter.post('/admin/storage/migrate-to-cloudflare', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { organizationId } = req.body || {};
    await requireAdmin(req, organizationId ? String(organizationId) : undefined);

    const { executeMigrationToCloudflare } = await import('../services/cloudflareStore.ts');
    const { listThreadsForOrganization } = await import('../services/agentDeskEngine.ts');
    const fs = await import('node:fs/promises');
    const path = await import('node:path');

    // 1. Gather all existing threads
    const orgIdStr = organizationId ? String(organizationId) : 'default';
    const threads = (await listThreadsForOrganization(orgIdStr, []).catch(() => [])) || [];

    // 2. Gather existing binary deliverable files
    const uploadDir = path.resolve(process.cwd(), 'uploads', 'desk-files');
    const filesToMigrate: { filename: string; mimeType: string; buffer: Buffer; organizationId: string }[] = [];

    try {
      const fileNames = await fs.readdir(uploadDir);
      for (const fn of fileNames) {
        if (fn.startsWith('.')) continue;
        const filePath = path.join(uploadDir, fn);
        const stat = await fs.stat(filePath);
        if (stat.isFile() && stat.size < 25 * 1024 * 1024) {
          const buf = await fs.readFile(filePath);
          filesToMigrate.push({
            filename: fn,
            mimeType: 'application/octet-stream',
            buffer: buf,
            organizationId: orgIdStr,
          });
        }
      }
    } catch {
      // directory might be empty or in memory
    }

    const result = await executeMigrationToCloudflare({
      threads,
      files: filesToMigrate,
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la migration vers Cloudflare R2.' });
  }
});

// ==================== DUAL STORAGE: BACKBLAZE B2 (DEFAULT) + CLOUDFLARE R2 ====================

// GET /api/admin/storage/dual
adminDatabaseRouter.get('/admin/storage/dual', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
    await requireAdmin(req, orgId);

    const { hydrateStorageConfigFromVault, getDualStorageStatus } = await import('../services/cloudflareStore.ts');
    await hydrateStorageConfigFromVault();
    res.json(getDualStorageStatus());
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé à la configuration de stockage.' });
  }
});

// POST /api/admin/storage/backblaze
adminDatabaseRouter.post('/admin/storage/backblaze', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { organizationId, endpoint, region, accessKeyId, secretAccessKey, bucketName, publicUrl } = req.body || {};
    await requireAdmin(req, organizationId ? String(organizationId) : undefined);

    if (!endpoint || !accessKeyId || !secretAccessKey || !bucketName) {
      res.status(400).json({
        error: 'Tous les paramètres Backblaze B2 sont obligatoires (Endpoint S3, Key ID, Application Key, Bucket).',
      });
      return;
    }

    const { updateBackblazeConfig } = await import('../services/cloudflareStore.ts');
    const updated = await updateBackblazeConfig({
      endpoint: String(endpoint),
      region: region ? String(region) : undefined,
      accessKeyId: String(accessKeyId),
      secretAccessKey: String(secretAccessKey),
      bucketName: String(bucketName),
      publicUrl: publicUrl ? String(publicUrl) : undefined,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lors de la configuration de Backblaze B2.' });
  }
});

// POST /api/admin/storage/provider-toggle
adminDatabaseRouter.post('/admin/storage/provider-toggle', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { organizationId, provider, enabled } = req.body || {};
    await requireAdmin(req, organizationId ? String(organizationId) : undefined);

    if (provider !== 'backblaze_b2' && provider !== 'cloudflare_r2') {
      res.status(400).json({ error: 'Fournisseur invalide (attendu : backblaze_b2 ou cloudflare_r2).' });
      return;
    }

    const { hydrateStorageConfigFromVault, toggleStorageProvider } = await import('../services/cloudflareStore.ts');
    await hydrateStorageConfigFromVault();
    const updated = await toggleStorageProvider(provider, Boolean(enabled));
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de modifier l’état du fournisseur.' });
  }
});

// POST /api/admin/storage/primary-provider
adminDatabaseRouter.post('/admin/storage/primary-provider', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { organizationId, provider } = req.body || {};
    await requireAdmin(req, organizationId ? String(organizationId) : undefined);

    if (provider !== 'backblaze_b2' && provider !== 'cloudflare_r2') {
      res.status(400).json({ error: 'Fournisseur principal invalide.' });
      return;
    }

    const { hydrateStorageConfigFromVault, setPrimaryStorageProvider } = await import('../services/cloudflareStore.ts');
    await hydrateStorageConfigFromVault();
    const updated = await setPrimaryStorageProvider(provider);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de changer le fournisseur principal.' });
  }
});

// POST /api/admin/storage/migrate-b2-to-r2
adminDatabaseRouter.post('/admin/storage/migrate-b2-to-r2', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { organizationId, deleteSource, switchPrimaryToR2 } = req.body || {};
    await requireAdmin(req, organizationId ? String(organizationId) : undefined);

    const { executeMigrationB2ToR2, getDualStorageStatus } = await import('../services/cloudflareStore.ts');
    const stats = await executeMigrationB2ToR2({
      deleteSource: Boolean(deleteSource),
      switchPrimaryToR2: switchPrimaryToR2 !== false,
      organizationId: organizationId ? String(organizationId) : undefined,
    });

    res.json({ stats, status: getDualStorageStatus() });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors du transfert Backblaze B2 vers Cloudflare R2.' });
  }
});

export default adminDatabaseRouter;
