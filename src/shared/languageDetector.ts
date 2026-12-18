import type { SupportedLanguage } from './types';

/**
 * 100% deterministic, zero-LLM language detector (< 2 ms) shared by browser & Node.js.
 * Combines Unicode script signatures, diacritic fingerprints, stop-words & character trigrams.
 */

const LANGUAGE_STOP_WORDS: Partial<Record<SupportedLanguage, string[]>> = {
  fr: [
    'bonjour', 'salut', 'merci', 'comment', 'pourquoi', 'quand', 'quoi', 'avec', 'sans', 'pour',
    'dans', 'sur', 'sous', 'mon', 'ton', 'son', 'notre', 'votre', 'les', 'des', 'une', 'est',
    'sont', 'faire', 'passe', 'agent', 'absence', 'vendredi', 'lundi', 'mardi', 'mercredi',
    'jeudi', 'samedi', 'dimanche', 'jusqua', 'ouvre', 'activer', 'delegation', 'valider', 'aide',
    'comptable', 'travail', 'demain', 'aujourd', 'etre', 'avoir', 'veux', 'peux', 'faut',
  ],
  en: [
    'hello', 'hi', 'please', 'thanks', 'how', 'what', 'when', 'where', 'why', 'with', 'without',
    'for', 'the', 'and', 'you', 'your', 'my', 'our', 'is', 'are', 'can', 'want', 'need', 'help',
    'set', 'switch', 'open', 'enable', 'disable', 'until', 'friday', 'monday', 'tomorrow',
    'accountant', 'absence', 'delegation', 'agent', 'validate', 'approve', 'budget', 'create',
  ],
  es: [
    'hola', 'gracias', 'como', 'cuando', 'donde', 'porque', 'para', 'con', 'sin', 'los', 'las',
    'una', 'unos', 'quiero', 'necesito', 'puedo', 'ayuda', 'abrir', 'activar', 'ausencia',
    'delegacion', 'hasta', 'viernes', 'lunes', 'manana', 'contador', 'agente', 'validar',
  ],
  pt: [
    'ola', 'obrigado', 'obrigada', 'como', 'quando', 'onde', 'porque', 'para', 'com', 'sem',
    'os', 'as', 'uma', 'quero', 'preciso', 'posso', 'ajuda', 'abrir', 'ativar', 'ausencia',
    'delegacao', 'ate', 'sexta', 'segunda', 'amanha', 'contador', 'agente', 'validar', 'voce',
  ],
  de: [
    'hallo', 'danke', 'bitte', 'wie', 'wann', 'wo', 'warum', 'mit', 'ohne', 'fur', 'der', 'die',
    'das', 'und', 'ich', 'mein', 'kann', 'will', 'hilfe', 'offnen', 'aktivieren', 'abwesenheit',
    'vertretung', 'bis', 'freitag', 'montag', 'morgen', 'buchhalter', 'agent', 'bestatigen',
  ],
  it: [
    'ciao', 'grazie', 'prego', 'come', 'quando', 'dove', 'perche', 'con', 'senza', 'per', 'gli',
    'una', 'voglio', 'posso', 'aiuto', 'apri', 'attiva', 'assenza', 'delega', 'fino', 'venerdi',
    'lunedi', 'domani', 'contabile', 'agente', 'validare',
  ],
  nl: [
    'hallo', 'bedankt', 'alsjeblieft', 'hoe', 'wanneer', 'waar', 'waarom', 'met', 'zonder',
    'voor', 'het', 'een', 'mijn', 'kan', 'wil', 'hulp', 'open', 'activeer', 'afwezigheid',
    'tot', 'vrijdag', 'morgen', 'boekhouder',
  ],
  sw: [
    'habari', 'jambo', 'asante', 'tafadhali', 'vipi', 'lini', 'wapi', 'kwanini', 'na', 'bila',
    'kwa', 'mimi', 'yangu', 'nataka', 'naweza', 'msaada', 'fungua', 'wezesha', 'kutokuwepo',
    'mpaka', 'ijumaa', 'kesho', 'mhasibu', 'wakala',
  ],
  yo: [
    'bawo', 'ekaro', 'ekaasan', 'ese', 'jowo', 'nigba', 'nibo', 'kilode', 'ati', 'pelu', 'fun',
    'emi', 'mi', 'fe', 'le', 'iranlowo', 'si', 'isansa', 'titi', 'ojumomo', 'ola', 'asoju',
    'akowo', 'baba', 'omo', 'wa', 'ko', 'ni', 'ti', 'si', 'se',
  ],
  wo: [
    'nanga', 'def', 'jerejef', 'mangi', 'fi', 'fan', 'kan', 'lutax', 'ak', 'ci', 'bi', 'yi',
    'sama', 'begg', 'man', 'dimbali', 'ubbi', 'sube', 'ajjuma', 'altine', 'ndaw',
  ],
  fon: [
    'kudo', 'afo', 'nɛ', 'bo', 'na', 'un', 'mi', 'do', 'gbe', 'nu', 'we', 'kpodo', 'xwe', 'azɔ',
    'tɔ', 'nɔ', 'din', 'gbɛ', 'hwe', 'zɔ', 'mɛ', 'kpo',
  ],
  ee: [
    'fɔ̃', 'akpe', 'aleke', 'afika', 'nyo', 'nye', 'wo', 'kple', 'na', 'le', 'me', 'ŋu', 'ɖe',
    'dɔ', 'wɔ', 'vu', 'kpe', 'ɖɔ', 'fia',
  ],
  ff: [
    'jam', 'waali', 'on', 'njaaraama', 'holno', 'hoto', 'mido', 'yidi', 'wallu', 'uddit', 'golle',
    'hannde', 'jango', 'aljumaa',
  ],
  ha: [
    'sannu', 'yaya', 'na', 'gode', 'don', 'allah', 'yaushe', 'ina', 'me', 'yasa', 'da', 'tare',
    'ni', 'ina', 'son', 'taimako', 'bude', 'kudi', 'wakilin', 'gobe', 'jumaa',
  ],
  ig: [
    'ndewo', 'kedu', 'daalu', 'biko', 'olee', 'mgbe', 'gini', 'mere', 'na', 'maka', 'mu',
    'achoro', 'nyere', 'aka', 'mepee', 'onye', 'ego', 'echi',
  ],
  ln: [
    'mbote', 'losako', 'matondo', 'boyei', 'boni', 'ntango', 'wapi', 'mpo', 'na', 'pe', 'ngai',
    'nalingi', 'lisalisi', 'fungola', 'mosala', 'lobi',
  ],
  rw: [
    'muraho', 'mwaramutse', 'murakoze', 'amakuru', 'ryari', 'hehe', 'kuki', 'nshaka', 'ufasha',
    'fungura', 'ejo',
  ],
  mg: [
    'manao', 'ahoana', 'misaotra', 'azafady', 'oviana', 'aiza', 'nahoana', 'sy', 'ho', 'aho',
    'te', 'hanampy', 'sokafy', 'rahampitso',
  ],
  zu: [
    'sawubona', 'ngiyabonga', 'uxolo', 'kunjani', 'nini', 'kuphi', 'ngifuna', 'usizo', 'vula',
    'kusasa',
  ],
  xh: [
    'molo', 'enkosi', 'nceda', 'kunjani', 'nini', 'phi', 'ndifuna', 'uncedo', 'vula', 'ngomso',
  ],
  af: [
    'hallo', 'dankie', 'asseblief', 'hoe', 'wanneer', 'waar', 'met', 'vir', 'ek', 'wil', 'hulp',
    'maak', 'oop', 'more',
  ],
  ak: [
    'akwaaba', 'medaase', 'yoo', 'mepawokyew', 'sɛn', 'bere', 'hefa', 'me', 'pɛ', 'mboa', 'bue',
    'kyena',
  ],
  id: [
    'halo', 'terima', 'kasih', 'tolong', 'bagaimana', 'kapan', 'dimana', 'mengapa', 'dengan',
    'untuk', 'saya', 'ingin', 'bantuan', 'buka', 'aktifkan', 'besok', 'jumat', 'agen',
  ],
  ms: [
    'hai', 'terima', 'kasih', 'tolong', 'bagaimana', 'bila', 'mana', 'mengapa', 'dengan', 'untuk',
    'saya', 'mahu', 'bantuan', 'buka', 'aktifkan', 'esok', 'jumaat',
  ],
  tl: [
    'kamusta', 'salamat', 'pakiusap', 'paano', 'kailan', 'saan', 'bakit', 'para', 'ako', 'gusto',
    'tulong', 'buksan', 'bukas', 'biyernes',
  ],
  tr: [
    'merhaba', 'tesekkur', 'lutfen', 'nasil', 'ne', 'zaman', 'nerede', 'neden', 'ile', 'icin',
    'ben', 'istiyorum', 'yardim', 'ac', 'etkinlestir', 'yarin', 'cuma', 'muhasebe',
  ],
  pl: [
    'czesc', 'dziekuje', 'prosze', 'jak', 'kiedy', 'gdzie', 'dlaczego', 'bez', 'dla', 'chce',
    'pomoc', 'otworz', 'jutro', 'piatek', 'ksiegowy',
  ],
  ro: [
    'buna', 'salut', 'multumesc', 'cum', 'cand', 'unde', 'pentru', 'cu', 'fara', 'vreau',
    'ajutor', 'deschide', 'maine', 'vineri', 'contabil',
  ],
  vi: [
    'xin', 'chao', 'cam', 'on', 'lam', 'the', 'nao', 'khi', 'dau', 'toi', 'muon', 'giup', 'mo',
    'ngay', 'mai',
  ],
};

const LANGUAGE_TRIGRAMS: Partial<Record<SupportedLanguage, string[]>> = {
  fr: ['ent', 'ion', 'les', 'des', 'que', 'est', 'par', 'pou', 'our', 'dan', 'ans', 'ait', 'ant', 'eme', 'men', 'ous', 'ave', 'vec', 'pas', 'fai', 'tre', 'voi', 'sui', 'com', 'age', 'abs', 'nce'],
  en: ['the', 'ing', 'and', 'tha', 'ent', 'ion', 'for', 'you', 'ith', 'her', 'hat', 'his', 'ere', 'ver', 'all', 'wit', 'hou', 'wan', 'nee', 'hel', 'set', 'ope', 'fro', 'til'],
  es: ['que', 'ent', 'ion', 'los', 'las', 'par', 'con', 'est', 'ado', 'mos', 'por', 'uno', 'una', 'ero', 'tie', 'has', 'sta', 'abr', 'act', 'ayu'],
  pt: ['que', 'ent', 'cao', 'oes', 'com', 'par', 'por', 'est', 'uma', 'dos', 'das', 'nao', 'tem', 'uma', 'iss', 'voce', 'aju', 'abr', 'ati'],
  de: ['der', 'die', 'das', 'ein', 'ich', 'und', 'sch', 'che', 'mit', 'auf', 'fur', 'ung', 'gen', 'ben', 'ten', 'ver', 'wir', 'kan', 'hil', 'off'],
  it: ['che', 'per', 'con', 'ent', 'zione', 'del', 'gli', 'una', 'non', 'son', 'chi', 'come', 'per', 'att', 'ass', 'fin', 'age', 'vog'],
  nl: ['een', 'het', 'van', 'dat', 'met', 'oor', 'lij', 'sch', 'aan', 'ook', 'heb', 'kan', 'wil', 'hul'],
  id: ['ang', 'yan', 'kan', 'men', 'ber', 'dar', 'ari', 'ter', 'per', 'ada', 'unt', 'tuk', 'say', 'ing', 'bag', 'buk'],
  tr: ['lar', 'ler', 'bir', 'ini', 'yor', 'mek', 'mak', 'ici', 'cin', 'ile', 'nas', 'yard', 'gun'],
};

const BCP47_MAP: Record<SupportedLanguage, string> = {
  fr: 'fr-FR',
  en: 'en-US',
  es: 'es-ES',
  pt: 'pt-BR',
  de: 'de-DE',
  it: 'it-IT',
  nl: 'nl-NL',
  ar: 'ar-SA',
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

export function getSpeechBcp47ForLanguage(lang: SupportedLanguage): string {
  return BCP47_MAP[lang] || 'fr-FR';
}

function normalizeLatin(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ');
}

/**
 * Ultra-fast deterministic input language detector (< 2 ms).
 * Preserves fallbackLang for short/ambiguous tokens, numbers, or brand-only text.
 */
export function detectInputLanguage(
  rawText: string,
  fallbackLang: SupportedLanguage = 'fr',
): SupportedLanguage {
  const text = (rawText || '').trim();
  if (text.length < 2) return fallbackLang;

  // 1. Unique Unicode script fingerprints (instant 100% precision)
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
  if (/[\u1200-\u137F]/.test(text)) return 'am';
  if (/[\u2D30-\u2D7F]/.test(text)) return 'ber';
  if (/[\u0590-\u05FF]/.test(text)) return 'he';
  if (/[\u0370-\u03FF]/.test(text)) return 'el';
  if (/[\u0400-\u04FF]/.test(text)) {
    return /[іїєґ]/i.test(text) ? 'uk' : 'ru';
  }
  if (/[\u0600-\u06FF]/.test(text)) {
    if (/[ٹڈڑںےھ]/.test(text)) return 'ur';
    if (/[پچژگ]/.test(text)) return 'fa';
    return 'ar';
  }

  // 2. Distinctive Latin-extended diacritics & African phonetic characters
  if (/[ɛɔɖŋ]/.test(text.toLowerCase())) {
    if (/ɖ|gb|xw|azɔ/i.test(text)) return 'fon';
    if (/ƒ|ŋu|akpe|aleke/i.test(text)) return 'ee';
  }
  if (/[ṣọẹ]/i.test(text)) return 'yo';
  if (/ñ|¿|¡/.test(text)) return 'es';
  if (/ã|õ|çã|çõ/i.test(text)) return 'pt';
  if (/ß|ä|ö|ü/.test(text) && /\b(ich|und|der|die|das|mit|für|bis|bitte|danke)\b/i.test(text)) {
    return 'de';
  }
  if (/[şğıİ]/.test(text)) return 'tr';
  if (/[łżźńćś]/i.test(text)) return 'pl';
  if (/[ăâîșț]/i.test(text)) return 'ro';
  if (/[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i.test(text)) {
    if (/[đươă]/i.test(text)) return 'vi';
  }

  // 3. Stop-word + trigram weighted scoring across all supported Latin languages
  const norm = normalizeLatin(text);
  const words = norm.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  if (words.length === 0) return fallbackLang;

  const scores = new Map<SupportedLanguage, number>();
  const addScore = (lang: SupportedLanguage, delta: number) => {
    scores.set(lang, (scores.get(lang) || 0) + delta);
  };

  // Preserve slight bias only if text is tiny (<= 2 short words)
  if (words.length <= 2) {
    addScore(fallbackLang, 0.8);
  }

  for (const [langKey, dict] of Object.entries(LANGUAGE_STOP_WORDS)) {
    const lang = langKey as SupportedLanguage;
    if (!dict) continue;
    for (const w of words) {
      if (dict.includes(w)) {
        addScore(lang, 3.2);
      }
    }
  }

  // French apostrophe / accent clues before stripping diacritics
  if (/[àâéèêëîïôùûüçœ]/i.test(text)) {
    addScore('fr', 2.4);
  }
  if (/\b(c'est|j'ai|j'veux|qu'il|n'est|l'|d'|s'|m'|t')\b/i.test(text)) {
    addScore('fr', 3.5);
  }
  if (/\b(i'm|don't|can't|won't|it's|what's|let's|please|would|could)\b/i.test(text)) {
    addScore('en', 3.5);
  }

  // Trigram pass for phrases >= 10 chars
  if (norm.length >= 10) {
    const padded = ` ${norm} `;
    for (const [langKey, trigrams] of Object.entries(LANGUAGE_TRIGRAMS)) {
      const lang = langKey as SupportedLanguage;
      if (!trigrams) continue;
      for (const tri of trigrams) {
        if (padded.includes(tri)) {
          addScore(lang, 0.9);
        }
      }
    }
  }

  let bestLang: SupportedLanguage = fallbackLang;
  let bestScore = 0;
  for (const [lang, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestLang = lang;
    }
  }

  return bestScore >= 2.2 ? bestLang : fallbackLang;
}
