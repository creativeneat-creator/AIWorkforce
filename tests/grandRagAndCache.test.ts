import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGrandRagContext,
  createEnterpriseClause,
  getAgentIntelligenceCacheStats,
  ingestDeliverableAsGoldStandard,
  listEnterpriseClauses,
  lookupAgentIntelligenceCache,
  purgeAgentIntelligenceCache,
  recordAgentIntelligenceCache,
} from '../server/services/grandRagAndCacheService.ts';

test('Dual-Layer Intelligence Cache returns exact match and increments hit count without token spend', async () => {
  const orgId = 'test-org-cache-001';
  const agentId = 'agent-accounting-01';
  const prompt = 'Quelles sont nos conditions de règlement et délais de paiement standard ?';
  const response = 'Nos conditions standard prévoient un paiement à 30 jours fin de mois avec 30% d’acompte.';

  // Purge clean start
  await purgeAgentIntelligenceCache(orgId);

  // 1. First lookup: should miss
  const miss = await lookupAgentIntelligenceCache({
    organizationId: orgId,
    agentId,
    prompt,
  });
  assert.equal(miss.hit, false, 'First lookup must be a cache miss');

  // 2. Record response
  const recorded = await recordAgentIntelligenceCache({
    organizationId: orgId,
    agentId,
    modelId: 'gemini-2.5-flash',
    prompt,
    responseText: response,
    tokensInput: 45,
    tokensOutput: 32,
    creditsCharged: 1.0,
    scope: 'agent',
  });
  assert.ok(recorded?.promptHash, 'Recorded entry must have SHA-256 promptHash');
  assert.equal(recorded?.responseText, response);

  // 3. Second lookup with exact prompt: should hit
  const hit = await lookupAgentIntelligenceCache({
    organizationId: orgId,
    agentId,
    prompt,
  });
  assert.equal(hit.hit, true, 'Second lookup must be a cache hit');
  assert.equal(hit.entry?.responseText, response);
  assert.equal(hit.matchType, 'exact');
  assert.equal(hit.entry?.hitCount, 2);

  // 4. Third lookup with slight punctuation/spacing difference: should match normalized exact hash
  const hitNormalized = await lookupAgentIntelligenceCache({
    organizationId: orgId,
    agentId,
    prompt: '  Quelles sont nos conditions de règlement et délais de paiement standard ?   ',
  });
  assert.equal(hitNormalized.hit, true, 'Normalized prompt must hit');
  assert.equal(hitNormalized.entry?.responseText, response);

  // 5. Check stats
  const stats = await getAgentIntelligenceCacheStats(orgId);
  assert.ok(stats.totalEntries >= 1);
  assert.ok(stats.totalHits >= 2);
  assert.ok(stats.totalTokensSaved > 0);
  assert.ok(stats.totalCreditsSaved > 0);
});

test('Grand RAG creates enterprise clauses and injects them into system prompt context', async () => {
  const orgId = 'test-org-rag-002';

  // 1. Create boss directive
  const directive = await createEnterpriseClause({
    organizationId: orgId,
    title: 'Plafond strict de remise commerciale',
    category: 'tarification_cgv',
    content: 'Toute remise commerciale supérieure à 8% est strictement interdite sans accord écrit préalable de la direction.',
    priority: 1,
    isStrictEnforcement: true,
    appliesToAllAgents: true,
  });
  assert.ok(directive.id);
  assert.equal(directive.isStrictEnforcement, true);

  // 2. List clauses
  const clauses = await listEnterpriseClauses(orgId);
  assert.ok(clauses.length >= 1);
  assert.equal(clauses[0].title, 'Plafond strict de remise commerciale');

  // 3. Build Grand RAG context for agent
  const ragContext = await buildGrandRagContext({
    organizationId: orgId,
    agentId: 'any-agent',
    queryText: 'Je souhaite accorder une remise de 15% au client.',
  });

  assert.ok(ragContext.length > 0, 'Grand RAG must produce context string');
  assert.ok(ragContext.includes('Plafond strict de remise commerciale'));
  assert.ok(ragContext.includes('LE GRAND RAG'));
  assert.ok(ragContext.includes('DIRECTIVES PATRONALES'));
});

test('Gold Standard deliverable auto-ingestion creates reference model in Grand RAG', async () => {
  const orgId = 'test-org-gold-003';

  // Ingest approved deliverable
  const gold = await ingestDeliverableAsGoldStandard({
    organizationId: orgId,
    deliverableTitle: 'Devis Type Travaux Rénovation BTP 2026',
    deliverableContent: 'Devis n°2026-BTP-01. Acompte 30% obligatoire à la signature. TVA 10% selon attestation.',
    agentId: 'agent-btp-01',
    agentName: 'Marc Lefèvre',
    taskId: 'task-9988',
  });

  assert.ok(gold.id);
  assert.equal(gold.category, 'livrable_reference');

  // Context should include Gold Standard reference
  const ragContext = await buildGrandRagContext({
    organizationId: orgId,
    agentId: 'agent-btp-01',
    queryText: 'rédige un devis travaux',
  });

  assert.ok(ragContext.includes('LIVRABLES DE RÉFÉRENCE VALIDÉS'));
  assert.ok(ragContext.includes('Devis Type Travaux Rénovation BTP 2026'));
});
