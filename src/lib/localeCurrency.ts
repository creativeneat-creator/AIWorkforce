import type { SupportedLanguage } from '../shared/types';

export type SupportedCurrency =
  | 'EUR'
  | 'USD'
  | 'XOF'
  | 'XAF'
  | 'GBP'
  | 'CAD'
  | 'CHF'
  | 'MAD'
  | 'NGN'
  | 'KES'
  | 'ZAR'
  | 'GHS'
  | 'BRL'
  | 'MXN'
  | 'JPY'
  | 'CNY'
  | 'INR'
  | 'AED'
  | 'AUD'
  | 'IDR';

export interface CurrencySpec {
  code: SupportedCurrency;
  symbol: string;
  label: string;
  region: string;
  rateFromEur: number;
  decimals: number;
}

export const CURRENCY_CATALOG: Record<SupportedCurrency, CurrencySpec> = {
  EUR: { code: 'EUR', symbol: '€', label: 'Euro (EUR)', region: 'Europe', rateFromEur: 1, decimals: 0 },
  USD: { code: 'USD', symbol: '$', label: 'Dollar US (USD)', region: 'Amériques', rateFromEur: 1.08, decimals: 0 },
  XOF: { code: 'XOF', symbol: 'FCFA', label: 'Franc CFA UEMOA (XOF)', region: 'Afrique de l’Ouest', rateFromEur: 655.96, decimals: 0 },
  XAF: { code: 'XAF', symbol: 'FCFA', label: 'Franc CFA CEMAC (XAF)', region: 'Afrique centrale', rateFromEur: 655.96, decimals: 0 },
  GBP: { code: 'GBP', symbol: '£', label: 'Livre sterling (GBP)', region: 'Royaume-Uni', rateFromEur: 0.85, decimals: 0 },
  CAD: { code: 'CAD', symbol: '$ CA', label: 'Dollar canadien (CAD)', region: 'Amérique du Nord', rateFromEur: 1.48, decimals: 0 },
  CHF: { code: 'CHF', symbol: 'CHF', label: 'Franc suisse (CHF)', region: 'Suisse', rateFromEur: 0.96, decimals: 0 },
  MAD: { code: 'MAD', symbol: 'MAD', label: 'Dirham marocain (MAD)', region: 'Afrique du Nord', rateFromEur: 10.75, decimals: 0 },
  NGN: { code: 'NGN', symbol: '₦', label: 'Naira nigérian (NGN)', region: 'Afrique de l’Ouest', rateFromEur: 1650, decimals: 0 },
  KES: { code: 'KES', symbol: 'KSh', label: 'Shilling kényan (KES)', region: 'Afrique de l’Est', rateFromEur: 140, decimals: 0 },
  ZAR: { code: 'ZAR', symbol: 'R', label: 'Rand sud-africain (ZAR)', region: 'Afrique australe', rateFromEur: 19.8, decimals: 0 },
  GHS: { code: 'GHS', symbol: '₵', label: 'Cedi ghanéen (GHS)', region: 'Afrique de l’Ouest', rateFromEur: 16.5, decimals: 0 },
  BRL: { code: 'BRL', symbol: 'R$', label: 'Real brésilien (BRL)', region: 'Amérique du Sud', rateFromEur: 6.1, decimals: 0 },
  MXN: { code: 'MXN', symbol: '$ MX', label: 'Peso mexicain (MXN)', region: 'Amérique latine', rateFromEur: 21.5, decimals: 0 },
  JPY: { code: 'JPY', symbol: '¥', label: 'Yen japonais (JPY)', region: 'Asie de l’Est', rateFromEur: 164, decimals: 0 },
  CNY: { code: 'CNY', symbol: '¥ CN', label: 'Yuan chinois (CNY)', region: 'Asie de l’Est', rateFromEur: 7.85, decimals: 0 },
  INR: { code: 'INR', symbol: '₹', label: 'Roupie indienne (INR)', region: 'Asie du Sud', rateFromEur: 91, decimals: 0 },
  AED: { code: 'AED', symbol: 'AED', label: 'Dirham EAU (AED)', region: 'Moyen-Orient', rateFromEur: 3.97, decimals: 0 },
  AUD: { code: 'AUD', symbol: '$ AU', label: 'Dollar australien (AUD)', region: 'Océanie', rateFromEur: 1.66, decimals: 0 },
  IDR: { code: 'IDR', symbol: 'Rp', label: 'Roupie indonésienne (IDR)', region: 'Asie du Sud-Est', rateFromEur: 17200, decimals: 0 },
};

export interface DetectedGeoContext {
  countryCode: string;
  countryLabel: string;
  continent: string;
  language: SupportedLanguage;
  localLanguages: SupportedLanguage[];
  currency: SupportedCurrency;
  timezone: string;
  detectionSource: 'timezone_and_browser';
}

export const COUNTRY_LANGUAGE_PACKS: Record<string, SupportedLanguage[]> = {
  BJ: ['fr', 'yo', 'fon', 'en', 'ha'],
  SN: ['fr', 'wo', 'ff', 'en', 'ar'],
  CI: ['fr', 'ak', 'ee', 'en'],
  TG: ['fr', 'ee', 'yo', 'en'],
  BF: ['fr', 'ff', 'ha', 'en'],
  ML: ['fr', 'ff', 'ar', 'en'],
  NE: ['fr', 'ha', 'ff', 'ar', 'en'],
  GW: ['pt', 'fr', 'ff', 'en'],
  CM: ['fr', 'en', 'ff', 'ha'],
  GA: ['fr', 'en', 'ln', 'es'],
  CG: ['fr', 'ln', 'sw', 'en'],
  CD: ['fr', 'ln', 'sw', 'en'],
  NG: ['en', 'yo', 'ha', 'ig'],
  GH: ['en', 'ak', 'ee', 'ha', 'fr'],
  KE: ['sw', 'en', 'om', 'ar'],
  TZ: ['sw', 'en', 'rw', 'ar'],
  RW: ['rw', 'fr', 'en', 'sw'],
  UG: ['en', 'lg', 'sw', 'rw'],
  ET: ['am', 'om', 'en', 'ar'],
  SO: ['so', 'ar', 'en', 'sw'],
  MG: ['mg', 'fr', 'en', 'sw'],
  MA: ['ar', 'fr', 'ber', 'es', 'en'],
  TN: ['ar', 'fr', 'ber', 'it', 'en'],
  DZ: ['ar', 'fr', 'ber', 'en'],
  EG: ['ar', 'en', 'fr', 'de'],
  ZA: ['en', 'zu', 'xh', 'af'],
  FR: ['fr', 'en', 'es', 'de', 'it', 'ar'],
  BE: ['fr', 'nl', 'de', 'en'],
  CH: ['fr', 'de', 'it', 'en'],
  GB: ['en', 'fr', 'es', 'pl', 'hi'],
  ES: ['es', 'en', 'fr', 'pt'],
  PT: ['pt', 'es', 'en', 'fr'],
  DE: ['de', 'en', 'tr', 'fr', 'pl'],
  IT: ['it', 'en', 'fr', 'de', 'ro'],
  NL: ['nl', 'en', 'de', 'fr'],
  PL: ['pl', 'en', 'uk', 'de'],
  RO: ['ro', 'en', 'fr', 'it'],
  GR: ['el', 'en', 'de', 'fr'],
  TR: ['tr', 'en', 'ar', 'de'],
  RU: ['ru', 'en', 'uk', 'zh'],
  UA: ['uk', 'ru', 'pl', 'en'],
  US: ['en', 'es', 'fr', 'zh'],
  CA: ['en', 'fr', 'es', 'zh'],
  BR: ['pt', 'es', 'en', 'fr'],
  MX: ['es', 'en', 'fr', 'pt'],
  CO: ['es', 'en', 'pt', 'fr'],
  AR: ['es', 'en', 'it', 'pt'],
  AE: ['ar', 'en', 'hi', 'ur', 'fa'],
  SA: ['ar', 'en', 'ur', 'id'],
  IL: ['he', 'ar', 'en', 'ru'],
  IR: ['fa', 'ar', 'en', 'tr'],
  CN: ['zh', 'en', 'ja', 'ko'],
  HK: ['zh', 'en', 'ja', 'ko'],
  JP: ['ja', 'en', 'zh', 'ko'],
  KR: ['ko', 'en', 'ja', 'zh'],
  IN: ['hi', 'en', 'bn', 'ta', 'te', 'ur'],
  BD: ['bn', 'en', 'hi', 'ur'],
  PK: ['ur', 'en', 'ar', 'hi'],
  ID: ['id', 'ms', 'en', 'zh'],
  MY: ['ms', 'en', 'zh', 'ta'],
  TH: ['th', 'en', 'zh', 'ms'],
  VN: ['vi', 'en', 'fr', 'zh'],
  PH: ['tl', 'en', 'es', 'zh'],
  AU: ['en', 'zh', 'hi', 'vi'],
  NZ: ['en', 'zh', 'hi', 'fr'],
};

const COUNTRY_LABEL_TO_CODE: Record<string, string> = {
  benin: 'BJ',
  bénin: 'BJ',
  senegal: 'SN',
  sénégal: 'SN',
  'cote d’ivoire': 'CI',
  "cote d'ivoire": 'CI',
  'côte d’ivoire': 'CI',
  togo: 'TG',
  'burkina faso': 'BF',
  mali: 'ML',
  niger: 'NE',
  cameroun: 'CM',
  gabon: 'GA',
  congo: 'CG',
  'rd congo': 'CD',
  nigeria: 'NG',
  ghana: 'GH',
  kenya: 'KE',
  tanzanie: 'TZ',
  maroc: 'MA',
  tunisie: 'TN',
  algérie: 'DZ',
  algerie: 'DZ',
  égypte: 'EG',
  egypte: 'EG',
  'afrique du sud': 'ZA',
  france: 'FR',
  belgique: 'BE',
  suisse: 'CH',
  'royaume-uni': 'GB',
  espagne: 'ES',
  portugal: 'PT',
  allemagne: 'DE',
  italie: 'IT',
  'états-unis': 'US',
  'etats-unis': 'US',
  canada: 'CA',
  'canada (québec)': 'CA',
  brésil: 'BR',
  bresil: 'BR',
  mexique: 'MX',
  colombie: 'CO',
  argentine: 'AR',
  'émirats arabes unis': 'AE',
  'arabie saoudite': 'SA',
  chine: 'CN',
  'hong kong': 'HK',
  japon: 'JP',
  inde: 'IN',
  indonésie: 'ID',
  indonesie: 'ID',
  australie: 'AU',
  'nouvelle-zélande': 'NZ',
};

export function getCountryLanguagePack(countryCodeOrLabel?: string | null): SupportedLanguage[] {
  const raw = (countryCodeOrLabel || '').trim();
  const upper = raw.toUpperCase();
  if (COUNTRY_LANGUAGE_PACKS[upper]) return COUNTRY_LANGUAGE_PACKS[upper];
  const byLabel = COUNTRY_LABEL_TO_CODE[raw.toLowerCase()];
  if (byLabel && COUNTRY_LANGUAGE_PACKS[byLabel]) return COUNTRY_LANGUAGE_PACKS[byLabel];
  return ['fr', 'en', 'es', 'ar'];
}

interface ZoneRule {
  countryCode: string;
  countryLabel: string;
  continent: string;
  language: SupportedLanguage;
  currency: SupportedCurrency;
}

const TIMEZONE_RULES: Record<string, ZoneRule> = {
  // Afrique
  'Africa/Cotonou': { countryCode: 'BJ', countryLabel: 'Bénin', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  'Africa/Porto-Novo': { countryCode: 'BJ', countryLabel: 'Bénin', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  'Africa/Dakar': { countryCode: 'SN', countryLabel: 'Sénégal', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  'Africa/Abidjan': { countryCode: 'CI', countryLabel: 'Côte d’Ivoire', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  'Africa/Lome': { countryCode: 'TG', countryLabel: 'Togo', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  'Africa/Ouagadougou': { countryCode: 'BF', countryLabel: 'Burkina Faso', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  'Africa/Bamako': { countryCode: 'ML', countryLabel: 'Mali', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  'Africa/Niamey': { countryCode: 'NE', countryLabel: 'Niger', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  'Africa/Bissau': { countryCode: 'GW', countryLabel: 'Guinée-Bissau', continent: 'Afrique', language: 'pt', currency: 'XOF' },
  'Africa/Douala': { countryCode: 'CM', countryLabel: 'Cameroun', continent: 'Afrique', language: 'fr', currency: 'XAF' },
  'Africa/Libreville': { countryCode: 'GA', countryLabel: 'Gabon', continent: 'Afrique', language: 'fr', currency: 'XAF' },
  'Africa/Brazzaville': { countryCode: 'CG', countryLabel: 'Congo', continent: 'Afrique', language: 'fr', currency: 'XAF' },
  'Africa/Kinshasa': { countryCode: 'CD', countryLabel: 'RD Congo', continent: 'Afrique', language: 'fr', currency: 'USD' },
  'Africa/Lagos': { countryCode: 'NG', countryLabel: 'Nigeria', continent: 'Afrique', language: 'yo', currency: 'NGN' },
  'Africa/Accra': { countryCode: 'GH', countryLabel: 'Ghana', continent: 'Afrique', language: 'en', currency: 'GHS' },
  'Africa/Nairobi': { countryCode: 'KE', countryLabel: 'Kenya', continent: 'Afrique', language: 'sw', currency: 'KES' },
  'Africa/Dar_es_Salaam': { countryCode: 'TZ', countryLabel: 'Tanzanie', continent: 'Afrique', language: 'sw', currency: 'USD' },
  'Africa/Casablanca': { countryCode: 'MA', countryLabel: 'Maroc', continent: 'Afrique', language: 'ar', currency: 'MAD' },
  'Africa/Tunis': { countryCode: 'TN', countryLabel: 'Tunisie', continent: 'Afrique', language: 'ar', currency: 'EUR' },
  'Africa/Algiers': { countryCode: 'DZ', countryLabel: 'Algérie', continent: 'Afrique', language: 'ar', currency: 'EUR' },
  'Africa/Cairo': { countryCode: 'EG', countryLabel: 'Égypte', continent: 'Afrique', language: 'ar', currency: 'USD' },
  'Africa/Johannesburg': { countryCode: 'ZA', countryLabel: 'Afrique du Sud', continent: 'Afrique', language: 'en', currency: 'ZAR' },

  // Europe & Afrique francophone (Bénin / France)
  'Europe/Paris': { countryCode: 'BJ', countryLabel: 'Bénin', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  'Europe/Brussels': { countryCode: 'BE', countryLabel: 'Belgique', continent: 'Europe', language: 'fr', currency: 'EUR' },
  'Europe/Zurich': { countryCode: 'CH', countryLabel: 'Suisse', continent: 'Europe', language: 'fr', currency: 'CHF' },
  'Europe/London': { countryCode: 'GB', countryLabel: 'Royaume-Uni', continent: 'Europe', language: 'en', currency: 'GBP' },
  'Europe/Madrid': { countryCode: 'ES', countryLabel: 'Espagne', continent: 'Europe', language: 'es', currency: 'EUR' },
  'Europe/Lisbon': { countryCode: 'PT', countryLabel: 'Portugal', continent: 'Europe', language: 'pt', currency: 'EUR' },
  'Europe/Berlin': { countryCode: 'DE', countryLabel: 'Allemagne', continent: 'Europe', language: 'de', currency: 'EUR' },
  'Europe/Rome': { countryCode: 'IT', countryLabel: 'Italie', continent: 'Europe', language: 'it', currency: 'EUR' },

  // Amériques
  'America/New_York': { countryCode: 'US', countryLabel: 'États-Unis', continent: 'Amériques', language: 'en', currency: 'USD' },
  'America/Chicago': { countryCode: 'US', countryLabel: 'États-Unis', continent: 'Amériques', language: 'en', currency: 'USD' },
  'America/Los_Angeles': { countryCode: 'US', countryLabel: 'États-Unis', continent: 'Amériques', language: 'en', currency: 'USD' },
  'America/Toronto': { countryCode: 'CA', countryLabel: 'Canada', continent: 'Amériques', language: 'en', currency: 'CAD' },
  'America/Montreal': { countryCode: 'CA', countryLabel: 'Canada (Québec)', continent: 'Amériques', language: 'fr', currency: 'CAD' },
  'America/Sao_Paulo': { countryCode: 'BR', countryLabel: 'Brésil', continent: 'Amériques', language: 'pt', currency: 'BRL' },
  'America/Mexico_City': { countryCode: 'MX', countryLabel: 'Mexique', continent: 'Amériques', language: 'es', currency: 'MXN' },
  'America/Bogota': { countryCode: 'CO', countryLabel: 'Colombie', continent: 'Amériques', language: 'es', currency: 'USD' },
  'America/Argentina/Buenos_Aires': { countryCode: 'AR', countryLabel: 'Argentine', continent: 'Amériques', language: 'es', currency: 'USD' },

  // Asie & Moyen-Orient
  'Asia/Dubai': { countryCode: 'AE', countryLabel: 'Émirats arabes unis', continent: 'Moyen-Orient', language: 'ar', currency: 'AED' },
  'Asia/Riyadh': { countryCode: 'SA', countryLabel: 'Arabie saoudite', continent: 'Moyen-Orient', language: 'ar', currency: 'AED' },
  'Asia/Shanghai': { countryCode: 'CN', countryLabel: 'Chine', continent: 'Asie', language: 'zh', currency: 'CNY' },
  'Asia/Hong_Kong': { countryCode: 'HK', countryLabel: 'Hong Kong', continent: 'Asie', language: 'zh', currency: 'USD' },
  'Asia/Tokyo': { countryCode: 'JP', countryLabel: 'Japon', continent: 'Asie', language: 'ja', currency: 'JPY' },
  'Asia/Kolkata': { countryCode: 'IN', countryLabel: 'Inde', continent: 'Asie', language: 'hi', currency: 'INR' },
  'Asia/Jakarta': { countryCode: 'ID', countryLabel: 'Indonésie', continent: 'Asie', language: 'id', currency: 'IDR' },

  // Océanie
  'Australia/Sydney': { countryCode: 'AU', countryLabel: 'Australie', continent: 'Océanie', language: 'en', currency: 'AUD' },
  'Australia/Melbourne': { countryCode: 'AU', countryLabel: 'Australie', continent: 'Océanie', language: 'en', currency: 'AUD' },
  'Pacific/Auckland': { countryCode: 'NZ', countryLabel: 'Nouvelle-Zélande', continent: 'Océanie', language: 'en', currency: 'AUD' },
};

const COUNTRY_FALLBACK_RULES: Record<string, ZoneRule> = {
  BJ: { countryCode: 'BJ', countryLabel: 'Bénin', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  SN: { countryCode: 'SN', countryLabel: 'Sénégal', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  CI: { countryCode: 'CI', countryLabel: 'Côte d’Ivoire', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  TG: { countryCode: 'TG', countryLabel: 'Togo', continent: 'Afrique', language: 'fr', currency: 'XOF' },
  CM: { countryCode: 'CM', countryLabel: 'Cameroun', continent: 'Afrique', language: 'fr', currency: 'XAF' },
  NG: { countryCode: 'NG', countryLabel: 'Nigeria', continent: 'Afrique', language: 'en', currency: 'NGN' },
  KE: { countryCode: 'KE', countryLabel: 'Kenya', continent: 'Afrique', language: 'sw', currency: 'KES' },
  MA: { countryCode: 'MA', countryLabel: 'Maroc', continent: 'Afrique', language: 'ar', currency: 'MAD' },
  ZA: { countryCode: 'ZA', countryLabel: 'Afrique du Sud', continent: 'Afrique', language: 'en', currency: 'ZAR' },
  US: { countryCode: 'US', countryLabel: 'États-Unis', continent: 'Amériques', language: 'en', currency: 'USD' },
  GB: { countryCode: 'GB', countryLabel: 'Royaume-Uni', continent: 'Europe', language: 'en', currency: 'GBP' },
  CA: { countryCode: 'CA', countryLabel: 'Canada', continent: 'Amériques', language: 'en', currency: 'CAD' },
  CH: { countryCode: 'CH', countryLabel: 'Suisse', continent: 'Europe', language: 'fr', currency: 'CHF' },
  FR: { countryCode: 'FR', countryLabel: 'France', continent: 'Europe', language: 'fr', currency: 'EUR' },
  ES: { countryCode: 'ES', countryLabel: 'Espagne', continent: 'Europe', language: 'es', currency: 'EUR' },
  MX: { countryCode: 'MX', countryLabel: 'Mexique', continent: 'Amériques', language: 'es', currency: 'MXN' },
  BR: { countryCode: 'BR', countryLabel: 'Brésil', continent: 'Amériques', language: 'pt', currency: 'BRL' },
  PT: { countryCode: 'PT', countryLabel: 'Portugal', continent: 'Europe', language: 'pt', currency: 'EUR' },
  DE: { countryCode: 'DE', countryLabel: 'Allemagne', continent: 'Europe', language: 'de', currency: 'EUR' },
  IT: { countryCode: 'IT', countryLabel: 'Italie', continent: 'Europe', language: 'it', currency: 'EUR' },
  SA: { countryCode: 'SA', countryLabel: 'Arabie saoudite', continent: 'Moyen-Orient', language: 'ar', currency: 'AED' },
  AE: { countryCode: 'AE', countryLabel: 'Émirats arabes unis', continent: 'Moyen-Orient', language: 'ar', currency: 'AED' },
  CN: { countryCode: 'CN', countryLabel: 'Chine', continent: 'Asie', language: 'zh', currency: 'CNY' },
  JP: { countryCode: 'JP', countryLabel: 'Japon', continent: 'Asie', language: 'ja', currency: 'JPY' },
  IN: { countryCode: 'IN', countryLabel: 'Inde', continent: 'Asie', language: 'hi', currency: 'INR' },
  ID: { countryCode: 'ID', countryLabel: 'Indonésie', continent: 'Asie', language: 'id', currency: 'IDR' },
  AU: { countryCode: 'AU', countryLabel: 'Australie', continent: 'Océanie', language: 'en', currency: 'AUD' },
};

const SUPPORTED_LANG_SET = new Set<SupportedLanguage>([
  'fr', 'en', 'es', 'pt', 'de', 'it', 'nl', 'ar', 'ber', 'he', 'fa', 'tr',
  'sw', 'yo', 'wo', 'fon', 'ee', 'ff', 'ha', 'ig', 'ln', 'rw', 'lg', 'mg',
  'am', 'om', 'so', 'ny', 'sn', 'zu', 'xh', 'af', 'ak', 'zh', 'ja', 'ko',
  'hi', 'bn', 'ta', 'te', 'ur', 'id', 'ms', 'vi', 'th', 'tl', 'ru', 'pl',
  'uk', 'ro', 'el',
]);

/**
 * 100% browser-native country, language & currency detection without any external API call.
 * Uses Intl.DateTimeFormat().resolvedOptions().timeZone and navigator.languages.
 */
export function detectLocalGeoContext(): DetectedGeoContext {
  let timezone = '';
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved) timezone = resolved.trim();
  } catch {
    // ignore
  }

  const navLangs: string[] = [];
  if (typeof navigator !== 'undefined') {
    if (Array.isArray(navigator.languages)) navLangs.push(...navigator.languages);
    if (navigator.language) navLangs.push(navigator.language);
  }

  const primaryLocale = navLangs[0] || 'fr';
  const [rawLang, rawRegion] = primaryLocale.split(/[-_]/);
  const langCandidate = (rawLang || 'fr').toLowerCase() as SupportedLanguage;
  const regionCandidate = (rawRegion || '').toUpperCase();

  // Test daylight saving: permanent UTC+1 with NO summer DST offset shift indicates West Africa Time (WAT: Bénin, etc.)
  let isPermanentUtcPlusOne = false;
  try {
    const janOffset = new Date(2026, 0, 1).getTimezoneOffset(); // in minutes
    const julOffset = new Date(2026, 6, 1).getTimezoneOffset();
    if (janOffset === -60 && julOffset === -60) {
      isPermanentUtcPlusOne = true;
    }
  } catch {
    // ignore
  }

  // A. Direct check for Benin signals in browser languages (e.g. fr-BJ)
  if (navLangs.some((l) => /[-_]BJ\b/i.test(l)) || regionCandidate === 'BJ') {
    return {
      countryCode: 'BJ',
      countryLabel: 'Bénin',
      continent: 'Afrique',
      language: 'fr',
      localLanguages: getCountryLanguagePack('BJ'),
      currency: 'XOF',
      timezone: timezone || 'Africa/Porto-Novo',
      detectionSource: 'timezone_and_browser',
    };
  }

  // B. Exact timezone check (including Africa/Cotonou, Africa/Porto-Novo)
  const tzLower = timezone.toLowerCase();
  if (tzLower.includes('cotonou') || tzLower.includes('porto-novo') || tzLower.includes('benin')) {
    return {
      countryCode: 'BJ',
      countryLabel: 'Bénin',
      continent: 'Afrique',
      language: 'fr',
      localLanguages: getCountryLanguagePack('BJ'),
      currency: 'XOF',
      timezone: timezone || 'Africa/Cotonou',
      detectionSource: 'timezone_and_browser',
    };
  }

  const tzRule = TIMEZONE_RULES[timezone];
  if (tzRule) {
    // If timezone is Lagos but the user speaks French, they are likely in neighboring Benin
    if (timezone === 'Africa/Lagos' && langCandidate === 'fr') {
      return {
        countryCode: 'BJ',
        countryLabel: 'Bénin',
        continent: 'Afrique',
        language: 'fr',
        localLanguages: getCountryLanguagePack('BJ'),
        currency: 'XOF',
        timezone,
        detectionSource: 'timezone_and_browser',
      };
    }
    const preferredLang = SUPPORTED_LANG_SET.has(langCandidate) ? langCandidate : tzRule.language;
    return {
      countryCode: tzRule.countryCode,
      countryLabel: tzRule.countryLabel,
      continent: tzRule.continent,
      language: preferredLang,
      localLanguages: getCountryLanguagePack(tzRule.countryCode),
      currency: tzRule.currency,
      timezone,
      detectionSource: 'timezone_and_browser',
    };
  }

  // C. If user is in an African timezone or has permanent UTC+1 (WAT) without European DST
  if (timezone.startsWith('Africa/') || isPermanentUtcPlusOne) {
    // If French speaker in Africa/WAT -> Franc CFA (XOF) with Benin as primary anchor
    if (langCandidate === 'fr') {
      return {
        countryCode: 'BJ',
        countryLabel: 'Bénin',
        continent: 'Afrique',
        language: 'fr',
        localLanguages: getCountryLanguagePack('BJ'),
        currency: 'XOF',
        timezone: timezone || 'Africa/Cotonou',
        detectionSource: 'timezone_and_browser',
      };
    }
    return {
      countryCode: 'BJ',
      countryLabel: 'Afrique',
      continent: 'Afrique',
      language: SUPPORTED_LANG_SET.has(langCandidate) ? langCandidate : 'fr',
      localLanguages: getCountryLanguagePack('BJ'),
      currency: 'XOF',
      timezone: timezone || 'Africa/Cotonou',
      detectionSource: 'timezone_and_browser',
    };
  }

  // D. Region code from browser locale (only if not conflicting with an African context)
  if (regionCandidate && COUNTRY_FALLBACK_RULES[regionCandidate]) {
    const rule = COUNTRY_FALLBACK_RULES[regionCandidate];
    return {
      ...rule,
      language: SUPPORTED_LANG_SET.has(langCandidate) ? langCandidate : rule.language,
      localLanguages: getCountryLanguagePack(rule.countryCode),
      timezone: timezone || 'Europe/Paris',
      detectionSource: 'timezone_and_browser',
    };
  }

  // E. Regional prefix fallback from timezone continent
  if (timezone.startsWith('America/')) {
    return {
      countryCode: 'US',
      countryLabel: 'Amériques',
      continent: 'Amériques',
      language: SUPPORTED_LANG_SET.has(langCandidate) ? langCandidate : 'en',
      localLanguages: getCountryLanguagePack('US'),
      currency: 'USD',
      timezone,
      detectionSource: 'timezone_and_browser',
    };
  }
  if (timezone.startsWith('Asia/')) {
    return {
      countryCode: 'IN',
      countryLabel: 'Asie',
      continent: 'Asie',
      language: SUPPORTED_LANG_SET.has(langCandidate) ? langCandidate : 'en',
      localLanguages: getCountryLanguagePack('IN'),
      currency: 'USD',
      timezone,
      detectionSource: 'timezone_and_browser',
    };
  }
  if (timezone.startsWith('Australia/') || timezone.startsWith('Pacific/')) {
    return {
      countryCode: 'AU',
      countryLabel: 'Océanie',
      continent: 'Océanie',
      language: SUPPORTED_LANG_SET.has(langCandidate) ? langCandidate : 'en',
      localLanguages: getCountryLanguagePack('AU'),
      currency: 'AUD',
      timezone,
      detectionSource: 'timezone_and_browser',
    };
  }

  return {
    countryCode: 'BJ',
    countryLabel: 'Bénin',
    continent: 'Afrique',
    language: 'fr',
    localLanguages: getCountryLanguagePack('BJ'),
    currency: 'XOF',
    timezone: timezone || 'Africa/Cotonou',
    detectionSource: 'timezone_and_browser',
  };
}

export function convertEurToCurrency(
  amountEur: number,
  currency: SupportedCurrency,
  exactXof?: number,
): number {
  if (amountEur === 0) return 0;
  if (currency === 'EUR') return amountEur;
  if ((currency === 'XOF' || currency === 'XAF') && typeof exactXof === 'number') {
    return exactXof;
  }
  const spec = CURRENCY_CATALOG[currency] || CURRENCY_CATALOG.EUR;
  const raw = amountEur * spec.rateFromEur;
  if (raw >= 1000) return Math.round(raw / 100) * 100;
  if (raw >= 100) return Math.round(raw / 5) * 5;
  return Math.round(raw);
}

export function formatCurrencyAmount(
  amountEur: number,
  currency: SupportedCurrency,
  language: SupportedLanguage,
  exactXof?: number,
): string {
  const converted = convertEurToCurrency(amountEur, currency, exactXof);
  const spec = CURRENCY_CATALOG[currency] || CURRENCY_CATALOG.EUR;

  const formattedNum = converted.toLocaleString(LOCALE_MAP[language] || 'fr-FR');
  if (currency === 'XOF' || currency === 'XAF') {
    return `${formattedNum} FCFA`;
  }
  if (currency === 'EUR' || currency === 'CHF' || currency === 'MAD' || currency === 'AED') {
    return `${formattedNum} ${spec.symbol}`;
  }
  return `${spec.symbol}${formattedNum}`;
}

const LOCALE_MAP: Partial<Record<SupportedLanguage, string>> = {
  fr: 'fr-FR',
  en: 'en-US',
  es: 'es-ES',
  pt: 'pt-PT',
  de: 'de-DE',
  it: 'it-IT',
  nl: 'nl-NL',
  ar: 'ar-EG',
  ber: 'fr-MA',
  he: 'he-IL',
  fa: 'fa-IR',
  tr: 'tr-TR',
  sw: 'sw-KE',
  yo: 'yo-NG',
  wo: 'fr-SN',
  fon: 'fr-BJ',
  ee: 'fr-TG',
  ff: 'fr-SN',
  ha: 'ha-NG',
  ig: 'ig-NG',
  ln: 'fr-CD',
  rw: 'rw-RW',
  lg: 'en-UG',
  mg: 'mg-MG',
  am: 'am-ET',
  om: 'om-ET',
  so: 'so-SO',
  ny: 'ny-MW',
  sn: 'sn-ZW',
  zu: 'zu-ZA',
  xh: 'xh-ZA',
  af: 'af-ZA',
  ak: 'ak-GH',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  hi: 'hi-IN',
  bn: 'bn-BD',
  ta: 'ta-IN',
  te: 'te-IN',
  ur: 'ur-PK',
  id: 'id-ID',
  ms: 'ms-MY',
  vi: 'vi-VN',
  th: 'th-TH',
  tl: 'fil-PH',
  ru: 'ru-RU',
  pl: 'pl-PL',
  uk: 'uk-UA',
  ro: 'ro-RO',
  el: 'el-GR',
};

export function formatMicroCurrencyAmount(
  amountEur: number,
  currency: SupportedCurrency,
  language: SupportedLanguage = 'fr',
): string {
  if (!Number.isFinite(amountEur) || amountEur <= 0) {
    return formatCurrencyAmount(0, currency, language);
  }
  const spec = CURRENCY_CATALOG[currency] || CURRENCY_CATALOG.EUR;
  const raw = amountEur * spec.rateFromEur;
  const locale = LOCALE_MAP[language] || 'fr-FR';

  let formattedNum: string;
  if (currency === 'XOF' || currency === 'XAF' || currency === 'JPY' || currency === 'IDR') {
    const rounded = raw < 1 ? Math.max(1, Math.round(raw)) : Math.round(raw);
    formattedNum = rounded.toLocaleString(locale);
  } else if (raw < 0.01) {
    formattedNum = raw.toLocaleString(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  } else if (raw < 1) {
    formattedNum = raw.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  } else if (raw < 20) {
    formattedNum = raw.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  } else {
    formattedNum = Math.round(raw).toLocaleString(locale);
  }

  if (currency === 'XOF' || currency === 'XAF') {
    return `${formattedNum} FCFA`;
  }
  if (currency === 'EUR' || currency === 'CHF' || currency === 'MAD' || currency === 'AED') {
    return `${formattedNum} ${spec.symbol}`;
  }
  return `${spec.symbol}${formattedNum}`;
}

export function formatCreditsCount(credits: number, language: SupportedLanguage = 'fr'): string {
  const locale = LOCALE_MAP[language] || 'fr-FR';
  const clean = credits < 0.1 ? Number(credits.toFixed(3)) : Number(credits.toFixed(2));
  return `${clean.toLocaleString(locale)} cr.`;
}

export function formatDualCreditsAndCurrency(
  credits: number,
  amountEur: number,
  currency: SupportedCurrency,
  language: SupportedLanguage = 'fr',
): string {
  return `${formatCreditsCount(credits, language)} (≈ ${formatMicroCurrencyAmount(amountEur, currency, language)})`;
}

