export type BusinessContactMode = 'ai_chat_first' | 'direct_quote';
export type DemandStatus = 'open' | 'matched' | 'closed';
export type DemandOfferStatus = 'pending' | 'accepted' | 'declined';
export type DemandUrgency = 'normal' | 'urgent' | 'flexible';

export interface BusinessShowcaseItem {
  id: string;
  title: string;
  domain: string;
  summary: string;
  imageUrl?: string;
  priceEstimateLabel?: string;
  createdAt: string;
}

export interface PublicBusinessProfile {
  organizationId: string;
  slug: string;
  isPublic: boolean;
  displayName: string;
  headline: string;
  description: string;
  country: string;
  city: string;
  serviceRadius: string;
  categories: string[];
  professions: string[];
  studioDomains: string[];
  showcaseItems: BusinessShowcaseItem[];
  respondsViaAiAgent: boolean;
  activeAgentCount: number;
  contactMode: BusinessContactMode;
  publicPhone?: string;
  publicEmail?: string;
  pricingHint?: string;
  availabilityNote?: string;
  createdAt: string;
  updatedAt: string;
}

/** Public-safe projection returned to anonymous visitors (never exposes internal organizationId). */
export interface PublicBusinessCard {
  slug: string;
  displayName: string;
  headline: string;
  description: string;
  country: string;
  city: string;
  serviceRadius: string;
  categories: string[];
  professions: string[];
  studioDomains: string[];
  showcaseItems: BusinessShowcaseItem[];
  respondsViaAiAgent: boolean;
  activeAgentCount: number;
  contactMode: BusinessContactMode;
  hasPublicPhone: boolean;
  hasPublicEmail: boolean;
  publicPhone?: string;
  publicEmail?: string;
  pricingHint?: string;
  availabilityNote?: string;
  updatedAt: string;
}

export interface DemandBoardRequest {
  id: string;
  requesterOrgId: string;
  title: string;
  description: string;
  country: string;
  city: string;
  budgetLabel: string;
  category: string;
  professionsNeeded: string[];
  urgency: DemandUrgency;
  status: DemandStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DemandResponseOffer {
  id: string;
  demandId: string;
  providerOrgId: string;
  providerSlug: string;
  providerName: string;
  message: string;
  estimatedPriceLabel: string;
  estimatedDelay: string;
  generatedByAgent: boolean;
  status: DemandOfferStatus;
  contactRevealed?: {
    phone?: string;
    email?: string;
    slug?: string;
  };
  createdAt: string;
}

/** Public/anonymized view of a demand returned on the Demand Board. */
export interface PublicDemandItem {
  id: string;
  title: string;
  description: string;
  country: string;
  city: string;
  budgetLabel: string;
  category: string;
  professionsNeeded: string[];
  urgency: DemandUrgency;
  status: DemandStatus;
  responseCount: number;
  isMine: boolean;
  hasResponded: boolean;
  createdAt: string;
  offers?: DemandResponseOffer[];
}

export interface A2AMatchProposal {
  business: PublicBusinessCard;
  matchScore: number;
  matchReasons: string[];
  agentReplyPreview: string;
  estimatedPriceLabel: string;
  suggestedNextStep: string;
  chatBriefPrompt: string;
}

export interface A2AMatchResponse {
  query: string;
  extractedIntent: {
    keywords: string[];
    country?: string;
    city?: string;
    category?: string;
    budgetHint?: string;
  };
  proposals: A2AMatchProposal[];
  totalPublicBusinesses: number;
  usedAiSynthesis: boolean;
  emptyZoneHint?: string;
}

export const BUSINESS_NETWORK_CATEGORIES = [
  'BTP, Architecture & Peinture',
  'Menuiserie, Cuisine & Ferronnerie',
  'Artisanat, Bijouterie & Mode',
  'Dépannage, Auto, Froid & Solaire',
  'Packaging, Print & Enseignes',
  'Paysagisme, Jardin & Immobilier',
  'Santé, Dentaire & Optique',
  'Événementiel, Ciné & Pâtisserie',
  'Commerce, E-Commerce & Services',
  'Droit, Finance & Comptabilité',
  'Éducation, Formation & Langues',
  'Numérique, Web & Marketing',
] as const;

export function normalizeSlug(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function isSafePublicAssetUrl(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/studios/assets/')) return true;
  if (trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function toPublicBusinessCard(profile: PublicBusinessProfile): PublicBusinessCard {
  const safeShowcase = (profile.showcaseItems || [])
    .slice(0, 8)
    .map((item) => ({
      ...item,
      imageUrl: isSafePublicAssetUrl(item.imageUrl) ? item.imageUrl : undefined,
    }));
  return {
    slug: profile.slug,
    displayName: profile.displayName,
    headline: profile.headline,
    description: profile.description,
    country: profile.country,
    city: profile.city,
    serviceRadius: profile.serviceRadius,
    categories: profile.categories || [],
    professions: profile.professions || [],
    studioDomains: profile.studioDomains || [],
    showcaseItems: safeShowcase,
    respondsViaAiAgent: profile.respondsViaAiAgent,
    activeAgentCount: profile.activeAgentCount,
    contactMode: profile.contactMode,
    hasPublicPhone: Boolean(profile.publicPhone),
    hasPublicEmail: Boolean(profile.publicEmail),
    publicPhone: profile.publicPhone || undefined,
    publicEmail: profile.publicEmail || undefined,
    pricingHint: profile.pricingHint || undefined,
    availabilityNote: profile.availabilityNote || undefined,
    updatedAt: profile.updatedAt,
  };
}
