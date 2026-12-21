import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { SemanticSearchHit } from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { getNextGenEconomyPolicy, resolveOrganizationGeminiKey } from './economyPolicy.ts';

interface VectorChunkRecord {
  id: string;
  organizationId: string;
  sourceType: SemanticSearchHit['sourceType'];
  sourceRefId: string;
  title: string;
  chunkText: string;
  embeddingVector: number[];
  vectorBackend: SemanticSearchHit['vectorBackend'];
  updatedAt: string;
}

const memVectorStore = new Map<string, VectorChunkRecord[]>();
const queryEmbeddingCache = new Map<
  string,
  { vector: number[]; backend: SemanticSearchHit['vectorBackend']; cachedAt: number }
>();
const QUERY_CACHE_TTL_MS = 30 * 60 * 1000;

function computeLocalSparseVector(text: string, dims = 128): number[] {
  const vec = new Array<number>(dims).fill(0);
  const clean = (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
  const tokens = clean.split(/\s+/).filter((t) => t.length >= 2);
  for (const tok of tokens) {
    const h = crypto.createHash('sha1').update(tok).digest();
    const bucket = h.readUInt16BE(0) % dims;
    const sign = h[2] % 2 === 0 ? 1 : -1;
    vec[bucket] += sign;
    for (let i = 0; i <= tok.length - 3; i++) {
      const tri = tok.slice(i, i + 3);
      const th = crypto.createHash('sha1').update(tri).digest();
      vec[th.readUInt16BE(0) % dims] += 0.5;
    }
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export async function generateSemanticEmbedding(
  text: string,
  options?: {
    organizationId?: string;
    mode?: 'auto' | 'eco' | 'premium';
  },
): Promise<{
  vector: number[];
  backend: SemanticSearchHit['vectorBackend'];
  cacheHit?: boolean;
  billingMode: 'eco_zero_cost' | 'byom_zero_cost' | 'paid_credits';
}> {
  const clean = (text || '').trim().slice(0, 6000);
  const requestedMode = options?.mode || 'auto';

  if (requestedMode === 'eco') {
    return {
      vector: computeLocalSparseVector(clean),
      backend: 'hybrid-lexical-sparse',
      billingMode: 'eco_zero_cost',
    };
  }

  let allowGeminiEmbedding = requestedMode === 'premium';
  let personalOrServerKey = (process.env.GEMINI_API_KEY || '').trim();
  let keySource: 'user_byom_vault' | 'platform_server' | 'none' = personalOrServerKey ? 'platform_server' : 'none';

  if (options?.organizationId) {
    const [resolvedKey, policy] = await Promise.all([
      resolveOrganizationGeminiKey(options.organizationId),
      getNextGenEconomyPolicy(options.organizationId),
    ]);
    personalOrServerKey = resolvedKey.apiKey;
    keySource = resolvedKey.source;
    if (requestedMode === 'auto') {
      allowGeminiEmbedding = !policy.isFreePlan || policy.hasPersonalGeminiByomKey;
    } else if (requestedMode === 'premium') {
      allowGeminiEmbedding =
        policy.hasPersonalGeminiByomKey || !policy.isFreePlan || policy.availableCredits > 0;
    }
  }

  if (allowGeminiEmbedding && personalOrServerKey && clean) {
    const cacheKey = `${options?.organizationId || 'global'}:${crypto.createHash('sha1').update(clean.toLowerCase()).digest('hex')}`;
    const cached = queryEmbeddingCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < QUERY_CACHE_TTL_MS) {
      return {
        vector: cached.vector,
        backend: cached.backend,
        cacheHit: true,
        billingMode: keySource === 'user_byom_vault' ? 'byom_zero_cost' : 'eco_zero_cost',
      };
    }

    try {
      const ai = new GoogleGenAI({
        apiKey: personalOrServerKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const resp = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: clean,
      });
      const values = resp?.embeddings?.[0]?.values;
      if (Array.isArray(values) && values.length > 0) {
        if (queryEmbeddingCache.size > 400) {
          const firstKey = queryEmbeddingCache.keys().next().value;
          if (firstKey) queryEmbeddingCache.delete(firstKey);
        }
        queryEmbeddingCache.set(cacheKey, {
          vector: values,
          backend: 'gemini-embedding-2',
          cachedAt: Date.now(),
        });
        return {
          vector: values,
          backend: 'gemini-embedding-2',
          cacheHit: false,
          billingMode: keySource === 'user_byom_vault' ? 'byom_zero_cost' : 'paid_credits',
        };
      }
    } catch {
      // Fallback transparently to deterministic hybrid sparse vector
    }
  }

  return {
    vector: computeLocalSparseVector(clean),
    backend: 'hybrid-lexical-sparse',
    billingMode: 'eco_zero_cost',
  };
}

export async function indexDocumentVectorChunk(input: {
  organizationId: string;
  sourceType: SemanticSearchHit['sourceType'];
  sourceRefId: string;
  title: string;
  chunkText: string;
  mode?: 'auto' | 'eco' | 'premium';
}): Promise<VectorChunkRecord & { billingMode: 'eco_zero_cost' | 'byom_zero_cost' | 'paid_credits' }> {
  const { vector, backend, billingMode } = await generateSemanticEmbedding(
    `${input.title}\n${input.chunkText}`,
    { organizationId: input.organizationId, mode: input.mode || 'auto' },
  );
  const record: VectorChunkRecord = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    sourceType: input.sourceType,
    sourceRefId: input.sourceRefId,
    title: input.title.trim().slice(0, 180),
    chunkText: input.chunkText.trim().slice(0, 4000),
    embeddingVector: vector,
    vectorBackend: backend,
    updatedAt: new Date().toISOString(),
  };

  const list = memVectorStore.get(input.organizationId) || [];
  const filtered = list.filter((c) => c.sourceRefId !== input.sourceRefId);
  filtered.unshift(record);
  memVectorStore.set(input.organizationId, filtered.slice(0, 150));

  // Avoid filling Postgres disk with raw embedding float arrays unless explicitly enabled.
  if (process.env.ENABLE_DB_VECTOR_PERSIST === 'true') {
    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        await admin
          .from('rag_vector_embeddings')
          .delete()
          .eq('organization_id', record.organizationId)
          .eq('source_ref_id', record.sourceRefId);
        const { error } = await admin.from('rag_vector_embeddings').insert({
          id: record.id,
          organization_id: record.organizationId,
          source_type: record.sourceType,
          source_ref_id: record.sourceRefId,
          title: record.title,
          chunk_text: record.chunkText,
          embedding_vector: record.embeddingVector,
          vector_backend: record.vectorBackend,
          updated_at: record.updatedAt,
        });
        if (error && !isMissingSchemaTableError(error)) {
          // non-blocking
        }
      } catch {
        // non-blocking
      }
    }
  }

  return { ...record, billingMode };
}

export async function searchSemanticRagVectors(input: {
  organizationId: string;
  queryText: string;
  topK?: number;
  mode?: 'auto' | 'eco' | 'premium';
}): Promise<SemanticSearchHit[]> {
  const { organizationId, queryText, topK = 6, mode = 'auto' } = input;
  if (!organizationId || !queryText.trim()) return [];

  const qEmbed = await generateSemanticEmbedding(queryText, { organizationId, mode });
  const local = memVectorStore.get(organizationId) || [];
  const candidates = new Map<string, VectorChunkRecord>(local.map((c) => [c.sourceRefId || c.id, c]));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('rag_vector_embeddings')
        .select('*')
        .eq('organization_id', organizationId)
        .order('updated_at', { ascending: false })
        .limit(120);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const ref = String(row.source_ref_id || row.id);
          if (!candidates.has(ref)) {
            candidates.set(ref, {
              id: String(row.id),
              organizationId: String(row.organization_id),
              sourceType: row.source_type as SemanticSearchHit['sourceType'],
              sourceRefId: ref,
              title: String(row.title || ''),
              chunkText: String(row.chunk_text || ''),
              embeddingVector: Array.isArray(row.embedding_vector) ? row.embedding_vector.map(Number) : [],
              vectorBackend: (row.vector_backend || 'hybrid-lexical-sparse') as SemanticSearchHit['vectorBackend'],
              updatedAt: String(row.updated_at || new Date().toISOString()),
            });
          }
        }
      }
    } catch {
      // fallback to memory
    }
  }

  const hits: SemanticSearchHit[] = [];
  for (const item of candidates.values()) {
    let score = 0;
    if (
      item.embeddingVector.length > 0 &&
      item.embeddingVector.length === qEmbed.vector.length
    ) {
      score = cosineSimilarity(qEmbed.vector, item.embeddingVector);
    } else {
      // Cross-backend sparse fallback if chunk was stored with another vector dimensionality
      const a = computeLocalSparseVector(queryText);
      const b = computeLocalSparseVector(`${item.title} ${item.chunkText}`);
      score = cosineSimilarity(a, b);
    }
    hits.push({
      id: item.id,
      sourceType: item.sourceType,
      title: item.title,
      excerpt: item.chunkText.slice(0, 320),
      similarityScore: Number(Math.max(0, Math.min(1, score)).toFixed(4)),
      vectorBackend: item.vectorBackend,
    });
  }

  return hits
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, topK);
}
