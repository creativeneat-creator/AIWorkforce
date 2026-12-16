import crypto from 'node:crypto';
import express from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { phase46Repo } from '../services/repositoryPhase46.ts';
import {
  EXTENSIBLE_SOFTWARE_CATALOG,
  PLATFORM_RUNTIME_POLICIES,
  evaluateCommandSafety,
} from '../services/cmsAndRuntime.ts';
import {
  deviceAutopilotEngine,
  signPairToken,
  verifyPairSignature,
} from '../services/deviceAutopilotEngine.ts';
import { planSoftwareControlWithUAIE } from '../services/geminiPhase46.ts';
import { generateSpeechWavWithGemini } from '../services/byomRouter.ts';
import { adminPlatformStore } from '../services/adminPlatformStore.ts';
import {
  SUPPORTED_LANGUAGES,
  type AgentDevicePermissionItem,
  type DetectedSoftwareItem,
  type DeviceAutonomyMode,
  type DeviceDelegationScope,
  type DeviceTimelineEntry,
  type IntegrationLayer,
  type RuntimePlatform,
  type SupportedLanguage,
} from '../../src/shared/types.ts';

export const deviceAutopilotRouter = express.Router();

const VALID_PLATFORMS: RuntimePlatform[] = [
  'windows',
  'macos',
  'linux',
  'android',
  'ios',
  'web',
  'tablet',
];

const claimedPairingCredentials = new Map<
  string,
  { deviceId: string; deviceToken: string; organizationId: string; expiresAtMs: number }
>();

function pruneClaimedCredentials() {
  const now = Date.now();
  for (const [k, v] of claimedPairingCredentials.entries()) {
    if (v.expiresAtMs <= now) claimedPairingCredentials.delete(k);
  }
}

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || 'preview-user';
}

async function ensureOrgAccess(req: AuthenticatedRequest, organizationId: string) {
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, organizationId);
  }
}

function resolveRequestBaseUrl(req: express.Request): string {
  if (process.env.APP_URL?.trim()) return process.env.APP_URL.trim().replace(/\/+$/, '');
  const host = req.get('x-forwarded-host') || req.get('host') || 'localhost:3000';
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  return `${proto}://${host}`;
}

/**
 * POST /api/devices/autopilot/pair/create
 * Create a short-lived cryptographic pairing token for QR / Companion Bridge linking
 */
deviceAutopilotRouter.post(
  '/devices/autopilot/pair/create',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      if (!organizationId) {
        return res.status(400).json({ error: 'Identifiant d’organisation requis.' });
      }
      await ensureOrgAccess(req, organizationId);

      const rt = await adminPlatformStore.getOrganizationPlanRuntime(organizationId);
      const maxDevices = Number(rt.entitlements.companionDevicesMax ?? 0);
      if (maxDevices === 0) {
        return res.status(403).json({
          error: `L’appairage d’appareils compagnons est désactivé sur votre forfait « ${rt.planSpec.name} ». Passez à une formule supérieure pour piloter vos postes.`,
        });
      }
      if (maxDevices > 0) {
        const p46State = await phase46Repo.getState(organizationId).catch(() => ({ devices: [] as any[] }));
        const currentCount = Array.isArray(p46State.devices) ? p46State.devices.length : 0;
        if (currentCount >= maxDevices) {
          return res.status(403).json({
            error: `Quota d’appareils compagnons atteint (${currentCount}/${maxDevices}) sur votre forfait « ${rt.planSpec.name} ». Passez au forfait supérieur pour ajouter d’autres postes.`,
          });
        }
      }

      const rawPlatform = String(req.body?.platform || 'windows') as RuntimePlatform;
      const platform: RuntimePlatform = VALID_PLATFORMS.includes(rawPlatform)
        ? rawPlatform
        : 'windows';
      const deviceName = String(req.body?.deviceName || `Mon appareil ${platform}`).trim();
      const agentId = req.body?.agentId ? String(req.body.agentId) : null;

      const session = deviceAutopilotEngine.createPairingSession({
        organizationId,
        agentId,
        platform,
        deviceName,
      });

      const baseUrl = resolveRequestBaseUrl(req);
      const signature = session.signature || signPairToken(session.pairToken);
      return res.json({
        ok: true,
        pairToken: session.pairToken,
        signature,
        expiresAt: new Date(session.expiresAtMs).toISOString(),
        companionDownloadUrl: `${baseUrl}/api/devices/autopilot/companion-script?pairToken=${encodeURIComponent(
          session.pairToken,
        )}&sig=${encodeURIComponent(signature)}&platform=${encodeURIComponent(platform)}`,
        deepLinkUri: `aiworkforce://pair?token=${encodeURIComponent(
          session.pairToken,
        )}&sig=${encodeURIComponent(signature)}&endpoint=${encodeURIComponent(baseUrl)}`,
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Erreur création appairage.' });
    }
  },
);

/**
 * GET /api/devices/autopilot/companion-script
 * Serves a standalone zero-dependency Node.js Companion Bridge script pre-bound to pairToken
 */
deviceAutopilotRouter.get('/devices/autopilot/companion-script', (req, res) => {
  const pairToken = String(req.query.pairToken || '').trim();
  const rawPlatform = String(req.query.platform || 'windows') as RuntimePlatform;
  const platform: RuntimePlatform = VALID_PLATFORMS.includes(rawPlatform) ? rawPlatform : 'windows';
  if (!pairToken || !deviceAutopilotEngine.getPairingSession(pairToken)) {
    return res.status(404).type('text/plain').send('// Jeton d’appairage invalide ou expiré.');
  }
  const baseUrl = resolveRequestBaseUrl(req);
  const script = deviceAutopilotEngine.generateCompanionScript({
    baseUrl,
    pairToken,
    platform,
  });
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="aiworkforce-companion.mjs"');
  return res.send(script);
});

/**
 * POST /api/devices/autopilot/pair/complete
 * Called by the external Companion Agent (PC/Mac/Linux/Android/iOS) to submit real installed apps inventory
 */
deviceAutopilotRouter.post('/devices/autopilot/pair/complete', (req, res) => {
  try {
    const pairToken = String(req.body?.pairToken || '').trim();
    const presentedSig = typeof req.body?.signature === 'string' ? req.body.signature.trim() : '';
    if (!pairToken) {
      return res.status(400).json({ error: 'pairToken requis.' });
    }
    if (!presentedSig || !verifyPairSignature(pairToken, presentedSig)) {
      return res.status(403).json({ error: 'Signature cryptographique d’appairage manquante ou invalide.' });
    }
    const rawPlatform = String(req.body?.platform || 'windows') as RuntimePlatform;
    const platform: RuntimePlatform = VALID_PLATFORMS.includes(rawPlatform) ? rawPlatform : 'windows';

    const session = deviceAutopilotEngine.completePairingFromCompanion({
      pairToken,
      deviceName: String(req.body?.deviceName || `Poste ${platform}`).trim(),
      platform,
      osVersion: String(req.body?.osVersion || platform.toUpperCase()).trim(),
      companionVersion: String(req.body?.companionVersion || '2.0.0').trim(),
      detectedSoftware: Array.isArray(req.body?.detectedSoftware)
        ? req.body.detectedSoftware
        : [],
    });

    return res.json({
      ok: true,
      organizationId: session.organizationId,
      detectedCount: session.liveScanResult?.detectedSoftware.length || 0,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Appairage compagnon impossible.' });
  }
});

/**
 * GET /api/devices/autopilot/pair/status
 * Polled by both the Web UI (to detect companion check-in) and the signed companion script (to claim its deviceToken)
 */
deviceAutopilotRouter.get('/devices/autopilot/pair/status', (req, res) => {
  pruneClaimedCredentials();
  const pairToken = String(req.query.pairToken || '').trim();
  const sig = String(req.query.sig || '').trim();
  if (!pairToken) {
    return res.status(400).json({ error: 'pairToken requis.' });
  }

  const claimed = claimedPairingCredentials.get(pairToken);
  if (claimed) {
    if (sig && verifyPairSignature(pairToken, sig)) {
      claimedPairingCredentials.delete(pairToken);
      return res.json({
        ok: true,
        completed: true,
        activated: true,
        deviceId: claimed.deviceId,
        deviceToken: claimed.deviceToken,
        organizationId: claimed.organizationId,
      });
    }
    return res.json({
      ok: true,
      expired: false,
      completed: true,
      activated: true,
      deviceId: claimed.deviceId,
    });
  }

  const session = deviceAutopilotEngine.getPairingSession(pairToken);
  if (!session) {
    return res.json({ ok: false, expired: true, completed: false });
  }

  return res.json({
    ok: true,
    expired: false,
    completed: session.completed,
    liveScanResult: session.liveScanResult || null,
  });
});

/**
 * POST /api/devices/autopilot/analyze
 * Analyzes device (live companion scan OR OS profile) + agent role to produce full app inventory & Permission Passport
 */
deviceAutopilotRouter.post(
  '/devices/autopilot/analyze',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      if (!organizationId) {
        return res.status(400).json({ error: 'Identifiant d’organisation requis.' });
      }
      await ensureOrgAccess(req, organizationId);

      const rawPlatform = String(req.body?.platform || 'windows') as RuntimePlatform;
      const platform: RuntimePlatform = VALID_PLATFORMS.includes(rawPlatform)
        ? rawPlatform
        : 'windows';
      const deviceName = String(req.body?.deviceName || `Mon appareil ${platform}`).trim();
      const osVersion = String(req.body?.osVersion || platform.toUpperCase()).trim();
      const agentId = req.body?.agentId ? String(req.body.agentId) : null;
      const pairToken = req.body?.pairToken ? String(req.body.pairToken).trim() : undefined;
      const customSoftwareNames = Array.isArray(req.body?.customSoftwareNames)
        ? req.body.customSoftwareNames.map(String)
        : [];

      let agentName = 'Agent Polyvalent';
      let agentRole = 'Employé IA Opérationnel';
      if (agentId) {
        const agent = await repository.findAgentById(agentId, organizationId);
        if (agent) {
          agentName = agent.name;
          agentRole = agent.roleTitle || agent.department;
        }
      }

      if (pairToken) {
        const session = deviceAutopilotEngine.getPairingSession(pairToken);
        if (session && session.organizationId !== organizationId) {
          return res.status(403).json({ error: 'Jeton d’appairage n’appartenant pas à cette organisation.' });
        }
      }

      const payload = deviceAutopilotEngine.analyzeDeviceAndBuildPassport({
        deviceName,
        platform,
        osVersion,
        agentName,
        agentRole,
        agentId,
        pairToken,
        customSoftwareNames,
      });

      return res.json({ ok: true, payload });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Erreur analyse appareil.' });
    }
  },
);

/**
 * POST /api/devices/autopilot/dry-run
 * Simulates & validates device scope, folder confinement, safety filter, and companion readiness
 */
deviceAutopilotRouter.post(
  '/devices/autopilot/dry-run',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      if (organizationId) {
        await ensureOrgAccess(req, organizationId);
      }

      const rawPlatform = String(req.body?.platform || 'windows') as RuntimePlatform;
      const platform: RuntimePlatform = VALID_PLATFORMS.includes(rawPlatform)
        ? rawPlatform
        : 'windows';
      const deviceName = String(req.body?.deviceName || `Appareil ${platform}`).trim();
      const scanSource =
        req.body?.scanSource === 'live_companion' ? 'live_companion' : 'browser_os_profile';
      const selectedApps = Array.isArray(req.body?.selectedApps)
        ? req.body.selectedApps.map(String)
        : [];
      const allowedFolders = Array.isArray(req.body?.allowedFolders)
        ? req.body.allowedFolders.map(String).filter(Boolean)
        : [];
      const autonomyMode = (['assistant', 'semi_autonomous', 'absence_delegation'].includes(
        req.body?.autonomyMode,
      )
        ? req.body.autonomyMode
        : 'assistant') as DeviceAutonomyMode;
      const delegationScope = (req.body?.delegationScope === 'full_workspace'
        ? 'full_workspace'
        : 'selected_apps') as DeviceDelegationScope;
      const durationMinutes =
        typeof req.body?.durationMinutes === 'number' ? req.body.durationMinutes : null;

      const delegationMandate =
        autonomyMode === 'absence_delegation'
          ? deviceAutopilotEngine.buildDelegationMandate({
              active: true,
              scope: delegationScope,
              durationMinutes,
            })
          : null;

      const dryRun = deviceAutopilotEngine.runDeviceDryRun({
        deviceName,
        platform,
        scanSource,
        selectedApps,
        allowedFolders,
        autonomyMode,
        delegationMandate,
        agentName: String(req.body?.agentName || 'Agent IA'),
      });

      return res.json({ ok: true, dryRun });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Erreur test dry-run appareil.' });
    }
  },
);

/**
 * POST /api/devices/autopilot/connect
 * Registers paired device with full Permission Passport, Absence Delegation Mandate, Vault Token & Desk notification
 */
deviceAutopilotRouter.post(
  '/devices/autopilot/connect',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      if (!organizationId) {
        return res.status(400).json({ error: 'Identifiant d’organisation requis.' });
      }
      await ensureOrgAccess(req, organizationId);

      const rawPlatform = String(req.body?.platform || 'windows') as RuntimePlatform;
      const platform: RuntimePlatform = VALID_PLATFORMS.includes(rawPlatform)
        ? rawPlatform
        : 'windows';
      const deviceName = String(req.body?.deviceName || `Mon appareil ${platform}`).trim();
      const osVersion = String(req.body?.osVersion || platform.toUpperCase()).trim();
      const agentId = req.body?.agentId ? String(req.body.agentId) : null;
      const pairToken = req.body?.pairToken ? String(req.body.pairToken).trim() : undefined;
      const scanSource =
        req.body?.scanSource === 'live_companion' ? 'live_companion' : 'browser_os_profile';

      const selectedApps = Array.isArray(req.body?.selectedApps)
        ? req.body.selectedApps.map(String).filter(Boolean)
        : [];
      const detectedSoftwareInput = Array.isArray(req.body?.detectedSoftware)
        ? (req.body.detectedSoftware as DetectedSoftwareItem[])
        : [];
      const detectedSoftware = detectedSoftwareInput.map((item) => ({
        ...item,
        selectedForAgent: selectedApps.includes(item.name),
      }));

      const allowedFolders = Array.isArray(req.body?.allowedFolders)
        ? req.body.allowedFolders.map((f: unknown) => String(f).trim()).filter(Boolean)
        : ['Documents/Geniis'];
      const permissionsMatrix = Array.isArray(req.body?.permissionsMatrix)
        ? (req.body.permissionsMatrix as AgentDevicePermissionItem[])
        : [];

      const autonomyMode = (['assistant', 'semi_autonomous', 'absence_delegation'].includes(
        req.body?.autonomyMode,
      )
        ? req.body.autonomyMode
        : 'assistant') as DeviceAutonomyMode;
      const delegationScope = (req.body?.delegationScope === 'full_workspace'
        ? 'full_workspace'
        : 'selected_apps') as DeviceDelegationScope;
      const durationMinutes =
        typeof req.body?.durationMinutes === 'number' ? req.body.durationMinutes : null;

      const delegationMandate =
        autonomyMode === 'absence_delegation'
          ? deviceAutopilotEngine.buildDelegationMandate({
              active: true,
              scope: delegationScope,
              durationMinutes,
            })
          : deviceAutopilotEngine.buildDelegationMandate({
              active: false,
              scope: 'selected_apps',
            });

      let agentName = 'Agent Polyvalent';
      if (agentId) {
        const agent = await repository.findAgentById(agentId, organizationId);
        if (agent) agentName = agent.name;
      }

      const dryRun = deviceAutopilotEngine.runDeviceDryRun({
        deviceName,
        platform,
        scanSource,
        selectedApps,
        allowedFolders,
        autonomyMode,
        delegationMandate,
        agentName,
      });

      const initialTimeline: DeviceTimelineEntry[] = [
        {
          id: `tl-${crypto.randomUUID().slice(0, 8)}`,
          softwareName: 'Passeport Appareil',
          actionSummary: `Liaison établie avec ${deviceName} (${selectedApps.length} programme(s) autorisés · ${allowedFolders.length} dossier(s))`,
          status: 'completed',
          snapshotAvailable: true,
          snapshotNote: 'État initial du périmètre enregistré.',
          duringAbsence: autonomyMode === 'absence_delegation',
          createdAt: new Date().toISOString(),
        },
      ];

      const policy = PLATFORM_RUNTIME_POLICIES[platform];
      const rawDeviceToken = `uaw_dev_${crypto.randomBytes(24).toString('hex')}`;

      const device = await phase46Repo.registerDevice(
        {
          organizationId,
          deviceName,
          platform,
          osVersion,
          companionVersion: '2.0.0',
          bridgeMode: policy.bridgeMode,
          detectedSoftware:
            detectedSoftware.length > 0
              ? detectedSoftware
              : EXTENSIBLE_SOFTWARE_CATALOG.filter((sw) => sw.platforms.includes(platform)).map(
                  (sw) => ({
                    id: sw.id,
                    name: sw.name,
                    category: sw.category,
                    version: 'Prêt',
                    layerSupported: sw.preferredLayer,
                    selectedForAgent: selectedApps.includes(sw.name),
                  }),
                ),
          capabilities: policy.capabilities,
          restrictionPolicy: policy.summary,
          status: 'online',
          assignedAgentId: agentId,
          assignedAgentName: agentName,
          autonomyMode,
          permissionsMatrix,
          allowedFolders,
          delegationMandate,
          actionTimeline: initialTimeline,
          dryRunResult: dryRun,
          scanSource,
        },
        rawDeviceToken,
      );

      if (pairToken) {
        const session = deviceAutopilotEngine.getPairingSession(pairToken);
        if (session && session.organizationId === organizationId) {
          claimedPairingCredentials.set(pairToken, {
            deviceId: device.id,
            deviceToken: rawDeviceToken,
            organizationId,
            expiresAtMs: Date.now() + 3 * 60 * 1000,
          });
          deviceAutopilotEngine.consumePairingSession(pairToken);
        }
      }

      await repository.recordAudit(organizationId, {
        actorType: 'human',
        actorId: getActorId(req),
        action: 'device.autopilot.connected',
        targetType: 'companion_device',
        targetId: device.id,
        riskClass: autonomyMode === 'absence_delegation' ? 'C' : 'B',
        decision: 'approved',
        metadata: {
          deviceName,
          platform,
          assignedAgentId: agentId,
          selectedAppsCount: selectedApps.length,
          autonomyMode,
          delegationExpiresAt: delegationMandate.expiresAt || null,
        },
      });

      if (agentId) {
        await deviceAutopilotEngine.notifyAgentDeskDeviceConnected({
          organizationId,
          agentId,
          device,
          selectedApps,
        });
      }

      return res.status(201).json({
        ok: true,
        device,
        dryRun,
        message: `Appareil « ${deviceName} » relié à ${agentName} avec succès !`,
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Erreur activation liaison appareil.' });
    }
  },
);

/**
 * POST /api/devices/autopilot/delegation
 * Enable, update, or immediately revoke Absence / Temporary Full Delegation Mandate on an existing device
 */
deviceAutopilotRouter.post(
  '/devices/autopilot/delegation',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      const deviceId = String(req.body?.deviceId || '').trim();
      if (!organizationId || !deviceId) {
        return res.status(400).json({ error: 'Identifiant organisation et appareil requis.' });
      }
      await ensureOrgAccess(req, organizationId);

      const existing = await phase46Repo.findDevice(organizationId, deviceId);
      if (!existing) {
        return res.status(404).json({ error: 'Appareil introuvable.' });
      }

      const active = Boolean(req.body?.active);
      const scope = (req.body?.scope === 'full_workspace'
        ? 'full_workspace'
        : 'selected_apps') as DeviceDelegationScope;
      const durationMinutes =
        typeof req.body?.durationMinutes === 'number' ? req.body.durationMinutes : null;

      const mandate = deviceAutopilotEngine.buildDelegationMandate({
        active,
        scope,
        durationMinutes,
        reason: active
          ? 'Mode Absence activé par le patron'
          : 'Révocation de délégation demandée au retour',
      });

      const nextTimeline: DeviceTimelineEntry[] = [
        {
          id: `tl-${crypto.randomUUID().slice(0, 8)}`,
          softwareName: 'Mode Absence',
          actionSummary: active
            ? `Délégation temporaire activée (${scope === 'full_workspace' ? 'Carte blanche espace de travail' : 'Logiciels autorisés'} · ${mandate.durationLabel})`
            : 'Mandat d’absence révoqué immédiatement — retour au mode assistant encadré',
          status: 'completed' as const,
          snapshotAvailable: false,
          duringAbsence: active,
          createdAt: new Date().toISOString(),
        },
        ...(existing.actionTimeline || []),
      ].slice(0, 50);

      const updated = await phase46Repo.updateDevice(organizationId, deviceId, {
        autonomyMode: active ? 'absence_delegation' : 'assistant',
        delegationMandate: mandate,
        actionTimeline: nextTimeline,
      });

      await repository.recordAudit(organizationId, {
        actorType: 'human',
        actorId: getActorId(req),
        action: active ? 'device.delegation.granted' : 'device.delegation.revoked',
        targetType: 'companion_device',
        targetId: deviceId,
        riskClass: active ? 'C' : 'B',
        decision: 'approved',
        metadata: {
          scope,
          durationMinutes,
          expiresAt: mandate.expiresAt || null,
        },
      });

      if (existing.assignedAgentId) {
        await deviceAutopilotEngine.notifyAgentDeskDelegationChanged({
          organizationId,
          agentId: existing.assignedAgentId,
          deviceName: existing.deviceName,
          mandate,
        });
      }

      return res.json({
        ok: true,
        device: updated,
        message: active
          ? `Mode Absence activé (${mandate.durationLabel}). Vous pourrez tout révoquer et contrôler à votre retour.`
          : 'Délégation révoquée : l’agent est repassé en mode assistant encadré.',
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Erreur gestion délégation.' });
    }
  },
);

/**
 * POST /api/devices/autopilot/dispatch-task
 * Dispatches an end-to-end software task to the device respecting Passport apps, Absence Delegation & Safety Guards
 */
deviceAutopilotRouter.post(
  '/devices/autopilot/dispatch-task',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      const deviceId = String(req.body?.deviceId || '').trim();
      const softwareName = String(req.body?.softwareName || '').trim();
      const objective = String(req.body?.objective || '').trim();
      const language = (SUPPORTED_LANGUAGES.includes(req.body?.language)
        ? req.body.language
        : 'fr') as SupportedLanguage;

      if (!organizationId || !deviceId || !softwareName || !objective) {
        return res.status(400).json({ error: 'Appareil, logiciel et objectif requis.' });
      }
      if (/(1password|bitwarden|keepass|lastpass|dashlane|keychain|trousseau|metamask|ledger|banque|banking|paypal|revolut)/i.test(softwareName)) {
        return res.status(403).json({
          error: `Garde-fou verrouillé : l’accès à « ${softwareName} » (mots de passe / finance sensible) est strictement bloqué.`,
        });
      }
      await ensureOrgAccess(req, organizationId);

      const device = await phase46Repo.findDevice(organizationId, deviceId);
      if (!device) {
        return res.status(404).json({ error: 'Appareil introuvable.' });
      }

      // Check app whitelist unless full_workspace delegation is active
      const selectedApps = (device.detectedSoftware || [])
        .filter((s) => s.selectedForAgent)
        .map((s) => s.name.toLowerCase());
      const fullWorkspace =
        device.autonomyMode === 'absence_delegation' &&
        device.delegationMandate?.active &&
        device.delegationMandate.scope === 'full_workspace';

      if (
        !fullWorkspace &&
        selectedApps.length > 0 &&
        !selectedApps.some((a) => a === softwareName.toLowerCase() || softwareName.toLowerCase().includes(a))
      ) {
        return res.status(403).json({
          error: `Le logiciel « ${softwareName} » n’est pas autorisé dans le Passeport de cet appareil.`,
        });
      }

      const matchedSoftware = (device.detectedSoftware || []).find(
        (s) => s.name.toLowerCase() === softwareName.toLowerCase(),
      );
      let planned: {
        integrationLayer: IntegrationLayer;
        actionSummary: string;
        proposedCommand: string;
        riskClass: 'A' | 'B' | 'C' | 'D' | 'E';
        verificationNotes: string;
      };
      try {
        planned = await planSoftwareControlWithUAIE({
          organizationId,
          softwareName,
          platform: device.platform,
          objective,
          language,
        });
      } catch {
        const layer: IntegrationLayer = matchedSoftware?.layerSupported || 'native_api';
        planned = {
          integrationLayer: layer,
          actionSummary: `${softwareName} : ${objective}`,
          proposedCommand: `aiworkforce-task --app "${softwareName.replace(/"/g, '')}" --mode ${layer} --confined-folders`,
          riskClass: layer === 'controlled_script' ? 'C' : 'B',
          verificationNotes:
            'Planificateur local déterministe actif (confinement dossiers + snapshot préalable appliqués).',
        };
      }

      const safety = evaluateCommandSafety(
        device.platform,
        planned.integrationLayer,
        planned.proposedCommand,
      );

      const isAutonomousExecution =
        safety.allowedToQueue &&
        (device.autonomyMode === 'absence_delegation' && device.delegationMandate?.active
          ? true
          : device.autonomyMode === 'semi_autonomous' && planned.riskClass !== 'D' && planned.riskClass !== 'E');

      const logStatus = !safety.allowedToQueue ? 'blocked' : 'awaiting_approval';

      const action = await phase46Repo.createSoftwareAction({
        organizationId,
        deviceId: device.id,
        agentId: device.assignedAgentId || null,
        softwareName,
        integrationLayer: planned.integrationLayer,
        actionSummary: planned.actionSummary,
        proposedCommand: planned.proposedCommand,
        riskClass: planned.riskClass,
        status: logStatus,
        verificationNotes: `${safety.reason} | ${planned.verificationNotes}`,
      });

      const timelineEntry: DeviceTimelineEntry = {
        id: action.id,
        softwareName,
        actionSummary: planned.actionSummary,
        status: logStatus === 'blocked' ? 'blocked' : 'awaiting_approval',
        snapshotAvailable: safety.allowedToQueue,
        snapshotNote: safety.allowedToQueue
          ? device.scanSource === 'live_companion'
            ? `Sauvegarde préalable prête dans ${(device.allowedFolders || [])[0] || 'Documents/Geniis'} (en file d’attente pour le Compagnon)`
            : 'Planifié en mode profil navigateur : connectez l’agent Compagnon pour exécution locale vérifiée.'
          : null,
        duringAbsence: Boolean(device.delegationMandate?.active),
        createdAt: new Date().toISOString(),
      };

      const updatedDevice = await phase46Repo.updateDevice(organizationId, device.id, {
        actionTimeline: [timelineEntry, ...(device.actionTimeline || [])].slice(0, 50),
      });

      await repository.meterCredits(
        organizationId,
        'ai_reasoning',
        -0.35,
        `Pilotage appareil : ${softwareName}`,
        `devtask-${action.id}`,
      );

      return res.status(201).json({
        ok: true,
        action,
        device: updatedDevice,
        autonomous: isAutonomousExecution,
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Erreur planification tâche appareil.' });
    }
  },
);

/**
 * POST /api/devices/autopilot/rollback-action
 * Rolls back an action entry in the device Black-Box Timeline from its snapshot
 */
deviceAutopilotRouter.post(
  '/devices/autopilot/rollback-action',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      const deviceId = String(req.body?.deviceId || '').trim();
      const entryId = String(req.body?.entryId || '').trim();
      if (!organizationId || !deviceId || !entryId) {
        return res.status(400).json({ error: 'Paramètres manquants pour annuler l’action.' });
      }
      await ensureOrgAccess(req, organizationId);

      const device = await phase46Repo.findDevice(organizationId, deviceId);
      if (!device) {
        return res.status(404).json({ error: 'Appareil introuvable.' });
      }

      const targetEntry = (device.actionTimeline || []).find((e) => e.id === entryId);
      if (!targetEntry) {
        return res.status(404).json({ error: 'Entrée de chronologie introuvable sur cet appareil.' });
      }

      const rollbackAction = await phase46Repo.createSoftwareAction({
        organizationId,
        deviceId: device.id,
        agentId: device.assignedAgentId || null,
        softwareName: targetEntry.softwareName || 'Système Snapshot',
        integrationLayer: 'controlled_script',
        actionSummary: `Restauration snapshot pour : ${targetEntry.actionSummary}`,
        proposedCommand: `aiworkforce-rollback --entry "${entryId.replace(/"/g, '')}" --restore-snapshot`,
        riskClass: 'B',
        status: 'awaiting_approval',
        verificationNotes: 'Ordre de restauration snapshot transmis à la file d’exécution du poste.',
      });

      const nextTimeline = (device.actionTimeline || []).map((entry) =>
        entry.id === entryId
          ? {
              ...entry,
              status: 'rolled_back' as const,
              snapshotNote:
                device.scanSource === 'live_companion'
                  ? `Restauration snapshot demandée au Compagnon (tâche ${rollbackAction.id.slice(0, 8)}).`
                  : 'Action annulée et marquée restaurée dans la chronologie de sécurité.',
            }
          : entry,
      );

      const updated = await phase46Repo.updateDevice(organizationId, deviceId, {
        actionTimeline: nextTimeline,
      });

      await repository.recordAudit(organizationId, {
        actorType: 'human',
        actorId: getActorId(req),
        action: 'device.action.rolled_back',
        targetType: 'companion_device',
        targetId: deviceId,
        riskClass: 'B',
        decision: 'approved',
        metadata: { entryId, rollbackActionId: rollbackAction.id },
      });

      return res.json({
        ok: true,
        device: updated,
        rollbackAction,
        message: 'Action annulée et ordre de restauration snapshot enregistré.',
      });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Impossible d’annuler cette action.' });
    }
  },
);

/**
 * POST /api/devices/autopilot/disconnect
 * Instant red-button revocation: wipes device token in Vault, disconnects device, logs audit, and notifies Agent Desk
 */
deviceAutopilotRouter.post(
  '/devices/autopilot/disconnect',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      const deviceId = String(req.body?.deviceId || '').trim();
      if (!organizationId || !deviceId) {
        return res.status(400).json({ error: 'Identifiant organisation et appareil requis.' });
      }
      await ensureOrgAccess(req, organizationId);

      const existing = await phase46Repo.findDevice(organizationId, deviceId);
      await phase46Repo.deleteDevice(organizationId, deviceId);

      await repository.recordAudit(organizationId, {
        actorType: 'human',
        actorId: getActorId(req),
        action: 'device.autopilot.disconnected',
        targetType: 'companion_device',
        targetId: deviceId,
        riskClass: 'D',
        decision: 'approved',
        metadata: {
          deviceName: existing?.deviceName || null,
          platform: existing?.platform || null,
          assignedAgentId: existing?.assignedAgentId || null,
        },
      });

      if (existing?.assignedAgentId) {
        await deviceAutopilotEngine.notifyAgentDeskDeviceDisconnected({
          organizationId,
          agentId: existing.assignedAgentId,
          deviceName: existing.deviceName,
        });
      }

      return res.json({
        ok: true,
        message:
          'Liaison coupée immédiatement. Tous les accès sur cet appareil ont été révoqués sans impacter vos fichiers.',
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erreur lors de la révocation.' });
    }
  },
);

/**
 * POST /api/devices/autopilot/companion/heartbeat
 * Authenticated exclusively with the per-device Vault token issued during connection
 */
deviceAutopilotRouter.post('/devices/autopilot/companion/heartbeat', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const organizationId = String(req.body?.organizationId || '').trim();
    const deviceId = String(req.body?.deviceId || '').trim();
    if (!token || !organizationId || !deviceId) {
      return res.status(401).json({ error: 'Authentification appareil invalide.', revoked: true });
    }

    const valid = await phase46Repo.verifyDeviceSecretToken(organizationId, deviceId, token);
    const device = await phase46Repo.findDevice(organizationId, deviceId);
    if (!valid || !device) {
      return res.status(401).json({ error: 'Liaison révoquée ou appareil introuvable.', revoked: true });
    }

    await phase46Repo.updateDevice(organizationId, deviceId, {
      status: 'online',
      lastHeartbeatAt: new Date().toISOString(),
    });

    const state = await phase46Repo.getState(organizationId);
    const pendingTasks = state.softwareActions.filter(
      (a) =>
        a.deviceId === deviceId &&
        a.status === 'awaiting_approval' &&
        device.autonomyMode === 'absence_delegation' &&
        device.delegationMandate?.active,
    );

    return res.json({
      ok: true,
      autonomyMode: device.autonomyMode,
      delegationMandate: device.delegationMandate || null,
      allowedFolders: device.allowedFolders || [],
      pendingTasks,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erreur heartbeat compagnon.' });
  }
});

/**
 * POST /api/devices/autopilot/companion/report-task
 * Authenticated with per-device Vault token to report task execution & snapshot backup
 */
deviceAutopilotRouter.post('/devices/autopilot/companion/report-task', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const organizationId = String(req.body?.organizationId || '').trim();
    const deviceId = String(req.body?.deviceId || '').trim();
    const actionId = String(req.body?.actionId || '').trim();
    const snapshotNote = String(req.body?.snapshotNote || 'Snapshot enregistré').trim();

    if (!token || !organizationId || !deviceId || !actionId) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }

    const valid = await phase46Repo.verifyDeviceSecretToken(organizationId, deviceId, token);
    const device = await phase46Repo.findDevice(organizationId, deviceId);
    if (!valid || !device) {
      return res.status(401).json({ error: 'Liaison révoquée.', revoked: true });
    }

    const resolved = await phase46Repo.resolveSoftwareAction(organizationId, actionId, 'approve');
    const beforeHash = req.body?.beforeHash ? String(req.body.beforeHash).slice(0, 16) : null;
    const afterHash = req.body?.afterHash ? String(req.body.afterHash).slice(0, 16) : null;
    const hashDiffNote =
      beforeHash && afterHash
        ? ` [SHA: ${beforeHash} -> ${afterHash}]`
        : '';

    const nextTimeline = (device.actionTimeline || []).map((entry) =>
      entry.id === actionId
        ? {
            ...entry,
            status: 'completed' as const,
            snapshotAvailable: true,
            snapshotNote: `${snapshotNote}${hashDiffNote}`,
          }
        : entry,
    );
    await phase46Repo.updateDevice(organizationId, deviceId, { actionTimeline: nextTimeline });

    return res.json({ ok: true, action: resolved });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Erreur rapport tâche compagnon.' });
  }
});

/**
 * POST /api/devices/autopilot/:id/absence-relay
 * Generates a concise ~60s executive return briefing (+ optional Gemini TTS WAV audio)
 * summarizing all delegated actions carried out or pending while away.
 */
deviceAutopilotRouter.post(
  '/devices/autopilot/:id/absence-relay',
  verifySupabaseAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const organizationId = String(req.body?.organizationId || '').trim();
      const deviceId = String(req.params.id || '').trim();
      if (!organizationId || !deviceId) {
        return res.status(400).json({ error: 'organizationId et appareil requis.' });
      }
      await ensureOrgAccess(req, organizationId);

      const device = await phase46Repo.findDevice(organizationId, deviceId);
      if (!device) {
        return res.status(404).json({ error: 'Appareil compagnon introuvable.' });
      }

      const state = await phase46Repo.getState(organizationId);
      const deviceActions = state.softwareActions.filter((a) => a.deviceId === deviceId);
      const timeline = device.actionTimeline || [];
      const completed =
        deviceActions.filter((a) => a.status === 'verified_executed').length +
        timeline.filter((t) => t.status === 'completed').length;
      const rolledBack = timeline.filter((t) => t.status === 'rolled_back').length;
      const pending = deviceActions.filter((a) => a.status === 'awaiting_approval').length;

      const recentHighlights =
        deviceActions.length > 0
          ? deviceActions.slice(0, 4).map((a) => {
              const statusFr =
                a.status === 'verified_executed'
                  ? 'terminée'
                  : a.status === 'blocked'
                    ? 'bloquée par sécurité'
                    : a.status === 'awaiting_approval'
                      ? 'en attente de votre accord'
                      : 'annulée';
              return `${a.softwareName} (${a.actionSummary}) : ${statusFr}`;
            })
          : timeline.slice(0, 4).map((t) => {
              const statusFr =
                t.status === 'completed'
                  ? 'terminée'
                  : t.status === 'rolled_back'
                    ? 'annulée par rollback'
                    : t.status === 'awaiting_approval'
                      ? 'en attente'
                      : 'bloquée';
              return `${t.softwareName} (${t.actionSummary}) : ${statusFr}`;
            });

      const briefingScript = [
        `Bonjour, voici votre relais de retour d’absence sur l’appareil ${device.deviceName}.`,
        device.delegationMandate?.reason
          ? `Le mandat confié portait sur : ${device.delegationMandate.reason}.`
          : `Synthèse des opérations suivies sur cet appareil.`,
        `Au total, ${completed} action${completed > 1 ? 's ont été exécutées' : ' a été exécutée'} avec succès, ${pending} reste${pending > 1 ? 'nt' : ''} en attente de validation humaine et ${rolledBack} a été restaurée par rollback.`,
        recentHighlights.length > 0
          ? `Points clés : ${recentHighlights.join(' ; ')}.`
          : `Aucune action critique en suspens : votre poste est prêt pour votre reprise en main.`,
      ].join(' ');

      let audioBase64: string | null = null;
      let audioMimeType: string | null = null;
      let ttsMode: 'gemini_wav' | 'browser_speech' = 'browser_speech';

      try {
        const wav = await generateSpeechWavWithGemini({
          text: briefingScript,
          voiceName: String(req.body?.voiceName || 'Kore'),
        });
        audioBase64 = wav.wavBuffer.toString('base64');
        audioMimeType = wav.mimeType;
        ttsMode = 'gemini_wav';
        await repository.meterCredits(
          organizationId,
          'ai_reasoning',
          -0.2,
          `Relais vocal d’absence : ${device.deviceName}`,
          `relay-${device.id}-${Date.now()}`,
        );
      } catch {
        ttsMode = 'browser_speech';
      }

      await repository.recordAudit(organizationId, {
        actorType: 'human',
        actorId: getActorId(req),
        action: 'device.autopilot.absence_relay_played',
        targetType: 'companion_device',
        targetId: deviceId,
        riskClass: 'A',
        decision: 'allowed',
        metadata: {
          ttsMode,
          completedCount: completed,
          pendingCount: pending,
        },
      });

      return res.json({
        deviceId,
        deviceName: device.deviceName,
        actionsCount: Math.max(deviceActions.length, timeline.length),
        completedCount: completed,
        rolledBackCount: rolledBack,
        pendingCount: pending,
        estimatedDurationSec: 60,
        briefingScript,
        actionsHighlight: recentHighlights,
        audioBase64,
        audioMimeType,
        ttsMode,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erreur génération relais d’absence.' });
    }
  },
);

export function buildDesktopInstallerPayload(
  os: string,
  baseUrl: string,
  rawOrgId?: string,
): {
  filename: string;
  contentType: string;
  body: string;
} {
  const safeBaseUrl = /^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?(?:\/[^\s"']*)?$/i.test(baseUrl)
    ? baseUrl.replace(/\/+$/, '')
    : 'https://app.geniis.app';
  const safeOrg = (rawOrgId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const targetUrl = safeOrg ? `${safeBaseUrl}/?org=${safeOrg}` : safeBaseUrl;

  if (os === 'windows') {
    const script = [
      '@echo off',
      'setlocal',
      `set "APP_URL=${targetUrl}"`,
      'set "APP_NAME=Geniis"',
      'echo Installation de %APP_NAME% sur votre Bureau Windows...',
      'set "BROWSER="',
      'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
      'if not defined BROWSER if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
      'if not defined BROWSER if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
      'if not defined BROWSER if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"',
      'if defined BROWSER (',
      '  powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = New-Object -ComObject WScript.Shell; $d = [Environment]::GetFolderPath(\'Desktop\'); $sc = $s.CreateShortcut(\\"$d\\%APP_NAME%.lnk\\"); $sc.TargetPath = $env:BROWSER; $sc.Arguments = \'--app=\' + $env:APP_URL; $sc.Description = \'Geniis Desktop\'; $sc.Save()"',
      '  start "" "%BROWSER%" --app="%APP_URL%"',
      ') else (',
      '  powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = New-Object -ComObject WScript.Shell; $d = [Environment]::GetFolderPath(\'Desktop\'); $sc = $s.CreateShortcut(\\"$d\\%APP_NAME%.url\\"); $sc.TargetPath = $env:APP_URL; $sc.Save()"',
      '  start "" "%APP_URL%"',
      ')',
      'echo Termine ! Raccourci cree sur votre Bureau Windows.',
      'pause',
    ].join('\r\n');
    return {
      filename: 'Geniis-Windows-Installer.cmd',
      contentType: 'application/x-msdos-program; charset=utf-8',
      body: script,
    };
  }

  if (os === 'macos') {
    const script = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      `APP_URL="${targetUrl}"`,
      'APP_DIR="$HOME/Applications/Geniis.app"',
      'mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources"',
      'cat > "$APP_DIR/Contents/Info.plist" <<EOF',
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0"><dict>',
      '<key>CFBundleName</key><string>Geniis</string>',
      '<key>CFBundleIdentifier</key><string>com.genuisbox.geniis</string>',
      '<key>CFBundleExecutable</key><string>launch</string>',
      '<key>CFBundlePackageType</key><string>APPL</string>',
      '<key>CFBundleVersion</key><string>1.0.0</string>',
      '</dict></plist>',
      'EOF',
      'cat > "$APP_DIR/Contents/MacOS/launch" <<EOF',
      '#!/usr/bin/env bash',
      'if [ -d "/Applications/Google Chrome.app" ]; then',
      `  open -na "Google Chrome" --args --app="${targetUrl}"`,
      'elif [ -d "/Applications/Microsoft Edge.app" ]; then',
      `  open -na "Microsoft Edge" --args --app="${targetUrl}"`,
      'else',
      `  open "${targetUrl}"`,
      'fi',
      'EOF',
      'chmod +x "$APP_DIR/Contents/MacOS/launch"',
      'echo "Application installee dans : $APP_DIR"',
      'open "$APP_DIR"',
    ].join('\n');
    return {
      filename: 'Geniis-macOS-Installer.command',
      contentType: 'application/x-shellscript; charset=utf-8',
      body: script,
    };
  }

  if (os === 'linux') {
    const script = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      'DESKTOP_DIR="$HOME/.local/share/applications"',
      'mkdir -p "$DESKTOP_DIR"',
      'EXEC_CMD="xdg-open \\"' + targetUrl + '\\""',
      'if command -v google-chrome >/dev/null 2>&1; then EXEC_CMD="google-chrome --app=' + targetUrl + '"; fi',
      'if command -v chromium >/dev/null 2>&1; then EXEC_CMD="chromium --app=' + targetUrl + '"; fi',
      'cat > "$DESKTOP_DIR/geniis.desktop" <<EOF',
      '[Desktop Entry]',
      'Type=Application',
      'Name=Geniis',
      'Comment=Plateforme d\'agents IA autonomes (Groupe Genuis Box)',
      'Exec=$EXEC_CMD',
      'Terminal=false',
      'Categories=Office;Utility;',
      'EOF',
      'chmod +x "$DESKTOP_DIR/geniis.desktop"',
      'echo "Lanceur Linux cree dans $DESKTOP_DIR/geniis.desktop"',
    ].join('\n');
    return {
      filename: 'geniis-linux-installer.sh',
      contentType: 'application/x-shellscript; charset=utf-8',
      body: script,
    };
  }

  if (os === 'tauri-config') {
    const tauriConfig = {
      productName: 'Geniis',
      version: '1.0.0',
      identifier: 'com.genuisbox.geniis',
      build: {
        frontendDist: '../dist',
        devUrl: safeBaseUrl,
      },
      app: {
        windows: [
          {
            title: 'Geniis',
            width: 1360,
            height: 860,
            resizable: true,
            url: targetUrl,
          },
        ],
      },
      bundle: {
        active: true,
        targets: ['msi', 'nsis', 'dmg', 'app', 'deb', 'appimage'],
      },
    };
    return {
      filename: 'tauri.conf.json',
      contentType: 'application/json; charset=utf-8',
      body: JSON.stringify(tauriConfig, null, 2),
    };
  }

  const capacitorConfig = {
    appId: 'com.genuisbox.geniis',
    appName: 'Geniis',
    webDir: 'dist',
    server: {
      url: targetUrl,
      cleartext: safeBaseUrl.startsWith('http://'),
    },
    ios: { contentInset: 'automatic' },
    android: { allowMixedContent: false },
  };
  return {
    filename: 'capacitor.config.json',
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(capacitorConfig, null, 2),
  };
}

/**
 * GET /api/devices/autopilot/desktop-installer?os=windows|macos|linux|tauri-config|capacitor-config
 * Public download helper for Windows / macOS / Linux / Mobile Store wrappers
 */
deviceAutopilotRouter.get('/devices/autopilot/desktop-installer', (req, res) => {
  const os = String(req.query.os || 'windows').toLowerCase().trim();
  const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
  const payload = buildDesktopInstallerPayload(os, resolveRequestBaseUrl(req), orgId);
  res.setHeader('Content-Type', payload.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${payload.filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.send(payload.body);
});

