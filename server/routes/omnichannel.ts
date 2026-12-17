import express from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { phase46Repo } from '../services/repositoryPhase46.ts';
import { authSecurityStore } from '../services/authSecurityStore.ts';
import {
  dispatchOmnichannelReplyAndAct,
  listOmnichannelInbox,
  normalizeOmnichannelChannel,
  processInboundOmnichannelMessage,
  verifyHmacSha256Signature,
  verifyWhatsAppChallenge,
} from '../services/omnichannelEngine.ts';

export const omnichannelRouter = express.Router();

type RawBodyRequest = express.Request & { rawBody?: Buffer };

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || 'preview-user';
}

async function ensureOrgAccess(req: AuthenticatedRequest, orgId: string) {
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, orgId);
  }
}

// 1. Public Meta WhatsApp Webhook Verification Challenge (GET)
omnichannelRouter.get('/omnichannel/webhook/whatsapp', (req, res) => {
  const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : undefined;
  const verifyToken =
    typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : undefined;
  const challenge =
    typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : undefined;

  const check = verifyWhatsAppChallenge(mode, verifyToken, challenge);
  if (!check.ok || !check.challenge) {
    return res.status(403).json({ error: 'Vérification webhook WhatsApp refusée.' });
  }
  return res.status(200).send(check.challenge);
});

// 2. Public Inbound WhatsApp Cloud API Webhook (POST)
omnichannelRouter.post('/omnichannel/webhook/whatsapp', async (req: RawBodyRequest, res) => {
  try {
    const sigHeader = req.get('x-hub-signature-256');
    const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
    const allowUnsignedDev =
      process.env.NODE_ENV !== 'production' && process.env.ALLOW_UNSIGNED_WEBHOOKS_DEV === 'true';
    if (!appSecret && !allowUnsignedDev) {
      return res.status(503).json({ error: 'Webhook WhatsApp non configuré (WHATSAPP_APP_SECRET requis).' });
    }
    if (appSecret && !verifyHmacSha256Signature(req.rawBody || JSON.stringify(req.body || {}), sigHeader, appSecret)) {
      return res.status(401).json({ error: 'Signature WhatsApp invalide.' });
    }

    const entry = req.body?.entry?.[0]?.changes?.[0]?.value;
    const msg = entry?.messages?.[0];
    const fromPhone = String(msg?.from || req.body?.from || '').trim();
    const messageText = String(msg?.text?.body || req.body?.text || '').trim();
    const orgId = String(req.query.organizationId || req.body?.organizationId || 'preview-org-default').trim();

    if (!fromPhone || !messageText) {
      return res.status(200).json({ received: true, ignored: true });
    }

    const result = await processInboundOmnichannelMessage({
      organizationId: orgId,
      channel: 'whatsapp',
      senderOrTarget: fromPhone,
      content: messageText,
      autoReply: true,
    });

    return res.status(200).json({ received: true, result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erreur traitement webhook WhatsApp.' });
  }
});

// 3. Public Generic Inbound Channel Webhook (Email / Slack / Telegram / Social / Connectors)
omnichannelRouter.post('/omnichannel/webhook/:channel', async (req: RawBodyRequest, res) => {
  try {
    const channel = normalizeOmnichannelChannel(req.params.channel);
    const sigHeader = req.get('x-webhook-signature') || req.get('x-aiworkforce-signature');
    const secret = (process.env.OMNICHANNEL_WEBHOOK_SECRET || '').trim();
    const allowUnsignedDev =
      process.env.NODE_ENV !== 'production' && process.env.ALLOW_UNSIGNED_WEBHOOKS_DEV === 'true';
    if (!secret && !allowUnsignedDev) {
      return res.status(503).json({ error: 'Webhook omnicanal non configuré (OMNICHANNEL_WEBHOOK_SECRET requis).' });
    }
    if (secret && !verifyHmacSha256Signature(req.rawBody || JSON.stringify(req.body || {}), sigHeader, secret)) {
      return res.status(401).json({ error: 'Signature webhook omnicanal invalide.' });
    }

    const orgId = String(req.query.organizationId || req.body?.organizationId || 'preview-org-default').trim();
    const sender = String(req.body?.from || req.body?.sender || req.body?.senderOrTarget || '').trim();
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : undefined;
    const content = String(req.body?.text || req.body?.content || req.body?.message || '').trim();

    if (!sender || !content) {
      return res.status(400).json({ error: 'Expéditeur et contenu du message requis.' });
    }

    const result = await processInboundOmnichannelMessage({
      organizationId: orgId,
      channel,
      senderOrTarget: sender,
      subject,
      content,
      autoReply: req.body?.autoReply !== false,
    });
    return res.status(200).json({ received: true, result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erreur traitement message entrant.' });
  }
});

// 4. Authenticated Inbox + Connected Channels Snapshot
omnichannelRouter.get('/omnichannel/inbox', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '').trim();
    if (!orgId) return res.status(400).json({ error: 'organizationId requis.' });
    await ensureOrgAccess(req, orgId);

    const [records, phase46, emailProvider] = await Promise.all([
      listOmnichannelInbox(orgId),
      phase46Repo.getState(orgId).catch(() => ({ cmsConnections: [] as any[], devices: [] as any[] })),
      authSecurityStore.getActiveEmailProviderRuntime().catch(() => null),
    ]);

    const whatsappConn = phase46.cmsConnections.find(
      (c) => c.provider === 'whatsapp_business' && c.status === 'active',
    );
    const whatsappReady = Boolean(whatsappConn || process.env.WHATSAPP_ACCESS_TOKEN);
    const emailReady = Boolean(emailProvider);

    return res.json({
      records,
      whatsappReady,
      emailReady,
      connectedSites: phase46.cmsConnections.map((c) => ({
        id: c.id,
        label: c.label,
        provider: c.provider,
        autonomyLevel: c.autonomyLevel,
        status: c.status,
      })),
      connectedDevices: (phase46.devices || []).map((d: any) => ({
        id: d.id,
        deviceName: d.deviceName,
        platform: d.platform,
        autonomyMode: d.autonomyMode,
        absenceActive: Boolean(d.delegationMandate?.active),
      })),
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Erreur lecture boîte omnicanale.' });
  }
});

// 5. Authenticated Direct Dispatch + Action from Agent Desk Chat / Omnichannel Panel
omnichannelRouter.post('/omnichannel/reply-and-act', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const target = String(req.body?.target || '').trim();
    const message = String(req.body?.message || req.body?.instructionOrMessage || '').trim();
    const channel = normalizeOmnichannelChannel(req.body?.channel);
    if (!orgId || !target || !message) {
      return res.status(400).json({ error: 'Organisation, destinataire et message/consigne requis.' });
    }
    await ensureOrgAccess(req, orgId);

    const result = await dispatchOmnichannelReplyAndAct({
      organizationId: orgId,
      userId: getActorId(req),
      channel,
      target,
      subject: typeof req.body?.subject === 'string' ? req.body.subject.trim() : undefined,
      instructionOrMessage: message,
      agentId: typeof req.body?.agentId === 'string' ? req.body.agentId.trim() : undefined,
      autoPolishWithAi: req.body?.autoPolishWithAi !== false,
      targetSiteConnectionId:
        typeof req.body?.targetSiteConnectionId === 'string' && req.body.targetSiteConnectionId.trim()
          ? req.body.targetSiteConnectionId.trim()
          : undefined,
      targetDeviceId:
        typeof req.body?.targetDeviceId === 'string' && req.body.targetDeviceId.trim()
          ? req.body.targetDeviceId.trim()
          : undefined,
    });

    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Erreur lors de l’envoi omnicanal.' });
  }
});

// 6. Authenticated Inbound Message Simulation (tests Grand RAG + Auto-Action loop safely from Desk)
omnichannelRouter.post('/omnichannel/simulate-inbound', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || '').trim();
    const sender = String(req.body?.sender || '').trim();
    const content = String(req.body?.content || '').trim();
    const channel = normalizeOmnichannelChannel(req.body?.channel || 'whatsapp');
    if (!orgId || !sender || !content) {
      return res.status(400).json({ error: 'Expéditeur et message client requis.' });
    }
    await ensureOrgAccess(req, orgId);

    const result = await processInboundOmnichannelMessage({
      organizationId: orgId,
      channel,
      senderOrTarget: sender,
      subject: typeof req.body?.subject === 'string' ? req.body.subject.trim() : undefined,
      content,
      preferredAgentId: typeof req.body?.agentId === 'string' ? req.body.agentId.trim() : undefined,
      autoReply: req.body?.autoReply !== false,
      targetSiteConnectionId:
        typeof req.body?.targetSiteConnectionId === 'string' && req.body.targetSiteConnectionId.trim()
          ? req.body.targetSiteConnectionId.trim()
          : undefined,
      targetDeviceId:
        typeof req.body?.targetDeviceId === 'string' && req.body.targetDeviceId.trim()
          ? req.body.targetDeviceId.trim()
          : undefined,
    });

    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Erreur simulation message entrant.' });
  }
});
