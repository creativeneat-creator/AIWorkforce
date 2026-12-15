import crypto from 'node:crypto';
import type {
  OmnichannelChannel,
  OmnichannelDispatchResult,
  OmnichannelMessageRecord,
  RiskClass,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { repository } from './repository.ts';
import { phase46Repo } from './repositoryPhase46.ts';
import { assertSafeExternalHttpsUrl, executeCmsAction } from './cmsAndRuntime.ts';
import { generateUnifiedAiTextOrJson, parseJsonSafely } from './unifiedAiBrain.ts';
import { authSecurityStore } from './authSecurityStore.ts';
import { dispatchTransactionalEmail } from './otpEngine.ts';
import { validateEmailWithShield } from './emailShield.ts';

const VALID_CHANNELS = new Set<OmnichannelChannel>([
  'whatsapp',
  'email',
  'slack',
  'telegram',
  'instagram',
  'facebook',
  'linkedin',
  'x_twitter',
  'wordpress',
  'shopify',
  'prestashop',
  'custom_connector',
]);

const memOmnichannelInbox = new Map<string, OmnichannelMessageRecord[]>();

export function normalizeOmnichannelChannel(raw?: string): OmnichannelChannel {
  const c = String(raw || 'custom_connector').toLowerCase().trim() as OmnichannelChannel;
  return VALID_CHANNELS.has(c) ? c : 'custom_connector';
}

export function verifyHmacSha256Signature(
  rawBody: Buffer | string,
  headerSig: string | undefined,
  secret: string | undefined,
): boolean {
  const cleanSecret = (secret || '').trim();
  if (!cleanSecret) return true; // Optional when not configured
  const rawSig = (headerSig || '').trim();
  if (!rawSig) return false;
  const cleanHex = rawSig.replace(/^sha256=/i, '').trim();
  const expectedHex = crypto.createHmac('sha256', cleanSecret).update(rawBody).digest('hex');
  try {
    const a = Buffer.from(cleanHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyWhatsAppChallenge(
  mode: string | undefined,
  verifyToken: string | undefined,
  challenge: string | undefined,
): { ok: boolean; challenge?: string } {
  const expected = (process.env.WHATSAPP_VERIFY_TOKEN || '').trim();
  if (mode !== 'subscribe' || !challenge) return { ok: false };
  if (!expected) {
    return { ok: false };
  }
  const actualBuf = Buffer.from(String(verifyToken || ''), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return { ok: false };
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return { ok: false };
  return { ok: true, challenge: String(challenge) };
}

function storeInboxRecord(orgId: string, record: OmnichannelMessageRecord): void {
  const list = memOmnichannelInbox.get(orgId) || [];
  list.unshift(record);
  memOmnichannelInbox.set(orgId, list.slice(0, 80));
}

export async function listOmnichannelInbox(orgId: string): Promise<OmnichannelMessageRecord[]> {
  const mem = memOmnichannelInbox.get(orgId);
  if (mem && mem.length > 0) return mem;

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data } = await admin
        .from('audit_logs')
        .select('*')
        .eq('organization_id', orgId)
        .eq('action', 'omnichannel.message')
        .order('created_at', { ascending: false })
        .limit(40);
      if (Array.isArray(data) && data.length > 0) {
        const mapped: OmnichannelMessageRecord[] = data
          .map((row: any) => row?.metadata?.record)
          .filter(Boolean);
        memOmnichannelInbox.set(orgId, mapped);
        return mapped;
      }
    } catch {
      // non-blocking
    }
  }
  return mem || [];
}

async function persistRecordAudit(orgId: string, record: OmnichannelMessageRecord, riskClass: RiskClass) {
  storeInboxRecord(orgId, record);
  await repository
    .recordAudit(orgId, {
      actorType: 'agent',
      actorId: record.agentId || 'omnichannel-router',
      action: 'omnichannel.message',
      targetType: `channel:${record.channel}`,
      targetId: record.id,
      riskClass,
      decision: record.requiresApproval ? 'pending_approval' : 'allowed',
      metadata: { record },
    })
    .catch(() => null);
}

async function sendViaWhatsAppCloudApi(input: {
  organizationId: string;
  recipientPhone: string;
  text: string;
}): Promise<{ delivered: boolean; note: string }> {
  const state = await phase46Repo.getState(input.organizationId).catch(() => ({ cmsConnections: [] as any[] }));
  const waConn = state.cmsConnections.find((c) => c.provider === 'whatsapp_business' && c.status === 'active');
  const vaultToken = waConn ? await phase46Repo.getCmsSecretToken(input.organizationId, waConn.id) : '';
  const accessToken = (vaultToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneId = (waConn?.username || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();

  if (!accessToken || !phoneId) {
    return {
      delivered: false,
      note: 'Réponse prête (mode prévisualisation : connectez WhatsApp Business ou WHATSAPP_ACCESS_TOKEN pour envoi en direct).',
    };
  }

  const cleanRecipient = input.recipientPhone.replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (!cleanRecipient) {
    return { delivered: false, note: 'Numéro WhatsApp destinataire invalide.' };
  }

  try {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanRecipient,
        type: 'text',
        text: { preview_url: false, body: input.text.slice(0, 4000) },
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      return { delivered: false, note: `WhatsApp API HTTP ${resp.status}: ${errBody.slice(0, 140)}` };
    }
    return { delivered: true, note: `Message envoyé en direct sur WhatsApp vers ${input.recipientPhone}.` };
  } catch (err: any) {
    return { delivered: false, note: err?.message || 'Erreur réseau WhatsApp Cloud API.' };
  }
}

async function sendViaEmailTransport(input: {
  to: string;
  subject: string;
  text: string;
  senderBrand: string;
}): Promise<{ delivered: boolean; note: string }> {
  const emailCheck = await validateEmailWithShield(input.to, {
    blockDisposableEmails: true,
    blockFakeAndTestEmails: false,
    blockDuplicateCanonicalEmails: false,
    verifyMxRecords: false,
    skipMxCheck: true,
  });
  if (!emailCheck.valid) {
    return { delivered: false, note: emailCheck.reasonCode || 'Adresse e-mail destinataire invalide.' };
  }
  const provider = await authSecurityStore.getActiveEmailProviderRuntime();
  if (!provider) {
    return {
      delivered: false,
      note: 'Réponse e-mail enregistrée (configurez un fournisseur SMTP/Resend dans Admin Sécurité pour envoi réel).',
    };
  }
  const safeHtml = `<div style="font-family:Inter,Arial,sans-serif;line-height:1.6;color:#0f172a"><p>${input.text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>')}</p><hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0"/><small style="color:#64748b">${input.senderBrand}</small></div>`;
  const sent = await dispatchTransactionalEmail(provider, {
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: safeHtml,
    purpose: 'omnichannel_reply',
  });
  return {
    delivered: sent.dispatched,
    note: sent.dispatched
      ? `E-mail envoyé via ${sent.providerLabel} à ${input.to}.`
      : sent.error || 'Envoi e-mail mis en attente (mode aperçu).',
  };
}

async function sendViaSignedConnector(input: {
  organizationId: string;
  channel: OmnichannelChannel;
  target: string;
  subject?: string | null;
  text: string;
}): Promise<{ delivered: boolean; note: string }> {
  const state = await phase46Repo.getState(input.organizationId).catch(() => ({ cmsConnections: [] as any[] }));
  const providerAliases: Record<string, string[]> = {
    slack: ['slack', 'custom_rest'],
    telegram: ['telegram', 'custom_rest'],
    instagram: ['instagram', 'meta', 'facebook', 'custom_rest'],
    facebook: ['facebook', 'meta', 'custom_rest'],
    linkedin: ['linkedin', 'custom_rest'],
    x_twitter: ['x_twitter', 'twitter', 'custom_rest'],
    wordpress: ['wordpress', 'woocommerce'],
    shopify: ['shopify'],
    prestashop: ['prestashop'],
    custom_connector: ['custom_rest', 'notion', 'github_repo'],
  };
  const candidates = providerAliases[input.channel] || ['custom_rest'];
  const conn = state.cmsConnections.find(
    (c) => c.status === 'active' && candidates.includes(String(c.provider).toLowerCase()),
  );
  if (!conn) {
    return {
      delivered: false,
      note: `Réponse préparée pour ${input.channel} (${input.target}) — reliez un connecteur actif dans Connexions pour diffusion automatique.`,
    };
  }
  const secretToken = await phase46Repo.getCmsSecretToken(input.organizationId, conn.id);
  try {
    const safeUrl = assertSafeExternalHttpsUrl(conn.siteUrl);
    if (conn.provider === 'wordpress' || conn.provider === 'woocommerce' || conn.provider === 'shopify') {
      const cmsRes = await executeCmsAction({
        provider: conn.provider,
        siteUrl: safeUrl.toString(),
        username: conn.username,
        secretToken,
        actionType: 'publish_post',
        title: input.subject || `Mise à jour ${input.channel}`,
        contentHtml: `<p>${input.text.replace(/\n/g, '<br/>')}</p>`,
        publishMode: conn.autonomyLevel === 'autopilot' ? 'publish' : 'draft',
      });
      return {
        delivered: cmsRes.ok,
        note: cmsRes.ok
          ? `Publié sur ${conn.label}${cmsRes.remoteUrl ? ` (${cmsRes.remoteUrl})` : ''}.`
          : cmsRes.error || `Échec publication sur ${conn.label}.`,
      };
    }

    const body = JSON.stringify({
      event: 'aiworkforce.omnichannel_dispatch',
      channel: input.channel,
      target: input.target,
      subject: input.subject || null,
      text: input.text,
      timestamp: new Date().toISOString(),
    });
    const sig = secretToken
      ? crypto.createHmac('sha256', secretToken).update(body).digest('hex')
      : '';
    const resp = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(secretToken ? { Authorization: `Bearer ${secretToken}` } : {}),
        ...(sig ? { 'X-AIWorkforce-Signature': `sha256=${sig}` } : {}),
      },
      body,
      signal: AbortSignal.timeout(9000),
    });
    if (!resp.ok) {
      return { delivered: false, note: `Connecteur ${conn.label} : HTTP ${resp.status}` };
    }
    return { delivered: true, note: `Transmis en direct via connecteur « ${conn.label} ».` };
  } catch (err: any) {
    return { delivered: false, note: err?.message || `Erreur envoi sur ${conn.label}.` };
  }
}

async function evaluateAndRunSideActions(input: {
  organizationId: string;
  agentId: string;
  instructionText: string;
  riskClass: RiskClass;
  targetSiteConnectionId?: string;
  targetDeviceId?: string;
  siteTitle?: string;
  siteHtml?: string;
  deviceActionSummary?: string;
}): Promise<{
  siteActionOutcome: string | null;
  deviceActionOutcome: string | null;
  siteActionApplied: boolean;
  deviceActionQueued: boolean;
  requiresApproval: boolean;
}> {
  const requiresApproval = input.riskClass === 'C' || input.riskClass === 'D' || input.riskClass === 'E';
  let siteActionOutcome: string | null = null;
  let deviceActionOutcome: string | null = null;
  let siteActionApplied = false;
  let deviceActionQueued = false;

  const state = await phase46Repo.getState(input.organizationId).catch(() => ({
    cmsConnections: [] as any[],
    devices: [] as any[],
  }));

  if (input.targetSiteConnectionId) {
    const conn = state.cmsConnections.find((c) => c.id === input.targetSiteConnectionId);
    if (conn) {
      const secretToken = await phase46Repo.getCmsSecretToken(input.organizationId, conn.id);
      const canPublish = conn.autonomyLevel === 'autopilot' && !requiresApproval;
      const cmsRes = await executeCmsAction({
        provider: conn.provider,
        siteUrl: conn.siteUrl,
        username: conn.username,
        secretToken,
        actionType: canPublish ? 'publish_post' : 'create_draft',
        title: input.siteTitle || 'Mise à jour omnicanale IA',
        contentHtml:
          input.siteHtml || `<p>${input.instructionText.replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</p>`,
        publishMode: canPublish ? 'publish' : 'draft',
      });
      siteActionApplied = cmsRes.ok;
      siteActionOutcome = cmsRes.ok
        ? `Site « ${conn.label} » mis à jour (${canPublish ? 'publié' : 'brouillon'})`
        : cmsRes.error || `Échec mise à jour sur ${conn.label}`;
    }
  }

  if (input.targetDeviceId) {
    const device = (state.devices || []).find((d: any) => d.id === input.targetDeviceId);
    if (device) {
      const absenceActive = Boolean(device.delegationMandate?.active);
      const autoExecute = (!requiresApproval && device.autonomyMode === 'semi_autonomous') || absenceActive;
      const actionLog = await phase46Repo.createSoftwareAction({
        organizationId: input.organizationId,
        deviceId: device.id,
        agentId: input.agentId,
        softwareName: device.detectedSoftware?.[0]?.name || 'Poste Bureau Compagnon',
        integrationLayer: 'native_api',
        actionSummary: input.deviceActionSummary || input.instructionText.slice(0, 180),
        riskClass: input.riskClass,
        status: autoExecute ? 'verified_executed' : 'awaiting_approval',
        verificationNotes: autoExecute
          ? 'Exécuté automatiquement par agent omnicanal (risque maîtrisé / délégation active).'
          : 'En attente de validation humaine dans Appareils / Bureau.',
      });
      deviceActionQueued = true;
      deviceActionOutcome =
        actionLog.status === 'verified_executed'
          ? `Action exécutée sur « ${device.deviceName} »`
          : `Action préparée sur « ${device.deviceName} » (en attente d’accord)`;
    }
  }

  return {
    siteActionOutcome,
    deviceActionOutcome,
    siteActionApplied,
    deviceActionQueued,
    requiresApproval,
  };
}

export async function processInboundOmnichannelMessage(input: {
  organizationId: string;
  channel: OmnichannelChannel;
  senderOrTarget: string;
  subject?: string;
  content: string;
  preferredAgentId?: string;
  autoReply?: boolean;
  targetSiteConnectionId?: string;
  targetDeviceId?: string;
}): Promise<OmnichannelDispatchResult> {
  const bootstrap = await repository.getBootstrapData('omnichannel-system', 'omnichannel@system.local', input.organizationId);
  const activeOrg = bootstrap.activeOrganization;
  const agent =
    (input.preferredAgentId && bootstrap.agents.find((a) => a.id === input.preferredAgentId)) ||
    bootstrap.agents.find((a) => a.status === 'active') ||
    bootstrap.agents[0];

  const aiPlan = await generateUnifiedAiTextOrJson({
    organizationId: input.organizationId,
    preference:
      agent?.roleProfile?.aiModelPreference ||
      agent?.agentOsMemory?.roleProfile?.aiModelPreference,
    agentId: agent?.id,
    agentName: agent?.name || 'Agent Omnicanal',
    agentRole: agent?.roleTitle || agent?.department || 'Assistant Client & Opérations',
    includeOrgMemory: true,
    jsonMode: true,
    cachePrompt: `${input.channel}:${input.content}`,
    prompt: [
      `Message entrant via le canal « ${input.channel} » de « ${input.senderOrTarget} » :`,
      input.subject ? `Objet : ${input.subject}` : '',
      `Contenu : ${input.content}`,
      `En respectant strictement le Grand RAG de l'entreprise « ${activeOrg.name} », produis un JSON strict :`,
      `{`,
      `  "replyText": "Réponse professionnelle prête à envoyer sur ${input.channel}",`,
      `  "riskClass": "A|B|C|D|E",`,
      `  "actionSummary": "Résumé court de l'action site/bureau recommandée ou null"`,
      `}`,
    ]
      .filter(Boolean)
      .join('\n'),
    systemInstruction: `Tu es ${agent?.name || 'l’assistant interne'} de ${activeOrg.name}. Réponds toujours au nom de l'entreprise selon ses clauses.`,
    operationLabel: `Omnicanal ${input.channel}`,
    availableCredits: bootstrap.wallet
      ? bootstrap.wallet.monthlyIncludedCredits + bootstrap.wallet.purchasedCredits
      : undefined,
  });

  const parsed = parseJsonSafely<{ replyText?: string; riskClass?: RiskClass; actionSummary?: string }>(aiPlan.text, {});
  const replyText = (parsed.replyText || aiPlan.text || 'Merci pour votre message, notre équipe s’en occupe immédiatement.').trim();
  const riskClass: RiskClass =
    parsed.riskClass && ['A', 'B', 'C', 'D', 'E'].includes(parsed.riskClass) ? parsed.riskClass : 'B';

  const side = await evaluateAndRunSideActions({
    organizationId: input.organizationId,
    agentId: agent?.id || 'default-agent',
    instructionText: input.content,
    riskClass,
    targetSiteConnectionId: input.targetSiteConnectionId,
    targetDeviceId: input.targetDeviceId,
    siteTitle: input.subject || `Demande ${input.channel}`,
    deviceActionSummary: parsed.actionSummary || input.content.slice(0, 140),
  });

  let delivered = false;
  let deliveryNote = 'Réponse générée et enregistrée dans votre boîte omnicanale.';
  let deliveryMode: OmnichannelMessageRecord['deliveryMode'] = 'sandbox_preview';

  if (input.autoReply !== false && riskClass !== 'D' && riskClass !== 'E') {
    if (input.channel === 'whatsapp') {
      const wa = await sendViaWhatsAppCloudApi({
        organizationId: input.organizationId,
        recipientPhone: input.senderOrTarget,
        text: replyText,
      });
      delivered = wa.delivered;
      deliveryNote = wa.note;
      deliveryMode = wa.delivered ? 'live_api' : 'sandbox_preview';
    } else if (input.channel === 'email') {
      const em = await sendViaEmailTransport({
        to: input.senderOrTarget,
        subject: input.subject ? `Re: ${input.subject}` : `Réponse de ${activeOrg.name}`,
        text: replyText,
        senderBrand: activeOrg.name,
      });
      delivered = em.delivered;
      deliveryNote = em.note;
      deliveryMode = em.delivered ? 'smtp_live' : 'sandbox_preview';
    } else {
      const connRes = await sendViaSignedConnector({
        organizationId: input.organizationId,
        channel: input.channel,
        target: input.senderOrTarget,
        subject: input.subject,
        text: replyText,
      });
      delivered = connRes.delivered;
      deliveryNote = connRes.note;
      deliveryMode = connRes.delivered ? 'connector_webhook' : 'sandbox_preview';
    }
  } else if (riskClass === 'D' || riskClass === 'E') {
    deliveryNote = `Action sensible (Classe ${riskClass}) : brouillon préparé en attente de votre validation humaine.`;
  }

  const record: OmnichannelMessageRecord = {
    id: `omni-${crypto.randomUUID().slice(0, 10)}`,
    organizationId: input.organizationId,
    channel: input.channel,
    direction: 'inbound',
    senderOrTarget: input.senderOrTarget,
    subject: input.subject || null,
    content: input.content,
    agentId: agent?.id || null,
    agentName: agent?.name || 'Agent Entreprise',
    replySentText: replyText,
    deliveryMode,
    riskClass,
    actionTriggeredSummary: parsed.actionSummary || side.siteActionOutcome || side.deviceActionOutcome || null,
    siteActionApplied: side.siteActionApplied,
    deviceActionQueued: side.deviceActionQueued,
    requiresApproval: side.requiresApproval && !delivered,
    createdAt: new Date().toISOString(),
  };

  await persistRecordAudit(input.organizationId, record, riskClass);

  return {
    record,
    replyText,
    deliveredExternally: delivered,
    deliveryNote,
    siteActionOutcome: side.siteActionOutcome,
    deviceActionOutcome: side.deviceActionOutcome,
    cacheHit: Boolean(aiPlan.cacheHit),
  };
}

export async function dispatchOmnichannelReplyAndAct(input: {
  organizationId: string;
  userId?: string;
  channel: OmnichannelChannel;
  target: string;
  subject?: string;
  instructionOrMessage: string;
  agentId?: string;
  autoPolishWithAi?: boolean;
  targetSiteConnectionId?: string;
  targetDeviceId?: string;
}): Promise<OmnichannelDispatchResult> {
  const bootstrap = await repository.getBootstrapData(
    input.userId || 'desk-user',
    'desk@user.local',
    input.organizationId,
  );
  const activeOrg = bootstrap.activeOrganization;
  const agent =
    (input.agentId && bootstrap.agents.find((a) => a.id === input.agentId)) ||
    bootstrap.agents.find((a) => a.status === 'active') ||
    bootstrap.agents[0];

  let finalMessage = input.instructionOrMessage.trim();
  let cacheHit = false;

  if (input.autoPolishWithAi !== false) {
    const aiOut = await generateUnifiedAiTextOrJson({
      organizationId: input.organizationId,
      userId: input.userId,
      preference:
        agent?.roleProfile?.aiModelPreference ||
        agent?.agentOsMemory?.roleProfile?.aiModelPreference,
      agentId: agent?.id,
      agentName: agent?.name || 'Agent Entreprise',
      agentRole: agent?.roleTitle || agent?.department || 'Collaborateur IA',
      includeOrgMemory: true,
      cachePrompt: `dispatch:${input.channel}:${finalMessage}`,
      prompt: [
        `Rédige directement le message final à envoyer sur « ${input.channel} » à « ${input.target} » :`,
        input.subject ? `Objet : ${input.subject}` : '',
        `Consigne du patron : ${finalMessage}`,
        `Respecte strictement les clauses du Grand RAG de « ${activeOrg.name} ». Retourne uniquement le texte prêt à envoyer.`,
      ]
        .filter(Boolean)
        .join('\n'),
      systemInstruction: `Tu es ${agent?.name || 'le collaborateur interne'} de ${activeOrg.name}.`,
      operationLabel: `Envoi ${input.channel}`,
      availableCredits: bootstrap.wallet
        ? bootstrap.wallet.monthlyIncludedCredits + bootstrap.wallet.purchasedCredits
        : undefined,
    });
    if (aiOut.text) {
      finalMessage = aiOut.text.trim();
      cacheHit = Boolean(aiOut.cacheHit);
    }
  }

  let delivered = false;
  let deliveryNote = '';
  let deliveryMode: OmnichannelMessageRecord['deliveryMode'] = 'sandbox_preview';

  if (input.channel === 'whatsapp') {
    const wa = await sendViaWhatsAppCloudApi({
      organizationId: input.organizationId,
      recipientPhone: input.target,
      text: finalMessage,
    });
    delivered = wa.delivered;
    deliveryNote = wa.note;
    deliveryMode = wa.delivered ? 'live_api' : 'sandbox_preview';
  } else if (input.channel === 'email') {
    const em = await sendViaEmailTransport({
      to: input.target,
      subject: input.subject || `Message de ${activeOrg.name}`,
      text: finalMessage,
      senderBrand: activeOrg.name,
    });
    delivered = em.delivered;
    deliveryNote = em.note;
    deliveryMode = em.delivered ? 'smtp_live' : 'sandbox_preview';
  } else {
    const connRes = await sendViaSignedConnector({
      organizationId: input.organizationId,
      channel: input.channel,
      target: input.target,
      subject: input.subject,
      text: finalMessage,
    });
    delivered = connRes.delivered;
    deliveryNote = connRes.note;
    deliveryMode = connRes.delivered ? 'connector_webhook' : 'sandbox_preview';
  }

  const side = await evaluateAndRunSideActions({
    organizationId: input.organizationId,
    agentId: agent?.id || 'default-agent',
    instructionText: finalMessage,
    riskClass: 'B',
    targetSiteConnectionId: input.targetSiteConnectionId,
    targetDeviceId: input.targetDeviceId,
    siteTitle: input.subject || `Publication ${input.channel}`,
    deviceActionSummary: `Suite envoi ${input.channel} : ${finalMessage.slice(0, 120)}`,
  });

  const record: OmnichannelMessageRecord = {
    id: `omni-${crypto.randomUUID().slice(0, 10)}`,
    organizationId: input.organizationId,
    channel: input.channel,
    direction: 'outbound',
    senderOrTarget: input.target,
    subject: input.subject || null,
    content: input.instructionOrMessage.trim(),
    agentId: agent?.id || null,
    agentName: agent?.name || 'Agent Entreprise',
    replySentText: finalMessage,
    deliveryMode,
    riskClass: 'B',
    actionTriggeredSummary: side.siteActionOutcome || side.deviceActionOutcome || deliveryNote,
    siteActionApplied: side.siteActionApplied,
    deviceActionQueued: side.deviceActionQueued,
    requiresApproval: false,
    createdAt: new Date().toISOString(),
  };

  await persistRecordAudit(input.organizationId, record, 'B');

  return {
    record,
    replyText: finalMessage,
    deliveredExternally: delivered,
    deliveryNote,
    siteActionOutcome: side.siteActionOutcome,
    deviceActionOutcome: side.deviceActionOutcome,
    cacheHit,
  };
}
