import fs from 'node:fs/promises';
import https from 'node:https';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../src/shared/types.ts';
import { readAdminProviderSecret } from './adminAiCatalogStore.ts';
import { callFreePoolWithAutoFailover } from './freeAiPoolStore.ts';

const CACHE_FILE = path.resolve(process.cwd(), 'server/.data/ui_i18n_cache.json');

const LANGUAGE_FULL_NAMES: Record<SupportedLanguage, string> = {
  fr: 'French (Français)',
  en: 'English',
  es: 'Spanish (Español)',
  pt: 'Portuguese (Português)',
  de: 'German (Deutsch)',
  it: 'Italian (Italiano)',
  nl: 'Dutch (Nederlands)',
  ar: 'Arabic (العربية)',
  ber: 'Tamazight / Amazigh',
  he: 'Hebrew (עברית)',
  fa: 'Persian (فارسی)',
  tr: 'Turkish (Türkçe)',
  sw: 'Swahili (Kiswahili)',
  yo: 'Yoruba (Yorùbá)',
  wo: 'Wolof',
  fon: 'Fon (Fɔngbè)',
  ee: 'Ewe (Eʋegbe)',
  ff: 'Fulfulde / Pulaar',
  ha: 'Hausa',
  ig: 'Igbo',
  ln: 'Lingala',
  rw: 'Kinyarwanda',
  lg: 'Luganda',
  mg: 'Malagasy',
  am: 'Amharic (አማርኛ)',
  om: 'Oromo (Afaan Oromoo)',
  so: 'Somali (Soomaali)',
  ny: 'Chichewa',
  sn: 'Shona (chiShona)',
  zu: 'Zulu (isiZulu)',
  xh: 'Xhosa (isiXhosa)',
  af: 'Afrikaans',
  ak: 'Akan / Twi',
  zh: 'Simplified Chinese (中文)',
  ja: 'Japanese (日本語)',
  ko: 'Korean (한국어)',
  hi: 'Hindi (हिन्दी)',
  bn: 'Bengali (বাংলা)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
  ur: 'Urdu (اردو)',
  id: 'Indonesian (Bahasa Indonesia)',
  ms: 'Malay (Bahasa Melayu)',
  vi: 'Vietnamese (Tiếng Việt)',
  th: 'Thai (ไทย)',
  tl: 'Filipino / Tagalog',
  ru: 'Russian (Русский)',
  pl: 'Polish (Polski)',
  uk: 'Ukrainian (Українська)',
  ro: 'Romanian (Română)',
  el: 'Greek (Ελληνικά)',
};

const GTX_LANG_MAP: Partial<Record<SupportedLanguage, string>> = {
  fr: 'fr',
  en: 'en',
  es: 'es',
  pt: 'pt',
  de: 'de',
  it: 'it',
  nl: 'nl',
  ar: 'ar',
  ber: 'ber',
  he: 'he',
  fa: 'fa',
  tr: 'tr',
  sw: 'sw',
  yo: 'yo',
  wo: 'wo',
  fon: 'fon',
  ee: 'ee',
  ff: 'ff',
  ha: 'ha',
  ig: 'ig',
  ln: 'ln',
  rw: 'rw',
  lg: 'lg',
  mg: 'mg',
  am: 'am',
  om: 'om',
  so: 'so',
  ny: 'ny',
  sn: 'sn',
  zu: 'zu',
  xh: 'xh',
  af: 'af',
  ak: 'ak',
  zh: 'zh-CN',
  ja: 'ja',
  ko: 'ko',
  hi: 'hi',
  bn: 'bn',
  ta: 'ta',
  te: 'te',
  ur: 'ur',
  id: 'id',
  ms: 'ms',
  vi: 'vi',
  th: 'th',
  tl: 'tl',
  ru: 'ru',
  pl: 'pl',
  uk: 'uk',
  ro: 'ro',
  el: 'el',
};

const memCache = new Map<string, Map<string, string>>();
let diskLoaded = false;
let flushTimer: NodeJS.Timeout | null = null;

async function ensureDiskLoaded(): Promise<void> {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    const raw = await fs.readFile(CACHE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, Record<string, string>>;
    if (parsed && typeof parsed === 'object') {
      for (const [lang, entries] of Object.entries(parsed)) {
        if (!entries || typeof entries !== 'object') continue;
        const map = new Map<string, string>();
        for (const [k, v] of Object.entries(entries)) {
          if (typeof v === 'string' && v.trim()) map.set(k, v);
        }
        memCache.set(lang, map);
      }
    }
  } catch {
    // fresh cache
  }
}

function scheduleDiskFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(async () => {
    flushTimer = null;
    try {
      await fs.mkdir(path.dirname(CACHE_FILE), { recursive: true });
      const serializable: Record<string, Record<string, string>> = {};
      for (const [lang, map] of memCache.entries()) {
        // Cap per-language cache size on disk cleanly
        const entries = Array.from(map.entries()).slice(-4000);
        serializable[lang] = Object.fromEntries(entries);
      }
      await fs.writeFile(CACHE_FILE, JSON.stringify(serializable), 'utf-8');
    } catch {
      // non-blocking
    }
  }, 1500);
}

function getLangMap(lang: SupportedLanguage): Map<string, string> {
  let map = memCache.get(lang);
  if (!map) {
    map = new Map<string, string>();
    memCache.set(lang, map);
  }
  return map;
}

async function translateBatchWithGemini(
  targetLang: SupportedLanguage,
  items: string[],
): Promise<string[] | null> {
  const secret = await readAdminProviderSecret('google').catch(() => ({ apiKey: '' }));
  const apiKey = (secret?.apiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const langLabel = LANGUAGE_FULL_NAMES[targetLang] || targetLang;
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const systemInstruction = [
    `You are a native UI localization expert for the Geniis AI enterprise SaaS platform.`,
    `Translate EVERY string in the input array from its source language (usually French or English) into natural, crisp, idiomatic ${langLabel}.`,
    `STRICT RULES:`,
    `1. Return an array "translations" of the EXACT SAME LENGTH (${items.length}) in the exact same order.`,
    `2. Preserve brand names untouched: "Geniis", "Genuis Box", "WhatsAds", "BYOM", "Grand RAG", "UAIE", "API", "SEO", "CMS", "CRM", "PDF", "Word", "Excel", "PowerPoint", "SVG", "WhatsApp", "Shopify", "WooCommerce", "WordPress".`,
    `3. Preserve leading/trailing whitespace, punctuation, emojis, numbers, currency codes (FCFA, XOF, EUR, USD), and placeholders like {0} or :.`,
    `4. Keep UI button labels concise and natural for buttons/menus.`,
  ].join('\n');

  const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
  for (const model of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: JSON.stringify({ targetLanguage: langLabel, texts: items }),
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['translations'],
          },
        },
      });
      const parsed = JSON.parse((response.text || '{}').trim()) as { translations?: unknown };
      if (Array.isArray(parsed.translations) && parsed.translations.length === items.length) {
        return parsed.translations.map((t, idx) => (typeof t === 'string' && t.trim() ? t : items[idx]));
      }
    } catch {
      // try next model
    }
  }
  return null;
}

async function translateBatchWithFreePool(
  targetLang: SupportedLanguage,
  items: string[],
): Promise<string[] | null> {
  try {
    const langLabel = LANGUAGE_FULL_NAMES[targetLang] || targetLang;
    const out = await callFreePoolWithAutoFailover({
      prompt: `Translate this JSON array into ${langLabel}. Keep brand names (Geniis, Genuis Box, WhatsAds), emojis, numbers, and array length (${items.length}) identical. Return ONLY valid JSON: {"translations":[...]}.\nInput: ${JSON.stringify(items)}`,
      systemInstruction: 'Return strictly valid JSON {"translations":[...]} with the exact same item count.',
      jsonMode: true,
      maxTokens: 2400,
    });
    const cleaned = out.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as { translations?: unknown };
    if (Array.isArray(parsed.translations) && parsed.translations.length === items.length) {
      return parsed.translations.map((t, idx) => (typeof t === 'string' && t.trim() ? t : items[idx]));
    }
  } catch {
    // ignore
  }
  return null;
}

function httpsGetIpv4(url: string, timeoutMs = 6000): Promise<{ status: number; body: string }> {
  return new Promise((resolve) => {
    const req = https.get(
      url,
      {
        family: 4,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          resolve({ status: res.statusCode || 0, body });
        });
      },
    );
    req.on('error', () => resolve({ status: 0, body: '' }));
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve({ status: 0, body: '' });
    });
  });
}

function protectBrands(text: string): { masked: string; restore: (translated: string) => string } {
  const tokens: Array<{ token: string; brand: string }> = [
    { token: 'GENIIS_001', brand: 'Genuis Box' },
    { token: 'GENIIS_002', brand: 'WhatsAds' },
    { token: 'GENIIS_003', brand: 'Geniis' },
    { token: 'GENIIS_004', brand: 'Grand RAG' },
  ];
  let masked = text;
  for (const t of tokens) {
    masked = masked.replace(new RegExp(t.brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), t.token);
  }
  return {
    masked,
    restore: (translated: string) => {
      let out = translated;
      for (const t of tokens) {
        out = out.replace(new RegExp(t.token, 'gi'), t.brand);
      }
      return out;
    },
  };
}

async function translateBatchWithGtxFallback(
  targetLang: SupportedLanguage,
  items: string[],
): Promise<string[] | null> {
  const tl = GTX_LANG_MAP[targetLang];
  if (!tl || items.length === 0) return null;

  const chunks: string[][] = [];
  let currentChunk: string[] = [];
  let currentUrlLen = 0;

  for (const item of items) {
    const encodedLen = encodeURIComponent(item).length + 4;
    if (currentChunk.length >= 12 || (currentChunk.length > 0 && currentUrlLen + encodedLen > 1400)) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentUrlLen = 0;
    }
    currentChunk.push(item);
    currentUrlLen += encodedLen;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);

  const results: string[] = [];
  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    const chunk = chunks[cIdx];
    if (cIdx > 0) {
      await new Promise((r) => setTimeout(r, 45));
    }
    const protectedItems = chunk.map((item) => protectBrands(item));
    const params = new URLSearchParams({
      client: 'dict-chrome-ex',
      sl: 'auto',
      tl,
    });
    for (const p of protectedItems) {
      params.append('q', p.masked);
    }

    const res = await httpsGetIpv4(`https://clients5.google.com/translate_a/t?${params.toString()}`);
    if (res.status !== 200 || !res.body) {
      return null;
    }
    try {
      const parsed = JSON.parse(res.body) as unknown;
      if (!Array.isArray(parsed) || parsed.length !== chunk.length) {
        return null;
      }
      for (let i = 0; i < parsed.length; i++) {
        const entry = parsed[i];
        let rawTranslated = '';
        if (Array.isArray(entry) && typeof entry[0] === 'string') {
          rawTranslated = entry[0];
        } else if (typeof entry === 'string') {
          rawTranslated = entry;
        }
        const restored = protectedItems[i].restore(rawTranslated).trim();
        results.push(restored || chunk[i]);
      }
    } catch {
      return null;
    }
  }

  return results.length === items.length ? results : null;
}

void ensureDiskLoaded();

const UNCACHED_LLM_BUDGET_PER_MIN = 240;
let uncachedBudgetWindowStart = 0;
let uncachedBudgetUsed = 0;

function consumeTranslationBudget(count: number): boolean {
  const now = Date.now();
  if (now - uncachedBudgetWindowStart >= 60_000) {
    uncachedBudgetWindowStart = now;
    uncachedBudgetUsed = 0;
  }
  if (uncachedBudgetUsed + count > UNCACHED_LLM_BUDGET_PER_MIN) {
    return false;
  }
  uncachedBudgetUsed += count;
  return true;
}

export async function translateUiBatch(
  rawLang: string,
  rawTexts: unknown[],
): Promise<{
  language: SupportedLanguage;
  translations: Record<string, string>;
  engine: 'cache' | 'gemini' | 'free_pool' | 'gtx' | 'passthrough';
}> {
  const targetLang: SupportedLanguage = SUPPORTED_LANGUAGES.includes(rawLang as SupportedLanguage)
    ? (rawLang as SupportedLanguage)
    : 'fr';

  await ensureDiskLoaded();

  const cleanList: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawTexts) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 450) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      cleanList.push(trimmed);
      if (cleanList.length >= 60) break;
    }
  }

  const translations: Record<string, string> = {};
  if (cleanList.length === 0 || targetLang === 'fr') {
    for (const item of cleanList) translations[item] = item;
    return { language: targetLang, translations, engine: 'passthrough' };
  }

  const cache = getLangMap(targetLang);
  const uncached: string[] = [];
  for (const item of cleanList) {
    const hit = cache.get(item);
    if (hit) {
      translations[item] = hit;
    } else {
      uncached.push(item);
    }
  }

  if (uncached.length === 0) {
    return { language: targetLang, translations, engine: 'cache' };
  }

  if (!consumeTranslationBudget(uncached.length)) {
    for (const item of uncached) translations[item] = item;
    return { language: targetLang, translations, engine: 'passthrough' };
  }

  let translatedArr = await translateBatchWithGemini(targetLang, uncached);
  let engine: 'gemini' | 'free_pool' | 'gtx' | 'passthrough' = 'gemini';

  if (!translatedArr) {
    translatedArr = await translateBatchWithFreePool(targetLang, uncached);
    engine = 'free_pool';
  }
  if (!translatedArr) {
    translatedArr = await translateBatchWithGtxFallback(targetLang, uncached);
    engine = 'gtx';
  }

  if (translatedArr) {
    for (let i = 0; i < uncached.length; i++) {
      const src = uncached[i];
      const dst = (translatedArr[i] || src).trim() || src;
      translations[src] = dst;
      cache.set(src, dst);
    }
    scheduleDiskFlush();
    return { language: targetLang, translations, engine };
  }

  for (const item of uncached) {
    translations[item] = item;
  }
  return { language: targetLang, translations, engine: 'passthrough' };
}

export function getUiTranslationCacheStats(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [lang, map] of memCache.entries()) {
    out[lang] = map.size;
  }
  return out;
}
