import express from 'express';
import {
  SUPPORTED_LANGUAGES,
  type CmsProvider,
  type CreativeModality,
  type RuntimePlatform,
  type SupportedLanguage,
} from '../../src/shared/types.ts';
import {
  computeUnlockedRoleCapabilities,
  PLATFORM_CONNECTORS_CATALOG,
} from '../../src/shared/roleIntelligence.ts';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { phase46Repo } from '../services/repositoryPhase46.ts';
import {
  generateCreativeArtifactWithUAIE,
  planSoftwareControlWithUAIE,
} from '../services/geminiPhase46.ts';
import {
  assertSafeExternalHttpsUrl,
  commitDevPatchToGithubRepo,
  createWordPressDraftOrPost,
  evaluateCommandSafety,
  EXTENSIBLE_SOFTWARE_CATALOG,
  PLATFORM_RUNTIME_POLICIES,
  testCmsEndpointLive,
} from '../services/cmsAndRuntime.ts';
import { isR2Configured, uploadBufferToR2 } from '../services/r2.ts';
import { inspectWebPageSnapshot } from '../services/cmsAndRuntime.ts';
import {
  exportToDocxBuffer,
  exportToPdfBuffer,
  exportToPptxBuffer,
  exportToXlsxBuffer,
} from '../services/documentExporter.ts';
import { generateSpeechWavWithGemini } from '../services/byomRouter.ts';
import {
  generateDevPatchProposal,
  previewDevPatches,
  previewSeoAudits,
  runRealSeoAudit,
} from '../services/seoAndDevEngine.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from '../services/supabase.ts';
import { Type } from '@google/genai';
import crypto from 'node:crypto';
import type { WorkstyleWorkflow } from '../../src/shared/types.ts';
import { adminPlatformStore } from '../services/adminPlatformStore.ts';
import { getSchedulerStatus, runSchedulerTickManually } from '../services/schedulerEngine.ts';
import { generateUnifiedAiTextOrJson, parseJsonSafely } from '../services/unifiedAiBrain.ts';

const previewWorkstyles: WorkstyleWorkflow[] = [];

const router = express.Router();

function getActorId(req: AuthenticatedRequest) {
  return req.authUser?.id || 'preview-user';
}

function getActorEmail(req: AuthenticatedRequest) {
  return req.authUser?.email || 'session@locale.privee';
}

async function ensureAccess(req: AuthenticatedRequest, orgId: string) {
  if (req.isPreviewSession || !req.authUser) return;
  await repository.assertOrganizationAccess(req.authUser.id, orgId);
}

class StudioAccessError extends Error {
  status = 403;
}

async function assertTechStudioAccess(
  req: AuthenticatedRequest,
  orgId: string,
  studio: 'seo' | 'dev',
) {
  await ensureAccess(req, orgId);
  try {
    await adminPlatformStore.assertPlanFeature(
      orgId,
      studio === 'seo' ? 'seoAuditEnabled' : 'studioCreationEnabled',
      studio === 'seo'
        ? 'L’audit SEO & visibilité web n’est pas activé sur votre forfait actuel.'
        : 'L’Atelier Technique & Studio de création n’est pas activé sur votre forfait actuel.',
    );
  } catch (entErr: any) {
    throw new StudioAccessError(entErr?.message || 'Module désactivé par votre forfait.');
  }
  const boot = await repository.getBootstrapData(getActorId(req), getActorEmail(req), orgId);
  const caps = computeUnlockedRoleCapabilities(boot.agents, Boolean(boot.isPlatformAdmin));
  if (studio === 'seo' && !caps.canSeoStudio) {
    throw new StudioAccessError(
      'Accès verrouillé : recrutez et activez d’abord un poste SEO / Acquisition Web pour débloquer l’Audit Visibilité Web sur vos sites.',
    );
  }
  if (studio === 'dev' && !caps.canDevStudio) {
    throw new StudioAccessError(
      'Accès verrouillé : recrutez et activez d’abord un poste Développeur / Ingénieur Logiciel / Webmaster pour débloquer l’Atelier Technique.',
    );
  }
}

router.get('/phase46/state', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const [state, dynamicSoftware, dynamicExtensions] = await Promise.all([
      phase46Repo.getState(orgId),
      adminPlatformStore.listSoftware(false),
      adminPlatformStore.listExtensions(false),
    ]);
    res.json({
      ...state,
      softwareCatalog: dynamicSoftware.length > 0 ? dynamicSoftware : EXTENSIBLE_SOFTWARE_CATALOG,
      extensionsCatalog: dynamicExtensions,
      platformPolicies: PLATFORM_RUNTIME_POLICIES,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement Phases 4-6.' });
  }
});

// ==================== PHASE 4: CREATIVE, SEO & DEV ENGINE ====================

router.post('/phase46/creative/generate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, agentId, modality, title, brief, brandTone, language = 'fr' } = req.body || {};
    if (!organizationId || !title || !brief) {
      res.status(400).json({ error: 'Organisation, titre et brief requis.' });
      return;
    }
    const allowedModalities: CreativeModality[] = [
      'image_svg',
      'graphic_design',
      'video_storyboard',
      'audio_script',
      'presentation',
      'document',
      'advertising',
      'seo_audit',
      'dev_code',
    ];
    const safeModality: CreativeModality = allowedModalities.includes(modality) ? modality : 'document';
    await ensureAccess(req, String(organizationId));
    const reqFeature = safeModality === 'seo_audit' ? 'seoAuditEnabled' : 'studioCreationEnabled';
    try {
      await adminPlatformStore.assertPlanFeature(
        String(organizationId),
        reqFeature,
        safeModality === 'seo_audit'
          ? 'L’audit SEO n’est pas activé sur votre forfait actuel.'
          : 'Le Studio créatif & documentaire n’est pas inclus dans votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Module désactivé sur ce forfait.' });
      return;
    }

    const generated = await generateCreativeArtifactWithUAIE({
      organizationId: String(organizationId),
      modality: safeModality,
      title: String(title).trim(),
      brief: String(brief).trim(),
      brandTone: brandTone ? String(brandTone).trim() : undefined,
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });

    const artifact = await phase46Repo.createArtifact({
      organizationId: String(organizationId),
      agentId: agentId ? String(agentId) : null,
      modality: safeModality,
      title: String(title).trim(),
      brief: String(brief).trim(),
      sourceSpec: generated.sourceSpec,
      exportFormat: generated.exportFormat,
      exportContent: generated.exportContent,
      verificationStatus: generated.verificationStatus,
      r2AssetId: null,
      modelUsed: generated.modelUsed,
    });

    await repository.meterCredits(
      String(organizationId),
      safeModality === 'seo_audit' || safeModality === 'dev_code' ? 'ai_reasoning' : 'multimedia',
      -1.0,
      `Studio Créatif (${safeModality}) : ${artifact.title}`,
      `art-${artifact.id}`,
    );

    res.status(201).json({ artifact });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur génération créative.' });
  }
});

router.post('/phase46/creative/:id/save-r2', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!isR2Configured()) {
      res.status(503).json({
        error: 'Le coffre de fichiers sécurisé est momentanément indisponible.',
      });
      return;
    }
    const userId = getActorId(req);
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    try {
      await adminPlatformStore.assertPlanFeature(
        String(organizationId),
        'vaultEnabled',
        'L’archivage dans le coffre documentaire n’est pas activé sur votre forfait actuel.',
      );
    } catch (entErr: any) {
      res.status(403).json({ error: entErr?.message || 'Coffre documentaire désactivé par votre forfait.' });
      return;
    }

    const artifact = await phase46Repo.findArtifact(String(organizationId), req.params.id);
    if (!artifact) {
      res.status(404).json({ error: 'Livrable introuvable.' });
      return;
    }

    const mimeMap: Record<string, string> = {
      svg: 'image/svg+xml',
      html: 'text/html',
      md: 'text/markdown',
      json: 'application/json',
      txt: 'text/plain',
    };
    const mimeType = mimeMap[artifact.exportFormat] || 'text/plain';
    const filename = `${artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}.${artifact.exportFormat}`;
    const buffer = Buffer.from(artifact.exportContent, 'utf-8');

    const uploaded = await uploadBufferToR2({
      organizationId: String(organizationId),
      category: 'deliverable',
      filename,
      mimeType,
      buffer,
    });

    const asset = await repository.registerAsset(userId, {
      organizationId: String(organizationId),
      agentId: artifact.agentId || null,
      category: 'deliverable',
      filename,
      mimeType,
      sizeBytes: uploaded.sizeBytes,
      r2Bucket: uploaded.r2Bucket,
      r2ObjectKey: uploaded.r2ObjectKey,
      sha256Checksum: uploaded.sha256Checksum,
      visibility: 'private',
    });

    await phase46Repo.linkArtifactR2(String(organizationId), artifact.id, asset.id);
    res.status(201).json({ asset });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de l’archivage sécurisé.' });
  }
});

// ==================== PHASE 5: CMS / WORDPRESS & SOFTWARE CONTROL ====================

router.post('/phase46/cms', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, provider = 'wordpress', label, siteUrl, username, secretToken } = req.body || {};
    if (!organizationId || !label || !siteUrl) {
      res.status(400).json({ error: 'Organisation, nom et URL HTTPS requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const safeUrl = assertSafeExternalHttpsUrl(String(siteUrl));
    const allowedProviders: CmsProvider[] = PLATFORM_CONNECTORS_CATALOG.map((c) => c.provider);
    const safeProvider: CmsProvider = allowedProviders.includes(provider) ? provider : 'custom_rest';
    const normalizedUrl =
      safeUrl.pathname && safeUrl.pathname !== '/'
        ? `${safeUrl.origin}${safeUrl.pathname}`.replace(/\/$/, '')
        : safeUrl.origin;

    const masked = secretToken
      ? `${String(secretToken).slice(0, 3)}••••${String(secretToken).slice(-2)}`
      : null;

    const conn = await phase46Repo.createCmsConnection(
      {
        organizationId: String(organizationId),
        provider: safeProvider,
        label: String(label).trim(),
        siteUrl: normalizedUrl,
        username: username ? String(username).trim() : null,
        authSecretMasked: masked,
        status: 'configured',
      },
      typeof secretToken === 'string' ? secretToken : undefined,
    );

    res.status(201).json({ connection: conn });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur configuration connecteur plateforme.' });
  }
});

router.delete('/phase46/cms/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || req.body?.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    await phase46Repo.deleteCmsConnection(orgId, req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur suppression connecteur.' });
  }
});

router.post('/phase46/cms/:id/test', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, secretToken } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const conn = await phase46Repo.findCmsConnection(String(organizationId), req.params.id);
    if (!conn) {
      res.status(404).json({ error: 'Connecteur introuvable.' });
      return;
    }

    const token =
      typeof secretToken === 'string' && secretToken.trim()
        ? secretToken.trim()
        : await phase46Repo.getCmsSecretToken(String(organizationId), conn.id);

    const testResult = await testCmsEndpointLive({
      provider: conn.provider,
      siteUrl: conn.siteUrl,
      username: conn.username || undefined,
      secretToken: token,
    });

    await phase46Repo.updateCmsStatus(
      String(organizationId),
      conn.id,
      testResult.ok ? 'connected' : 'error',
      testResult.ok ? null : testResult.details,
    );

    res.json(testResult);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur test connexion CMS.' });
  }
});

router.post('/phase46/cms/:id/publish-draft', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, title, contentHtml, publishImmediately = false, secretToken } = req.body || {};
    if (!organizationId || !title || !contentHtml) {
      res.status(400).json({ error: 'Titre et contenu requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const conn = await phase46Repo.findCmsConnection(String(organizationId), req.params.id);
    if (!conn || conn.provider !== 'wordpress') {
      res.status(400).json({ error: 'Connecteur WordPress valide requis.' });
      return;
    }

    const token =
      typeof secretToken === 'string' && secretToken.trim()
        ? secretToken.trim()
        : await phase46Repo.getCmsSecretToken(String(organizationId), conn.id);

    if (!token) {
      res.status(400).json({
        error: 'Jeton d’application WordPress absent de la session serveur. Saisissez-le pour cet envoi.',
      });
      return;
    }

    const result = await createWordPressDraftOrPost({
      siteUrl: conn.siteUrl,
      username: conn.username || undefined,
      secretToken: token,
      title: String(title).trim(),
      contentHtml: String(contentHtml),
      status: publishImmediately ? 'publish' : 'draft',
    });

    await repository.recordAudit(String(organizationId), {
      actorType: 'human',
      actorId: userId,
      action: publishImmediately ? 'cms.wordpress.publish' : 'cms.wordpress.draft',
      targetType: 'cms_connection',
      targetId: conn.id,
      riskClass: publishImmediately ? 'C' : 'B',
      decision: result.ok ? 'allowed' : 'failed',
      metadata: { postId: result.postId, error: result.error },
    });

    if (!result.ok) {
      res.status(502).json({ error: result.error || 'Échec envoi WordPress.' });
      return;
    }
    res.status(201).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur publication WordPress.' });
  }
});

// ==================== PHASE 6: COMPANION RUNTIME, SOFTWARE CONTROL & HANDOFF ====================

router.post('/phase46/devices', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, deviceName, platform, osVersion, detectedSoftwareNames = [] } = req.body || {};
    if (!organizationId || !deviceName || !platform) {
      res.status(400).json({ error: 'Nom d’appareil et système requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const validPlatforms: RuntimePlatform[] = [
      'windows',
      'macos',
      'linux',
      'android',
      'ios',
      'web',
      'tablet',
    ];
    const safePlatform: RuntimePlatform = validPlatforms.includes(platform) ? platform : 'web';
    const policy = PLATFORM_RUNTIME_POLICIES[safePlatform];

    const names: string[] = Array.isArray(detectedSoftwareNames)
      ? detectedSoftwareNames.map(String)
      : [];

    const matchedSoftware = EXTENSIBLE_SOFTWARE_CATALOG.filter(
      (sw) =>
        sw.platforms.includes(safePlatform) &&
        (names.length === 0 || names.some((n) => sw.name.toLowerCase().includes(n.toLowerCase()))),
    ).map((sw) => ({
      name: sw.name,
      category: sw.category,
      version: 'Détection compagnon requise',
      layerSupported: sw.preferredLayer,
    }));

    const device = await phase46Repo.registerDevice({
      organizationId: String(organizationId),
      deviceName: String(deviceName).trim(),
      platform: safePlatform,
      osVersion: String(osVersion || safePlatform.toUpperCase()),
      companionVersion: '1.0.0',
      bridgeMode: policy.bridgeMode,
      detectedSoftware: matchedSoftware,
      capabilities: policy.capabilities,
      restrictionPolicy: policy.summary,
      status: 'online',
    });

    res.status(201).json({ device });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur enregistrement appareil.' });
  }
});

router.post('/phase46/software/plan-action', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      deviceId,
      platform = 'windows',
      agentId,
      softwareName,
      objective,
      customCommand,
      language = 'fr',
    } = req.body || {};
    if (!organizationId || !softwareName || !objective) {
      res.status(400).json({ error: 'Organisation, logiciel et objectif requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const validPlatforms: RuntimePlatform[] = [
      'windows',
      'macos',
      'linux',
      'android',
      'ios',
      'web',
      'tablet',
    ];
    const safePlatform: RuntimePlatform = validPlatforms.includes(platform) ? platform : 'windows';

    const planned = await planSoftwareControlWithUAIE({
      organizationId: String(organizationId),
      softwareName: String(softwareName).trim(),
      platform: safePlatform,
      objective: String(objective).trim(),
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });

    const commandToCheck =
      typeof customCommand === 'string' && customCommand.trim()
        ? customCommand.trim()
        : planned.proposedCommand;

    const safety = evaluateCommandSafety(safePlatform, planned.integrationLayer, commandToCheck);

    const log = await phase46Repo.createSoftwareAction({
      organizationId: String(organizationId),
      deviceId: deviceId ? String(deviceId) : null,
      agentId: agentId ? String(agentId) : null,
      softwareName: String(softwareName).trim(),
      integrationLayer: planned.integrationLayer,
      actionSummary: planned.actionSummary,
      proposedCommand: commandToCheck,
      riskClass: planned.riskClass,
      status: safety.allowedToQueue ? 'awaiting_approval' : 'blocked',
      verificationNotes: `${safety.reason} | ${planned.verificationNotes}`,
    });

    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -0.35,
      `Planification action logicielle : ${String(softwareName).trim()}`,
      `sw-${log.id}`,
    );

    res.status(201).json({ action: log });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur planification action logicielle.' });
  }
});

router.post(
  '/phase46/software/actions/:id/resolve',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const userId = getActorId(req);
      const { organizationId, decision } = req.body || {};
      if (!organizationId || !['approve', 'cancel'].includes(decision)) {
        res.status(400).json({ error: 'Décision invalide.' });
        return;
      }
      await ensureAccess(req, String(organizationId));
      const action = await phase46Repo.resolveSoftwareAction(
        String(organizationId),
        req.params.id,
        decision,
      );
      await repository.recordAudit(String(organizationId), {
        actorType: 'human',
        actorId: userId,
        action: `software.action.${decision}`,
        targetType: 'software_action',
        targetId: action.id,
        riskClass: action.riskClass,
        decision: decision === 'approve' ? 'approved' : 'blocked',
        metadata: { softwareName: action.softwareName, layer: action.integrationLayer },
      });
      res.json({ action });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur validation action logicielle.' });
    }
  },
);

router.post('/phase46/handoffs', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, missionId, fromDeviceId, toDeviceId, checkpointSummary } = req.body || {};
    if (!organizationId || !checkpointSummary) {
      res.status(400).json({ error: 'Organisation et résumé de reprise requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const handoff = await phase46Repo.createHandoff({
      organizationId: String(organizationId),
      missionId: missionId ? String(missionId) : null,
      fromDeviceId: fromDeviceId ? String(fromDeviceId) : null,
      toDeviceId: toDeviceId ? String(toDeviceId) : null,
      checkpointSummary: String(checkpointSummary).trim(),
      stateSnapshot: { syncedAt: new Date().toISOString() },
      status: 'ready',
    });

    res.status(201).json({ handoff });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création continuité inter-appareils.' });
  }
});

// ==================== REAL BINARY DOCUMENT & AUDIO EXPORTS ====================

router.get('/phase46/creative/:id/export-binary', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    const format = String(req.query.format || 'pdf');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const rt = await adminPlatformStore.getOrganizationPlanRuntime(orgId);
    if (!rt.entitlements.exportsEnabled) {
      res.status(403).json({
        error: `Les exports de livrables (PDF, DOCX, XLSX, PPTX, WAV) ne sont pas inclus dans votre forfait « ${rt.planSpec.name} ».`,
      });
      return;
    }
    const artifact = await phase46Repo.findArtifact(orgId, req.params.id);
    if (!artifact) {
      res.status(404).json({ error: 'Livrable introuvable.' });
      return;
    }

    const watermarkNote =
      rt.entitlements.exportWatermarkEnabled && rt.economyConfig.freeWatermarkText
        ? `\n\n---\n${rt.economyConfig.freeWatermarkText}`
        : '';
    const plainBody = `${artifact.exportContent.replace(/<[^>]+>/g, ' ').replace(/\s+\n/g, '\n').trim()}${watermarkNote}`;
    const safeName = artifact.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'livrable';

    if (format === 'wav') {
      const { wavBuffer } = await generateSpeechWavWithGemini({ text: plainBody || artifact.title });
      await repository.meterCredits(
        orgId,
        'ai_reasoning',
        -0.25,
        `Synthèse audio WAV : ${artifact.title}`,
        `wav-${artifact.id}`,
      );
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.wav"`);
      res.send(wavBuffer);
      return;
    }

    if (format === 'docx') {
      const buf = await exportToDocxBuffer({
        title: artifact.title,
        subtitle: `Modalité : ${artifact.modality} · Moteur : ${artifact.modelUsed || 'Intelligence Opérationnelle'}`,
        sections: [
          { heading: 'Spécification source', body: artifact.sourceSpec },
          { heading: 'Livrable final', body: plainBody },
        ],
      });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.docx"`);
      res.send(buf);
      return;
    }

    if (format === 'xlsx') {
      const lines = plainBody.split('\n').filter(Boolean);
      const buf = await exportToXlsxBuffer({
        sheetName: artifact.title,
        headers: ['Ligne', 'Contenu structuré'],
        rows: lines.map((l, idx) => [idx + 1, l]),
      });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.xlsx"`);
      res.send(buf);
      return;
    }

    if (format === 'pptx') {
      const chunks = plainBody.split(/\n{2,}/).filter(Boolean).slice(0, 10);
      const slides = (chunks.length > 0 ? chunks : [plainBody]).map((chunk, i) => ({
        title: `Section ${i + 1}`,
        bullets: chunk.split('\n').filter(Boolean).slice(0, 6),
      }));
      const buf = await exportToPptxBuffer({
        title: artifact.title,
        subtitle: artifact.brief,
        slides,
      });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pptx"`);
      res.send(buf);
      return;
    }

    const buf = await exportToPdfBuffer({
      title: artifact.title,
      subtitle: `Modalité : ${artifact.modality}`,
      sections: [
        { heading: 'Brief', body: artifact.brief },
        { heading: 'Spécification source', body: artifact.sourceSpec },
        { heading: 'Contenu final', body: plainBody },
      ],
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
    res.send(buf);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur export binaire.' });
  }
});

// ==================== REAL 32-CHECK SEO CRAWLER ====================

router.get('/phase46/seo/audits', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await assertTechStudioAccess(req, orgId, 'seo');
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.json({ audits: previewSeoAudits.filter((a) => a.organizationId === orgId) });
      return;
    }
    const { data, error } = await admin
      .from('seo_audits')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error && isMissingSchemaTableError(error)) {
      res.json({ audits: previewSeoAudits.filter((a) => a.organizationId === orgId) });
      return;
    }
    res.json({
      audits: (data || []).map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        targetUrl: r.target_url,
        httpStatus: r.http_status,
        scorePercent: r.score_percent,
        checks: r.checks || [],
        summary: r.summary,
        jsonLdSuggested: r.json_ld_suggested,
        createdAt: r.created_at,
      })),
    });
  } catch (err: any) {
    const status = err instanceof StudioAccessError ? 403 : 500;
    res.status(status).json({ error: err?.message || 'Erreur chargement audits SEO.' });
  }
});

router.post('/phase46/seo/audit', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, targetUrl, language = 'fr' } = req.body || {};
    if (!organizationId || !targetUrl) {
      res.status(400).json({ error: 'Organisation et URL HTTPS requis.' });
      return;
    }
    await assertTechStudioAccess(req, String(organizationId), 'seo');
    const report = await runRealSeoAudit({
      organizationId: String(organizationId),
      targetUrl: String(targetUrl),
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });
    await repository.meterCredits(
      String(organizationId),
      'browsing',
      -0.6,
      `Audit SEO 32 points : ${String(targetUrl)}`,
      `seo-${report.id}`,
    );
    res.status(201).json({ audit: report });
  } catch (err: any) {
    const status = err instanceof StudioAccessError ? 403 : 400;
    res.status(status).json({ error: err?.message || 'Erreur exécution audit SEO.' });
  }
});

// ==================== DEVELOPER WORKSPACE & PATCH STUDIO ====================

router.get('/phase46/dev/patches', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await assertTechStudioAccess(req, orgId, 'dev');
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.json({ patches: previewDevPatches.filter((p) => p.organizationId === orgId) });
      return;
    }
    const { data, error } = await admin
      .from('dev_patches')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error && isMissingSchemaTableError(error)) {
      res.json({ patches: previewDevPatches.filter((p) => p.organizationId === orgId) });
      return;
    }
    res.json({
      patches: (data || []).map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        agentId: r.agent_id,
        title: r.title,
        filePath: r.file_path,
        originalContent: r.original_content,
        proposedContent: r.proposed_content,
        unifiedDiff: r.unified_diff,
        testCommand: r.test_command,
        testResult: r.test_result,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  } catch (err: any) {
    const status = err instanceof StudioAccessError ? 403 : 500;
    res.status(status).json({ error: err?.message || 'Erreur chargement correctifs.' });
  }
});

router.post('/phase46/dev/propose-patch', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, agentId, filePath, originalContent, instruction, language = 'fr' } = req.body || {};
    if (!organizationId || !filePath || !originalContent || !instruction) {
      res.status(400).json({ error: 'Chemin de fichier, code source et instruction requis.' });
      return;
    }
    await assertTechStudioAccess(req, String(organizationId), 'dev');
    const patch = await generateDevPatchProposal({
      organizationId: String(organizationId),
      agentId: agentId ? String(agentId) : null,
      filePath: String(filePath).trim(),
      originalContent: String(originalContent),
      instruction: String(instruction).trim(),
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });
    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -0.5,
      `Proposition correctif code : ${String(filePath).trim()}`,
      `patch-${patch.id}`,
    );
    res.status(201).json({ patch });
  } catch (err: any) {
    const status = err instanceof StudioAccessError ? 403 : 500;
    res.status(status).json({ error: err?.message || 'Erreur génération correctif.' });
  }
});

router.post('/phase46/dev/patches/:id/apply', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    const orgId = String(organizationId);
    await assertTechStudioAccess(req, orgId, 'dev');
    const admin = getSupabaseAdmin();

    const tryGithubPush = async (patchRow: {
      id: string;
      title: string;
      filePath: string;
      proposedContent: string;
      existingResult?: string | null;
    }) => {
      const state46 = await phase46Repo.getState(orgId).catch(() => ({ cmsConnections: [] as any[] }));
      const ghConn = (state46.cmsConnections || []).find((c) => c.provider === 'github_repo');
      if (!ghConn) {
        return {
          githubResult: null,
          nextTestResult:
            `${patchRow.existingResult || ''} [LOCAL_STAGED] Correctif validé localement (aucun connecteur github_repo lié pour pousser une PR).`.trim(),
        };
      }
      const token = await phase46Repo.getCmsSecretToken(orgId, ghConn.id);
      if (!token) {
        return {
          githubResult: { ok: false, details: 'Jeton GitHub absent du coffre-fort.' },
          nextTestResult:
            `${patchRow.existingResult || ''} [GITHUB_SKIPPED] Connecteur GitHub sans jeton valide.`.trim(),
        };
      }
      const gh = await commitDevPatchToGithubRepo({
        siteUrl: ghConn.siteUrl,
        secretToken: token,
        patchId: patchRow.id,
        title: patchRow.title,
        filePath: patchRow.filePath,
        proposedContent: patchRow.proposedContent,
      });
      return {
        githubResult: gh,
        nextTestResult: `${patchRow.existingResult || ''} ${gh.ok ? `[GITHUB_PR_LIVE] ${gh.details}` : `[GITHUB_ERROR] ${gh.details}`}`.trim(),
      };
    };

    if (!admin) {
      const idx = previewDevPatches.findIndex((p) => p.id === req.params.id && p.organizationId === orgId);
      if (idx === -1) {
        res.status(404).json({ error: 'Patch introuvable.' });
        return;
      }
      const p = previewDevPatches[idx];
      const { githubResult, nextTestResult } = await tryGithubPush({
        id: p.id,
        title: p.title,
        filePath: p.filePath,
        proposedContent: p.proposedContent,
        existingResult: p.testResult,
      });
      previewDevPatches[idx].status = 'applied';
      previewDevPatches[idx].testResult = nextTestResult;
      res.json({ patch: previewDevPatches[idx], githubResult });
      return;
    }

    const { data: existing, error: fetchErr } = await admin
      .from('dev_patches')
      .select('*')
      .eq('id', req.params.id)
      .eq('organization_id', orgId)
      .maybeSingle();

    if (fetchErr && isMissingSchemaTableError(fetchErr)) {
      const idx = previewDevPatches.findIndex((p) => p.id === req.params.id && p.organizationId === orgId);
      if (idx === -1) {
        res.status(404).json({ error: 'Patch introuvable.' });
        return;
      }
      const p = previewDevPatches[idx];
      const { githubResult, nextTestResult } = await tryGithubPush({
        id: p.id,
        title: p.title,
        filePath: p.filePath,
        proposedContent: p.proposedContent,
        existingResult: p.testResult,
      });
      previewDevPatches[idx].status = 'applied';
      previewDevPatches[idx].testResult = nextTestResult;
      res.json({ patch: previewDevPatches[idx], githubResult });
      return;
    }
    if (fetchErr || !existing) throw new Error(fetchErr?.message || 'Patch introuvable.');

    const { githubResult, nextTestResult } = await tryGithubPush({
      id: existing.id,
      title: existing.title,
      filePath: existing.file_path,
      proposedContent: existing.proposed_content,
      existingResult: existing.test_result,
    });

    const { data, error } = await admin
      .from('dev_patches')
      .update({ status: 'applied', test_result: nextTestResult })
      .eq('id', req.params.id)
      .eq('organization_id', orgId)
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message || 'Patch introuvable.');
    res.json({
      patch: {
        id: data.id,
        organizationId: data.organization_id,
        agentId: data.agent_id,
        title: data.title,
        filePath: data.file_path,
        originalContent: data.original_content,
        proposedContent: data.proposed_content,
        unifiedDiff: data.unified_diff,
        testCommand: data.test_command,
        testResult: data.test_result,
        status: data.status,
        createdAt: data.created_at,
      },
      githubResult,
    });
  } catch (err: any) {
    const status = err instanceof StudioAccessError ? 403 : 500;
    res.status(status).json({ error: err?.message || 'Erreur application patch.' });
  }
});

router.post('/phase46/dev/patches/:id/revert', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await assertTechStudioAccess(req, String(organizationId), 'dev');
    const admin = getSupabaseAdmin();
    if (!admin) {
      const idx = previewDevPatches.findIndex((p) => p.id === req.params.id && p.organizationId === organizationId);
      if (idx === -1) {
        res.status(404).json({ error: 'Patch introuvable.' });
        return;
      }
      previewDevPatches[idx].status = 'reverted';
      res.json({ patch: previewDevPatches[idx] });
      return;
    }
    const { data, error } = await admin
      .from('dev_patches')
      .update({ status: 'reverted' })
      .eq('id', req.params.id)
      .eq('organization_id', String(organizationId))
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) {
      const idx = previewDevPatches.findIndex((p) => p.id === req.params.id && p.organizationId === organizationId);
      if (idx === -1) {
        res.status(404).json({ error: 'Patch introuvable.' });
        return;
      }
      previewDevPatches[idx].status = 'reverted';
      res.json({ patch: previewDevPatches[idx] });
      return;
    }
    if (error || !data) throw new Error(error?.message || 'Patch introuvable.');
    res.json({
      patch: {
        id: data.id,
        organizationId: data.organization_id,
        agentId: data.agent_id,
        title: data.title,
        filePath: data.file_path,
        originalContent: data.original_content,
        proposedContent: data.proposed_content,
        unifiedDiff: data.unified_diff,
        testCommand: data.test_command,
        testResult: data.test_result,
        status: data.status,
        createdAt: data.created_at,
      },
    });
  } catch (err: any) {
    const status = err instanceof StudioAccessError ? 403 : 500;
    res.status(status).json({ error: err?.message || 'Erreur restauration rollback.' });
  }
});

// ==================== SMART BROWSER & 11-STEP WORKSTYLE LEARNING ====================

router.post('/phase46/browser/snapshot', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, url } = req.body || {};
    if (!organizationId || !url) {
      res.status(400).json({ error: 'Organisation et URL HTTPS requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const snapshot = await inspectWebPageSnapshot(String(url));
    res.json({ snapshot });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur inspection navigateur sécurisée.' });
  }
});

router.get('/phase46/workstyle', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.json({ workflows: previewWorkstyles.filter((w) => w.organizationId === orgId) });
      return;
    }
    const { data, error } = await admin
      .from('workstyle_workflows')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error && isMissingSchemaTableError(error)) {
      res.json({ workflows: previewWorkstyles.filter((w) => w.organizationId === orgId) });
      return;
    }
    res.json({
      workflows: (data || []).map((r) => ({
        id: r.id,
        organizationId: r.organization_id,
        agentId: r.agent_id,
        title: r.title,
        sourceObservation: r.source_observation,
        steps: r.steps || [],
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement procédures apprises.' });
  }
});

router.post('/phase46/workstyle/learn', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, agentId, title, observation, language = 'fr' } = req.body || {};
    if (!organizationId || !title || !observation) {
      res.status(400).json({ error: 'Titre et observation de travail requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const aiRes = await generateUnifiedAiTextOrJson({
      organizationId: String(organizationId),
      includeOrgMemory: true,
      prompt: `Titre procédure : ${title}\nLangue : ${language}\nObservation humaine à structurer :\n${observation}`,
      systemInstruction:
        'Transforme cette observation humaine en une procédure réutilisable structurée en exactement 11 étapes claires (stepNumber 1..11, phase, title, detail), couvrant : déclencheur, collecte de contexte, vérifications, exécution outillée, contrôle qualité, validation humaine et archivage. Réponds en JSON (tableau d’objets {stepNumber, phase, title, detail}).',
      jsonMode: true,
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            stepNumber: { type: Type.INTEGER },
            phase: { type: Type.STRING },
            title: { type: Type.STRING },
            detail: { type: Type.STRING },
          },
          required: ['stepNumber', 'phase', 'title', 'detail'],
        },
      },
    });
    const parsedSteps = parseJsonSafely<
      | Array<{ stepNumber: number; phase: string; title: string; detail: string }>
      | { steps?: Array<{ stepNumber: number; phase: string; title: string; detail: string }> }
    >(aiRes.text, []);
    const rawSteps = Array.isArray(parsedSteps)
      ? parsedSteps
      : Array.isArray(parsedSteps?.steps)
        ? parsedSteps.steps
        : [];

    const workflow: WorkstyleWorkflow = {
      id: crypto.randomUUID(),
      organizationId: String(organizationId),
      agentId: agentId ? String(agentId) : null,
      title: String(title).trim(),
      sourceObservation: String(observation).trim(),
      steps: rawSteps.slice(0, 11).map((s, idx) => ({
        stepNumber: idx + 1,
        phase: s.phase || `Étape ${idx + 1}`,
        title: s.title || `Action ${idx + 1}`,
        detail: s.detail || '',
        humanConfirmed: false,
      })),
      status: 'draft',
      createdAt: new Date().toISOString(),
    };

    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin.from('workstyle_workflows').insert({
        id: workflow.id,
        organization_id: workflow.organizationId,
        agent_id: workflow.agentId,
        title: workflow.title,
        source_observation: workflow.sourceObservation,
        steps: workflow.steps,
        status: workflow.status,
      });
      if (error && isMissingSchemaTableError(error)) {
        previewWorkstyles.unshift(workflow);
      }
    } else {
      previewWorkstyles.unshift(workflow);
    }

    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -0.45,
      `Apprentissage Workstyle : ${workflow.title}`,
      `workstyle-${workflow.id}`,
    );

    res.status(201).json({ workflow });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur apprentissage Workstyle.' });
  }
});

router.post('/phase46/workstyle/:id/validate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const admin = getSupabaseAdmin();
    if (!admin) {
      const idx = previewWorkstyles.findIndex((w) => w.id === req.params.id && w.organizationId === organizationId);
      if (idx === -1) {
        res.status(404).json({ error: 'Procédure introuvable.' });
        return;
      }
      previewWorkstyles[idx].status = 'validated';
      previewWorkstyles[idx].steps = previewWorkstyles[idx].steps.map((s) => ({ ...s, humanConfirmed: true }));
      res.json({ workflow: previewWorkstyles[idx] });
      return;
    }
    const { data: curr, error: currErr } = await admin
      .from('workstyle_workflows')
      .select('*')
      .eq('id', req.params.id)
      .eq('organization_id', String(organizationId))
      .single();
    if (currErr && isMissingSchemaTableError(currErr)) {
      const idx = previewWorkstyles.findIndex((w) => w.id === req.params.id && w.organizationId === organizationId);
      if (idx === -1) {
        res.status(404).json({ error: 'Procédure introuvable.' });
        return;
      }
      previewWorkstyles[idx].status = 'validated';
      previewWorkstyles[idx].steps = previewWorkstyles[idx].steps.map((s) => ({ ...s, humanConfirmed: true }));
      res.json({ workflow: previewWorkstyles[idx] });
      return;
    }
    if (!curr) {
      res.status(404).json({ error: 'Procédure introuvable.' });
      return;
    }
    const confirmedSteps = (curr.steps || []).map((s: any) => ({ ...s, humanConfirmed: true }));
    const { data } = await admin
      .from('workstyle_workflows')
      .update({ status: 'validated', steps: confirmedSteps })
      .eq('id', curr.id)
      .select('*')
      .single();
    res.json({
      workflow: {
        id: data.id,
        organizationId: data.organization_id,
        agentId: data.agent_id,
        title: data.title,
        sourceObservation: data.source_observation,
        steps: data.steps || [],
        status: data.status,
        createdAt: data.created_at,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur validation Workstyle.' });
  }
});

router.post('/phase46/workstyle/:id/share-group', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, targetOrganizationId } = req.body || {};
    const sourceOrgId = String(organizationId || '').trim();
    const destOrgId = String(targetOrganizationId || '').trim();
    if (!sourceOrgId || !destOrgId) {
      res.status(400).json({ error: 'Organisation source et organisation cible du groupe requises.' });
      return;
    }
    if (sourceOrgId === destOrgId) {
      res.status(400).json({ error: 'Sélectionnez une autre organisation du groupe comme destination.' });
      return;
    }

    await ensureAccess(req, sourceOrgId);
    await ensureAccess(req, destOrgId);

    const admin = getSupabaseAdmin();
    let sourceWf: WorkstyleWorkflow | null =
      previewWorkstyles.find((w) => w.id === req.params.id && w.organizationId === sourceOrgId) || null;

    if (admin && !sourceWf) {
      const { data, error } = await admin
        .from('workstyle_workflows')
        .select('*')
        .eq('id', req.params.id)
        .eq('organization_id', sourceOrgId)
        .maybeSingle();
      if (!error && data) {
        sourceWf = {
          id: data.id,
          organizationId: data.organization_id,
          agentId: data.agent_id,
          title: data.title,
          sourceObservation: data.source_observation,
          steps: data.steps || [],
          status: data.status,
          createdAt: data.created_at,
        };
      }
    }

    if (!sourceWf) {
      res.status(404).json({ error: 'Procédure 11 étapes introuvable.' });
      return;
    }

    const cloned: WorkstyleWorkflow = {
      id: crypto.randomUUID(),
      organizationId: destOrgId,
      agentId: null,
      title: `${sourceWf.title} (Partagée Groupe)`,
      sourceObservation: `Importée inter-entreprises depuis ${sourceOrgId} : ${sourceWf.sourceObservation}`,
      steps: (sourceWf.steps || []).map((s, idx) => ({
        ...s,
        stepNumber: s.stepNumber || idx + 1,
        humanConfirmed: true,
      })),
      status: 'validated',
      createdAt: new Date().toISOString(),
    };

    if (admin) {
      const { error } = await admin.from('workstyle_workflows').insert({
        id: cloned.id,
        organization_id: cloned.organizationId,
        agent_id: null,
        title: cloned.title,
        source_observation: cloned.sourceObservation,
        steps: cloned.steps,
        status: cloned.status,
      });
      if (error && isMissingSchemaTableError(error)) {
        previewWorkstyles.unshift(cloned);
      }
    } else {
      previewWorkstyles.unshift(cloned);
    }

    await repository.recordAudit(sourceOrgId, {
      actorType: 'human',
      actorId: getActorId(req),
      action: 'workstyle.shared_inter_organization',
      targetType: 'workstyle_workflow',
      targetId: sourceWf.id,
      riskClass: 'A',
      decision: 'approved',
      metadata: { targetOrganizationId: destOrgId, clonedId: cloned.id },
    });

    res.status(201).json({
      workflow: cloned,
      message: `Méthode en 11 étapes partagée avec succès vers l'organisation cible.`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lors du partage inter-entreprises.' });
  }
});

// ==================== WORKFORCE BACKGROUND SCHEDULER ====================

router.get('/phase46/scheduler/status', verifySupabaseAuth, async (_req: AuthenticatedRequest, res) => {
  try {
    const status = getSchedulerStatus();
    res.json({ status });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur statut ordonnanceur.' });
  }
});

router.post('/phase46/scheduler/run-now', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const orgId = String(req.body?.organizationId || req.query.organizationId || 'preview-org-default');
    if (!req.isPreviewSession) {
      await repository.assertAdminAuthority(userId, orgId);
    }
    const result = await runSchedulerTickManually();
    res.json(result);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Droits administrateur requis pour exécuter l’ordonnanceur.' });
  }
});

export default router;
