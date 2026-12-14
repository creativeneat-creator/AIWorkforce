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
    res.status(result.ok ? 200 : 400).json(result);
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

export default adminDatabaseRouter;
