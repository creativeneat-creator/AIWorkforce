import type { AgentRecord, DeskChatMessage, DeskChatThread } from '../shared/types';

const NON_AD_ROLE_RE =
  /\b(r[eé]p[eé]titeur|tutor|professeur|enseignant|[eé]l[eè]ve|scolaire|p[eé]dagogi|comptable|paie|audit|fiscal|juridique|avocat|m[eé]decin|docteur|infirmier|rh interne)\b/i;

const COMMERCIAL_OR_CREATIVE_ROLE_RE =
  /\b(chasseur|revenue hunter|commercial|vente|sales|marketing|growth|community|publicit[eé]|ads|whatsads|communication|social media|cr[eé]atif|designer|graphiste|vid[eé]o|e-?commerce|acquisition|prospect|business develop)/i;

const AD_INTENT_CONTENT_RE =
  /\b(whatsads|publicit[eé]|campagne|annonce|booster|promouvoir|promo|promotion|offre flash|lancement|client[s]?\s+[àa]\s+trouver|trouver des clients|acqu[eé]rir|acquisition|prospect[s]?|visibilit[eé]|statut whatsapp|tiktok|reels|flyer|affiche|banni[eè]re|slogan|accroche|call[- ]to[- ]action|cta|reciblage|concurrent|contre[- ]offre|vendre|[eé]couler le stock|stock dormant|augmentation des ventes|chiffre d[' ]affaires)\b/i;

export function isNonAdvertisingThread(
  thread: DeskChatThread | null | undefined,
  primaryAgent?: AgentRecord | null,
): boolean {
  if (!thread) return true;
  if (
    thread.interactionMode === 'tutor_pedagogical' ||
    thread.interactionMode === 'teacher_assistant' ||
    thread.interactionMode === 'specialist_regulated'
  ) {
    return true;
  }

  const roleBlob = `${primaryAgent?.professionId || ''} ${primaryAgent?.roleTitle || ''} ${primaryAgent?.department || ''}`;
  if (NON_AD_ROLE_RE.test(roleBlob) && !COMMERCIAL_OR_CREATIVE_ROLE_RE.test(roleBlob)) {
    return true;
  }
  return false;
}

export function isCommercialOrCreativeAgent(
  thread: DeskChatThread | null | undefined,
  primaryAgent?: AgentRecord | null,
): boolean {
  if (!thread) return false;
  if (thread.interactionMode === 'creative_studio') return true;
  const roleBlob = `${primaryAgent?.professionId || ''} ${primaryAgent?.roleTitle || ''} ${primaryAgent?.department || ''}`;
  return COMMERCIAL_OR_CREATIVE_ROLE_RE.test(roleBlob);
}

export function messageHasPromoMedia(msg: DeskChatMessage): boolean {
  const hasMediaAtt = (msg.attachments || []).some(
    (a) => a.category === 'image' || a.category === 'video',
  );
  const hasMediaDeliv = (msg.deliverableFiles || []).some(
    (f) => f.previewKind === 'image' || f.mimeType?.startsWith('video/'),
  );
  return hasMediaAtt || hasMediaDeliv;
}

export function shouldShowWhatsAdsBoostOnMessage(
  msg: DeskChatMessage,
  thread: DeskChatThread | null | undefined,
  primaryAgent?: AgentRecord | null,
): boolean {
  if (msg.senderType === 'user') return false;
  if (!msg.content?.trim() && !messageHasPromoMedia(msg)) return false;
  if (isNonAdvertisingThread(thread, primaryAgent)) return false;

  // 1. Always allow boosting when an image or video was created/delivered in a non-academic chat
  if (messageHasPromoMedia(msg)) return true;

  // 2. Explicit advertising, sales, promo, acquisition, or competitor-counterattack content
  if (AD_INTENT_CONTENT_RE.test(msg.content || '')) return true;

  // 3. Commercial / Revenue Hunter / Marketing / Creative Studio agent delivering a substantive pitch/proposal
  const senderRoleBlob = `${msg.senderRole || ''} ${primaryAgent?.roleTitle || ''} ${primaryAgent?.department || ''}`;
  const isCommercialSender =
    thread?.interactionMode === 'creative_studio' || COMMERCIAL_OR_CREATIVE_ROLE_RE.test(senderRoleBlob);

  if (isCommercialSender && (msg.content || '').trim().length >= 90) {
    return true;
  }

  return false;
}

export function shouldShowWhatsAdsBoostInHeader(
  thread: DeskChatThread | null | undefined,
  primaryAgent?: AgentRecord | null,
  draftText?: string,
): boolean {
  if (!thread) return false;
  if (isNonAdvertisingThread(thread, primaryAgent)) return false;

  // Always show in header for commercial / hunter / marketing / creative roles
  if (isCommercialOrCreativeAgent(thread, primaryAgent)) return true;

  // Show in header if user is currently typing an ad/sales/promo topic
  if (draftText && AD_INTENT_CONTENT_RE.test(draftText)) return true;

  // Show in header if any message in this thread already contains promo media or ad/sales context
  return (thread.messages || []).some(
    (m) => messageHasPromoMedia(m) || AD_INTENT_CONTENT_RE.test(m.content || ''),
  );
}

const STOREFRONT_INTENT_RE =
  /\b(vitrine\s*locale|vitrine|boutique|e-?commerce|catalogue|vendre|vente[s]?|client[s]?\s+loca(?:ux|les)|trouver\s+des\s+clients|commandes?|whatsapp\s*business|whatsads|prestation[s]?|service[s]?\s+[àa]\s+domicile|cours\s+payants|artisan|commerce|devis\s+client|stock\s+[àa]\s+[eé]couler|lancer\s+mon\s+activit[eé]|fiche\s+produit|tarifs?\s+clients?)\b/i;

const EXPLICIT_SELLING_OVERRIDE_RE =
  /\b(vitrine|vendre|vente[s]?|boutique|catalogue|cours\s+payants|mon[eé]tiser|trouver\s+des\s+[eé]l[eè]ves|prestation\s+payante)\b/i;

export interface ChatStorefrontNeedAnalysis {
  suggestedTitle: string;
  suggestedCategory: string;
  suggestedDescription: string;
  mediaUrl: string | null;
  summaryReason: string;
  isIndividualContext: boolean;
}

export function shouldShowLocalStorefrontInChatToolbar(
  thread: DeskChatThread | null | undefined,
  primaryAgent?: AgentRecord | null,
  draftText?: string,
  attributedHasStorefront = false,
): boolean {
  if (!thread) return false;
  if (attributedHasStorefront) return true;
  if (isCommercialOrCreativeAgent(thread, primaryAgent)) return true;

  const combinedText = [
    draftText || '',
    ...(thread.messages || []).slice(-6).map((m) => m.content || ''),
  ].join('\n');

  if (isNonAdvertisingThread(thread, primaryAgent)) {
    // Even for tutors/specialists, show if the user explicitly asks to sell courses/services locally
    return EXPLICIT_SELLING_OVERRIDE_RE.test(combinedText);
  }

  return STOREFRONT_INTENT_RE.test(combinedText) || AD_INTENT_CONTENT_RE.test(combinedText);
}

export function shouldShowLocalStorefrontOnMessage(
  msg: DeskChatMessage,
  thread: DeskChatThread | null | undefined,
  primaryAgent?: AgentRecord | null,
  allowSuggestion = true,
): boolean {
  if (!allowSuggestion) return false;
  if (msg.senderType === 'user') return false;
  const content = (msg.content || '').trim();
  if (!content && !messageHasPromoMedia(msg)) return false;

  if (isNonAdvertisingThread(thread, primaryAgent)) {
    return EXPLICIT_SELLING_OVERRIDE_RE.test(content);
  }

  if (STOREFRONT_INTENT_RE.test(content)) return true;
  if (messageHasPromoMedia(msg)) return true;
  if (shouldShowWhatsAdsBoostOnMessage(msg, thread, primaryAgent)) return true;
  return false;
}

export function extractStorefrontNeedAnalysis(params: {
  thread?: DeskChatThread | null;
  primaryAgent?: AgentRecord | null;
  organizationName: string;
  focusMessage?: DeskChatMessage | null;
}): ChatStorefrontNeedAnalysis {
  const { thread, primaryAgent, organizationName, focusMessage } = params;
  const lastAgentMsg =
    focusMessage ||
    [...(thread?.messages || [])]
      .reverse()
      .find((m) => m.senderType === 'agent' && (m.content || '').trim().length > 0) ||
    null;

  const roleBlob = `${primaryAgent?.roleTitle || ''} ${primaryAgent?.department || ''}`.toLowerCase();
  const topicText = `${lastAgentMsg?.content || ''} ${thread?.title || ''}`.toLowerCase();

  const detectCategoryFromText = (txt: string): string | null => {
    if (/(coutur|stylis|pagne|mode|coiff|esth[ée]t|beaut[eé])/.test(txt)) {
      return 'Mode, Couture & Beauté';
    }
    if (/(p[aâ]tiss|g[aâ]teau|cake|cuisine|traiteur|restaurant|boulanger)/.test(txt)) {
      return 'Restauration & Pâtisserie';
    }
    if (/(btp|peinture|architect|menuis|ferronn|paysag|jardin|carrel)/.test(txt)) {
      return 'BTP, Habitat & Artisanat';
    }
    if (/(d[eé]pann|r[eé]par|m[eé]can|froid|clim|solaire|plomb)/.test(txt)) {
      return 'Dépannage & Services techniques';
    }
    if (/(bijou|joaill|maroquin)/.test(txt)) {
      return 'Bijouterie & Maroquinerie';
    }
    if (/(r[eé]p[eé]titeur|tutrice|cours|formation|enseign)/.test(txt)) {
      return 'Cours & Accompagnement';
    }
    if (/(sant[eé]|clinique|pharmac|optique|dentaire)/.test(txt)) {
      return 'Santé & Bien-être';
    }
    return null;
  };

  const suggestedCategory =
    detectCategoryFromText(topicText) ||
    detectCategoryFromText(roleBlob) ||
    'Commerce & Services locaux';

  const cleanLines = (lastAgentMsg?.content || '')
    .split('\n')
    .map((l) => l.replace(/^[#*\->\s]+/, '').trim())
    .filter((l) => l.length >= 6);

  const firstFileLabel =
    lastAgentMsg?.deliverableFiles?.[0]?.previewTitle ||
    lastAgentMsg?.deliverableFiles?.[0]?.filename;
  const suggestedTitle =
    (firstFileLabel && firstFileLabel.slice(0, 80)) ||
    (cleanLines[0] && cleanLines[0].slice(0, 80)) ||
    organizationName ||
    'Ma Vitrine Locale';

  const suggestedDescription = (lastAgentMsg?.content || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);

  const imgFile = lastAgentMsg?.deliverableFiles?.find((f) => f.previewKind === 'image');
  const imgAtt = lastAgentMsg?.attachments?.find((a) => a.category === 'image');
  const mediaUrl = imgFile?.previewUrl || imgAtt?.fileUrl || imgAtt?.previewDataUrl || null;

  const isIndividualContext =
    /particulier|personnel|tutrice|r[eé]p[eé]titeur|freelance|ind[eé]pendant/i.test(
      `${organizationName} ${roleBlob}`,
    );

  const summaryReason = isIndividualContext
    ? 'Activité ou prestation individuelle détectée : vous pouvez publier votre offre en 1 clic sur une vitrine locale WhatsApp.'
    : 'Opportunité commerciale détectée dans l’échange : transformez cette offre en vitrine locale consultable et commandable sur WhatsApp.';

  return {
    suggestedTitle,
    suggestedCategory,
    suggestedDescription,
    mediaUrl,
    summaryReason,
    isIndividualContext,
  };
}

