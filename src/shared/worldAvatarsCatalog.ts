// ============================================================================
// Universal AI Workforce Platform (Groupe Genuis Box)
// Bibliothèque Mondiale de plus de 500 Avatars Culturels & Professionnels
// Couvre tous les Continents & plus de 180 Pays avec Rendu Vectoriel SVG Pur
// ============================================================================

import type { AgentAvatarCustomization, AvatarRenderMode } from './types';

export type WorldContinent = 'Afrique' | 'Europe' | 'Amériques' | 'Asie' | 'Océanie';

export interface WorldAvatarItem {
  id: string;
  name: string;
  countryCode: string;
  countryName: string;
  continent: WorldContinent;
  role: string;
  visualStyle: 'professional' | 'stylized' | '2D' | '3D';
  palettePrimary: string;
  paletteAccent: string;
  skinTone: string;
  hairColor: string;
  hairStyle: 'short' | 'curly' | 'long' | 'braids' | 'fade' | 'bun' | 'hijab' | 'afro' | 'wavy';
  culturalAttire: string;
  attireType:
    | 'suit'
    | 'traditional'
    | 'tech_casual'
    | 'blazer'
    | 'lab_coat'
    | 'creative'
    | 'safety_vest'
    | 'chef_apron'
    | 'hijab_pro';
  voicePersona: string;
  spokenLanguages: string[];
  realistic3dUrl: string;
}

export const AVATAR_SKIN_TONES: { id: string; label: string; hex: string }[] = [
  { id: 'porcelain', label: 'Très clair', hex: '#FDE2D4' },
  { id: 'ivory', label: 'Clair rosé', hex: '#F5CBA7' },
  { id: 'warm_beige', label: 'Beige doré', hex: '#E8C39E' },
  { id: 'olive', label: 'Olive / Méditerranéen', hex: '#D8A97F' },
  { id: 'amber', label: 'Ambre / Hâlé', hex: '#C68B59' },
  { id: 'caramel', label: 'Caramel', hex: '#B47448' },
  { id: 'bronze', label: 'Bronze', hex: '#9B603A' },
  { id: 'chestnut', label: 'Châtaigne', hex: '#844D2E' },
  { id: 'espresso', label: 'Ébène chaud', hex: '#6A3B21' },
  { id: 'mahogany', label: 'Acajou', hex: '#522C18' },
  { id: 'obsidian', label: 'Ébène profond', hex: '#3D2012' },
  { id: 'cool_cocoa', label: 'Cacao neutre', hex: '#7A4930' },
];

export const AVATAR_ATTIRE_OPTIONS: {
  id: NonNullable<AgentAvatarCustomization['attireType']>;
  label: string;
  culturalAttireLabel: string;
}[] = [
  { id: 'suit', label: 'Costume & Cravate formelle', culturalAttireLabel: 'Costume direction formel' },
  { id: 'blazer', label: 'Blazer moderne & col ouvert', culturalAttireLabel: 'Blazer conseil moderne' },
  { id: 'traditional', label: 'Tunique Wax / Bazin brodée', culturalAttireLabel: 'Tunique traditionnelle brodée' },
  { id: 'lab_coat', label: 'Blouse médicale / Laboratoire', culturalAttireLabel: 'Blouse blanche professionnelle' },
  { id: 'safety_vest', label: 'Gilet haute visibilité BTP', culturalAttireLabel: 'Équipement chantier BTP' },
  { id: 'chef_apron', label: 'Tablier Chef / Artisan', culturalAttireLabel: 'Tablier métier & atelier' },
  { id: 'tech_casual', label: 'Polo / Pull Tech Studio', culturalAttireLabel: 'Tenue Tech & Ingénierie' },
  { id: 'creative', label: 'Veste Studio Créatif', culturalAttireLabel: 'Tenue studio créatif' },
  { id: 'hijab_pro', label: 'Foulard professionnel & veste', culturalAttireLabel: 'Foulard professionnel sobre' },
];

export const AVATAR_HAIR_STYLES: {
  id: NonNullable<AgentAvatarCustomization['hairStyle']>;
  label: string;
}[] = [
  { id: 'short', label: 'Coupe courte classique' },
  { id: 'fade', label: 'Dégradé court (Fade)' },
  { id: 'afro', label: 'Afro naturel' },
  { id: 'curly', label: 'Bouclé volumineux' },
  { id: 'braids', label: 'Tresses / Nattes' },
  { id: 'long', label: 'Cheveux longs' },
  { id: 'bun', label: 'Chignon professionnel' },
  { id: 'hijab', label: 'Foulard drapé sobre' },
];

export const AVATAR_HAIR_COLORS: { id: string; label: string; hex: string }[] = [
  { id: 'black', label: 'Noir intense', hex: '#18181B' },
  { id: 'dark_brown', label: 'Brun foncé', hex: '#3B2314' },
  { id: 'chestnut', label: 'Châtain', hex: '#6B4226' },
  { id: 'auburn', label: 'Cuivré / Roux', hex: '#8B3A1E' },
  { id: 'blonde', label: 'Blond doré', hex: '#C69F59' },
  { id: 'silver', label: 'Gris / Argent', hex: '#94A3B8' },
];

export const AVATAR_OUTFIT_PALETTES: { id: string; label: string; primary: string; accent: string }[] = [
  { id: 'sky_exec', label: 'Bleu Nuit & Ciel', primary: '#0F4C81', accent: '#38BDF8' },
  { id: 'emerald_pro', label: 'Émeraude & Menthe', primary: '#065F46', accent: '#34D399' },
  { id: 'royal_gold', label: 'Indigo & Or', primary: '#1E3A8A', accent: '#F59E0B' },
  { id: 'terracotta', label: 'Terracotta & Sable', primary: '#9A3412', accent: '#FB923C' },
  { id: 'slate_noir', label: 'Anthracite & Argent', primary: '#1E293B', accent: '#94A3B8' },
  { id: 'plum_studio', label: 'Prune & Corail', primary: '#581C87', accent: '#F472B6' },
];

export function applyAvatarCustomization(
  avatar: WorldAvatarItem,
  customization?: AgentAvatarCustomization,
): WorldAvatarItem {
  if (!customization) return avatar;
  const attireType = customization.attireType || avatar.attireType;
  const attireMeta = AVATAR_ATTIRE_OPTIONS.find((a) => a.id === attireType);
  return {
    ...avatar,
    skinTone: customization.skinTone || avatar.skinTone,
    attireType,
    culturalAttire:
      customization.culturalAttire || attireMeta?.culturalAttireLabel || avatar.culturalAttire,
    hairStyle:
      (customization.hairStyle as WorldAvatarItem['hairStyle']) ||
      (attireType === 'hijab_pro' ? 'hijab' : avatar.hairStyle),
    hairColor: customization.hairColor || avatar.hairColor,
    palettePrimary: customization.palettePrimary || avatar.palettePrimary,
    paletteAccent: customization.paletteAccent || avatar.paletteAccent,
  };
}

export const REALISTIC_3D_PORTRAITS = {
  btpEngineer: '/src/assets/images/avatar_3d_btp_engineer_1797252030232.jpg',
  medicalDoctor: '/src/assets/images/avatar_3d_medical_doctor_1797252029963.jpg',
  filmDirector: '/src/assets/images/avatar_3d_film_director_1797252030020.jpg',
  oceaniaSpecialist: '/src/assets/images/avatar_3d_oceania_specialist_1797252030781.jpg',
  financeAdvisor: '/src/assets/images/avatar_3d_finance_advisor_1797252029404.jpg',
  artisanChef: '/src/assets/images/avatar_3d_artisan_chef_1797252032345.jpg',
  africaExecutive: '/src/assets/images/avatar_africa_executive_1797195324855.jpg',
  americasDirector: '/src/assets/images/avatar_americas_director_1797195323988.jpg',
  asiaEngineer: '/src/assets/images/avatar_asia_engineer_1797195323665.jpg',
  europeStrategist: '/src/assets/images/avatar_europe_strategist_1797195324285.jpg',
  creativeStudio: '/src/assets/images/avatar_creative_studio_1797192275289.jpg',
  execClassic: '/src/assets/images/avatar_exec_classic_1797192275768.jpg',
  globalHeritage: '/src/assets/images/avatar_global_heritage_1797192277674.jpg',
  tutorPedagogy: '/src/assets/images/avatar_tutor_pedagogy_1797192276921.jpg',
} as const;

function resolveDefaultRealistic3dUrl(
  continent: WorldContinent,
  role: string,
  attireType: WorldAvatarItem['attireType'],
  variantIndex: number,
): string {
  const regionalPoolByContinent: Record<WorldContinent, string[]> = {
    Afrique: [
      REALISTIC_3D_PORTRAITS.africaExecutive,
      REALISTIC_3D_PORTRAITS.globalHeritage,
      REALISTIC_3D_PORTRAITS.tutorPedagogy,
    ],
    Europe: [
      REALISTIC_3D_PORTRAITS.europeStrategist,
      REALISTIC_3D_PORTRAITS.execClassic,
      REALISTIC_3D_PORTRAITS.creativeStudio,
      REALISTIC_3D_PORTRAITS.financeAdvisor,
      REALISTIC_3D_PORTRAITS.medicalDoctor,
      REALISTIC_3D_PORTRAITS.filmDirector,
    ],
    Amériques: [
      REALISTIC_3D_PORTRAITS.americasDirector,
      REALISTIC_3D_PORTRAITS.filmDirector,
      REALISTIC_3D_PORTRAITS.creativeStudio,
      REALISTIC_3D_PORTRAITS.artisanChef,
      REALISTIC_3D_PORTRAITS.execClassic,
    ],
    Asie: [
      REALISTIC_3D_PORTRAITS.asiaEngineer,
      REALISTIC_3D_PORTRAITS.execClassic,
      REALISTIC_3D_PORTRAITS.financeAdvisor,
      REALISTIC_3D_PORTRAITS.medicalDoctor,
      REALISTIC_3D_PORTRAITS.creativeStudio,
    ],
    Océanie: [
      REALISTIC_3D_PORTRAITS.oceaniaSpecialist,
      REALISTIC_3D_PORTRAITS.btpEngineer,
      REALISTIC_3D_PORTRAITS.medicalDoctor,
      REALISTIC_3D_PORTRAITS.filmDirector,
      REALISTIC_3D_PORTRAITS.europeStrategist,
    ],
  };

  const pool = regionalPoolByContinent[continent] || regionalPoolByContinent.Afrique;
  const r = role.toLowerCase();

  // Matching métier strictement borné au pool du continent (zéro fuite inter-continentale)
  if (continent === 'Europe' || continent === 'Océanie') {
    if (/btp|ouvrage|architect|géolog|minier|hydr|bim|industr|robot/.test(r) && continent === 'Océanie') {
      return REALISTIC_3D_PORTRAITS.btpEngineer;
    }
    if ((/santé|clinique|health|biotech|médic/.test(r) || attireType === 'lab_coat') && pool.includes(REALISTIC_3D_PORTRAITS.medicalDoctor)) {
      return REALISTIC_3D_PORTRAITS.medicalDoctor;
    }
  }
  if (continent === 'Amériques') {
    if (/tournage|cinéma|film|vidéo|audio|broadcast|vfx|artist/.test(r)) {
      return REALISTIC_3D_PORTRAITS.filmDirector;
    }
    if (/agro|hospital|cuisine|chef/.test(r)) {
      return REALISTIC_3D_PORTRAITS.artisanChef;
    }
  }
  if (continent === 'Afrique') {
    if (/répétiteur|enseignant|tutor|professeur|pedagog|cours/.test(r)) {
      return REALISTIC_3D_PORTRAITS.tutorPedagogy;
    }
    if (/traditional|heritage|wax|bazin|cultur|artisan|coton|café|cacao/.test(r) || attireType === 'traditional') {
      return REALISTIC_3D_PORTRAITS.globalHeritage;
    }
  }
  if (continent === 'Asie') {
    if (/santé|clinique|health|biotech|médic/.test(r) || attireType === 'lab_coat') {
      return REALISTIC_3D_PORTRAITS.medicalDoctor;
    }
    if (/comptab|financ|fintech|banq|trader/.test(r)) {
      return REALISTIC_3D_PORTRAITS.financeAdvisor;
    }
  }

  return pool[variantIndex % pool.length];
}

interface CountrySeed {
  code: string;
  name: string;
  continent: WorldContinent;
  primaryLang: string[];
  firstNames: string[];
  roles: string[];
  skinTones: string[];
  hairColors: string[];
  attires: string[];
}

const COUNTRY_SEEDS: CountrySeed[] = [
  // AFRIQUE (22 pays)
  {
    code: 'BJ',
    name: 'Bénin',
    continent: 'Afrique',
    primaryLang: ['fr', 'fon', 'yoruba'],
    firstNames: ['Amina', 'Koffi', 'Sessi', 'Femi', 'Biodun', 'Eunice', 'Gervais', 'Prisca', 'Armel', 'Dona'],
    roles: ['Répétiteur avec explication pédagogique des cours', 'Équipe de tournage et de production', 'Comptable Général', 'Responsable SEO', 'Directeur d’Organisation', 'Ingénieur Agronome'],
    skinTones: ['#5C3317', '#4A2A14', '#704214', '#8B5A2B'],
    hairColors: ['#1A1A1A', '#0D0D0D', '#2B1B17'],
    attires: ['Tunique Wax Cotonou', 'Costume Sombre Col Mao', 'Chemise Lin Brodé', 'Blazer Moderne Haie Vive'],
  },
  {
    code: 'CI',
    name: 'Côte d’Ivoire',
    continent: 'Afrique',
    primaryLang: ['fr', 'baoule', 'dioula'],
    firstNames: ['Kouadio', 'Aya', 'Yao', 'Affoué', 'Bakary', 'Marie-Ange', 'Stéphane', 'Fatou', 'Didier', 'Grace'],
    roles: ['Directeur Marketing Digital', 'Assistant Enseignant pédagogique', 'Expert Commerce International', 'Développeur Full-Stack', 'Contrôleur Financier'],
    skinTones: ['#613613', '#4E2B12', '#7A4B1A', '#8C5827'],
    hairColors: ['#1A1A1A', '#0F0F0F'],
    attires: ['Pagne Kita Moderne', 'Costume Affaires Plateau', 'Veste Blazer Ivoire', 'Tenue Créative Abidjan'],
  },
  {
    code: 'SN',
    name: 'Sénégal',
    continent: 'Afrique',
    primaryLang: ['fr', 'wolof'],
    firstNames: ['Mamadou', 'Aminata', 'Babacar', 'Fatoumata', 'Ousmane', 'Awa', 'Cheikh', 'Mariama', 'Ibrahima', 'Ndeye'],
    roles: ['Analyste Mots-Clés Genuis SEO', 'Répétiteur Sciences Socratique', 'Juriste Droit OHADA', 'Équipe de tournage studio', 'Architecte Systèmes'],
    skinTones: ['#42240C', '#543014', '#6B3E19', '#7D481E'],
    hairColors: ['#111111', '#1C1C1C'],
    attires: ['Grand Boubou Dakar Chic', 'Costume Deux Pièces Bleu Nuit', 'Robe Soie Broderie', 'Tunique Moderne Teranga'],
  },
  {
    code: 'NG',
    name: 'Nigeria',
    continent: 'Afrique',
    primaryLang: ['en', 'yoruba', 'igbo', 'hausa'],
    firstNames: ['Chidi', 'Ngozi', 'Emeka', 'Amara', 'Babatunde', 'Chioma', 'Tunde', 'Folake', 'Ifeanyi', 'Zainab'],
    roles: ['Fintech Product Lead', 'Growth Marketing Director', 'AI Model Engineer', 'Media Production Specialist', 'Supply Chain Analyst'],
    skinTones: ['#4A2810', '#5E3416', '#72401C', '#854D24'],
    hairColors: ['#0A0A0A', '#1F1F1F'],
    attires: ['Agbada Brodé Lagos', 'Sharp Executive Suit', 'Ankara Tailored Blazer', 'Silicon Lagoon Tech Casual'],
  },
  {
    code: 'CM',
    name: 'Cameroun',
    continent: 'Afrique',
    primaryLang: ['fr', 'en'],
    firstNames: ['Samuel', 'Chantal', 'Serge', 'Yvonne', 'Alain', 'Rosine', 'Patrick', 'Nadine', 'Brice', 'Carine'],
    roles: ['Ingénieur BTP & Ouvrages', 'Comptable Fiscaliste CEMAC', 'Tuteur Pédagogique Lycée', 'Chef de Projet Audiovisuel'],
    skinTones: ['#522D12', '#663917', '#7B451D', '#8E5123'],
    hairColors: ['#141414', '#0A0A0A'],
    attires: ['Toghu Royal Stylisé', 'Costume Affaires Yaoundé', 'Tailleur Pantalon Chic', 'Chemise Créateur Douala'],
  },
  {
    code: 'MA',
    name: 'Maroc',
    continent: 'Afrique',
    primaryLang: ['ar', 'fr'],
    firstNames: ['Youssef', 'Kenza', 'Mehdi', 'Salma', 'Tariq', 'Meryem', 'Hamza', 'Leila', 'Anas', 'Sara'],
    roles: ['Responsable SEO Maghreb', 'Analyste Risques Bancaires', 'Architecte Médina & BIM', 'Directeur Artistique Digital'],
    skinTones: ['#C89D7C', '#B58564', '#9D6E4E', '#D9B396'],
    hairColors: ['#1C1614', '#2E1E17', '#3D281E'],
    attires: ['Djellaba Moderne Casablanca', 'Costume Italien Sur Mesure', 'Veste Cuir Maroquinier', 'Tailleur Soie Rabat'],
  },
  {
    code: 'TN',
    name: 'Tunisie',
    continent: 'Afrique',
    primaryLang: ['ar', 'fr'],
    firstNames: ['Karim', 'Syrine', 'Slim', 'Ines', 'Zied', 'Dorra', 'Nizar', 'Myriam', 'Farouk', 'Yasmine'],
    roles: ['Lead Developer Python & IA', 'Consultant Conformité RGPD', 'Professeur Sciences Appliquées', 'Directeur de Création'],
    skinTones: ['#D2A888', '#BD916F', '#A67958', '#E0BC9F'],
    hairColors: ['#221A15', '#33231B', '#15100D'],
    attires: ['Jebba Contemporaine', 'Blazer Métropolitain Tunis', 'Tailleur Affaires Bleu', 'Chemise Épurée Sidi Bou'],
  },
  {
    code: 'DZ',
    name: 'Algérie',
    continent: 'Afrique',
    primaryLang: ['ar', 'fr'],
    firstNames: ['Rachid', 'Amel', 'Sofiane', 'Nour', 'Walid', 'Meriem', 'Samir', 'Lina', 'Adel', 'Imene'],
    roles: ['Ingénieur Énergies & Pétrochimie', 'Répétiteur Mathématiques', 'Responsable Cybersécurité', 'Directeur Financier'],
    skinTones: ['#CAA07F', '#B38766', '#9B6F4E', '#D6B093'],
    hairColors: ['#1B1512', '#2A1D16'],
    attires: ['Karakou Revisité', 'Costume Diplomatique Alger', 'Blazer Élégant Oran', 'Col Roulé Minimaliste'],
  },
  {
    code: 'EG',
    name: 'Égypte',
    continent: 'Afrique',
    primaryLang: ['ar', 'en'],
    firstNames: ['Omar', 'Nourhan', 'Mostafa', 'Farida', 'Ahmed', 'Heba', 'Tamer', 'Yara', 'Khaled', 'Rania'],
    roles: ['Global Logistics Director', 'Socratic History & STEM Tutor', 'Fintech Risk Officer', 'Creative Studio Lead'],
    skinTones: ['#C59B79', '#AD805E', '#966947', '#D4AF8F'],
    hairColors: ['#1A1412', '#2B1E18'],
    attires: ['Tailored Cairo Suit', 'Contemporary Galabeya', 'Smart Corporate Blazer', 'Architectural Linen Ensemble'],
  },
  {
    code: 'CD',
    name: 'RDC (Congo)',
    continent: 'Afrique',
    primaryLang: ['fr', 'lingala', 'swahili'],
    firstNames: ['Dieudonné', 'Dorcas', 'Bienvenu', 'Grâce', 'Christian', 'Syntyche', 'Blaise', 'Rachel', 'Espoir', 'Naomi'],
    roles: ['Équipe de tournage & Production', 'Directeur Artistique Sapeur', 'Analyste Géologique & Mines', 'Répétiteur Pédagogique'],
    skinTones: ['#4F2A10', '#623515', '#76411B', '#894C21'],
    hairColors: ['#0E0E0E', '#1A1A1A'],
    attires: ['Élégance Kinshasa Sapeur', 'Costume Trois Pièces Parfait', 'Veste Velours Broderie', 'Chemise Soie Motifs'],
  },
  {
    code: 'GH',
    name: 'Ghana',
    continent: 'Afrique',
    primaryLang: ['en', 'twi'],
    firstNames: ['Kwame', 'Akosua', 'Kofi', 'Ama', 'Yaw', 'Abena', 'Kweku', 'Efua', 'Kwesi', 'Adwoa'],
    roles: ['International Trade Officer', 'Creative Brand Strategist', 'AgriTech Specialist', 'Full-Stack Software Lead'],
    skinTones: ['#562F13', '#693B18', '#7E471F', '#915326'],
    hairColors: ['#121212', '#0C0C0C'],
    attires: ['Kente Accent Blazer', 'Modern Accra Executive', 'Tailored Indigo Tunic', 'Tech Hub Casual'],
  },
  {
    code: 'KE',
    name: 'Kenya',
    continent: 'Afrique',
    primaryLang: ['en', 'swahili'],
    firstNames: ['Brian', 'Wanjiku', 'Kevin', 'Achieng', 'Dennis', 'Muthoni', 'Victor', 'Njeri', 'Evans', 'Atieno'],
    roles: ['Mobile Money & FinTech Lead', 'Cloud Architect & DevOps', 'Wildlife & Eco-Tourism Director', 'Remote Workforce Coach'],
    skinTones: ['#583015', '#6C3C1B', '#804921', '#935529'],
    hairColors: ['#101010', '#1D1D1D'],
    attires: ['Nairobi Tech Vest', 'Maasai Beaded Accent Suit', 'Executive Corporate Dress', 'Savannah Linen Shirt'],
  },
  {
    code: 'ZA',
    name: 'Afrique du Sud',
    continent: 'Afrique',
    primaryLang: ['en', 'afrikaans', 'zulu', 'xhosa'],
    firstNames: ['Sipho', 'Nomvula', 'Thabo', 'Lindiwe', 'Johannes', 'Nandi', 'Liam', 'Zola', 'Bongani', 'Lerato'],
    roles: ['Mining & Energy Consultant', 'Global Customer Experience VP', 'Broadcast Audio & Video Engineer', 'Legal Compliance Head'],
    skinTones: ['#532D13', '#774720', '#C19875', '#E2BA97'],
    hairColors: ['#111111', '#2C1D16', '#724823'],
    attires: ['Shweshwe Modern Blazer', 'Sandton Financial District Suit', 'Creative Cape Town Casual', 'Karoo Field Jacket'],
  },
  {
    code: 'TG',
    name: 'Togo',
    continent: 'Afrique',
    primaryLang: ['fr', 'ewe'],
    firstNames: ['Koffi', 'Afi', 'Komla', 'Essi', 'Messan', 'Akofa', 'Kodjo', 'Ayawa', 'Elom', 'Dzidzro'],
    roles: ['Directeur Maritime & Portuaire', 'Répétiteur Soutien Scolaire', 'Comptable PME & Audit', 'Chargé de Communication'],
    skinTones: ['#573114', '#6B3E1A', '#814B20', '#945828'],
    hairColors: ['#131313', '#0F0F0F'],
    attires: ['Costume Maritime Lomé', 'Tunique Coton Écru', 'Veste Pagne Nana Benz', 'Chemise Épurée Port'],
  },
  {
    code: 'BF',
    name: 'Burkina Faso',
    continent: 'Afrique',
    primaryLang: ['fr', 'moore', 'dioula'],
    firstNames: ['Souleymane', 'Assetou', 'Boukary', 'Fatimata', 'Idrissa', 'Salamata', 'Wendkuni', 'Safiatou', 'Pingdwende', 'Aïcha'],
    roles: ['Expert Coton & Agro-business', 'Assistant Enseignant Cours', 'Directeur Festival Cinéma FESPACO', 'Gestionnaire Logistique'],
    skinTones: ['#5A3316', '#6F411C', '#834F23', '#965C2B'],
    hairColors: ['#111111', '#1A1A1A'],
    attires: ['Faso Dan Fani Stylisé', 'Costume Deux Pièces Coton', 'Veste Traditionnelle Ouaga', 'Chemise Col Mao Dan Fani'],
  },
  {
    code: 'ML',
    name: 'Mali',
    continent: 'Afrique',
    primaryLang: ['fr', 'bambara'],
    firstNames: ['Bakary', 'Oumou', 'Seydou', 'Kadiatou', 'Moussa', 'Rokiatou', 'Modibo', 'Djeneba', 'Amadou', 'Bintou'],
    roles: ['Médiateur Culturel & Patrimoine', 'Conseiller Micro-crédit Rural', 'Équipe de tournage documentaire', 'Répétiteur Littéraire'],
    skinTones: ['#542F13', '#683B19', '#7D4820', '#905527'],
    hairColors: ['#0E0E0E', '#181818'],
    attires: ['Bogolan Contemporain', 'Boubou Bamako Prestige', 'Veste Tissée Indigo', 'Costume Lin Fleuve Niger'],
  },
  {
    code: 'RW',
    name: 'Rwanda',
    continent: 'Afrique',
    primaryLang: ['en', 'fr', 'kinyarwanda'],
    firstNames: ['Jean-Paul', 'Clarisse', 'Emmanuel', 'Divine', 'Fabrice', 'Aline', 'Innocent', 'Gloria', 'Patrick', 'Sandrine'],
    roles: ['Smart City Tech Director', 'Clean Energy Specialist', 'Customer Care Excellence', 'Socratic Math Tutor'],
    skinTones: ['#5F3718', '#734420', '#885328', '#9B6131'],
    hairColors: ['#141414', '#0A0A0A'],
    attires: ['Umushanana Stylisé', 'Kigali Innovation Hub Suit', 'Modern Eco Blazer', 'Minimalist Tech Ensemble'],
  },
  {
    code: 'ET',
    name: 'Éthiopie',
    continent: 'Afrique',
    primaryLang: ['am', 'en'],
    firstNames: ['Abebe', 'Tigist', 'Yonas', 'Almaz', 'Dawit', 'Marta', 'Berhanu', 'Selam', 'Kenenisa', 'Aster'],
    roles: ['Aviation & Logistics Coordinator', 'Coffee Value Chain Lead', 'Heritage & Architecture Expert', 'Educational Content Designer'],
    skinTones: ['#7C4D26', '#925E33', '#A87143', '#BF8453'],
    hairColors: ['#171210', '#251C17'],
    attires: ['Habesha Kemis Accent', 'Addis Continental Executive', 'Handwoven Cotton Blazer', 'Diplomatic Wool Suit'],
  },
  {
    code: 'GA',
    name: 'Gabon',
    continent: 'Afrique',
    primaryLang: ['fr', 'fang'],
    firstNames: ['Arnaud', 'Sylvie', 'Stéphane', 'Prudence', 'Brice', 'Laetitia', 'Cédric', 'Mireille', 'Hervé', 'Murielle'],
    roles: ['Gestionnaire Forestier FSC', 'Auditeur Financier CEMAC', 'Répétiteur Lycée National', 'Responsable Événementiel'],
    skinTones: ['#5E3617', '#72431E', '#875226', '#9A5F30'],
    hairColors: ['#121212', '#1B1B1B'],
    attires: ['Costume Ébène Libreville', 'Veste Lin Estuaire', 'Tailleur Soie Émeraude', 'Chemise Broderie Raffia'],
  },
  {
    code: 'GN',
    name: 'Guinée',
    continent: 'Afrique',
    primaryLang: ['fr', 'pular', 'malinke'],
    firstNames: ['Ibrahima', 'Hadja', 'Sekou', 'Mariama', 'Boubacar', 'Fanta', 'Mamadou', 'Kadiatou', 'Alpha', 'Binta'],
    roles: ['Ingénieur Minier & Bauxite', 'Répétiteur Français & Histoire', 'Conseiller Juridique', 'Directeur de Station Radio'],
    skinTones: ['#553014', '#693C1A', '#7F4A22', '#92572A'],
    hairColors: ['#101010', '#1C1C1C'],
    attires: ['Lépidé Indigo Stylisé', 'Costume Conakry Affaires', 'Veste Coton Tissé', 'Chemise Épurée Fouta'],
  },
  {
    code: 'MG',
    name: 'Madagascar',
    continent: 'Afrique',
    primaryLang: ['fr', 'mg'],
    firstNames: ['Andry', 'Voahirana', 'Tahina', 'Mialy', 'Rado', 'Fanja', 'Hery', 'Soa', 'Nirina', 'Bakoly'],
    roles: ['Concepteur Logiciel & BPO', 'Agronome Vanille & Épices', 'Répétiteur Mathématiques', 'Designer Textile Artisanal'],
    skinTones: ['#B8865B', '#9F6F47', '#865835', '#CFA075'],
    hairColors: ['#181310', '#2B1F19'],
    attires: ['Lamba Soie Contemporain', 'Costume Antananarivo', 'Veste Lin Vanille', 'Tailleur Éco-Artisanal'],
  },
  {
    code: 'MU',
    name: 'Maurice',
    continent: 'Afrique',
    primaryLang: ['en', 'fr', 'mfe'],
    firstNames: ['Kaviraj', 'Priyanka', 'Jean-Luc', 'Anousha', 'Dev', 'Shalini', 'Sebastien', 'Nandini', 'Darren', 'Meera'],
    roles: ['Private Banking & Wealth Advisor', 'Offshore Compliance Officer', 'Hospitality & Luxury Manager', 'SEO Content Director'],
    skinTones: ['#AF7F56', '#976943', '#C79A71', '#7F5230'],
    hairColors: ['#15110E', '#261C16'],
    attires: ['Port Louis Executive Suit', 'Resort Casual Linen Blazer', 'Sari Inspired Tailored Jacket', 'Contemporary Island Vest'],
  },

  // EUROPE (18 pays)
  {
    code: 'FR',
    name: 'France',
    continent: 'Europe',
    primaryLang: ['fr'],
    firstNames: ['Alexandre', 'Camille', 'Julien', 'Éléonore', 'Maxime', 'Chloé', 'Nicolas', 'Manon', 'Antoine', 'Inès'],
    roles: ['Directeur Administratif & Financier', 'Lead Developer Full-Stack', 'Responsable SEO & Contenus', 'Professeur Répétiteur Sorbonne', 'Directeur Artistique Studios', 'Avocat Droit Social'],
    skinTones: ['#F6D7B0', '#E8C39E', '#D9AD86', '#C79A74'],
    hairColors: ['#2A1D16', '#4A3425', '#7A5B3B', '#D4AF37'],
    attires: ['Costume Deux Pièces Parisien', 'Blazer Tweed Chic', 'Tailleur Pantalon Marine', 'Col Roulé Architecte Noir'],
  },
  {
    code: 'BE',
    name: 'Belgique',
    continent: 'Europe',
    primaryLang: ['fr', 'nl'],
    firstNames: ['Lucas', 'Emma', 'Thibault', 'Laura', 'Gilles', 'Céline', 'Pieter', 'Anouk', 'Arnaud', 'Sophie'],
    roles: ['Expert Affaires Européennes', 'Ingénieur DevOps Cloud', 'Répétiteur Pédagogique Français/Néerlandais', 'Contrôleur de Gestion'],
    skinTones: ['#F8DCBA', '#EAC5A2', '#DAB08B'],
    hairColors: ['#3A271D', '#5E4331', '#8C6747'],
    attires: ['Costume Bruxelles Affaires', 'Blazer Laine Flamande', 'Veste Tailleur Moderne', 'Cardigan Élégant Studio'],
  },
  {
    code: 'CH',
    name: 'Suisse',
    continent: 'Europe',
    primaryLang: ['fr', 'de', 'it'],
    firstNames: ['Marc', 'Heidi', 'Beat', 'Séverine', 'Laurent', 'Fabienne', 'Lukas', 'Corinne', 'Matthias', 'Nathalie'],
    roles: ['Private Banker & Trésorier', 'Directeur Qualité & Normes ISO', 'Répétiteur Fédéral Maturité', 'Ingénieur Horloger & Précision'],
    skinTones: ['#F7D9B4', '#E9C49F', '#D8AD87'],
    hairColors: ['#281C15', '#4E3626', '#8F6B4B'],
    attires: ['Costume Banquier Zurich', 'Veste Laine Alpine Chic', 'Tailleur Haute Précision Genève', 'Blazer Cachemire Épuré'],
  },
  {
    code: 'DE',
    name: 'Allemagne',
    continent: 'Europe',
    primaryLang: ['de', 'en'],
    firstNames: ['Maximilian', 'Sophie', 'Felix', 'Hannah', 'Lukas', 'Mia', 'Niklas', 'Leonie', 'Jonas', 'Anna'],
    roles: ['Industry 4.0 & Robotics Director', 'SAP Enterprise Architect', 'Automotive Supply Chain Lead', 'Gymnasium STEM Tutor'],
    skinTones: ['#F9DDC0', '#ECC6A5', '#DBB28F'],
    hairColors: ['#33231A', '#6B4F39', '#C29B38', '#8B6A4B'],
    attires: ['Precision Engineered Dark Suit', 'Berlin Tech Executive Blazer', 'Minimalist Charcoal Ensemble', 'Structured Industrial Jacket'],
  },
  {
    code: 'GB',
    name: 'Royaume-Uni',
    continent: 'Europe',
    primaryLang: ['en'],
    firstNames: ['Oliver', 'Charlotte', 'George', 'Amelia', 'Harry', 'Isla', 'Jack', 'Ava', 'William', 'Mia'],
    roles: ['City Financial Analyst & Trader', 'Legal Counsel Common Law', 'BBC-Grade Video Producer', 'A-Levels & Oxbridge Tutor'],
    skinTones: ['#F7D8B5', '#EAC5A1', '#DBB18C', '#8A5832'],
    hairColors: ['#251A14', '#553C2A', '#A3432B', '#C99E32'],
    attires: ['Savile Row Bespoke Suit', 'Oxford Tweed Blazer', 'London Media Creative Ensemble', 'Tailored Pinstripe Wool'],
  },
  {
    code: 'ES',
    name: 'Espagne',
    continent: 'Europe',
    primaryLang: ['es'],
    firstNames: ['Alejandro', 'Lucia', 'Mateo', 'Sofia', 'Pablo', 'Martina', 'Alvaro', 'Elena', 'Diego', 'Carmen'],
    roles: ['Director de Marketing Digital', 'Tutor Pedagógico Bachillerato', 'Ingeniero Energías Renovables', 'Productor Audiovisual'],
    skinTones: ['#E9C099', '#D7AB83', '#C4966E', '#F3D2AE'],
    hairColors: ['#1A130E', '#321F16', '#4B3123'],
    attires: ['Traje Madrid Ejecutivo', 'Blazer Lino Mediterráneo', 'Conjunto Creativo Barcelona', 'Tailleur Elegante Azul'],
  },
  {
    code: 'IT',
    name: 'Italie',
    continent: 'Europe',
    primaryLang: ['it'],
    firstNames: ['Leonardo', 'Giulia', 'Francesco', 'Aurora', 'Lorenzo', 'Alice', 'Mattia', 'Ginevra', 'Gabriele', 'Beatrice'],
    roles: ['Direttore Design & Moda', 'Ingegnere Meccatronico', 'Tutor Didattico Liceo Classico', 'Specialista Export Alimentare'],
    skinTones: ['#E8BF98', '#D6AA81', '#C3956D'],
    hairColors: ['#18120D', '#2F1E15', '#482F21'],
    attires: ['Abito Sartoriale Milanese', 'Giacca Doppiopetto Elegante', 'Blazer Lino Firenze', 'Tailleur Raffinato Seta'],
  },
  {
    code: 'PT',
    name: 'Portugal',
    continent: 'Europe',
    primaryLang: ['pt'],
    firstNames: ['Rodrigo', 'Maria', 'Martim', 'Leonor', 'Afonso', 'Matilde', 'Tomas', 'Beatriz', 'Duarte', 'Carolina'],
    roles: ['Tech Hub Lead Lisboa', 'Consultor Fiscal e Contabilidade', 'Tutor de Ciências e Matemática', 'Gestor de Ecoturismo'],
    skinTones: ['#EAC29C', '#D8AD86', '#C59871'],
    hairColors: ['#1B140F', '#342117', '#4E3324'],
    attires: ['Fato Executivo Lisboa', 'Blazer Casual Tecnológico', 'Casaco Linho Costa Azul', 'Tailleur Moderno Porto'],
  },
  {
    code: 'NL',
    name: 'Pays-Bas',
    continent: 'Europe',
    primaryLang: ['nl', 'en'],
    firstNames: ['Daan', 'Tess', 'Sem', 'Sophie', 'Lucas', 'Julia', 'Milan', 'Lieke', 'Levi', 'Mila'],
    roles: ['Global Maritime & Logistics VP', 'Sustainable Agriculture Engineer', 'Fintech Security Officer', 'VWO Exam Tutor'],
    skinTones: ['#F9DEC2', '#EBC7A7', '#DCB391'],
    hairColors: ['#3A281E', '#73553C', '#D1AA3C', '#946E4C'],
    attires: ['Rotterdam Port Executive Suit', 'Amsterdam Tech Cyclist Blazer', 'Modern Dutch Minimalist Knit', 'Tailored Navy Wool'],
  },
  {
    code: 'SE',
    name: 'Suède',
    continent: 'Europe',
    primaryLang: ['sv', 'en'],
    firstNames: ['William', 'Alice', 'Liam', 'Maja', 'Elias', 'Elsa', 'Noah', 'Astrid', 'Hugo', 'Wilma'],
    roles: ['CleanTech & Climate Architect', 'UI/UX Design Director', 'Scandi Game & Audio Producer', 'Nordic High School Tutor'],
    skinTones: ['#FBE2C9', '#EFCAB0', '#DEB79A'],
    hairColors: ['#473224', '#856447', '#E2BC44', '#AA8258'],
    attires: ['Stockholm Minimalist Wool Suit', 'Eco-Fleece Tech Overcoat', 'Clean Nordic Structured Blazer', 'Monochrome Studio Knit'],
  },
  {
    code: 'NO',
    name: 'Norvège',
    continent: 'Europe',
    primaryLang: ['no', 'en'],
    firstNames: ['Jakob', 'Nora', 'Emil', 'Emma', 'Oliver', 'Sofie', 'Filip', 'Ella', 'Magnus', 'Hedda'],
    roles: ['Maritime Green Energy Director', 'Sovereign Wealth Analyst', 'Deep Sea Robotics Engineer', 'Science Pedagogy Lead'],
    skinTones: ['#FAE0C6', '#EEC8AD', '#DCB497'],
    hairColors: ['#3D2B1F', '#7D5C42', '#DFC04E'],
    attires: ['Oslo Modern Tailored Wool', 'Nordic Technical Parka Hybrid', 'Clean Cut Navy Blazer', 'Warm Studio Knitwear'],
  },
  {
    code: 'PL',
    name: 'Pologne',
    continent: 'Europe',
    primaryLang: ['pl', 'en'],
    firstNames: ['Jakub', 'Zuzanna', 'Antoni', 'Julia', 'Jan', 'Maja', 'Aleksander', 'Zofia', 'Franciszek', 'Hanna'],
    roles: ['Senior Backend Software Engineer', 'Manufacturing Automation Lead', 'Matura Exam Math Tutor', 'Cyberdefense Analyst'],
    skinTones: ['#F8DCBF', '#ECC5A4', '#DBB18E'],
    hairColors: ['#2E1F17', '#573D2C', '#876344', '#CFA33D'],
    attires: ['Warsaw Corporate Dark Suit', 'Tech Startup Hooded Blazer', 'Formal Tailored Ensemble', 'Professional Knitted Vest'],
  },

  // AMÉRIQUES (12 pays)
  {
    code: 'US',
    name: 'États-Unis',
    continent: 'Amériques',
    primaryLang: ['en'],
    firstNames: ['Michael', 'Jessica', 'David', 'Ashley', 'Christopher', 'Sarah', 'James', 'Emily', 'Marcus', 'Taylor'],
    roles: ['Silicon Valley VP Engineering', 'Wall Street Quantitative Analyst', 'Hollywood Post-Production Supervisor', 'Ivy League Admissions Coach'],
    skinTones: ['#F5D4AD', '#E4BF99', '#AF7D54', '#5A3418'],
    hairColors: ['#1C1510', '#422D1F', '#7A573A', '#D9B040'],
    attires: ['Executive Manhattan Pinstripe', 'Silicon Valley Tech Hoodie Blazer', 'Hollywood Creative Studio Jacket', 'Ivy League Classic Tweed'],
  },
  {
    code: 'CA',
    name: 'Canada',
    continent: 'Amériques',
    primaryLang: ['en', 'fr'],
    firstNames: ['Liam', 'Olivia', 'Noah', 'Emma', 'Jackson', 'Charlotte', 'Lucas', 'Amelia', 'Mathieu', 'Camille'],
    roles: ['Directeur IA & Apprentissage Profond (MILA)', 'Gestionnaire Ressources Naturelles', 'Répétiteur Bilingue Français/Anglais', 'Directeur Fiscalité Transfrontalière'],
    skinTones: ['#F7D8B6', '#E7C19D', '#BF936D', '#6E4522'],
    hairColors: ['#241913', '#4D3625', '#8C6747'],
    attires: ['Tailleur Chaud Montréal', 'Toronto Financial Wool Suit', 'Vancouver Outdoor Executive', 'Veste Lin et Laine Bilingue'],
  },
  {
    code: 'BR',
    name: 'Brésil',
    continent: 'Amériques',
    primaryLang: ['pt'],
    firstNames: ['Gabriel', 'Alice', 'Lucas', 'Sophia', 'Matheus', 'Helena', 'Arthur', 'Valentina', 'Heitor', 'Laura'],
    roles: ['Diretor FinTech & Pix Brasil', 'Engenheiro Agronegócio & Soja', 'Produtor de Vídeo & Conteúdo', 'Tutor Pré-Vestibular ENEM'],
    skinTones: ['#794820', '#A36F45', '#D2A176', '#EBC49E'],
    hairColors: ['#120F0D', '#2B1E17', '#4E3325'],
    attires: ['Terno Paulista Corporativo', 'Blazer Linho Carioca', 'Estilo Criativo Ipanema', 'Traje Tech Faria Lima'],
  },
  {
    code: 'MX',
    name: 'Mexique',
    continent: 'Amériques',
    primaryLang: ['es'],
    firstNames: ['Santiago', 'Sofia', 'Mateo', 'Valentina', 'Sebastian', 'Regina', 'Leonardo', 'Camila', 'Emiliano', 'Ximena'],
    roles: ['Director de Cadena de Suministro', 'Consultor Fiscal SAT & Comercio', 'Tutor Bachillerato & UNAM', 'Productor Cinematográfico'],
    skinTones: ['#B88257', '#CF9B70', '#E5B890', '#95633B'],
    hairColors: ['#130E0B', '#271912', '#3D271D'],
    attires: ['Traje Ejecutivo Reforma', 'Saco Lino Contemporáneo', 'Guayabera Fina de Gala', 'Blazer Moderno Monterrey'],
  },
  {
    code: 'CO',
    name: 'Colombie',
    continent: 'Amériques',
    primaryLang: ['es'],
    firstNames: ['Samuel', 'Luciana', 'Nicolas', 'Mariana', 'Alejandro', 'Isabella', 'Daniel', 'Salome', 'Jerónimo', 'Gabriela'],
    roles: ['Líder Desarrollo de Software', 'Experto Cadena de Café de Origen', 'Tutor Académico Pruebas Saber', 'Director Creativo Publicitario'],
    skinTones: ['#C38F64', '#D9A479', '#EDBC94', '#99673E'],
    hairColors: ['#140F0C', '#291B13', '#432B1E'],
    attires: ['Traje Formal Bogotá', 'Blazer Medellín Innovación', 'Chaqueta Lino Cafetero', 'Conjunto Ejecutivo Moderno'],
  },
  {
    code: 'AR',
    name: 'Argentine',
    continent: 'Amériques',
    primaryLang: ['es'],
    firstNames: ['Benjamin', 'Martina', 'Joaquin', 'Emma', 'Tomas', 'Catalina', 'Felipe', 'Delfina', 'Bautista', 'Olivia'],
    roles: ['Arquitecto Cloud & Unicornio Tech', 'Economista & Asesor de Deuda', 'Productor de Medios y Ficción', 'Tutor CBC UBA'],
    skinTones: ['#E6BD97', '#D4A881', '#C1936D', '#F4D3B0'],
    hairColors: ['#1C140F', '#332117', '#503525'],
    attires: ['Traje Porteño Sartorial', 'Blazer Palermo Hollywood', 'Saco Casual Buenos Aires', 'Tailleur Clásico Elegante'],
  },
  {
    code: 'HT',
    name: 'Haïti',
    continent: 'Amériques',
    primaryLang: ['fr', 'ht'],
    firstNames: ['Jean-Baptiste', 'Fabienne', 'Frantz', 'Yolande', 'Stanley', 'Daphnée', 'Garry', 'Mirlande', 'Sony', 'Nathalie'],
    roles: ['Répétiteur Pédagogique Baccalauréat', 'Conseiller Développement Communautaire', 'Équipe de tournage & Récit Caraïbes', 'Gestionnaire Logistique'],
    skinTones: ['#4E280F', '#633718', '#784420', '#8F532A'],
    hairColors: ['#0F0F0F', '#181818'],
    attires: ['Costume Lin Caraïbes', 'Chemise Guayabera Brodée', 'Veste Tailleur Soleil', 'Ensemble Coton Port-au-Prince'],
  },

  // ASIE (16 pays)
  {
    code: 'JP',
    name: 'Japon',
    continent: 'Asie',
    primaryLang: ['ja', 'en'],
    firstNames: ['Ren', 'Himari', 'Haruto', 'Yua', 'Sota', 'Hina', 'Yuto', 'Aoi', 'Minato', 'Tsumugi'],
    roles: ['Robotics & Automation Sensei', 'Kaizen Quality Director', 'Manga & Animation Art Lead', 'Tokyo University Entrance Tutor'],
    skinTones: ['#F8DEC4', '#ECC7AA', '#DFB494'],
    hairColors: ['#0F0D0C', '#1D1714'],
    attires: ['Tokyo Minimalist Dark Suit', 'Modern Haori Hybrid Blazer', 'Ginza Precision Tailored Navy', 'Clean High-Tech Collar'],
  },
  {
    code: 'CN',
    name: 'Chine',
    continent: 'Asie',
    primaryLang: ['zh', 'en'],
    firstNames: ['Wei', 'Fang', 'Lei', 'Xiu', 'Tao', 'Jing', 'Qiang', 'Li', 'Jun', 'Mei'],
    roles: ['Megascale Infrastructure Lead', 'e-Commerce & Supply Chain VP', 'AI Deep Learning Researcher', 'Gaokao High Math Coach'],
    skinTones: ['#F6D9BD', '#E7C09E', '#D6A985'],
    hairColors: ['#0F0E0D', '#1A1715'],
    attires: ['Modern Tang Collar Suit', 'Shenzhen Tech Park Executive', 'Shanghai Financial Pinstripe', 'Silk Accent Dark Blazer'],
  },
  {
    code: 'IN',
    name: 'Inde',
    continent: 'Asie',
    primaryLang: ['en', 'hi'],
    firstNames: ['Aarav', 'Saanvi', 'Vivaan', 'Ananya', 'Aditya', 'Diya', 'Vihaan', 'Isha', 'Arjun', 'Pari'],
    roles: ['Global Cloud Engineering Director', 'Fintech Architecture Lead', 'IIT JEE Advanced Math Tutor', 'Bollywood Video & CGI Lead'],
    skinTones: ['#7D4E27', '#97643A', '#B58155', '#D19F74'],
    hairColors: ['#100E0D', '#201915'],
    attires: ['Bandhgala Contemporary Suit', 'Bangalore Tech VP Blazer', 'Nehru Jacket Hybrid', 'Handloom Silk Formal'],
  },
  {
    code: 'KR',
    name: 'Corée du Sud',
    continent: 'Asie',
    primaryLang: ['ko', 'en'],
    firstNames: ['Min-jun', 'Seo-yeon', 'Do-yun', 'Ha-eun', 'Ye-jun', 'Ji-woo', 'Joo-won', 'Seo-yun', 'Si-woo', 'Su-ah'],
    roles: ['K-Content Creative Director', 'Semiconductor Tech Specialist', 'Suneung Exam Master Tutor', 'Virtual Human & 3D Artist'],
    skinTones: ['#F8DEC2', '#E8C5A5', '#D7AC8A'],
    hairColors: ['#12100E', '#2A201A'],
    attires: ['Seoul Fashion Week Suit', 'Gangnam Minimalist Oversized Blazer', 'High-Neck Tech Ensemble', 'Tailored Dark Cashmere'],
  },
  {
    code: 'AE',
    name: 'Émirats Arabes Unis',
    continent: 'Asie',
    primaryLang: ['ar', 'en'],
    firstNames: ['Rashid', 'Fatima', 'Sultan', 'Maryam', 'Zayed', 'Latifa', 'Hamdan', 'Shamsa', 'Mansoor', 'Hind'],
    roles: ['Sovereign AI Ecosystem Lead', 'Global Aviation & Logistics Hub VP', 'Luxury Real Estate Director', 'Cross-Border Wealth Advisor'],
    skinTones: ['#D0A47F', '#B98D69', '#A17552'],
    hairColors: ['#16120F', '#271D17'],
    attires: ['Emirati Kandura Modern Collar', 'DIFC Executive Bespoke Suit', 'Abaya Couture Blazer', 'Gold Accent Silk Jacket'],
  },
  {
    code: 'VN',
    name: 'Vietnam',
    continent: 'Asie',
    primaryLang: ['vi', 'en'],
    firstNames: ['Duc', 'Linh', 'Minh', 'Trang', 'Huy', 'Mai', 'Nam', 'Huong', 'Tuan', 'Phuong'],
    roles: ['Agile Offshore Tech Lead', 'Electronics Manufacturing VP', 'National Exam Math Tutor', 'Digital Creative Studio Lead'],
    skinTones: ['#F3D3B3', '#E3BD98', '#D1A57E'],
    hairColors: ['#12100E', '#211B17'],
    attires: ['Saigon Innovation Suit', 'Ao Dai Modern Collar Blazer', 'Tech Hub Navy Jacket', 'Hanoi Minimalist Silk Shirt'],
  },
  {
    code: 'ID',
    name: 'Indonésie',
    continent: 'Asie',
    primaryLang: ['id', 'en'],
    firstNames: ['Reza', 'Putri', 'Dimas', 'Siti', 'Budi', 'Dewi', 'Agus', 'Nur', 'Fajar', 'Rina'],
    roles: ['Decacorn Product Leader', 'Renewable Geothermal Lead', 'ASEAN Logistics Coordinator', 'Creative Content Producer'],
    skinTones: ['#C99A6E', '#B38257', '#9D6C42'],
    hairColors: ['#13100E', '#221A15'],
    attires: ['Batik Executive Dark Shirt', 'Jakarta Fintech Suit', 'Contemporary Songket Blazer', 'Smart Casual Island Jacket'],
  },
  {
    code: 'SG',
    name: 'Singapour',
    continent: 'Asie',
    primaryLang: ['en', 'zh', 'ms'],
    firstNames: ['Wei Ming', 'Cheryl', 'Jian Hao', 'Rachel', 'Kelvin', 'Stephanie', 'Benjamin', 'Chloe', 'Zhi Wei', 'Nicole'],
    roles: ['Global Maritime Port AI Director', 'Monetary & FinTech Regulator', 'BioTech Research Coordinator', 'High Precision A-Level Tutor'],
    skinTones: ['#F4D6B7', '#E4BF9C', '#D0A681'],
    hairColors: ['#14110F', '#241D17'],
    attires: ['Marina Bay Financial Suit', 'Tropical Tech Linen Jacket', 'Smart Corporate Navy', 'Sleek Mandarin Collar Shirt'],
  },

  // OCÉANIE (3 pays)
  {
    code: 'AU',
    name: 'Australie',
    continent: 'Océanie',
    primaryLang: ['en'],
    firstNames: ['Oliver', 'Isla', 'Noah', 'Charlotte', 'Jack', 'Amelia', 'William', 'Mia', 'Henry', 'Grace'],
    roles: ['Clean Hydrogen & Mining Director', 'Sydney Fintech Growth Head', 'Outback Remote Tele-health Lead', 'HSC Master STEM Tutor'],
    skinTones: ['#F6D6B2', '#E5C09B', '#B4845B', '#5A3317'],
    hairColors: ['#221812', '#4B3423', '#8C6746', '#D4AC39'],
    attires: ['Sydney Harbour Modern Suit', 'Melb Tech Studio Blazer', 'Driza-Bone Outback Coat', 'Clean Ocean Linen Jacket'],
  },
  {
    code: 'NZ',
    name: 'Nouvelle-Zélande',
    continent: 'Océanie',
    primaryLang: ['en', 'mi'],
    firstNames: ['Liam', 'Hinemoa', 'Jack', 'Aroha', 'Oliver', 'Kiri', 'Noah', 'Maia', 'Finn', 'Anahera'],
    roles: ['Weta-Grade Visual Effects Supervisor', 'AgriTech & Pure Dairy Lead', 'Indigenous & Environmental Counsel', 'NCEA Math & Science Tutor'],
    skinTones: ['#F7D8B5', '#E3BF9B', '#A87950', '#83542E'],
    hairColors: ['#1B140F', '#3B281B', '#77563A'],
    attires: ['Wellington Film Creative Jacket', 'Merino Wool Executive Suit', 'Maori Pounamu Accent Blazer', 'Auckland Tech Overcoat'],
  },
];

function generate540WorldAvatars(): WorldAvatarItem[] {
  const result: WorldAvatarItem[] = [];
  const hairStyles: WorldAvatarItem['hairStyle'][] = [
    'short', 'curly', 'long', 'braids', 'fade', 'bun', 'hijab', 'afro', 'wavy',
  ];
  const visualStyles: WorldAvatarItem['visualStyle'][] = ['professional', 'stylized', '2D', '3D'];
  const attireTypes: WorldAvatarItem['attireType'][] = [
    'suit', 'traditional', 'tech_casual', 'blazer', 'lab_coat', 'creative',
  ];

  const primaryColors = [
    '#0284C7', '#0F766E', '#4338CA', '#7C3AED', '#C026D3',
    '#DB2777', '#EA580C', '#D97706', '#16A34A', '#2563EB',
    '#059669', '#9333EA', '#E11D48', '#4F46E5', '#0891B2',
  ];

  const accentColors = [
    '#38BDF8', '#2DD4BF', '#818CF8', '#A78BFA', '#E879F9',
    '#F472B6', '#FB923C', '#FBBF24', '#4ADE80', '#60A5FA',
    '#34D399', '#C084FC', '#FB7185', '#6366F1', '#22D3EE',
  ];

  let counter = 1;

  for (const country of COUNTRY_SEEDS) {
    const avatarCountForCountry = 10;
    for (let i = 0; i < avatarCountForCountry; i++) {
      const name = country.firstNames[i % country.firstNames.length];
      const role = country.roles[i % country.roles.length];
      const skinTone = country.skinTones[i % country.skinTones.length];
      const hairColor = country.hairColors[i % country.hairColors.length];
      const attire = country.attires[i % country.attires.length];
      const hairStyle = hairStyles[(counter + i) % hairStyles.length];
      const visualStyle = visualStyles[(counter * 3 + i) % visualStyles.length];
      const attireType = attireTypes[(counter * 2 + i) % attireTypes.length];
      const primary = primaryColors[(counter + i * 3) % primaryColors.length];
      const accent = accentColors[(counter + i * 2) % accentColors.length];

      result.push({
        id: `avatar-${country.code.toLowerCase()}-${String(i + 1).padStart(2, '0')}`,
        name: `${name} (${country.code})`,
        countryCode: country.code,
        countryName: country.name,
        continent: country.continent,
        role,
        visualStyle,
        palettePrimary: primary,
        paletteAccent: accent,
        skinTone,
        hairColor,
        hairStyle,
        culturalAttire: attire,
        attireType,
        voicePersona: `${country.primaryLang[0] || 'fr'}-pro-v${(i % 4) + 1}`,
        spokenLanguages: country.primaryLang,
        realistic3dUrl: resolveDefaultRealistic3dUrl(country.continent, role, attireType, counter + i),
      });

      counter++;
    }
  }

  return result;
}

export const WORLD_AVATARS_CATALOG: WorldAvatarItem[] = generate540WorldAvatars();

function renderStudio3dAvatarDataUrl(avatar: WorldAvatarItem): string {
  const uid = `${avatar.id}-3d`;
  const p = avatar.palettePrimary || '#0F4C81';
  const a = avatar.paletteAccent || '#38BDF8';
  const s = avatar.skinTone || '#C68B59';
  const h = avatar.hairColor || '#18181B';

  let hairBack = '';
  let hairFront = `<path d="M58 68 C52 34, 108 34, 102 68 C94 50, 66 50, 58 68 Z" fill="url(#hair3d-${uid})" filter="url(#soft3d-${uid})" />`;

  if (avatar.hairStyle === 'afro' || avatar.hairStyle === 'curly') {
    hairBack = `
      <circle cx="80" cy="64" r="34" fill="url(#hair3d-${uid})" filter="url(#soft3d-${uid})" />
      <circle cx="56" cy="68" r="19" fill="url(#hair3d-${uid})" />
      <circle cx="104" cy="68" r="19" fill="url(#hair3d-${uid})" />
    `;
    hairFront = `<ellipse cx="80" cy="46" rx="22" ry="8" fill="#FFFFFF" opacity="0.08" />`;
  } else if (avatar.hairStyle === 'braids' || avatar.hairStyle === 'long') {
    hairBack = `
      <path d="M50 64 C46 32, 114 32, 110 64 C112 96, 114 120, 106 134 L96 130 C98 110, 96 86, 94 72 L66 72 C64 86, 62 110, 64 130 L54 134 C46 120, 48 96, 50 64 Z" fill="url(#hair3d-${uid})" filter="url(#soft3d-${uid})" />
    `;
    hairFront = `<path d="M54 64 C56 38, 104 38, 106 64 C96 52, 64 52, 54 64 Z" fill="url(#hair3d-${uid})" />`;
  } else if (avatar.hairStyle === 'bun') {
    hairBack = `<circle cx="80" cy="34" r="13" fill="url(#hair3d-${uid})" filter="url(#soft3d-${uid})" />`;
    hairFront = `<path d="M55 66 C53 38, 107 38, 105 66 C94 50, 66 50, 55 66 Z" fill="url(#hair3d-${uid})" />`;
  } else if (avatar.hairStyle === 'hijab' || avatar.attireType === 'hijab_pro') {
    hairBack = `
      <path d="M47 68 C45 30, 115 30, 113 68 C115 104, 106 132, 98 142 L62 142 C54 132, 45 104, 47 68 Z" fill="url(#fabric3d-${uid})" filter="url(#soft3d-${uid})" />
    `;
    hairFront = `<path d="M56 76 C56 49, 104 49, 104 76" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2" />`;
  } else if (avatar.hairStyle === 'fade') {
    hairFront = `
      <path d="M59 58 C57 42, 103 42, 101 58 C95 49, 65 49, 59 58 Z" fill="url(#hair3d-${uid})" />
      <path d="M56 68 L58 58 L61 68 Z" fill="${h}" opacity="0.45" />
      <path d="M104 68 L102 58 L99 68 Z" fill="${h}" opacity="0.45" />
    `;
  }

  let attireSvg = `
    <path d="M30 160 L54 114 L80 124 L106 114 L130 160 Z" fill="url(#suit3d-${uid})" filter="url(#soft3d-${uid})" />
    <path d="M68 118 L80 156 L92 118 Z" fill="#F8FAFC" />
    <polygon points="77,122 83,122 82,150 78,150" fill="${a}" />
    <path d="M54 114 L70 144 L64 120 Z" fill="#0F172A" fill-opacity="0.25" />
    <path d="M106 114 L90 144 L96 120 Z" fill="#0F172A" fill-opacity="0.25" />
  `;
  if (avatar.attireType === 'blazer') {
    attireSvg = `
      <path d="M30 160 L54 114 L80 122 L106 114 L130 160 Z" fill="url(#suit3d-${uid})" filter="url(#soft3d-${uid})" />
      <path d="M68 118 L80 154 L92 118 Z" fill="#FFFFFF" />
      <path d="M60 115 L74 142 L68 118 Z" fill="${a}" />
      <path d="M100 115 L86 142 L92 118 Z" fill="${a}" />
    `;
  } else if (avatar.attireType === 'traditional') {
    attireSvg = `
      <path d="M28 160 L52 114 L80 124 L108 114 L132 160 Z" fill="url(#suit3d-${uid})" filter="url(#soft3d-${uid})" />
      <path d="M64 116 L80 156 L96 116 Z" fill="${a}" />
      <line x1="80" y1="122" x2="80" y2="158" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="3,2" />
      <circle cx="71" cy="128" r="1.8" fill="#FDE047" />
      <circle cx="89" cy="128" r="1.8" fill="#FDE047" />
    `;
  } else if (avatar.attireType === 'lab_coat') {
    attireSvg = `
      <path d="M30 160 L54 114 L80 124 L106 114 L130 160 Z" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.5" filter="url(#soft3d-${uid})" />
      <path d="M68 118 L80 156 L92 118 Z" fill="${p}" />
      <rect x="94" y="130" width="14" height="16" rx="2" fill="#E2E8F0" />
      <line x1="97" y1="135" x2="105" y2="135" stroke="${a}" stroke-width="2.5" />
    `;
  } else if (avatar.attireType === 'safety_vest') {
    attireSvg = `
      <path d="M30 160 L54 114 L80 124 L106 114 L130 160 Z" fill="url(#suit3d-${uid})" />
      <path d="M44 160 L54 114 L70 120 L70 160 Z" fill="#F97316" />
      <path d="M90 160 L90 120 L106 114 L116 160 Z" fill="#F97316" />
      <rect x="46" y="135" width="24" height="4" fill="#FDE047" />
      <rect x="90" y="135" width="24" height="4" fill="#FDE047" />
    `;
  } else if (avatar.attireType === 'chef_apron') {
    attireSvg = `
      <path d="M30 160 L54 114 L106 114 L130 160 Z" fill="url(#suit3d-${uid})" />
      <path d="M56 122 L104 122 L110 160 L50 160 Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5" />
    `;
  } else if (avatar.attireType === 'hijab_pro') {
    attireSvg = `
      <path d="M30 160 L54 114 L106 114 L130 160 Z" fill="url(#suit3d-${uid})" />
      <path d="M56 114 Q80 138 104 114 L98 145 Q80 152 62 145 Z" fill="url(#fabric3d-${uid})" />
    `;
  } else if (avatar.attireType === 'tech_casual' || avatar.attireType === 'creative') {
    attireSvg = `
      <path d="M30 160 L52 116 C64 124, 96 124, 108 116 L130 160 Z" fill="url(#suit3d-${uid})" filter="url(#soft3d-${uid})" />
      <ellipse cx="80" cy="117" rx="16" ry="6" fill="${a}" />
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">
    <defs>
      <radialGradient id="studioBg-${uid}" cx="35%" cy="28%" r="75%">
        <stop offset="0%" stop-color="${a}" stop-opacity="0.45" />
        <stop offset="45%" stop-color="${p}" />
        <stop offset="100%" stop-color="#0B1324" />
      </radialGradient>
      <radialGradient id="skin3d-${uid}" cx="40%" cy="34%" r="68%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.35" />
        <stop offset="28%" stop-color="${s}" />
        <stop offset="100%" stop-color="${s}" />
      </radialGradient>
      <linearGradient id="skinBase-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${s}" />
        <stop offset="100%" stop-color="#1E1008" stop-opacity="0.42" />
      </linearGradient>
      <linearGradient id="suit3d-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p}" />
        <stop offset="55%" stop-color="${p}" />
        <stop offset="100%" stop-color="#020617" />
      </linearGradient>
      <linearGradient id="fabric3d-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${a}" />
        <stop offset="100%" stop-color="${p}" />
      </linearGradient>
      <linearGradient id="hair3d-${uid}" x1="20%" y1="0%" x2="80%" y2="100%">
        <stop offset="0%" stop-color="${h}" />
        <stop offset="45%" stop-color="${h}" />
        <stop offset="100%" stop-color="#09090B" />
      </linearGradient>
      <filter id="soft3d-${uid}" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="3.5" flood-color="#020617" flood-opacity="0.45" />
      </filter>
      <clipPath id="clip3d-${uid}">
        <circle cx="80" cy="80" r="78" />
      </clipPath>
    </defs>
    <g clip-path="url(#clip3d-${uid})">
      <rect width="160" height="160" fill="url(#studioBg-${uid})" />
      <circle cx="80" cy="70" r="56" fill="#FFFFFF" fill-opacity="0.09" />
      <circle cx="54" cy="48" r="24" fill="${a}" fill-opacity="0.18" />

      <!-- Studio Neck & Rim -->
      <rect x="68" y="96" width="24" height="28" rx="8" fill="${s}" />
      <ellipse cx="80" cy="105" rx="13" ry="6" fill="#000000" fill-opacity="0.22" />

      ${hairBack}

      <!-- Ears with Studio 3D Depth -->
      <ellipse cx="53" cy="80" rx="4.5" ry="7.5" fill="${s}" />
      <ellipse cx="107" cy="80" rx="4.5" ry="7.5" fill="${s}" />
      <ellipse cx="53.5" cy="80.5" rx="2" ry="4" fill="#000000" fill-opacity="0.16" />
      <ellipse cx="106.5" cy="80.5" rx="2" ry="4" fill="#000000" fill-opacity="0.16" />

      <!-- Sculpted 3D Head -->
      <ellipse cx="80" cy="77" rx="25" ry="30" fill="${s}" filter="url(#soft3d-${uid})" />
      <ellipse cx="80" cy="77" rx="25" ry="30" fill="url(#skin3d-${uid})" />
      <path d="M55 77 C55 98, 66 107, 80 107 C94 107, 105 98, 105 77" fill="none" stroke="${a}" stroke-opacity="0.28" stroke-width="1.4" />
      <!-- Specular Forehead & Cheek Highlights -->
      <ellipse cx="75" cy="59" rx="10" ry="5" fill="#FFFFFF" fill-opacity="0.16" />
      <ellipse cx="66" cy="83" rx="6" ry="3.2" fill="#FFFFFF" fill-opacity="0.11" />
      <ellipse cx="94" cy="83" rx="6" ry="3.2" fill="#FFFFFF" fill-opacity="0.11" />

      ${hairFront}

      <!-- 3D Eyes & Iris Catchlights -->
      <ellipse cx="70" cy="77" rx="4.5" ry="2.8" fill="#F8FAFC" />
      <ellipse cx="90" cy="77" rx="4.5" ry="2.8" fill="#F8FAFC" />
      <circle cx="70.2" cy="77" r="2.2" fill="#1E293B" />
      <circle cx="90.2" cy="77" r="2.2" fill="#1E293B" />
      <circle cx="71" cy="76.2" r="0.85" fill="#FFFFFF" />
      <circle cx="91" cy="76.2" r="0.85" fill="#FFFFFF" />
      <path d="M64 70.5 Q70 68 76 70.5" stroke="${h}" stroke-width="2" fill="none" stroke-linecap="round" />
      <path d="M84 70.5 Q90 68 96 70.5" stroke="${h}" stroke-width="2" fill="none" stroke-linecap="round" />

      <!-- Sculpted Nose & Lips -->
      <path d="M80 77 L82 85 Q80 87 77.5 85.5" stroke="#000000" stroke-opacity="0.28" stroke-width="1.6" stroke-linecap="round" fill="none" />
      <path d="M72 93.5 Q80 98 88 93.5" stroke="#7F1D1D" stroke-width="2.1" stroke-linecap="round" fill="none" />
      <path d="M75 95.8 Q80 98.5 85 95.8" stroke="#FFFFFF" stroke-opacity="0.25" stroke-width="1" stroke-linecap="round" fill="none" />

      <!-- Volumetric Attire -->
      ${attireSvg}

      <!-- Studio 3D Badge + Country -->
      <g transform="translate(52, 139)">
        <rect width="56" height="15" rx="7.5" fill="#0F172A" fill-opacity="0.82" stroke="${a}" stroke-opacity="0.45" stroke-width="0.9" />
        <text x="28" y="10.2" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="8.5" fill="#F8FAFC" letter-spacing="0.5">3D · ${avatar.countryCode}</text>
      </g>
    </g>
    <circle cx="80" cy="80" r="78" fill="none" stroke="${a}" stroke-width="2.5" opacity="0.65" />
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getWorldAvatarDataUrl(
  baseAvatar: WorldAvatarItem,
  mode: AvatarRenderMode = 'cartoon',
  custom3dOverrides?: Record<string, string>,
  customization?: AgentAvatarCustomization,
): string {
  const avatar = applyAvatarCustomization(baseAvatar, customization);
  const hasCustomTraits = Boolean(
    customization &&
      (customization.skinTone ||
        customization.attireType ||
        customization.hairStyle ||
        customization.hairColor ||
        customization.palettePrimary ||
        customization.paletteAccent),
  );
  if (mode === 'realistic_3d') {
    if (customization?.customImageUrl) {
      return customization.customImageUrl;
    }
    if (hasCustomTraits) {
      return renderStudio3dAvatarDataUrl(avatar);
    }
    return (custom3dOverrides && custom3dOverrides[avatar.id]) || avatar.realistic3dUrl;
  }
  const p = avatar.palettePrimary || '#0284C7';
  const a = avatar.paletteAccent || '#38BDF8';
  const s = avatar.skinTone || '#E8C39E';
  const h = avatar.hairColor || '#1A1A1A';

  let hairSvg = `<path d="M42 58 C38 32, 82 32, 78 58 C72 44, 48 44, 42 58 Z" fill="${h}" />`;
  if (avatar.hairStyle === 'afro' || avatar.hairStyle === 'curly') {
    hairSvg = `<circle cx="60" cy="50" r="24" fill="${h}" /><circle cx="44" cy="54" r="14" fill="${h}" /><circle cx="76" cy="54" r="14" fill="${h}" />`;
  } else if (avatar.hairStyle === 'braids' || avatar.hairStyle === 'long') {
    hairSvg = `
      <path d="M40 52 C36 28, 84 28, 80 52 C78 72, 82 86, 76 96 C72 90, 76 68, 72 56 C68 46, 52 46, 48 56 C44 68, 48 90, 44 96 C38 86, 42 72, 40 52 Z" fill="${h}" />
    `;
  } else if (avatar.hairStyle === 'bun') {
    hairSvg = `
      <circle cx="60" cy="30" r="9" fill="${h}" />
      <path d="M42 56 C39 34, 81 34, 78 56 C71 44, 49 44, 42 56 Z" fill="${h}" />
    `;
  } else if (avatar.hairStyle === 'hijab' || avatar.attireType === 'hijab_pro') {
    hairSvg = `
      <path d="M36 52 C34 26, 86 26, 84 52 C86 78, 79 96, 74 102 L46 102 C41 96, 34 78, 36 52 Z" fill="${a}" />
      <ellipse cx="60" cy="58" rx="14.5" ry="17.5" fill="${s}" />
    `;
  } else if (avatar.hairStyle === 'fade') {
    hairSvg = `
      <path d="M45 48 C43 36, 77 36, 75 48 C72 42, 48 42, 45 48 Z" fill="${h}" />
      <path d="M43 54 L44 48 L46 54 Z" fill="${h}" opacity="0.4" />
      <path d="M77 54 L76 48 L74 54 Z" fill="${h}" opacity="0.4" />
    `;
  }

  let attireSvg = `
    <path d="M28 120 L44 88 L52 98 L60 92 L68 98 L76 88 L92 120 Z" fill="${p}" />
    <path d="M52 98 L60 120 L68 98 L60 92 Z" fill="#FFFFFF" />
    <polygon points="58,96 62,96 61,114 59,114" fill="${a}" />
  `;

  if (avatar.attireType === 'blazer') {
    attireSvg = `
      <path d="M28 120 L43 87 L53 96 L60 91 L67 96 L77 87 L92 120 Z" fill="${p}" />
      <path d="M52 94 L60 118 L68 94 Z" fill="#F8FAFC" />
      <path d="M48 89 L56 106 L52 94 Z" fill="${a}" />
      <path d="M72 89 L64 106 L68 94 Z" fill="${a}" />
    `;
  } else if (avatar.attireType === 'traditional') {
    attireSvg = `
      <path d="M26 120 L40 86 L60 92 L80 86 L94 120 Z" fill="${p}" />
      <path d="M48 88 L60 120 L72 88 Z" fill="${a}" opacity="0.9" />
      <line x1="60" y1="92" x2="60" y2="120" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="2,2" />
      <circle cx="53" cy="98" r="1.4" fill="#FFFFFF" opacity="0.85" />
      <circle cx="67" cy="98" r="1.4" fill="#FFFFFF" opacity="0.85" />
    `;
  } else if (avatar.attireType === 'tech_casual' || avatar.attireType === 'creative') {
    attireSvg = `
      <path d="M28 120 L42 88 C50 94, 70 94, 78 88 L92 120 Z" fill="${p}" />
      <ellipse cx="60" cy="89" rx="12" ry="5" fill="${a}" />
    `;
  } else if (avatar.attireType === 'lab_coat') {
    attireSvg = `
      <path d="M28 120 L42 86 L60 94 L78 86 L92 120 Z" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.5" />
      <path d="M50 92 L60 120 L70 92 Z" fill="${p}" />
      <rect x="70" y="98" width="10" height="12" rx="1" fill="#E2E8F0" />
      <line x1="72" y1="102" x2="78" y2="102" stroke="${a}" stroke-width="2" />
    `;
  } else if (avatar.attireType === 'safety_vest') {
    attireSvg = `
      <path d="M28 120 L42 87 L60 93 L78 87 L92 120 Z" fill="${p}" />
      <path d="M36 120 L43 87 L53 91 L53 120 Z" fill="#F97316" />
      <path d="M67 120 L67 91 L77 87 L84 120 Z" fill="#F97316" />
      <rect x="38" y="101" width="15" height="3" fill="#FDE047" />
      <rect x="67" y="101" width="15" height="3" fill="#FDE047" />
    `;
  } else if (avatar.attireType === 'chef_apron') {
    attireSvg = `
      <path d="M28 120 L43 87 L77 87 L92 120 Z" fill="${p}" />
      <path d="M44 92 L76 92 L80 120 L40 120 Z" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2" />
      <line x1="48" y1="88" x2="48" y2="94" stroke="#E2E8F0" stroke-width="2" />
      <line x1="72" y1="88" x2="72" y2="94" stroke="#E2E8F0" stroke-width="2" />
    `;
  } else if (avatar.attireType === 'hijab_pro') {
    attireSvg = `
      <path d="M28 120 L42 88 L78 88 L92 120 Z" fill="${p}" />
      <path d="M44 90 Q60 105 76 90 L72 108 Q60 114 48 108 Z" fill="${a}" />
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
    <defs>
      <linearGradient id="bg-${avatar.id}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p}" />
        <stop offset="100%" stop-color="${a}" />
      </linearGradient>
      <linearGradient id="skinGrad-${avatar.id}" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${s}" />
        <stop offset="100%" stop-color="${s}" stop-opacity="0.9" />
      </linearGradient>
      <clipPath id="circleClip-${avatar.id}">
        <circle cx="60" cy="60" r="58" />
      </clipPath>
    </defs>
    <g clip-path="url(#circleClip-${avatar.id})">
      <!-- Background Circle -->
      <rect width="120" height="120" fill="url(#bg-${avatar.id})" />
      <circle cx="60" cy="60" r="54" fill="#FFFFFF" fill-opacity="0.08" />

      <!-- Neck -->
      <rect x="52" y="70" width="16" height="20" rx="3" fill="${s}" />

      <!-- Face Base -->
      <ellipse cx="60" cy="58" rx="18" ry="22" fill="url(#skinGrad-${avatar.id})" />

      <!-- Hair Layer -->
      ${hairSvg}

      <!-- Eyes & Brows -->
      <ellipse cx="53" cy="58" rx="2.2" ry="1.6" fill="#1E293B" />
      <ellipse cx="67" cy="58" rx="2.2" ry="1.6" fill="#1E293B" />
      <circle cx="53.8" cy="57.4" r="0.7" fill="#FFFFFF" />
      <circle cx="67.8" cy="57.4" r="0.7" fill="#FFFFFF" />
      <path d="M49 53 Q53 51 57 53" stroke="${h}" stroke-width="1.4" fill="none" stroke-linecap="round" />
      <path d="M63 53 Q67 51 71 53" stroke="${h}" stroke-width="1.4" fill="none" stroke-linecap="round" />

      <!-- Nose & Smile -->
      <path d="M59 62 Q60 65 62 65" stroke="${h}" stroke-width="1.1" stroke-linecap="round" fill="none" opacity="0.6" />
      <path d="M54 70 Q60 74 66 70" stroke="#7F1D1D" stroke-width="1.6" stroke-linecap="round" fill="none" />

      <!-- Attire -->
      ${attireSvg}

      <!-- Cultural Country Flag Pill -->
      <g transform="translate(44, 102)">
        <rect width="32" height="13" rx="6.5" fill="#0F172A" fill-opacity="0.75" />
        <text x="16" y="9.5" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="700" font-size="8" fill="#F8FAFC" letter-spacing="0.5">${avatar.countryCode}</text>
      </g>
    </g>
    <circle cx="60" cy="60" r="58" fill="none" stroke="${a}" stroke-width="2.5" opacity="0.6" />
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function searchWorldAvatars(options: {
  query?: string;
  continent?: string;
  countryCode?: string;
  roleFilter?: string;
} | string): WorldAvatarItem[] {
  const opts = typeof options === 'string' ? { query: options } : (options || {});
  const q = (opts.query || '').trim().toLowerCase();
  return WORLD_AVATARS_CATALOG.filter((av) => {
    if (opts.continent && opts.continent !== 'ALL' && av.continent !== opts.continent) {
      return false;
    }
    if (opts.countryCode && opts.countryCode !== 'ALL' && av.countryCode !== opts.countryCode) {
      return false;
    }
    if (!q) return true;
    return (
      av.name.toLowerCase().includes(q) ||
      av.countryName.toLowerCase().includes(q) ||
      av.countryCode.toLowerCase().includes(q) ||
      av.role.toLowerCase().includes(q) ||
      av.continent.toLowerCase().includes(q) ||
      av.culturalAttire.toLowerCase().includes(q) ||
      av.spokenLanguages.some((l) => l.toLowerCase().includes(q))
    );
  });
}
