import crypto from 'node:crypto';
import type {
  AgentIntelligenceCacheEntry,
  AgentIntelligenceCacheStats,
  EnterpriseClause,
  EnterpriseClauseCategory,
  GlobalRagRule,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { getAgentContextualMemoryDigest } from './enterpriseMemory.ts';
import { indexDocumentVectorChunk, searchSemanticRagVectors } from './vectorRagEngine.ts';

// Default cache TTL: 30 days (freshness guarantee)
const DEFAULT_CACHE_TTL_DAYS = 30;
const DAY_MS = 86_400_000;

// In-Memory Fast Cache Layer (RAM — Layer 1)
const memoryCacheStore = new Map<string, AgentIntelligenceCacheEntry>();
const memoryClausesStore = new Map<string, EnterpriseClause[]>();
const orgRagVersionMap = new Map<string, number>();
const orgDbSignatureMap = new Map<string, string>();
let globalRagVersion = 1;

const SEEDED_GLOBAL_TIER1_RULES: GlobalRagRule[] = [
  {
    id: 'grag-core-loyaute',
    title: 'Identité Interne & Confidentialité Absolue',
    domain: 'Tous secteurs',
    content:
      'L’agent parle toujours au nom de l’entreprise utilisatrice comme un collaborateur salarié interne. Il ne mentionne jamais être un modèle externe et protège strictement les données confidentielles et tarifs internes.',
    priority: 1,
    isActive: true,
    updatedAt: new Date('2026-01-15T08:00:00.000Z').toISOString(),
  },
  {
    id: 'grag-risk-matrix',
    title: 'Respect Strict de la Matrice des Risques A–E',
    domain: 'Gouvernance & Sécurité',
    content:
      'Les actions de lecture et brouillons (Classe A–B) peuvent être préparées et exécutées selon le niveau d’autonomie. Toute transaction financière, suppression ou engagement légal (Classe C–E) exige une validation humaine explicite ou une délégation active.',
    priority: 1,
    isActive: true,
    updatedAt: new Date('2026-01-15T08:00:00.000Z').toISOString(),
  },
  {
    id: 'grag-omnichannel-tone',
    title: 'Standard Professionnel Omnicanal (WhatsApp, E-mail, Réseaux)',
    domain: 'Relation Client & Communication',
    content:
      'Sur WhatsApp, par e-mail ou sur les réseaux sociaux, les réponses doivent rester claires, courtoises, structurées et orientées solution, sans jamais inventer de prix ou de délai non validés par la direction.',
    priority: 2,
    isActive: true,
    updatedAt: new Date('2026-01-15T08:00:00.000Z').toISOString(),
  },
  {
    id: 'grag-pedagogy-guard',
    title: 'Rigueur Pédagogique & Scolaire',
    domain: 'Éducation & Tutorat',
    content:
      'En mode répétiteur ou enseignant, privilégier l’explication étape par étape, encourager l’élève à raisonner, et adapter le vocabulaire au niveau scolaire indiqué sans jamais dénigrer.',
    priority: 2,
    isActive: true,
    updatedAt: new Date('2026-01-15T08:00:00.000Z').toISOString(),
  },
];

let memoryGlobalTier1Rules: GlobalRagRule[] = [...SEEDED_GLOBAL_TIER1_RULES];

function encodeGlobalCategory(domain: string, priority: 1 | 2 | 3): string {
  const cleanDomain = (domain || 'Tous secteurs').replace(/[:\n\r]/g, ' ').trim() || 'Tous secteurs';
  return `global_rag:${priority}:${cleanDomain}`;
}

function decodeGlobalCategory(category: string): { domain: string; priority: 1 | 2 | 3 } {
  const parts = String(category || '').split(':');
  const pNum = Number(parts[1]);
  const priority: 1 | 2 | 3 = pNum === 2 ? 2 : pNum === 3 ? 3 : 1;
  const domain = parts.slice(2).join(':').trim() || 'Tous secteurs';
  return { domain, priority };
}

export async function listGlobalTier1Rules(onlyActive = false): Promise<GlobalRagRule[]> {
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('platform_help_articles')
        .select('*')
        .like('category', 'global_rag:%')
        .order('sort_order', { ascending: true });
      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: GlobalRagRule[] = data.map((row: any) => {
          const meta = decodeGlobalCategory(row.category);
          return {
            id: String(row.id),
            title: String(row.title || ''),
            domain: meta.domain,
            content: String(row.body || ''),
            priority: meta.priority,
            isActive: Boolean(row.is_published),
            updatedAt: String(row.updated_at || new Date().toISOString()),
          };
        });
        memoryGlobalTier1Rules = mapped;
        return onlyActive ? mapped.filter((r) => r.isActive) : mapped;
      }
      if (!error && Array.isArray(data) && data.length === 0) {
        for (let i = 0; i < SEEDED_GLOBAL_TIER1_RULES.length; i++) {
          const r = SEEDED_GLOBAL_TIER1_RULES[i];
          await admin.from('platform_help_articles').upsert(
            {
              id: r.id,
              title: r.title,
              category: encodeGlobalCategory(r.domain, r.priority),
              body: r.content,
              is_published: r.isActive,
              sort_order: 900 + i,
              updated_at: r.updatedAt,
            },
            { onConflict: 'id' },
          );
        }
      }
    } catch {
      // fallback to memory store
    }
  }
  const sorted = [...memoryGlobalTier1Rules].sort((a, b) => a.priority - b.priority);
  return onlyActive ? sorted.filter((r) => r.isActive) : sorted;
}

export async function upsertGlobalTier1Rule(input: {
  id?: string;
  title: string;
  domain?: string;
  content: string;
  priority?: 1 | 2 | 3;
  isActive?: boolean;
}): Promise<GlobalRagRule> {
  const id =
    input.id?.trim() && input.id.trim().startsWith('grag-')
      ? input.id.trim()
      : input.id?.trim()
        ? `grag-${input.id.trim()}`
        : `grag-${crypto.randomUUID().slice(0, 8)}`;
  const priority: 1 | 2 | 3 = input.priority === 2 ? 2 : input.priority === 3 ? 3 : 1;
  const domain = (input.domain || 'Tous secteurs').trim() || 'Tous secteurs';
  const next: GlobalRagRule = {
    id,
    title: input.title.trim(),
    domain,
    content: input.content.trim(),
    priority,
    isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
    updatedAt: new Date().toISOString(),
  };

  const idx = memoryGlobalTier1Rules.findIndex((r) => r.id === id);
  if (idx >= 0) memoryGlobalTier1Rules[idx] = next;
  else memoryGlobalTier1Rules.unshift(next);

  globalRagVersion += 1;
  orgDbSignatureMap.clear();
  memoryCacheStore.clear();

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('platform_help_articles').upsert(
        {
          id: next.id,
          title: next.title,
          category: encodeGlobalCategory(next.domain, next.priority),
          body: next.content,
          is_published: next.isActive,
          sort_order: 900 + priority,
          updated_at: next.updatedAt,
        },
        { onConflict: 'id' },
      );
      if (error && !isMissingSchemaTableError(error)) {
        // non-fatal, memory copy kept active
      }
    } catch {
      // non-blocking
    }
  }
  return next;
}

export async function deleteGlobalTier1Rule(ruleId: string): Promise<{ success: boolean }> {
  memoryGlobalTier1Rules = memoryGlobalTier1Rules.filter((r) => r.id !== ruleId);
  globalRagVersion += 1;
  orgDbSignatureMap.clear();
  memoryCacheStore.clear();

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('platform_help_articles').delete().eq('id', ruleId);
    } catch {
      // non-blocking
    }
  }
  return { success: true };
}

// Stopwords for French & English keyword extraction
const STOP_WORDS = new Set([
  'alors', 'au', 'aucuns', 'aussi', 'autre', 'avant', 'avec', 'avoir', 'bon', 'car', 'ce',
  'cela', 'ces', 'ceux', 'chaque', 'ci', 'comme', 'comment', 'dans', 'des', 'du', 'elle',
  'en', 'encore', 'essai', 'est', 'et', 'eu', 'fait', 'faites', 'fois', 'font', 'hors', 'ici',
  'il', 'ils', 'je', 'la', 'le', 'les', 'leur', 'ma', 'maintenant', 'mais', 'mes', 'mien',
  'moins', 'mon', 'mot', 'meme', 'ni', 'nommes', 'notre', 'nous', 'ou', 'par', 'parce',
  'pas', 'peut', 'peu', 'plupart', 'pour', 'pourquoi', 'quand', 'que', 'quel', 'quelle',
  'quelles', 'quels', 'qui', 'sa', 'sans', 'ses', 'seulement', 'si', 'sien', 'son', 'sont',
  'sous', 'soit', 'sur', 'ta', 'tandis', 'tellement', 'tels', 'tes', 'ton', 'tous', 'tout',
  'trop', 'tres', 'tu', 'voient', 'vont', 'votre', 'vous', 'vu', 'the', 'and', 'for', 'with',
  'that', 'this', 'from', 'what', 'when', 'where', 'which', 'how', 'are', 'you', 'your',
]);

function normalizePrompt(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractKeywords(normalized: string): string[] {
  return Array.from(
    new Set(
      normalized
        .split(' ')
        .map((w) => w.trim())
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
        .map((w) => (w.length >= 5 && /[sx]$/.test(w) ? w.slice(0, -1) : w)),
    ),
  ).slice(0, 20);
}

function buildCharTrigrams(normalized: string): Set<string> {
  const padded = `  ${normalized} `;
  const set = new Set<string>();
  for (let i = 0; i <= padded.length - 3; i++) {
    set.add(padded.slice(i, i + 3));
  }
  return set;
}

function computeSemanticSimilarity(
  normA: string,
  keywordsA: string[],
  normB: string,
  keywordsB: string[],
): number {
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  // 1. Keyword Jaccard + Cosine blend
  const setA = new Set(keywordsA);
  const setB = new Set(keywordsB);
  let kwOverlap = 0;
  for (const k of setA) {
    if (setB.has(k)) kwOverlap++;
  }
  const kwUnion = setA.size + setB.size - kwOverlap;
  const kwJaccard = kwUnion > 0 ? kwOverlap / kwUnion : 0;
  const kwCosine =
    setA.size > 0 && setB.size > 0 ? kwOverlap / Math.sqrt(setA.size * setB.size) : 0;

  // 2. Character trigram Dice similarity (catches conjugations, phrasing variations)
  const triA = buildCharTrigrams(normA.slice(0, 400));
  const triB = buildCharTrigrams(normB.slice(0, 400));
  let triOverlap = 0;
  for (const t of triA) {
    if (triB.has(t)) triOverlap++;
  }
  const triDice = triA.size + triB.size > 0 ? (2 * triOverlap) / (triA.size + triB.size) : 0;

  // 3. Length ratio guard so short prompt doesn't falsely match huge prompt
  const lenRatio = Math.min(normA.length, normB.length) / Math.max(normA.length, normB.length, 1);

  return (0.5 * kwCosine + 0.25 * kwJaccard + 0.25 * triDice) * (0.4 + 0.6 * lenRatio);
}

function normalizeAgentKey(agentId?: string | null): string {
  const trimmed = (agentId || '').trim();
  return trimmed || 'org_shared';
}

function computePromptHash(
  organizationId: string,
  agentId: string | null | undefined,
  modelId: string,
  normalized: string,
  userId?: string | null,
  ragSignature?: string | null,
): string {
  const userPart = userId && userId !== 'preview-user' ? `:u=${userId}` : '';
  const ragPart = ragSignature ? `:r=${ragSignature}` : '';
  const seed = `${organizationId}:${normalizeAgentKey(agentId)}:${modelId}${userPart}${ragPart}:${normalized}`;
  return crypto.createHash('sha256').update(seed).digest('hex');
}

function isCacheEntryExpired(entry: Pick<AgentIntelligenceCacheEntry, 'createdAt' | 'updatedAt'>, ttlDays = DEFAULT_CACHE_TTL_DAYS): boolean {
  const ttlMs = Math.max(1, ttlDays) * DAY_MS;
  const refTs = Date.parse(entry.updatedAt || entry.createdAt || '');
  if (Number.isNaN(refTs)) return false;
  return Date.now() - refTs > ttlMs;
}

function mapDbRowToCacheEntry(row: any): AgentIntelligenceCacheEntry {
  return {
    id: row.id,
    organizationId: row.organization_id,
    agentId: row.agent_id,
    modelId: row.model_id,
    promptHash: row.prompt_hash,
    normalizedPrompt: row.normalized_prompt,
    responseText: row.response_text,
    tokensInput: Number(row.tokens_input || 0),
    tokensOutput: Number(row.tokens_output || 0),
    creditsSaved: Math.max(0, Number(row.credits_saved ?? 1)),
    hitCount: Number(row.hit_count || 1),
    similarityKeywords: Array.isArray(row.similarity_keywords) ? row.similarity_keywords : [],
    scope: row.scope || 'agent',
    lastHitAt: row.last_hit_at || row.updated_at || row.created_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function bumpOrgRagVersion(organizationId: string): number {
  const next = (orgRagVersionMap.get(organizationId) || 0) + 1;
  orgRagVersionMap.set(organizationId, next);
  orgDbSignatureMap.delete(organizationId);
  return next;
}

export function getGrandRagSignature(organizationId: string): string {
  const cachedDbSig = orgDbSignatureMap.get(organizationId);
  if (cachedDbSig && !orgRagVersionMap.has(organizationId)) {
    return `${cachedDbSig}-g${globalRagVersion}`;
  }
  const ver = orgRagVersionMap.get(organizationId) || 0;
  const clauses = memoryClausesStore.get(organizationId) || [];
  return `v${ver}-c${clauses.length}-g${globalRagVersion}`;
}

export async function resolveGrandRagSignature(organizationId: string): Promise<string> {
  if (!organizationId || organizationId === 'PLATFORM_ADMIN') return '';
  if (orgRagVersionMap.has(organizationId)) {
    return getGrandRagSignature(organizationId);
  }
  const existingDbSig = orgDbSignatureMap.get(organizationId);
  if (existingDbSig) {
    return `${existingDbSig}-g${globalRagVersion}`;
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('enterprise_clauses_and_norms')
        .select('id, updated_at')
        .eq('organization_id', organizationId)
        .order('updated_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        const latestTs = data[0]?.updated_at ? String(data[0].updated_at) : 'none';
        const sig = `db-c${data.length}-${latestTs}`;
        orgDbSignatureMap.set(organizationId, sig);
        return `${sig}-g${globalRagVersion}`;
      }
    } catch {
      // non-blocking fallback to sync signature
    }
  }
  return getGrandRagSignature(organizationId);
}

// ==================== 1. PERSISTENT & SEMANTIC CACHE ====================

export interface CacheLookupResult {
  hit: boolean;
  matchType?: 'exact' | 'semantic';
  similarityScore?: number;
  entry?: AgentIntelligenceCacheEntry;
}

export async function lookupAgentIntelligenceCache(input: {
  organizationId: string;
  agentId?: string | null;
  userId?: string | null;
  ragSignature?: string | null;
  modelId?: string;
  prompt: string;
  ttlDays?: number;
}): Promise<CacheLookupResult> {
  const { organizationId, agentId, userId, ragSignature, modelId, prompt, ttlDays = DEFAULT_CACHE_TTL_DAYS } = input;
  if (!organizationId || organizationId === 'PLATFORM_ADMIN') {
    return { hit: false };
  }

  const normalized = normalizePrompt(prompt);
  if (!normalized || normalized.length < 5) {
    return { hit: false };
  }

  const normAgent = normalizeAgentKey(agentId);
  const effectiveModel = (modelId || '').trim() || 'any';
  const hash = computePromptHash(organizationId, normAgent, effectiveModel, normalized, userId, ragSignature);
  const memoryKey = `${organizationId}:${hash}`;

  const matchesAgentScope = (entryAgentId?: string | null) => {
    const eNorm = normalizeAgentKey(entryAgentId);
    if (!agentId) return true;
    return eNorm === 'org_shared' || eNorm === normAgent;
  };

  const matchesUserAndRagScope = (entry: AgentIntelligenceCacheEntry) => {
    const eAgent = normalizeAgentKey(entry.agentId);
    const eModel = (entry.modelId || '').trim() || 'any';
    const expectedStrict = computePromptHash(
      organizationId,
      eAgent,
      eModel,
      entry.normalizedPrompt,
      userId,
      ragSignature,
    );
    if (entry.promptHash === expectedStrict) return true;
    if (entry.scope === 'organization' && eAgent === 'org_shared') {
      const expectedOrgShared = computePromptHash(
        organizationId,
        eAgent,
        eModel,
        entry.normalizedPrompt,
        undefined,
        ragSignature,
      );
      return entry.promptHash === expectedOrgShared;
    }
    return false;
  };

  // 1. Exact match in Layer 1 RAM
  let ramEntry = memoryCacheStore.get(memoryKey);
  if (ramEntry && isCacheEntryExpired(ramEntry, ttlDays)) {
    memoryCacheStore.delete(memoryKey);
    ramEntry = undefined;
  }

  // Fallback RAM exact normalized check (covers catalog-routed or cross-model hits with strict user & RAG verification)
  if (!ramEntry) {
    for (const [k, cached] of memoryCacheStore.entries()) {
      if (isCacheEntryExpired(cached, ttlDays)) {
        memoryCacheStore.delete(k);
        continue;
      }
      if (
        cached.organizationId === organizationId &&
        matchesAgentScope(cached.agentId) &&
        matchesUserAndRagScope(cached) &&
        cached.normalizedPrompt === normalized &&
        (!modelId || modelId === 'any' || cached.modelId === modelId || cached.scope === 'organization')
      ) {
        ramEntry = cached;
        break;
      }
    }
  }

  if (ramEntry) {
    ramEntry.hitCount += 1;
    ramEntry.lastHitAt = new Date().toISOString();
    void updateCacheHitInDb(ramEntry.id, ramEntry.hitCount);
    return { hit: true, matchType: 'exact', similarityScore: 1, entry: ramEntry };
  }

  // 2. Exact match in Layer 2 PostgreSQL / Supabase
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      // First try exact hash match
      let { data, error } = await admin
        .from('agent_intelligence_cache')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('prompt_hash', hash)
        .maybeSingle();

      // If catalog routed to a different modelId than requestedModel, check recent candidates and enforce user+RAG hash match
      if ((!data || error) && normalized) {
        const fallbackQuery = await admin
          .from('agent_intelligence_cache')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('normalized_prompt', normalized.slice(0, 1000))
          .in('agent_id', agentId ? [normAgent, 'org_shared'] : [normAgent])
          .order('last_hit_at', { ascending: false })
          .limit(10);
        if (!fallbackQuery.error && Array.isArray(fallbackQuery.data)) {
          const matchedRow = fallbackQuery.data.find((row) =>
            matchesUserAndRagScope(mapDbRowToCacheEntry(row)),
          );
          if (matchedRow) {
            data = matchedRow;
            error = null;
          }
        }
      }

      if (!error && data) {
        const entry = mapDbRowToCacheEntry(data);
        if (!isCacheEntryExpired(entry, ttlDays) && matchesUserAndRagScope(entry)) {
          entry.hitCount += 1;
          entry.lastHitAt = new Date().toISOString();
          memoryCacheStore.set(memoryKey, entry);
          void updateCacheHitInDb(entry.id, entry.hitCount);
          return { hit: true, matchType: 'exact', similarityScore: 1, entry };
        }
      }
    } catch {
      // Continue to semantic matching
    }
  }

  // 3. Semantic Similarity Matching (Layer 1 RAM + Layer 2 PostgreSQL GIN Keyword Search)
  const queryKeywords = extractKeywords(normalized);
  if (queryKeywords.length >= 2) {
    let bestMatch: { entry: AgentIntelligenceCacheEntry; score: number } | null = null;

    // 3a. Scan Layer 1 RAM
    for (const [k, cached] of memoryCacheStore.entries()) {
      if (isCacheEntryExpired(cached, ttlDays)) {
        memoryCacheStore.delete(k);
        continue;
      }
      if (
        cached.organizationId === organizationId &&
        matchesAgentScope(cached.agentId) &&
        matchesUserAndRagScope(cached)
      ) {
        const score = computeSemanticSimilarity(
          normalized,
          queryKeywords,
          cached.normalizedPrompt,
          cached.similarityKeywords,
        );
        if (score >= 0.8 && (!bestMatch || score > bestMatch.score)) {
          bestMatch = { entry: cached, score };
        }
      }
    }

    // 3b. Scan Layer 2 PostgreSQL via GIN index (`similarity_keywords && queryKeywords`) if RAM didn't hit
    if (!bestMatch && admin) {
      try {
        const { data: candidates, error } = await admin
          .from('agent_intelligence_cache')
          .select('*')
          .eq('organization_id', organizationId)
          .overlaps('similarity_keywords', queryKeywords)
          .order('hit_count', { ascending: false })
          .limit(35);

        if (!error && Array.isArray(candidates)) {
          for (const row of candidates) {
            const entry = mapDbRowToCacheEntry(row);
            if (
              !matchesAgentScope(entry.agentId) ||
              !matchesUserAndRagScope(entry) ||
              isCacheEntryExpired(entry, ttlDays)
            ) {
              continue;
            }
            const score = computeSemanticSimilarity(
              normalized,
              queryKeywords,
              entry.normalizedPrompt,
              entry.similarityKeywords,
            );
            if (score >= 0.8 && (!bestMatch || score > bestMatch.score)) {
              bestMatch = { entry, score };
            }
          }
        }
      } catch {
        // Non-blocking fallback
      }
    }

    if (bestMatch) {
      bestMatch.entry.hitCount += 1;
      bestMatch.entry.lastHitAt = new Date().toISOString();
      memoryCacheStore.set(`${organizationId}:${bestMatch.entry.promptHash}`, bestMatch.entry);
      void updateCacheHitInDb(bestMatch.entry.id, bestMatch.entry.hitCount);
      return {
        hit: true,
        matchType: 'semantic',
        similarityScore: Number(bestMatch.score.toFixed(3)),
        entry: bestMatch.entry,
      };
    }
  }

  return { hit: false };
}

async function updateCacheHitInDb(cacheId: string, hitCount: number) {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  try {
    await admin
      .from('agent_intelligence_cache')
      .update({
        hit_count: hitCount,
        last_hit_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', cacheId);
  } catch {
    // Non-blocking
  }
}

export async function recordAgentIntelligenceCache(input: {
  organizationId: string;
  agentId?: string | null;
  userId?: string | null;
  ragSignature?: string | null;
  modelId: string;
  prompt: string;
  responseText: string;
  tokensInput?: number;
  tokensOutput?: number;
  creditsCharged?: number;
  scope?: 'agent' | 'organization' | 'global';
}): Promise<AgentIntelligenceCacheEntry | null> {
  const { organizationId, agentId, userId, ragSignature, modelId, prompt, responseText } = input;
  if (!organizationId || organizationId === 'PLATFORM_ADMIN' || !responseText || responseText.length < 2) {
    return null;
  }

  const normalized = normalizePrompt(prompt);
  if (!normalized || normalized.length < 5) return null;

  const normAgent = normalizeAgentKey(agentId);
  const hash = computePromptHash(organizationId, normAgent, modelId, normalized, userId, ragSignature);
  const keywords = extractKeywords(normalized);
  const nowIso = new Date().toISOString();

  const entry: AgentIntelligenceCacheEntry = {
    id: crypto.randomUUID(),
    organizationId,
    agentId: normAgent,
    modelId,
    promptHash: hash,
    normalizedPrompt: normalized.slice(0, 1000),
    responseText,
    tokensInput: input.tokensInput || Math.ceil(prompt.length / 4),
    tokensOutput: input.tokensOutput || Math.ceil(responseText.length / 4),
    creditsSaved: Math.max(0, Number(input.creditsCharged ?? 1)),
    hitCount: 1,
    similarityKeywords: keywords,
    scope: input.scope || (normAgent === 'org_shared' ? 'organization' : 'agent'),
    lastHitAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const memoryKey = `${organizationId}:${hash}`;
  memoryCacheStore.set(memoryKey, entry);

  // Prune memory cache if too large (keep up to 1200 items in RAM)
  if (memoryCacheStore.size > 1200) {
    const oldestKey = memoryCacheStore.keys().next().value;
    if (oldestKey) memoryCacheStore.delete(oldestKey);
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('agent_intelligence_cache').upsert(
        {
          id: entry.id,
          organization_id: entry.organizationId,
          agent_id: entry.agentId,
          model_id: entry.modelId,
          prompt_hash: entry.promptHash,
          normalized_prompt: entry.normalizedPrompt,
          response_text: entry.responseText,
          tokens_input: entry.tokensInput,
          tokens_output: entry.tokensOutput,
          credits_saved: entry.creditsSaved,
          hit_count: entry.hitCount,
          similarity_keywords: entry.similarityKeywords,
          scope: entry.scope,
          last_hit_at: entry.lastHitAt,
          updated_at: entry.updatedAt,
        },
        { onConflict: 'organization_id,agent_id,model_id,prompt_hash' },
      );
    } catch {
      // Non-blocking fallback
    }
  }

  return entry;
}

export async function purgeAgentIntelligenceCache(
  organizationId: string,
  agentId?: string | null,
): Promise<{ deletedCount: number }> {
  let count = 0;
  const targetAgent = agentId ? normalizeAgentKey(agentId) : null;
  for (const [key, entry] of memoryCacheStore.entries()) {
    if (entry.organizationId === organizationId) {
      if (!targetAgent || normalizeAgentKey(entry.agentId) === targetAgent) {
        memoryCacheStore.delete(key);
        count++;
      }
    }
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      let query = admin
        .from('agent_intelligence_cache')
        .delete({ count: 'exact' })
        .eq('organization_id', organizationId);
      if (targetAgent) {
        query = query.eq('agent_id', targetAgent);
      }
      const { count: dbDeleted } = await query;
      if (typeof dbDeleted === 'number' && dbDeleted > count) {
        count = dbDeleted;
      }
    } catch {
      // non-blocking
    }
  }

  return { deletedCount: count };
}

export async function getAgentIntelligenceCacheStats(
  organizationId: string,
  agentId?: string,
): Promise<AgentIntelligenceCacheStats> {
  const targetAgent = agentId ? normalizeAgentKey(agentId) : undefined;
  const local = Array.from(memoryCacheStore.values()).filter(
    (e) =>
      e.organizationId === organizationId &&
      (!targetAgent || normalizeAgentKey(e.agentId) === targetAgent),
  );

  let allEntries = [...local];
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      let query = admin
        .from('agent_intelligence_cache')
        .select('*')
        .eq('organization_id', organizationId)
        .order('last_hit_at', { ascending: false })
        .limit(80);
      if (targetAgent) {
        query = query.eq('agent_id', targetAgent);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const byHash = new Map<string, AgentIntelligenceCacheEntry>(
          local.map((e) => [e.promptHash, e]),
        );
        for (const row of data) {
          if (!byHash.has(row.prompt_hash)) {
            byHash.set(row.prompt_hash, mapDbRowToCacheEntry(row));
          }
        }
        allEntries = Array.from(byHash.values());
      }
    } catch {
      // fallback to RAM
    }
  }

  const totalEntries = allEntries.length;
  const totalHits = allEntries.reduce((sum, e) => sum + Math.max(0, e.hitCount - 1), 0);
  const totalCreditsSaved = allEntries.reduce(
    (sum, e) => sum + Math.max(0, e.hitCount - 1) * (e.creditsSaved || 1),
    0,
  );
  const totalTokensSaved = allEntries.reduce(
    (sum, e) => sum + Math.max(0, e.hitCount - 1) * (e.tokensInput + e.tokensOutput),
    0,
  );
  const totalRequests = totalEntries + totalHits;
  const hitRatePercent = totalRequests > 0 ? Number(((totalHits / totalRequests) * 100).toFixed(1)) : 0;

  return {
    totalEntries,
    totalHits,
    totalCreditsSaved: Number(totalCreditsSaved.toFixed(2)),
    totalTokensSaved,
    hitRatePercent,
    avgLatencySavedMs: 1450,
    recentEntries: allEntries
      .sort((a, b) => Date.parse(b.lastHitAt) - Date.parse(a.lastHitAt))
      .slice(0, 20),
  };
}

// ==================== 2. GRAND RAG & CLAUSES PATRON ====================

export async function listEnterpriseClauses(
  organizationId: string,
  options?: { agentId?: string; category?: EnterpriseClauseCategory },
): Promise<EnterpriseClause[]> {
  if (!organizationId || organizationId === 'PLATFORM_ADMIN') return [];

  const local = memoryClausesStore.get(organizationId) || [];
  let clauses = [...local];

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      let query = admin
        .from('enterprise_clauses_and_norms')
        .select('*')
        .eq('organization_id', organizationId)
        .order('priority', { ascending: true })
        .order('created_at', { ascending: false });

      if (options?.category) {
        query = query.eq('category', options.category);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const byId = new Map<string, EnterpriseClause>(local.map((c) => [c.id, c]));
        for (const row of data) {
          byId.set(row.id, {
            id: row.id,
            organizationId: row.organization_id,
            title: row.title,
            category: row.category,
            content: row.content,
            priority: row.priority,
            appliesToAllAgents: row.applies_to_all_agents,
            assignedAgentIds: row.assigned_agent_ids || [],
            isStrictEnforcement: row.is_strict_enforcement,
            referenceDeliverableId: row.reference_deliverable_id,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          });
        }
        clauses = Array.from(byId.values());
      }
    } catch {
      // fallback to memory
    }
  }

  if (options?.agentId) {
    clauses = clauses.filter(
      (c) => c.appliesToAllAgents || (c.assignedAgentIds && c.assignedAgentIds.includes(options.agentId!)),
    );
  }

  if (options?.category) {
    clauses = clauses.filter((c) => c.category === options.category);
  }

  return clauses.sort((a, b) => a.priority - b.priority || Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function createEnterpriseClause(input: {
  organizationId: string;
  title: string;
  category: EnterpriseClauseCategory;
  content: string;
  priority?: 1 | 2 | 3;
  appliesToAllAgents?: boolean;
  assignedAgentIds?: string[];
  isStrictEnforcement?: boolean;
  referenceDeliverableId?: string | null;
}): Promise<EnterpriseClause> {
  const cleanedAssigned = Array.from(new Set((input.assignedAgentIds || []).filter((id) => Boolean(id) && id !== 'all')));
  const appliesToAll =
    input.appliesToAllAgents !== undefined
      ? Boolean(input.appliesToAllAgents)
      : cleanedAssigned.length === 0;

  const clause: EnterpriseClause = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    title: input.title.trim().slice(0, 160),
    category: input.category,
    content: input.content.trim(),
    priority: input.priority || 1,
    appliesToAllAgents: appliesToAll,
    assignedAgentIds: appliesToAll ? [] : cleanedAssigned,
    isStrictEnforcement: input.isStrictEnforcement !== false,
    referenceDeliverableId: input.referenceDeliverableId || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const list = memoryClausesStore.get(input.organizationId) || [];
  list.unshift(clause);
  memoryClausesStore.set(input.organizationId, list);
  bumpOrgRagVersion(input.organizationId);

  // Automatic Cache Buster: invalidate stale responses when directives change
  await purgeAgentIntelligenceCache(input.organizationId);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin.from('enterprise_clauses_and_norms').insert({
        id: clause.id,
        organization_id: clause.organizationId,
        title: clause.title,
        category: clause.category,
        content: clause.content,
        priority: clause.priority,
        applies_to_all_agents: clause.appliesToAllAgents,
        assigned_agent_ids: clause.assignedAgentIds,
        is_strict_enforcement: clause.isStrictEnforcement,
        reference_deliverable_id: clause.referenceDeliverableId,
        created_at: clause.createdAt,
        updated_at: clause.updatedAt,
      });
    } catch {
      // non-blocking
    }
  }

  void indexDocumentVectorChunk({
    organizationId: clause.organizationId,
    sourceType: 'clause',
    sourceRefId: clause.id,
    title: clause.title,
    chunkText: `${clause.category}: ${clause.content}`,
  }).catch(() => undefined);

  return clause;
}

export async function updateEnterpriseClause(
  organizationId: string,
  clauseId: string,
  patch: Partial<{
    title: string;
    category: EnterpriseClauseCategory;
    content: string;
    priority: 1 | 2 | 3;
    appliesToAllAgents: boolean;
    assignedAgentIds: string[];
    isStrictEnforcement: boolean;
  }>,
): Promise<EnterpriseClause | null> {
  const existingList = await listEnterpriseClauses(organizationId);
  const current = existingList.find((c) => c.id === clauseId);
  if (!current) return null;

  const nextAssigned =
    patch.assignedAgentIds !== undefined
      ? Array.from(new Set(patch.assignedAgentIds.filter((id) => Boolean(id) && id !== 'all')))
      : current.assignedAgentIds;
  const nextAppliesAll =
    patch.appliesToAllAgents !== undefined
      ? Boolean(patch.appliesToAllAgents)
      : nextAssigned.length === 0;

  const updated: EnterpriseClause = {
    ...current,
    title: patch.title !== undefined ? patch.title.trim().slice(0, 160) : current.title,
    category: patch.category !== undefined ? patch.category : current.category,
    content: patch.content !== undefined ? patch.content.trim() : current.content,
    priority: patch.priority !== undefined ? patch.priority : current.priority,
    appliesToAllAgents: nextAppliesAll,
    assignedAgentIds: nextAppliesAll ? [] : nextAssigned,
    isStrictEnforcement:
      patch.isStrictEnforcement !== undefined
        ? Boolean(patch.isStrictEnforcement)
        : current.isStrictEnforcement,
    updatedAt: new Date().toISOString(),
  };

  const memList = memoryClausesStore.get(organizationId) || [];
  const idx = memList.findIndex((c) => c.id === clauseId);
  if (idx >= 0) {
    memList[idx] = updated;
  } else {
    memList.unshift(updated);
  }
  memoryClausesStore.set(organizationId, memList);
  bumpOrgRagVersion(organizationId);

  // Automatic Cache Buster on clause edit
  await purgeAgentIntelligenceCache(organizationId);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin
        .from('enterprise_clauses_and_norms')
        .update({
          title: updated.title,
          category: updated.category,
          content: updated.content,
          priority: updated.priority,
          applies_to_all_agents: updated.appliesToAllAgents,
          assigned_agent_ids: updated.assignedAgentIds,
          is_strict_enforcement: updated.isStrictEnforcement,
          updated_at: updated.updatedAt,
        })
        .eq('id', clauseId)
        .eq('organization_id', organizationId);
    } catch {
      // non-blocking
    }
  }

  return updated;
}

export async function deleteEnterpriseClause(
  organizationId: string,
  clauseId: string,
): Promise<{ success: boolean }> {
  const list = memoryClausesStore.get(organizationId) || [];
  memoryClausesStore.set(
    organizationId,
    list.filter((c) => c.id !== clauseId),
  );
  bumpOrgRagVersion(organizationId);

  await purgeAgentIntelligenceCache(organizationId);

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      await admin
        .from('enterprise_clauses_and_norms')
        .delete()
        .eq('id', clauseId)
        .eq('organization_id', organizationId);
    } catch {
      // non-blocking
    }
  }

  return { success: true };
}

/**
 * Auto-Ingestion of Validated Deliverables ("Self-Feeding Flywheel")
 * Converts an approved report, audit, contract, or strategy into a persistent Gold Standard
 * reference model so future agent missions adhere strictly to its proven quality.
 */
export async function ingestDeliverableAsGoldStandard(input: {
  organizationId: string;
  agentId?: string | null;
  agentName?: string | null;
  title?: string;
  content?: string;
  deliverableTitle?: string;
  deliverableContent?: string;
  format?: string;
  deliverableId?: string;
  taskId?: string;
  metadata?: any;
}): Promise<EnterpriseClause> {
  const safeTitle = (input.title || input.deliverableTitle || 'Livrable sans titre').trim();
  const safeContent = (input.content || input.deliverableContent || '').trim();
  const refId = input.deliverableId || input.taskId || null;

  // Deduplicate if this exact deliverable/task ID was already promoted to Gold Standard
  if (refId) {
    const existing = await listEnterpriseClauses(input.organizationId, {
      category: 'livrable_reference',
    });
    const dup = existing.find((c) => c.referenceDeliverableId === refId);
    if (dup) {
      return dup;
    }
  }

  const cleanAgentId =
    input.agentId && input.agentId !== 'all' ? input.agentId.trim() : null;

  const summaryContent = [
    `MODÈLE DE RÉFÉRENCE VALIDÉ PAR LE PATRON (Livrable « ${safeTitle} » - Format .${input.format || 'doc'})`,
    `Agent auteur : ${input.agentName || 'Équipe'}`,
    `Directives d'application : Les futurs livrables similaires doivent obligatoirement reprendre la même rigueur, la même structure et les mêmes standards de qualité :`,
    safeContent.slice(0, 2200),
  ].join('\n\n');

  return createEnterpriseClause({
    organizationId: input.organizationId,
    title: `Livrable de Référence : ${safeTitle.slice(0, 120)}`,
    category: 'livrable_reference',
    content: summaryContent,
    priority: 1,
    appliesToAllAgents: !cleanAgentId,
    assignedAgentIds: cleanAgentId ? [cleanAgentId] : [],
    isStrictEnforcement: true,
    referenceDeliverableId: refId,
  });
}

/**
 * Ranks clauses and Gold Standards by relevance to the current query while always
 * preserving Priority-1 strict directives.
 */
function rankClausesForQuery(clauses: EnterpriseClause[], queryText?: string): EnterpriseClause[] {
  const queryNorm = normalizePrompt(queryText || '');
  const queryKw = extractKeywords(queryNorm);
  if (queryKw.length === 0) return clauses;

  return [...clauses].sort((a, b) => {
    const score = (c: EnterpriseClause) => {
      const hay = normalizePrompt(`${c.title} ${c.content}`);
      const hayKw = extractKeywords(hay);
      let hits = 0;
      for (const k of queryKw) {
        if (hayKw.includes(k) || hay.includes(k)) hits++;
      }
      const priorityBoost = (4 - c.priority) * 2;
      const strictBoost = c.isStrictEnforcement ? 2 : 0;
      return hits * 5 + priorityBoost + strictBoost;
    };
    return score(b) - score(a);
  });
}

/**
 * Builds the comprehensive 3-Tier Hierarchical Grand RAG prompt header:
 * - Tier 1: Profession & Regulatory Guardrail Anchor
 * - Tier 2: Strict Boss Directives, Pricing/CGV, Ethics, Processes
 * - Tier 3: Agent-Specific Clauses, Few-Shot Gold Standard Deliverables & Active Enterprise Memory
 */
export async function buildGrandRagContext(
  orgOrOptions?:
    | string
    | { organizationId?: string; agentId?: string; agentRole?: string; queryHint?: string; queryText?: string },
  agentId?: string,
  queryHint?: string,
): Promise<string> {
  let organizationId: string | undefined;
  let effectiveAgentId: string | undefined;
  let effectiveAgentRole: string | undefined;
  let effectiveQuery: string | undefined;

  if (typeof orgOrOptions === 'object' && orgOrOptions !== null) {
    organizationId = orgOrOptions.organizationId;
    effectiveAgentId = orgOrOptions.agentId;
    effectiveAgentRole = orgOrOptions.agentRole;
    effectiveQuery = orgOrOptions.queryText || orgOrOptions.queryHint;
  } else {
    organizationId = orgOrOptions;
    effectiveAgentId = agentId;
    effectiveQuery = queryHint;
  }

  if (!organizationId || organizationId === 'PLATFORM_ADMIN') return '';

  const sections: string[] = [];

  try {
    const [clauses, tier1GlobalRules] = await Promise.all([
      listEnterpriseClauses(organizationId, { agentId: effectiveAgentId }),
      listGlobalTier1Rules(true),
    ]);
    const rankedClauses = rankClausesForQuery(clauses, effectiveQuery);

    let sharedPacksLines: string[] = [];
    try {
      let agentCountry: string | undefined;
      let agentLevel: string | undefined;
      let explicitPackIds: string[] | undefined;
      let roleTitleForPack = effectiveAgentRole;

      if (effectiveAgentId) {
        const { repository } = await import('./repository.ts');
        const ag = await repository.findAgentById(effectiveAgentId, organizationId).catch(() => null);
        if (ag) {
          const rp = ag.roleProfile || ag.agentOsMemory?.roleProfile;
          agentCountry = rp?.interventionCountry;
          agentLevel = rp?.specificContext?.classLevel || rp?.specificContext?.accountingStandard || rp?.specificContext?.projectType;
          explicitPackIds = rp?.sharedPackIds;
          roleTitleForPack = roleTitleForPack || ag.roleTitle;
        }
      }

      const { findBestMatchingPacksForAgent } = await import('./sharedRagPacksService.ts');
      const matchedPacks = await findBestMatchingPacksForAgent({
        agentRole: roleTitleForPack,
        countryCode: agentCountry,
        levelOrSector: agentLevel,
        explicitPackIds,
      });

      if (matchedPacks.length > 0) {
        sharedPacksLines = [
          'PALIER 1.5 — PACKS PROGRAMMES & RÉFÉRENTIELS MUTUALISÉS (0 CRÉDIT) :',
          ...matchedPacks.slice(0, 2).map(
            (pk) =>
              `  • [${pk.title} · ${pk.countryCode} · ${pk.levelOrSector}] ${pk.summary}\n    Chapitres/Repères clés : ${pk.chapters.slice(0, 6).join(' | ')}`,
          ),
        ];
      }
    } catch {
      // non-blocking shared pack lookup
    }

    if (rankedClauses.length > 0 || tier1GlobalRules.length > 0 || sharedPacksLines.length > 0 || effectiveAgentRole) {
      sections.push('=== LE GRAND RAG HIÉRARCHIQUE : MÉMOIRE SOUVERAINE & CLAUSES PATRONALES ===');
      sections.push(
        'RÈGLE ABSOLUE POUR L’AGENT : Tu es un collaborateur interne loyal et permanent de cette entreprise. Tu ne réponds JAMAIS comme une IA générique extérieure. Tu respectes strictement les paliers ci-dessous.',
      );

      if (effectiveAgentRole || tier1GlobalRules.length > 0) {
        const tier1Lines: string[] = [];
        if (effectiveAgentRole) {
          tier1Lines.push(
            `PALIER 1 (SOCLE MÉTIER) : Poste actif « ${effectiveAgentRole} » — applique les standards, normes professionnelles et contrôles qualité du métier.`,
          );
        }
        if (tier1GlobalRules.length > 0) {
          tier1Lines.push(
            'PALIER 1 (RÈGLES GÉNÉRALES PLATEFORME) :',
            ...tier1GlobalRules
              .slice(0, 6)
              .map((r) => `  • [${r.domain} · ${r.title}] : ${r.content.replace(/\s+/g, ' ').slice(0, 260)}`),
          );
        }
        sections.push(...tier1Lines);
      }

      if (sharedPacksLines.length > 0) {
        sections.push(...sharedPacksLines);
      }

      const strictRules = rankedClauses.filter((c) => c.isStrictEnforcement && c.category === 'directive_patron');
      const pricingAndTerms = rankedClauses.filter((c) => c.category === 'tarification_cgv');
      const ethicsAndStyle = rankedClauses.filter(
        (c) => c.category === 'style_communication' || c.category === 'charte_ethique',
      );
      const processes = rankedClauses.filter((c) => c.category === 'process_metier');
      const nonGoldAgentSpecific = rankedClauses.filter(
        (c) => !c.appliesToAllAgents && c.category !== 'livrable_reference',
      );
      const goldStandards = rankedClauses.filter((c) => c.category === 'livrable_reference');

      if (strictRules.length > 0) {
        sections.push(
          'PALIER 2A — DIRECTIVES FERMES DE LA DIRECTION (Priorité Absolue) :',
          ...strictRules.slice(0, 8).map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 320)}`),
        );
      }

      if (pricingAndTerms.length > 0) {
        sections.push(
          'PALIER 2B — CLAUSES TARIFAIRES, CGV & NÉGOCIATION :',
          ...pricingAndTerms.slice(0, 6).map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 320)}`),
        );
      }

      if (ethicsAndStyle.length > 0) {
        sections.push(
          'PALIER 2C — IDENTITÉ, STYLE & DÉONTOLOGIE DE L’ENTREPRISE :',
          ...ethicsAndStyle.slice(0, 6).map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 280)}`),
        );
      }

      if (processes.length > 0) {
        sections.push(
          'PALIER 2D — PROCESSUS MÉTIERS INTERNES VALIDÉS :',
          ...processes.slice(0, 6).map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 280)}`),
        );
      }

      if (nonGoldAgentSpecific.length > 0 && effectiveAgentId) {
        sections.push(
          'PALIER 3A — RÈGLES SPÉCIFIQUES À TON POSTE :',
          ...nonGoldAgentSpecific
            .slice(0, 4)
            .map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 280)}`),
        );
      }

      if (goldStandards.length > 0) {
        sections.push(
          'PALIER 3B — LIVRABLES DE RÉFÉRENCE VALIDÉS (Gold Standards — Few-Shot d’Excellence) :',
          ...goldStandards
            .slice(0, 3)
            .map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 520)}`),
        );
      }

      sections.push('=== FIN DES CLAUSES DU GRAND RAG ===');
    }

    // Combine with meeting minutes & active task contextual memory
    const [activeMemory, semanticHits] = await Promise.all([
      getAgentContextualMemoryDigest(organizationId, effectiveAgentId, effectiveQuery),
      effectiveQuery
        ? searchSemanticRagVectors({
            organizationId,
            queryText: effectiveQuery,
            topK: 3,
          }).catch(() => [])
        : Promise.resolve([]),
    ]);
    if (semanticHits.length > 0) {
      const filteredHits = semanticHits.filter((h) => h.similarityScore >= 0.25);
      if (filteredHits.length > 0) {
        sections.push(
          [
            'RECHERCHE VECTORIELLE SÉMANTIQUE (Documents & Clauses pertinentes) :',
            ...filteredHits.map(
              (h) => `  • [${h.title} · score ${(h.similarityScore * 100).toFixed(0)}%] ${h.excerpt.replace(/\s+/g, ' ').slice(0, 240)}`,
            ),
          ].join('\n'),
        );
      }
    }
    if (activeMemory) {
      sections.push(activeMemory);
    }
  } catch {
    // Non-blocking fallback
  }

  return sections.join('\n\n').slice(0, 4800);
}
