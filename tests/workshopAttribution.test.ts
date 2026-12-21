import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STUDIO_PRICING_MATRIX,
  DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
  detectStudioDomainFromAgent,
  getAssignableWorkshopsForParticipants,
  getStudioDomainsForParticipants,
  normalizeWorkshopAttributionMatrix,
  resolveAgentWorkshops,
  type StudioPricingMatrix,
} from '../src/shared/verticalStudios.ts';
import { computeUnlockedRoleCapabilities } from '../src/shared/roleIntelligence.ts';
import {
  extractStorefrontNeedAnalysis,
  shouldShowLocalStorefrontInChatToolbar,
  shouldShowLocalStorefrontOnMessage,
} from '../src/lib/whatsadsContextDetector.ts';
import type { AgentRecord, DeskChatMessage, DeskChatThread } from '../src/shared/types.ts';

function makeAgent(partial: Partial<AgentRecord> = {}): AgentRecord {
  return {
    id: partial.id || 'ag-test-1',
    organizationId: partial.organizationId || 'org-1',
    name: partial.name || 'Agent Test',
    roleTitle: partial.roleTitle || 'Employé Polyvalent',
    department: partial.department || 'Opérations',
    professionId: partial.professionId ?? null,
    missionSummary: partial.missionSummary || 'Aide au quotidien.',
    autonomyLevel: partial.autonomyLevel ?? 2,
    riskCeiling: partial.riskCeiling || 'A',
    preferredModelTier: partial.preferredModelTier || 'fast',
    status: partial.status || 'active',
    avatarConfig: partial.avatarConfig || {
      style: '2D',
      accentColor: '#2563eb',
    },
    agentOsMemory: partial.agentOsMemory || {
      facts: [],
      procedures: [],
      preferences: [],
    },
    version: partial.version ?? 1,
    createdAt: partial.createdAt || '2026-01-01T00:00:00.000Z',
  };
}

function makeMessage(partial: Partial<DeskChatMessage>): DeskChatMessage {
  return {
    id: partial.id || 'msg-1',
    threadId: partial.threadId || 'th-1',
    senderType: partial.senderType || 'user',
    senderName: partial.senderName || 'Utilisateur',
    content: partial.content || '',
    attachments: partial.attachments || [],
    deliverableFiles: partial.deliverableFiles,
    taskIds: partial.taskIds || [],
    createdAt: partial.createdAt || '2026-04-01T10:00:00.000Z',
  };
}

function makeThread(partial: Partial<DeskChatThread>): DeskChatThread {
  return {
    id: partial.id || 'th-1',
    organizationId: partial.organizationId || 'org-1',
    type: partial.type || 'direct',
    title: partial.title || 'Discussion',
    participantAgentIds: partial.participantAgentIds || ['ag-test-1'],
    interactionMode: partial.interactionMode || 'enterprise_employee',
    messages: partial.messages || [],
    tasks: partial.tasks || [],
    createdAt: partial.createdAt || '2026-04-01T10:00:00.000Z',
    updatedAt: partial.updatedAt || '2026-04-01T10:00:00.000Z',
  };
}

test('Léa Répétitrice never gets Atelier Mode 3D & Beauté even with "en mode libre" text', () => {
  const lea = makeAgent({
    id: 'ag-lea',
    name: 'Léa Répétitrice',
    roleTitle: 'Tutrice Pédagogique Adaptative',
    department: 'Apprentissage',
    professionId: 'repetiteur_scolaire',
    missionSummary:
      'Exécute vos demandes à la lettre en mode libre et vérifie les devoirs de mathématiques.',
  });

  assert.equal(detectStudioDomainFromAgent(lea), null);
  const res = resolveAgentWorkshops(lea, DEFAULT_STUDIO_PRICING_MATRIX, {
    organizationId: 'org-1',
    planTier: 'free',
  });
  assert.deepEqual(res.studioDomains, []);
  assert.ok(res.workshops.includes('tutor_pedagogical'));
  assert.equal(res.workshops.includes('fashion'), false);

  const unlocked = computeUnlockedRoleCapabilities([lea], false, DEFAULT_STUDIO_PRICING_MATRIX, {
    organizationId: 'org-1',
    planTier: 'free',
  });
  assert.equal(unlocked.canTutor, true);
  assert.deepEqual(unlocked.unlockedVerticalDomains, []);
});

test('Multi-role and meeting threads dynamically resolve 0, 1, or N workshops across all roles', () => {
  const tailor = makeAgent({
    id: 'ag-tailor',
    name: 'Amina',
    roleTitle: 'Styliste Modéliste & Couturière Pagne 3D',
    department: 'Mode & Artisanat',
  });
  const architect = makeAgent({
    id: 'ag-arch',
    name: 'Koffi BTP',
    roleTitle: 'Conducteur de Travaux BTP',
    department: 'BTP & Génie Civil',
  });
  const accountant = makeAgent({
    id: 'ag-compta',
    name: 'Paul Expert-Comptable',
    roleTitle: 'Comptable OHADA & Fiscaliste',
    department: 'Finance & Comptabilité',
  });

  assert.deepEqual(
    getStudioDomainsForParticipants([accountant], DEFAULT_STUDIO_PRICING_MATRIX, {
      organizationId: 'org-1',
      planTier: 'pro',
      surface: 'chat',
    }),
    [],
  );

  const singleDomains = getStudioDomainsForParticipants([tailor], DEFAULT_STUDIO_PRICING_MATRIX, {
    organizationId: 'org-1',
    planTier: 'pro',
    surface: 'chat',
  });
  assert.deepEqual(singleDomains, ['fashion']);

  const meetingDomains = getStudioDomainsForParticipants(
    [tailor, architect, accountant],
    DEFAULT_STUDIO_PRICING_MATRIX,
    {
      organizationId: 'org-1',
      planTier: 'pro',
      surface: 'chat',
    },
  );
  assert.deepEqual(meetingDomains, ['fashion', 'btp_painting']);
});

test('Admin attribution hierarchy respects agent_exception > org_exception > role_rule > department_rule > auto', () => {
  const targetAgent = makeAgent({
    id: 'ag-custom-role',
    organizationId: 'org-vip',
    name: 'Brice Conseiller',
    roleTitle: 'Conseiller Commercial Terrain',
    department: 'Ventes Marketing',
    professionId: 'commercial_terrain',
  });

  const matrixWithDeptAndRole: StudioPricingMatrix = {
    ...DEFAULT_STUDIO_PRICING_MATRIX,
    workshopAttribution: normalizeWorkshopAttributionMatrix({
      ...DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
      departmentRules: {
        'ventes marketing': {
          mode: 'custom',
          workshops: ['local_storefront', 'creative_studio'],
          visibility: {
            showInChatToolbar: true,
            showInSidebar: true,
            allowAgentSuggestion: true,
            minPlanTier: 'free',
          },
        },
      },
      roleRules: {
        commercial_terrain: {
          mode: 'custom',
          workshops: ['local_storefront', 'btp_painting'],
          visibility: {
            showInChatToolbar: true,
            showInSidebar: false,
            allowAgentSuggestion: true,
            minPlanTier: 'free',
          },
        },
      },
    }),
  };

  // Role rule overrides department rule
  const roleRes = resolveAgentWorkshops(targetAgent, matrixWithDeptAndRole, {
    organizationId: 'org-vip',
    planTier: 'pro',
  });
  assert.equal(roleRes.source, 'role_rule');
  assert.deepEqual(roleRes.workshops, ['local_storefront', 'btp_painting']);
  assert.deepEqual(roleRes.studioDomains, ['btp_painting']);
  assert.equal(roleRes.visibility.showInSidebar, false);

  // Org exception overrides role rule
  const matrixWithOrg: StudioPricingMatrix = {
    ...matrixWithDeptAndRole,
    workshopAttribution: normalizeWorkshopAttributionMatrix({
      ...matrixWithDeptAndRole.workshopAttribution!,
      orgExceptions: {
        'org-vip': {
          mode: 'custom',
          workshops: ['seo_studio', 'local_storefront'],
          visibility: {
            showInChatToolbar: true,
            showInSidebar: true,
            allowAgentSuggestion: true,
            minPlanTier: 'free',
          },
        },
      },
    }),
  };
  const orgRes = resolveAgentWorkshops(targetAgent, matrixWithOrg, {
    organizationId: 'org-vip',
    planTier: 'pro',
  });
  assert.equal(orgRes.source, 'org_exception');
  assert.deepEqual(orgRes.workshops, ['seo_studio', 'local_storefront']);

  // Agent exception with mode 'none' blocks workshops completely
  const matrixWithAgentBlock: StudioPricingMatrix = {
    ...matrixWithOrg,
    workshopAttribution: normalizeWorkshopAttributionMatrix({
      ...matrixWithOrg.workshopAttribution!,
      agentExceptions: {
        'ag-custom-role': {
          mode: 'none',
          workshops: [],
          visibility: {
            showInChatToolbar: false,
            showInSidebar: false,
            allowAgentSuggestion: false,
            minPlanTier: 'free',
          },
          note: 'Désactivé manuellement',
        },
      },
    }),
  };
  const blockedRes = resolveAgentWorkshops(targetAgent, matrixWithAgentBlock, {
    organizationId: 'org-vip',
    planTier: 'pro',
  });
  assert.equal(blockedRes.source, 'agent_exception');
  assert.equal(blockedRes.mode, 'none');
  assert.deepEqual(blockedRes.workshops, []);
  assert.deepEqual(
    getAssignableWorkshopsForParticipants([targetAgent], matrixWithAgentBlock, {
      organizationId: 'org-vip',
      planTier: 'pro',
      surface: 'chat',
    }),
    [],
  );
});

test('minPlanTier gates attributed workshops when tenant plan is lower', () => {
  const devAgent = makeAgent({
    id: 'ag-dev',
    roleTitle: 'Développeur Full-Stack',
    department: 'Tech & Développement',
  });
  const gatedMatrix: StudioPricingMatrix = {
    ...DEFAULT_STUDIO_PRICING_MATRIX,
    workshopAttribution: normalizeWorkshopAttributionMatrix({
      ...DEFAULT_WORKSHOP_ATTRIBUTION_MATRIX,
      roleRules: {
        'developpeur full stack': {
          mode: 'custom',
          workshops: ['dev_studio', 'creative_studio'],
          visibility: {
            showInChatToolbar: true,
            showInSidebar: true,
            allowAgentSuggestion: true,
            minPlanTier: 'business',
          },
        },
      },
    }),
  };

  const freeRes = resolveAgentWorkshops(devAgent, gatedMatrix, { planTier: 'free' });
  assert.equal(freeRes.lockedByPlan, true);
  assert.deepEqual(freeRes.workshops, []);

  const businessRes = resolveAgentWorkshops(devAgent, gatedMatrix, { planTier: 'business' });
  assert.equal(businessRes.lockedByPlan, false);
  assert.deepEqual(businessRes.workshops, ['dev_studio', 'creative_studio']);
});

test('Local storefront (Vitrine Locale) chat detector supports enterprises & individuals while suppressing pure school threads', () => {
  const lea = makeAgent({
    id: 'ag-lea',
    name: 'Léa Répétitrice',
    roleTitle: 'Tutrice Pédagogique Adaptative',
    department: 'Éducation',
    professionId: 'repetiteur_scolaire',
  });

  const pureSchoolThread = makeThread({
    id: 'th-school',
    title: 'Révision Maths 3e',
    interactionMode: 'tutor_pedagogical',
    participantAgentIds: ['ag-lea'],
    messages: [
      makeMessage({
        id: 'm1',
        threadId: 'th-school',
        senderType: 'user',
        content: 'Aide-moi à résoudre cette équation du second degré pour mon devoir de maths.',
      }),
    ],
  });

  assert.equal(shouldShowLocalStorefrontInChatToolbar(pureSchoolThread, lea, '', false), false);

  const individualSellingThread = makeThread({
    id: 'th-sell',
    title: 'Vendre mes gâteaux et cours particuliers',
    interactionMode: 'tutor_pedagogical',
    participantAgentIds: ['ag-lea'],
    messages: [
      makeMessage({
        id: 'm1',
        threadId: 'th-sell',
        senderType: 'user',
        content:
          'Je suis particulier à Abidjan et je veux vendre mes gâteaux ou donner des cours payants sur WhatsApp avec une vitrine locale.',
      }),
    ],
  });

  assert.equal(
    shouldShowLocalStorefrontInChatToolbar(individualSellingThread, lea, '', false),
    true,
  );

  const agentOfferMsg = makeMessage({
    id: 'm2',
    threadId: 'th-sell',
    senderType: 'agent',
    content:
      "Voici votre fiche produit prête pour vendre vos gâteaux sur WhatsApp. Cliquez sur « Publier sur ma Vitrine Locale » pour prendre vos commandes locales.",
  });
  const enrichedSellingThread = makeThread({
    ...individualSellingThread,
    messages: [...individualSellingThread.messages, agentOfferMsg],
  });

  assert.equal(shouldShowLocalStorefrontOnMessage(agentOfferMsg, enrichedSellingThread, lea, true), true);

  const analysis = extractStorefrontNeedAnalysis({
    thread: enrichedSellingThread,
    primaryAgent: lea,
    organizationName: 'Démo Particulier',
    focusMessage: agentOfferMsg,
  });
  assert.equal(analysis.isIndividualContext, true);
  assert.equal(analysis.suggestedCategory, 'Restauration & Pâtisserie');
});
