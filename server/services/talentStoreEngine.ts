import crypto from 'node:crypto';
import type { AgentRecord, SupportedLanguage, TalentStoreListing } from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { repository } from './repository.ts';

const SEEDED_TALENT_LISTINGS: TalentStoreListing[] = [
  {
    id: 'talent-ohada-auditor',
    authorOrgId: 'GENIIS_VERIFIED_CREATORS',
    authorName: 'Cabinet Amina & Associés',
    authorLocation: 'Cotonou · Abidjan',
    title: 'Auditeur Comptable & Fiscal SYSCOHADA Révisé',
    roleTitle: 'Expert-Comptable SYSCOHADA',
    department: 'Finance & Comptabilité',
    sector: 'Cabinet & PME UEMOA',
    description:
      'Maîtrise intégrale des liasses fiscales SYSCOHADA, déclarations TVA/IS Bénin-Côte d’Ivoire-Sénégal et rapprochement Mobile Money (FeexPay, Wave, MTN MoMo).',
    expertSystemPrompt:
      'Tu es un Auditeur Comptable et Fiscal expert du référentiel SYSCOHADA Révisé. Tu vérifies systématiquement la balance, les écritures de TVA, les retenues à la source et les rapprochements bancaires/Mobile Money.',
    recommendedIntegrations: ['feexpay-mobile-money', 'wave-mobile-money', 'odoo-erp-crm-facturation', 'google-sheets'],
    languages: ['fr', 'en'],
    monthlyPriceEur: 0,
    creatorRoyaltyPercent: 75,
    installCount: 342,
    rating: 4.9,
    verified: true,
    createdAt: '2026-02-01T09:00:00.000Z',
  },
  {
    id: 'talent-whatsapp-closer',
    authorOrgId: 'GENIIS_VERIFIED_CREATORS',
    authorName: 'Kofi Growth Studio',
    authorLocation: 'Dakar · Lomé · Paris',
    title: 'Closer Commercial WhatsApp & Devis Instantanés',
    roleTitle: 'Responsable Commercial & Closing',
    department: 'Ventes & Relation Client',
    sector: 'E-Commerce & Services B2B',
    description:
      'Qualifie les leads entrants sur WhatsApp en 15 secondes, génère un devis PDF chiffré et envoie un lien de règlement Stripe ou Mobile Money.',
    expertSystemPrompt:
      'Tu es un Closer Commercial orienté conversion. Tu poses 2 à 3 questions de qualification précises, proposes l’offre adaptée avec preuve de valeur et génères immédiatement un récapitulatif prêt à encaisser.',
    recommendedIntegrations: ['whatsapp-business-cloud', 'shopify', 'feexpay-mobile-money', 'stripe'],
    languages: ['fr', 'en', 'wo', 'yo'],
    monthlyPriceEur: 19,
    creatorRoyaltyPercent: 75,
    installCount: 518,
    rating: 4.95,
    verified: true,
    createdAt: '2026-02-10T11:30:00.000Z',
  },
  {
    id: 'talent-prof-bac-scientifique',
    authorOrgId: 'GENIIS_VERIFIED_CREATORS',
    authorName: 'Collectif Pédagogique Horizon',
    authorLocation: 'Cotonou · Yaoundé · Rabat',
    title: 'Répétiteur Maths-Physique Programmes Afrique & France (BEPC / BAC)',
    roleTitle: 'Répétiteur Scientifique Certifié',
    department: 'Éducation & Tutorat',
    sector: 'Écoles & Familles',
    description:
      'Explique pas-à-pas Maths, Physique-Chimie et SVT selon les programmes officiels béninois, ivoiriens, camerounais et français sans jamais brusquer l’élève.',
    expertSystemPrompt:
      'Tu es un répétiteur scientifique patient et rigoureux. Tu décomposes chaque problème en étapes numérotées, vérifies que l’élève comprend avant de donner la réponse finale et proposes des exercices d’application.',
    recommendedIntegrations: ['google-classroom', 'moodle-lms', 'whatsapp-business-cloud'],
    languages: ['fr', 'en', 'ar'],
    monthlyPriceEur: 0,
    creatorRoyaltyPercent: 75,
    installCount: 684,
    rating: 4.98,
    verified: true,
    createdAt: '2026-02-14T14:00:00.000Z',
  },
  {
    id: 'talent-devops-render-sre',
    authorOrgId: 'GENIIS_VERIFIED_CREATORS',
    authorName: 'Soren Cloud Lab',
    authorLocation: 'Lyon · Montréal',
    title: 'Ingénieur SRE Render, Supabase & Sécurité Web',
    roleTitle: 'Ingénieur DevSecOps & SRE',
    department: 'Ingénierie & Cloud',
    sector: 'SaaS & Agences Tech',
    description:
      'Surveille les déploiements Render, audite les règles RLS Supabase, analyse les Pull Requests GitHub et diagnostique les incidents en quelques secondes.',
    expertSystemPrompt:
      'Tu es un ingénieur SRE & Cybersécurité pragmatique. Tu vérifies les variables d’environnement, la sécurité des endpoints, les index SQL et produis des correctifs précis prêts à déployer.',
    recommendedIntegrations: ['render-cloud', 'github', 'supabase', 'sentry'],
    languages: ['fr', 'en'],
    monthlyPriceEur: 29,
    creatorRoyaltyPercent: 75,
    installCount: 209,
    rating: 4.88,
    verified: true,
    createdAt: '2026-02-18T16:20:00.000Z',
  },
];

const memListings: TalentStoreListing[] = [...SEEDED_TALENT_LISTINGS];

function mapListingRow(row: any): TalentStoreListing {
  return {
    id: String(row.id),
    authorOrgId: String(row.author_org_id || ''),
    authorName: String(row.author_name || 'Créateur Geniis'),
    authorLocation: String(row.author_location || 'Global'),
    title: String(row.title || ''),
    roleTitle: String(row.role_title || ''),
    department: String(row.department || 'Opérations'),
    sector: String(row.sector || 'Entreprise'),
    description: String(row.description || ''),
    expertSystemPrompt: String(row.expert_system_prompt || ''),
    recommendedIntegrations: Array.isArray(row.recommended_integrations)
      ? row.recommended_integrations.map(String)
      : [],
    languages: (Array.isArray(row.languages) ? row.languages : ['fr', 'en']) as SupportedLanguage[],
    monthlyPriceEur: Number(row.monthly_price_eur || 0),
    creatorRoyaltyPercent: Number(row.creator_royalty_percent || 75),
    installCount: Number(row.install_count || 0),
    rating: Number(row.rating || 4.9),
    verified: Boolean(row.verified),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function listTalentStoreListings(query?: string): Promise<TalentStoreListing[]> {
  const byId = new Map<string, TalentStoreListing>(memListings.map((l) => [l.id, l]));
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('talent_store_listings')
        .select('*')
        .order('install_count', { ascending: false })
        .limit(80);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          byId.set(String(row.id), mapListingRow(row));
        }
      }
    } catch {
      // keep seeded + memory
    }
  }

  let items = Array.from(byId.values()).sort((a, b) => b.installCount - a.installCount);
  const q = (query || '').trim().toLowerCase();
  if (q) {
    items = items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.roleTitle.toLowerCase().includes(q) ||
        i.sector.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q),
    );
  }
  return items;
}

export async function publishTalentStoreListing(input: {
  authorOrgId: string;
  authorName: string;
  authorLocation?: string;
  title: string;
  roleTitle: string;
  department: string;
  sector: string;
  description: string;
  expertSystemPrompt: string;
  recommendedIntegrations?: string[];
  monthlyPriceEur?: number;
}): Promise<TalentStoreListing> {
  const listing: TalentStoreListing = {
    id: crypto.randomUUID(),
    authorOrgId: input.authorOrgId,
    authorName: input.authorName.trim().slice(0, 100) || 'Partenaire Geniis',
    authorLocation: (input.authorLocation || 'International').trim().slice(0, 80),
    title: input.title.trim().slice(0, 140),
    roleTitle: input.roleTitle.trim().slice(0, 100),
    department: input.department.trim().slice(0, 80) || 'Opérations',
    sector: input.sector.trim().slice(0, 80) || 'Multi-secteurs',
    description: input.description.trim().slice(0, 600),
    expertSystemPrompt: input.expertSystemPrompt.trim().slice(0, 8000),
    recommendedIntegrations: (input.recommendedIntegrations || []).slice(0, 10),
    languages: ['fr', 'en'],
    monthlyPriceEur: Math.max(0, Number(input.monthlyPriceEur || 0)),
    creatorRoyaltyPercent: 75,
    installCount: 0,
    rating: 5.0,
    verified: true,
    createdAt: new Date().toISOString(),
  };

  memListings.unshift(listing);
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('talent_store_listings').insert({
        id: listing.id,
        author_org_id: listing.authorOrgId,
        author_name: listing.authorName,
        author_location: listing.authorLocation,
        title: listing.title,
        role_title: listing.roleTitle,
        department: listing.department,
        sector: listing.sector,
        description: listing.description,
        expert_system_prompt: listing.expertSystemPrompt,
        recommended_integrations: listing.recommendedIntegrations,
        languages: listing.languages,
        monthly_price_eur: listing.monthlyPriceEur,
        creator_royalty_percent: listing.creatorRoyaltyPercent,
        install_count: 0,
        rating: 5.0,
        verified: true,
        created_at: listing.createdAt,
      });
      if (error && !isMissingSchemaTableError(error)) {
        // non-blocking
      }
    } catch {
      // non-blocking
    }
  }

  return listing;
}

export async function installTalentListingAsAgent(input: {
  organizationId: string;
  userId: string;
  listingId: string;
  customAgentName?: string;
}): Promise<{ agent: AgentRecord; listing: TalentStoreListing; royaltyEur: number }> {
  const listings = await listTalentStoreListings();
  const listing = listings.find((l) => l.id === input.listingId);
  if (!listing) {
    throw new Error('Profil du Talent Store introuvable.');
  }

  const displayName = (input.customAgentName || listing.title.split('(')[0]).trim().slice(0, 80);
  const { agent } = await repository.createAgent(input.userId, {
    organizationId: input.organizationId,
    professionId: null,
    name: displayName,
    roleTitle: listing.roleTitle,
    department: listing.department,
    missionSummary: listing.description,
    autonomyLevel: 2,
    riskCeiling: 'B',
    preferredModelTier: 'balanced',
    status: 'active',
    avatarConfig: {
      style: '3D',
      accentColor: '#0284c7',
      voicePersona: 'Zephyr',
    },
    agentOsMemory: {
      facts: [
        `Recruté depuis le Talent Store Geniis (${listing.authorName})`,
        `Secteur : ${listing.sector}`,
        ...(listing.recommendedIntegrations.length > 0
          ? [`Intégrations recommandées : ${listing.recommendedIntegrations.join(', ')}`]
          : []),
      ],
      procedures: [listing.expertSystemPrompt],
      preferences: [`Langues maîtrisées : ${listing.languages.join(', ')}`],
    },
  });

  listing.installCount += 1;
  const royaltyEur = Number(((listing.monthlyPriceEur * listing.creatorRoyaltyPercent) / 100).toFixed(2));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('talent_store_installs').insert({
        id: crypto.randomUUID(),
        listing_id: listing.id,
        buyer_org_id: input.organizationId,
        installed_agent_id: agent.id,
        monthly_price_eur: listing.monthlyPriceEur,
        creator_royalty_eur: royaltyEur,
        created_at: new Date().toISOString(),
      });
    } catch {
      // non-blocking
    }
  }

  return { agent, listing, royaltyEur };
}
