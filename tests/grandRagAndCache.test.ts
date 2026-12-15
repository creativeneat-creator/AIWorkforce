import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGrandRagContext,
  createEnterpriseClause,
  getAgentIntelligenceCacheStats,
  getGrandRagSignature,
  ingestDeliverableAsGoldStandard,
  listEnterpriseClauses,
  lookupAgentIntelligenceCache,
  purgeAgentIntelligenceCache,
  recordAgentIntelligenceCache,
  updateEnterpriseClause,
} from '../server/services/grandRagAndCacheService.ts';

test('Dual-Layer Intelligence Cache returns exact and semantic matches without extra credit spend', async () => {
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
    modelId: 'gemini-4-hydrogen',
    prompt,
  });
  assert.equal(miss.hit, false, 'First lookup must be a cache miss');

  // 2. Record response
  const recorded = await recordAgentIntelligenceCache({
    organizationId: orgId,
    agentId,
    modelId: 'gemini-4-hydrogen',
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
    modelId: 'gemini-4-hydrogen',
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
    modelId: 'gemini-4-hydrogen',
    prompt: '  Quelles sont nos conditions de règlement et délais de paiement standard ?   ',
  });
  assert.equal(hitNormalized.hit, true, 'Normalized prompt must hit');
  assert.equal(hitNormalized.entry?.responseText, response);

  // 5. Semantic match on close rephrasing
  const hitSemantic = await lookupAgentIntelligenceCache({
    organizationId: orgId,
    agentId,
    modelId: 'gemini-4-hydrogen',
    prompt: 'Quelles sont nos conditions de reglement et delais de paiement standards ?',
  });
  assert.equal(hitSemantic.hit, true, 'Close semantic phrasing must hit');

  // 6. Check stats (creditsSaved should NOT grow quadratically)
  const stats = await getAgentIntelligenceCacheStats(orgId);
  assert.ok(stats.totalEntries >= 1);
  assert.ok(stats.totalHits >= 3);
  assert.ok(stats.totalTokensSaved > 0);
  assert.equal(stats.totalCreditsSaved, stats.totalHits * 1.0);
});

test('Cache strictly isolates tenants and users', async () => {
  const orgA = 'test-org-iso-a';
  const orgB = 'test-org-iso-b';
  await purgeAgentIntelligenceCache(orgA);
  await purgeAgentIntelligenceCache(orgB);

  await recordAgentIntelligenceCache({
    organizationId: orgA,
    agentId: 'agent-1',
    userId: 'user-patron-1',
    modelId: 'gemini-4-hydrogen',
    prompt: 'Quel est notre budget prévisionnel annuel confidentiel ?',
    responseText: 'Budget confidentiel Org A : 1.2M EUR.',
    creditsCharged: 1,
  });

  const crossOrgMiss = await lookupAgentIntelligenceCache({
    organizationId: orgB,
    agentId: 'agent-1',
    userId: 'user-patron-1',
    modelId: 'gemini-4-hydrogen',
    prompt: 'Quel est notre budget prévisionnel annuel confidentiel ?',
  });
  assert.equal(crossOrgMiss.hit, false, 'Different organization must never hit another tenant cache');

  const sameUserHit = await lookupAgentIntelligenceCache({
    organizationId: orgA,
    agentId: 'agent-1',
    userId: 'user-patron-1',
    modelId: 'gemini-4-hydrogen',
    prompt: 'Quel est notre budget prévisionnel annuel confidentiel ?',
  });
  assert.equal(sameUserHit.hit, true, 'Same organization & user must hit cache');
});

test('Grand RAG enforces 3-tier hierarchy and invalidates cache on directive update', async () => {
  const orgId = 'test-org-rag-002';
  await purgeAgentIntelligenceCache(orgId);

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

  // 3. Build Grand RAG context with Tier 1 role + Tier 2 directives
  const ragContext = await buildGrandRagContext({
    organizationId: orgId,
    agentId: 'any-agent',
    agentRole: 'Directeur Commercial',
    queryText: 'Je souhaite accorder une remise de 15% au client.',
  });

  assert.ok(ragContext.length > 0, 'Grand RAG must produce context string');
  assert.ok(ragContext.includes('PALIER 1 (SOCLE MÉTIER)'));
  assert.ok(ragContext.includes('Directeur Commercial'));
  assert.ok(ragContext.includes('Plafond strict de remise commerciale'));
  assert.ok(ragContext.includes('LE GRAND RAG'));

  // 4. Record cached answer, then update clause -> cache MUST auto-invalidate and signature MUST bump
  const sigBefore = getGrandRagSignature(orgId);
  await recordAgentIntelligenceCache({
    organizationId: orgId,
    agentId: 'any-agent',
    modelId: 'gemini-4-hydrogen',
    prompt: 'Quelle est notre remise commerciale maximale autorisée ?',
    responseText: 'Maximum 8%.',
    creditsCharged: 1,
  });

  const updated = await updateEnterpriseClause(orgId, directive.id, {
    content: 'Toute remise commerciale supérieure à 5% est strictement interdite.',
  });
  assert.ok(updated?.content.includes('5%'));
  const sigAfter = getGrandRagSignature(orgId);
  assert.notEqual(sigBefore, sigAfter, 'RAG signature must advance after clause modification');

  const staleMiss = await lookupAgentIntelligenceCache({
    organizationId: orgId,
    agentId: 'any-agent',
    modelId: 'gemini-4-hydrogen',
    prompt: 'Quelle est notre remise commerciale maximale autorisée ?',
  });
  assert.equal(staleMiss.hit, false, 'Updating a clause must purge stale intelligence cache entries');
});

test('Gold Standard deliverable auto-ingestion creates deduplicated reference model in Grand RAG', async () => {
  const orgId = 'test-org-gold-003';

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

  // Re-ingesting same taskId must deduplicate rather than duplicate
  const dup = await ingestDeliverableAsGoldStandard({
    organizationId: orgId,
    deliverableTitle: 'Devis Type Travaux Rénovation BTP 2026',
    deliverableContent: 'Devis n°2026-BTP-01. Acompte 30% obligatoire à la signature. TVA 10% selon attestation.',
    agentId: 'agent-btp-01',
    agentName: 'Marc Lefèvre',
    taskId: 'task-9988',
  });
  assert.equal(dup.id, gold.id, 'Same referenceDeliverableId must deduplicate cleanly');

  // Context should include Gold Standard reference in Tier 3B
  const ragContext = await buildGrandRagContext({
    organizationId: orgId,
    agentId: 'agent-btp-01',
    queryText: 'rédige un devis travaux rénovation',
  });

  assert.ok(ragContext.includes('LIVRABLES DE RÉFÉRENCE VALIDÉS'));
  assert.ok(ragContext.includes('Devis Type Travaux Rénovation BTP 2026'));
});
