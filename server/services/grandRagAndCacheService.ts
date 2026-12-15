import crypto from 'node:crypto';
import type {
  AgentIntelligenceCacheEntry,
  AgentIntelligenceCacheStats,
  EnterpriseClause,
  EnterpriseClauseCategory,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { getAgentContextualMemoryDigest } from './enterpriseMemory.ts';

// In-Memory Fast Cache Layer (RAM)
const memoryCacheStore = new Map<string, AgentIntelligenceCacheEntry>();
const memoryClausesStore = new Map<string, EnterpriseClause[]>();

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
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w)),
    ),
  ).slice(0, 16);
}

function computePromptHash(
  organizationId: string,
  agentId: string | null | undefined,
  modelId: string,
  normalized: string,
): string {
  const seed = `${organizationId}:${agentId || 'global'}:${modelId}:${normalized}`;
  return crypto.createHash('sha256').update(seed).digest('hex');
}

// ==================== 1. PERSISTENT & SEMANTIC CACHE ====================

export interface CacheLookupResult {
  hit: boolean;
  matchType?: 'exact' | 'semantic';
  entry?: AgentIntelligenceCacheEntry;
}

export async function lookupAgentIntelligenceCache(input: {
  organizationId: string;
  agentId?: string | null;
  modelId?: string;
  prompt: string;
}): Promise<CacheLookupResult> {
  const { organizationId, agentId, modelId, prompt } = input;
  if (!organizationId || organizationId === 'PLATFORM_ADMIN') {
    return { hit: false };
  }

  const normalized = normalizePrompt(prompt);
  if (!normalized || normalized.length < 5) {
    return { hit: false };
  }

  const effectiveModel = modelId || 'any';
  const hash = computePromptHash(organizationId, agentId, effectiveModel, normalized);

  // 1. Exact match in memory RAM
  const memoryKey = `${organizationId}:${hash}`;
  let ramEntry = memoryCacheStore.get(memoryKey);

  // If not found by hash (e.g. modelId was not passed in lookup), check for identical normalized prompt
  if (!ramEntry) {
    for (const cached of memoryCacheStore.values()) {
      if (
        cached.organizationId === organizationId &&
        (!cached.agentId || !agentId || cached.agentId === agentId) &&
        cached.normalizedPrompt === normalized
      ) {
        ramEntry = cached;
        break;
      }
    }
  }

  if (ramEntry) {
    ramEntry.hitCount += 1;
    ramEntry.lastHitAt = new Date().toISOString();
    // Fire-and-forget DB hit count update
    void updateCacheHitInDb(ramEntry.id, ramEntry.hitCount);
    return { hit: true, matchType: 'exact', entry: ramEntry };
  }

  // 2. Exact match in PostgreSQL / Supabase
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('agent_intelligence_cache')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('prompt_hash', hash)
        .maybeSingle();

      if (!error && data) {
        const entry: AgentIntelligenceCacheEntry = {
          id: data.id,
          organizationId: data.organization_id,
          agentId: data.agent_id,
          modelId: data.model_id,
          promptHash: data.prompt_hash,
          normalizedPrompt: data.normalized_prompt,
          responseText: data.response_text,
          tokensInput: data.tokens_input,
          tokensOutput: data.tokens_output,
          creditsSaved: Number(data.credits_saved || 0) + 1,
          hitCount: (data.hit_count || 1) + 1,
          similarityKeywords: data.similarity_keywords || [],
          scope: data.scope || 'agent',
          lastHitAt: new Date().toISOString(),
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        };
        memoryCacheStore.set(memoryKey, entry);
        void updateCacheHitInDb(entry.id, entry.hitCount);
        return { hit: true, matchType: 'exact', entry };
      }
    } catch {
      // Continue to semantic fallback
    }
  }

  // 3. Fast Semantic Keyword Similarity Match
  const queryKeywords = extractKeywords(normalized);
  if (queryKeywords.length >= 3) {
    // Check in memory entries for this org
    for (const cached of memoryCacheStore.values()) {
      if (
        cached.organizationId === organizationId &&
        (!cached.agentId || !agentId || cached.agentId === agentId)
      ) {
        const overlap = queryKeywords.filter((k) => cached.similarityKeywords.includes(k)).length;
        const similarity = overlap / Math.max(queryKeywords.length, cached.similarityKeywords.length);
        const lengthDiffRatio = Math.abs(normalized.length - cached.normalizedPrompt.length) / Math.max(normalized.length, 1);

        // Very high semantic confidence threshold: >= 85% keyword overlap and < 20% length diff
        if (similarity >= 0.85 && lengthDiffRatio < 0.2) {
          cached.hitCount += 1;
          cached.lastHitAt = new Date().toISOString();
          void updateCacheHitInDb(cached.id, cached.hitCount);
          return { hit: true, matchType: 'semantic', entry: cached };
        }
      }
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
      })
      .eq('id', cacheId);
  } catch {
    // Non-blocking
  }
}

export async function recordAgentIntelligenceCache(input: {
  organizationId: string;
  agentId?: string | null;
  modelId: string;
  prompt: string;
  responseText: string;
  tokensInput?: number;
  tokensOutput?: number;
  creditsCharged?: number;
  scope?: 'agent' | 'organization' | 'global';
}): Promise<AgentIntelligenceCacheEntry | null> {
  const { organizationId, agentId, modelId, prompt, responseText } = input;
  if (!organizationId || !responseText || responseText.length < 2) return null;

  const normalized = normalizePrompt(prompt);
  if (!normalized || normalized.length < 5) return null;

  const hash = computePromptHash(organizationId, agentId, modelId, normalized);
  const keywords = extractKeywords(normalized);

  const entry: AgentIntelligenceCacheEntry = {
    id: crypto.randomUUID(),
    organizationId,
    agentId: agentId || null,
    modelId,
    promptHash: hash,
    normalizedPrompt: normalized.slice(0, 1000),
    responseText,
    tokensInput: input.tokensInput || Math.ceil(prompt.length / 4),
    tokensOutput: input.tokensOutput || Math.ceil(responseText.length / 4),
    creditsSaved: input.creditsCharged || 1,
    hitCount: 1,
    similarityKeywords: keywords,
    scope: input.scope || 'agent',
    lastHitAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const memoryKey = `${organizationId}:${hash}`;
  memoryCacheStore.set(memoryKey, entry);

  // Prune memory cache if too large (keep up to 1000 items in RAM)
  if (memoryCacheStore.size > 1000) {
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
  for (const [key, entry] of memoryCacheStore.entries()) {
    if (entry.organizationId === organizationId) {
      if (!agentId || entry.agentId === agentId) {
        memoryCacheStore.delete(key);
        count++;
      }
    }
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      let query = admin.from('agent_intelligence_cache').delete().eq('organization_id', organizationId);
      if (agentId) {
        query = query.eq('agent_id', agentId);
      }
      await query;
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
  const local = Array.from(memoryCacheStore.values()).filter(
    (e) => e.organizationId === organizationId && (!agentId || e.agentId === agentId),
  );

  let allEntries = [...local];
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('agent_intelligence_cache')
        .select('*')
        .eq('organization_id', organizationId)
        .order('last_hit_at', { ascending: false })
        .limit(60);

      if (!error && Array.isArray(data)) {
        const byHash = new Map<string, AgentIntelligenceCacheEntry>(
          local.map((e) => [e.promptHash, e]),
        );
        for (const row of data) {
          if (!byHash.has(row.prompt_hash)) {
            byHash.set(row.prompt_hash, {
              id: row.id,
              organizationId: row.organization_id,
              agentId: row.agent_id,
              modelId: row.model_id,
              promptHash: row.prompt_hash,
              normalizedPrompt: row.normalized_prompt,
              responseText: row.response_text,
              tokensInput: row.tokens_input,
              tokensOutput: row.tokens_output,
              creditsSaved: Number(row.credits_saved || 0),
              hitCount: row.hit_count || 1,
              similarityKeywords: row.similarity_keywords || [],
              scope: row.scope || 'agent',
              lastHitAt: row.last_hit_at,
              createdAt: row.created_at,
              updatedAt: row.updated_at,
            });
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
      .slice(0, 15),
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
  const clause: EnterpriseClause = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    title: input.title.trim().slice(0, 160),
    category: input.category,
    content: input.content.trim(),
    priority: input.priority || 1,
    appliesToAllAgents: input.appliesToAllAgents !== false,
    assignedAgentIds: Array.from(new Set((input.assignedAgentIds || []).filter(Boolean))),
    isStrictEnforcement: input.isStrictEnforcement !== false,
    referenceDeliverableId: input.referenceDeliverableId || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const list = memoryClausesStore.get(input.organizationId) || [];
  list.unshift(clause);
  memoryClausesStore.set(input.organizationId, list);

  // Invalidate cache for this organization so agents pick up new directives immediately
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

  return clause;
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
  const summaryContent = [
    `MODÈLE DE RÉFÉRENCE VALIDÉ PAR LE PATRON (Livrable « ${safeTitle} » - Format .${input.format || 'doc'})`,
    `Agent auteur : ${input.agentName || 'Équipe'}`,
    `Directives d'application : Les futurs livrables similaires doivent obligatoirement reprendre la même rigueur, la même structure et les mêmes standards de qualité :`,
    safeContent.slice(0, 1800),
  ].join('\n\n');

  return createEnterpriseClause({
    organizationId: input.organizationId,
    title: `Livrable de Référence : ${safeTitle.slice(0, 120)}`,
    category: 'livrable_reference',
    content: summaryContent,
    priority: 1,
    appliesToAllAgents: !input.agentId,
    assignedAgentIds: input.agentId ? [input.agentId] : [],
    isStrictEnforcement: true,
    referenceDeliverableId: input.deliverableId || input.taskId || null,
  });
}

/**
 * Builds the comprehensive Grand RAG contextual prompt header:
 * 1. Strict Boss Directives & Clauses (Top Priority)
 * 2. Cultural & Ethical Standards
 * 3. Commercial & Pricing Bounds
 * 4. Gold Standard Deliverable Reference Excerpts
 * 5. Active Enterprise Memory (Meetings, Orders, Recent Tasks)
 */
export async function buildGrandRagContext(
  orgOrOptions?: string | { organizationId?: string; agentId?: string; queryHint?: string; queryText?: string },
  agentId?: string,
  queryHint?: string,
): Promise<string> {
  let organizationId: string | undefined;
  let effectiveAgentId: string | undefined;
  let effectiveQuery: string | undefined;

  if (typeof orgOrOptions === 'object' && orgOrOptions !== null) {
    organizationId = orgOrOptions.organizationId;
    effectiveAgentId = orgOrOptions.agentId;
    effectiveQuery = orgOrOptions.queryText || orgOrOptions.queryHint;
  } else {
    organizationId = orgOrOptions;
    effectiveAgentId = agentId;
    effectiveQuery = queryHint;
  }

  if (!organizationId || organizationId === 'PLATFORM_ADMIN') return '';

  const sections: string[] = [];

  try {
    const clauses = await listEnterpriseClauses(organizationId, { agentId });
    if (clauses.length > 0) {
      const strictRules = clauses.filter((c) => c.isStrictEnforcement && c.category === 'directive_patron');
      const pricingAndTerms = clauses.filter((c) => c.category === 'tarification_cgv');
      const ethicsAndStyle = clauses.filter((c) => c.category === 'style_communication' || c.category === 'charte_ethique');
      const goldStandards = clauses.filter((c) => c.category === 'livrable_reference');
      const processes = clauses.filter((c) => c.category === 'process_metier');

      sections.push('=== LE GRAND RAG : DIRECTIVES PATRONALES & CLAUSES OBLIGATOIRES ===');
      sections.push(
        'RÈGLE ABSOLUE POUR L’AGENT : Tu es un employé loyal et permanent de cette entreprise. Tu ne réponds JAMAIS comme une IA générique extérieure. Tu appliques scrupuleusement les clauses suivantes définies par ton dirigeant :',
      );

      if (strictRules.length > 0) {
        sections.push(
          '1. DIRECTIVES FERMES DE LA DIRECTION (Priorité Absolue) :',
          ...strictRules.map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 300)}`),
        );
      }

      if (pricingAndTerms.length > 0) {
        sections.push(
          '2. CLAUSES TARIFAIRES, CGV & NÉGOCIATION :',
          ...pricingAndTerms.map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 300)}`),
        );
      }

      if (ethicsAndStyle.length > 0) {
        sections.push(
          '3. IDENTITÉ, STYLE & DÉONTOLOGIE DE L’ENTREPRISE :',
          ...ethicsAndStyle.map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 260)}`),
        );
      }

      if (processes.length > 0) {
        sections.push(
          '4. PROCESSUS MÉTIERS INTERNES VALIDÉS :',
          ...processes.map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 260)}`),
        );
      }

      if (goldStandards.length > 0) {
        sections.push(
          '5. LIVRABLES DE RÉFÉRENCE VALIDÉS (Gold Standards - Modèles d’Excellence) :',
          ...goldStandards.slice(0, 2).map((c) => `  • [${c.title}] : ${c.content.replace(/\s+/g, ' ').slice(0, 450)}`),
        );
      }

      sections.push('=== FIN DES CLAUSES PATRONALES ===\n');
    }

    // Combine with meeting minutes & active task contextual memory
    const activeMemory = await getAgentContextualMemoryDigest(organizationId, agentId, queryHint);
    if (activeMemory) {
      sections.push(activeMemory);
    }
  } catch {
    // Non-blocking fallback
  }

  return sections.join('\n\n').slice(0, 4200);
}
