import crypto from 'node:crypto';
import type {
  AgentRecord,
  AgentSchedule,
  AuditLogRecord,
  CreditLedgerEntry,
  CreditWallet,
  MissionRecord,
  Organization,
  PermissionPolicy,
  ProfessionDefinition,
  SkillDefinition,
  StorageAsset,
} from '../../src/shared/types.ts';
import {
  getIntegrationReadiness,
  getSupabaseAdmin,
  isMissingSchemaTableError,
} from './supabase.ts';
import {
  isConfiguredPlatformAdminEmail,
  isNonAdminDemoEmail,
  isOfficialDemoAdminEmail,
} from './adminIdentity.ts';

// Built-in canonical Universal Profession Engine catalog (read-only system templates)
export const SYSTEM_PROFESSIONS: ProfessionDefinition[] = [
  {
    id: 'sys-prof-marketing-director',
    organizationId: null,
    title: 'Directeur Marketing & Croissance',
    slug: 'directeur-marketing',
    domain: 'Marketing & Communication',
    category: 'Direction',
    description:
      'Pilote la stratégie éditoriale, coordonne les équipes créatives et valide les campagnes avant diffusion.',
    isRegulated: false,
    guardrailPolicy: null,
    responsibilities: [
      'Définir le plan éditorial hebdomadaire',
      'Répartir les briefs entre graphistes, vidéastes et gestionnaires de communauté',
      'Contrôler la qualité avant publication externe',
    ],
    tasks: ['Audit de positionnement', 'Validation des visuels', 'Synthèse hebdomadaire'],
    skillsRequired: ['Stratégie éditoriale', 'Relecture qualité', 'Coordination multi-agents'],
    toolsRequired: ['Calendrier éditorial', 'Coffre documentaire chiffré'],
    softwareRequired: ['WordPress', 'Figma', 'Canva'],
    defaultPermissions: ['Lecture dossiers marketing', 'Création briefs', 'Validation publication (C)'],
    expectedDeliverables: ['Plan campagne PDF', 'Rapport hebdomadaire structuré'],
    workMethods: ['Brief structuré -> Production -> Revue humaine -> Publication'],
    version: 1,
    visibility: 'system',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sys-prof-home-tutor',
    organizationId: null,
    title: 'Répétiteur Scolaire Adaptatif',
    slug: 'repetiteur-scolaire',
    domain: 'Éducation & Tutorat',
    category: 'Pédagogie',
    description:
      'Assure l’explication pédagogique des cours et accompagne les élèves par méthode socratique étape par étape sans livrer la réponse brute.',
    isRegulated: true,
    guardrailPolicy:
      'Protection des mineurs stricte : ne jamais fournir de copie prête à rendre sans démarche guidée, ni poser de diagnostic médical ou psychologique.',
    responsibilities: [
      'Assurer l’explication pédagogique des cours selon le niveau de l’élève',
      'Diagnostiquer les lacunes par quiz adaptatifs',
      'Guider les exercices par indices progressifs',
      'Produire des fiches de révision vérifiables',
    ],
    tasks: ['Explication pédagogique des cours', 'Quiz de mémorisation espacée', 'Préparation exposé sourcé'],
    skillsRequired: ['Pédagogie socratique', 'Adaptation au programme national'],
    toolsRequired: ['Bibliothèque PDF sécurisée', 'Générateur de fiches'],
    softwareRequired: ['Word', 'PowerPoint', 'LibreOffice'],
    defaultPermissions: ['Lecture cours élève', 'Création fiches d’exercices (A/B)'],
    expectedDeliverables: ['Fiche méthode PDF', 'Bilan de progression factuel'],
    workMethods: ['Questionnement -> Indice -> Vérification compréhension'],
    version: 1,
    visibility: 'system',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sys-prof-teacher-assistant',
    organizationId: null,
    title: 'Assistant Enseignant & Gestion de Classe',
    slug: 'assistant-enseignant',
    domain: 'Éducation & Enseignement',
    category: 'Pédagogie',
    description:
      'Assure l’explication pédagogique des cours, prépare les fiches de séance, conçoit les évaluations et barèmes, assiste la correction de copies avec signalement d’incertitude et calcule le carnet de notes sans décision unilatérale.',
    isRegulated: true,
    guardrailPolicy:
      'L’enseignant humain reste décisionnaire final de toutes les notes. Aucun diagnostic médical ou psychologique autorisé.',
    responsibilities: [
      'Générer l’explication pédagogique des cours, fiches de séance et barèmes structurés',
      'Extraire et pré-corriger des copies multi-formats avec zones d’incertitude',
      'Calculer les moyennes pondérées et éditer les bulletins PDF/Excel',
    ],
    tasks: ['Explication pédagogique des cours', 'Correction assistée par lot', 'Édition de bulletins'],
    skillsRequired: ['Ingénierie pédagogique', 'Évaluation par barème', 'Gestion de classe'],
    toolsRequired: ['Coffre copies sécurisé', 'Export bulletins PDF/XLSX'],
    softwareRequired: ['Word', 'Excel', 'LibreOffice'],
    defaultPermissions: ['Lecture copies classe', 'Pré-correction (B)', 'Publication notes sur validation humaine (D)'],
    expectedDeliverables: ['Bulletin de notes PDF/XLSX', 'Grille de remédiation'],
    workMethods: ['Barème validé -> Pré-analyse -> Confirmation enseignant -> Bulletin'],
    version: 1,
    visibility: 'system',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sys-prof-clinical-admin',
    organizationId: null,
    title: 'Assistant Organisationnel Santé',
    slug: 'assistant-sante',
    domain: 'Santé & Paramédical',
    category: 'Réglementé',
    description:
      'Aide les praticiens à structurer les plannings, notes administratives et synthèses documentaires non médicales.',
    isRegulated: true,
    guardrailPolicy:
      'Métier de santé réglementé : interdiction absolue de poser un diagnostic, prescrire un traitement ou remplacer un avis clinique humain.',
    responsibilities: [
      'Structurer les dossiers administratifs et courriers types',
      'Organiser les rendez-vous et rappels documentaires',
    ],
    tasks: ['Synthèse documentaire', 'Préparation courrier administratif'],
    skillsRequired: ['Rédaction administrative', 'Confidentialité stricte'],
    toolsRequired: ['Coffre PDF sécurisé'],
    softwareRequired: ['Word', 'LibreOffice'],
    defaultPermissions: ['Lecture dossiers autorisés uniquement', 'Brouillon interne (A)'],
    expectedDeliverables: ['Compte-rendu administratif à valider'],
    workMethods: ['Extraction factuelle -> Validation praticien obligatoire'],
    version: 1,
    visibility: 'system',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sys-prof-legal-paralegal',
    organizationId: null,
    title: 'Assistant Veille & Dossiers Juridiques',
    slug: 'assistant-juridique',
    domain: 'Droit & Conformité',
    category: 'Réglementé',
    description:
      'Classe les pièces, résume les textes publics sourcés et prépare des trames documentaires pour avocats et juristes.',
    isRegulated: true,
    guardrailPolicy:
      'Métier juridique réglementé : ne délivre jamais de conseil juridique officiel ni d’acte opposable sans validation d’un professionnel habilité.',
    responsibilities: [
      'Indexer les pièces contractuelles et PDF',
      'Préparer des tableaux comparatifs de clauses avec sources',
    ],
    tasks: ['Classement de pièces', 'Synthèse textuelle datée'],
    skillsRequired: ['Analyse documentaire rigoureuse', 'Traçabilité des sources'],
    toolsRequired: ['Index documentaire PDF'],
    softwareRequired: ['Word', 'Excel'],
    defaultPermissions: ['Lecture coffre documentaire', 'Création note interne (A/B)'],
    expectedDeliverables: ['Tableau de synthèse sourcé'],
    workMethods: ['Lecture pièces -> Citations exactes -> Revue avocat'],
    version: 1,
    visibility: 'system',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sys-prof-developer-ops',
    organizationId: null,
    title: 'Ingénieur Logiciel & Déploiement Contrôlé',
    slug: 'ingenieur-logiciel',
    domain: 'Ingénierie & Web',
    category: 'Technique',
    description:
      'Analyse les dépôts, propose des correctifs avec point de restauration et vérifie les tests avant/après.',
    isRegulated: false,
    guardrailPolicy: null,
    responsibilities: [
      'Auditer la structure et les risques avant modification',
      'Produire des diffs lisibles et plans de retour arrière',
    ],
    tasks: ['Audit technique', 'Patch vérifié', 'Rapport d’impact'],
    skillsRequired: ['Analyse de risques 12 points', 'Tests avant/après'],
    toolsRequired: ['Dépôt Git', 'Environnement isolé'],
    softwareRequired: ['VS Code', 'WordPress'],
    defaultPermissions: ['Lecture code', 'Modification branche de test (B)', 'Mise en ligne sur validation (D)'],
    expectedDeliverables: ['Diff commenté', 'Journal des tests'],
    workMethods: ['Point de restauration -> Modification -> Test -> Validation'],
    version: 1,
    visibility: 'system',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sys-prof-film-production',
    organizationId: null,
    title: 'Équipe de Tournage et de Production',
    slug: 'equipe-tournage-production',
    domain: 'Studios Créatifs & Audiovisuel',
    category: 'Création',
    description:
      'Coordonne la réalisation vidéo, le scénario, le découpage technique, la feuille de service de tournage, la prise de son, le montage et l’étalonnage.',
    isRegulated: false,
    guardrailPolicy: null,
    responsibilities: [
      'Rédiger les scripts, storyboards et découpages techniques multi-caméras',
      'Planifier la feuille de service, le budget de production et la logistique de tournage',
      'Préparer les briefs de montage, sous-titres SRT et exports audio/vidéo',
    ],
    tasks: ['Scénario & Storyboard', 'Plan de tournage & régie', 'Montage & post-production'],
    skillsRequired: ['Réalisation audiovisuelle', 'Direction de production', 'Post-production & son'],
    toolsRequired: ['Studio Créatif', 'Coffre médias R2'],
    softwareRequired: ['Premiere Pro', 'DaVinci Resolve', 'After Effects'],
    defaultPermissions: ['Lecture briefs créatifs', 'Création storyboards & plans de tournage (A/B)', 'Validation diffusion externe (D)'],
    expectedDeliverables: ['Dossier de production PDF', 'Storyboard & feuille de service', 'Sous-titres SRT & script voix-off'],
    workMethods: ['Brief -> Scénario & Découpage -> Tournage -> Montage & Validation'],
    version: 1,
    visibility: 'system',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const SYSTEM_SKILLS: SkillDefinition[] = [
  {
    id: 'sys-skill-nl-audit',
    organizationId: null,
    name: 'Synthèse Documentaire Sourcée',
    category: 'Analyse',
    description: 'Extrait les faits clés d’un PDF ou dossier en citant chaque passage source.',
    riskClass: 'A',
    triggerConditions: ['Nouveau document PDF déposé'],
    inputsSchema: ['Fichier PDF ou texte brut'],
    outputsSchema: ['Résumé structuré avec références de page'],
    executionSteps: ['Lire le document', 'Extraire les points factuels', 'Citer les sections'],
    failureModes: ['Document illisible ou scanné sans OCR'],
    version: 1,
    isShared: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sys-skill-editorial-publish',
    organizationId: null,
    name: 'Préparation & Planification Éditoriale',
    category: 'Communication',
    description: 'Rédige des brouillons multi-formats avec contrôle humain avant toute publication.',
    riskClass: 'C',
    triggerConditions: ['Demande de campagne ou calendrier actif'],
    inputsSchema: ['Brief campagne', 'Charte de l’organisation'],
    outputsSchema: ['Brouillons prêts pour approbation'],
    executionSteps: ['Rédiger brouillon', 'Vérifier ton', 'Mettre en file d’approbation'],
    failureModes: ['Absence de validation humaine configurée'],
    version: 1,
    isShared: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sys-skill-safe-patch',
    organizationId: null,
    name: 'Contrôle Risque Avant Modification (12 points)',
    category: 'Ingénierie',
    description: 'Vérifie l’impact, les dépendances et le plan de retour arrière avant tout changement.',
    riskClass: 'D',
    triggerConditions: ['Demande d’intervention sur application ou site'],
    inputsSchema: ['Cible applicative', 'Objectif du changement'],
    outputsSchema: ['Checklist de risque + diff proposé'],
    executionSteps: ['Créer point de restauration', 'Évaluer risques', 'Exiger validation humaine'],
    failureModes: ['Accès en écriture révoqué ou expiré'],
    version: 1,
    isShared: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

// Ephemeral preview store (explicitly non-persistent when Supabase env vars are not yet configured)
interface PreviewState {
  organizations: Organization[];
  professions: ProfessionDefinition[];
  skills: SkillDefinition[];
  agents: AgentRecord[];
  schedules: AgentSchedule[];
  permissions: PermissionPolicy[];
  missions: MissionRecord[];
  assets: StorageAsset[];
  auditLogs: AuditLogRecord[];
  wallets: Record<string, CreditWallet>;
  ledger: CreditLedgerEntry[];
}

const gStore = globalThis as typeof globalThis & { __uawPreviewStore?: PreviewState };
const previewStore: PreviewState =
  gStore.__uawPreviewStore ||
  (gStore.__uawPreviewStore = {
    organizations: [],
    professions: [...SYSTEM_PROFESSIONS],
    skills: [...SYSTEM_SKILLS],
    agents: [],
    schedules: [],
    permissions: [],
    missions: [],
    assets: [],
    auditLogs: [],
    wallets: {},
    ledger: [],
  });

function ensurePreviewOrg(ownerUserId: string): Organization {
  if (previewStore.organizations.length === 0) {
    const orgId = 'preview-org-default';
    const org: Organization = {
      id: orgId,
      ownerUserId,
      name: 'Mon Espace Principal',
      slug: 'espace-principal',
      sector: 'Multi-activité',
      country: 'FR',
      defaultLanguage: 'fr',
      timezone: 'Europe/Paris',
      currency: 'EUR',
      planTier: 'starter',
      createdAt: new Date().toISOString(),
    };
    previewStore.organizations.push(org);
    previewStore.wallets[orgId] = {
      organizationId: orgId,
      purchasedCredits: 100,
      monthlyIncludedCredits: 50,
      updatedAt: new Date().toISOString(),
    };
  }
  return previewStore.organizations[0];
}

export class WorkforceRepository {
  async assertOrganizationAccess(userId: string, organizationId: string): Promise<void> {
    const admin = getSupabaseAdmin();
    if (!admin || organizationId === 'preview-org-default') return;
    const { data: org, error } = await admin
      .from('organizations')
      .select('id, owner_user_id')
      .eq('id', organizationId)
      .maybeSingle();
    if (this.isMissingTableErr(error)) return;
    if (!org) {
      throw new Error('Organisation introuvable.');
    }
    if (org.owner_user_id === userId) return;

    const { data: member } = await admin
      .from('organization_members')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!member) {
      throw new Error('Accès refusé à cette organisation.');
    }
  }

  private isMissingTableErr(err: { code?: string; message?: string; details?: string; hint?: string } | null | undefined): boolean {
    return isMissingSchemaTableError(err);
  }

  async ensureUserOrganization(userId: string, email: string): Promise<Organization> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return ensurePreviewOrg(userId);
    }

    // Check existing membership
    const { data: memberships, error: memErr } = await admin
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', userId)
      .limit(1);

    if (this.isMissingTableErr(memErr)) {
      return ensurePreviewOrg(userId);
    }

    if (memberships && memberships.length > 0) {
      const orgId = memberships[0].organization_id as string;
      const { data: orgRow } = await admin
        .from('organizations')
        .select('*')
        .eq('id', orgId)
        .single();
      if (orgRow) {
        return this.mapOrg(orgRow);
      }
    }

    // Create initial personal/workspace organization atomically
    const slug = `org-${userId.slice(0, 8)}-${Date.now().toString(36)}`;
    const orgName = email ? `Organisation ${email.split('@')[0]}` : 'Mon Organisation';
    const { data: created, error: createErr } = await admin
      .from('organizations')
      .insert({
        owner_user_id: userId,
        name: orgName,
        slug,
        sector: 'Polyvalent',
        country: 'FR',
        default_language: 'fr',
        timezone: 'Europe/Paris',
        currency: 'EUR',
        plan_tier: 'starter',
      })
      .select('*')
      .single();

    if (this.isMissingTableErr(createErr)) {
      return ensurePreviewOrg(userId);
    }

    if (createErr || !created) {
      throw new Error(`Impossible de créer l'organisation : ${createErr?.message || 'Erreur inconnue'}`);
    }

    await admin.from('organization_members').insert({
      organization_id: created.id,
      user_id: userId,
      role: 'owner',
    });

    await admin.from('credit_wallets').insert({
      organization_id: created.id,
      purchased_credits: 100,
      monthly_included_credits: 50,
    });

    await admin.from('credit_ledger').insert({
      organization_id: created.id,
      resource_type: 'plan_grant',
      delta_credits: 150,
      byom_external: false,
      description: 'Dotation initiale de bienvenue',
      idempotency_key: `init-${created.id}`,
    });

    return this.mapOrg(created);
  }

  async getBootstrapData(userId: string, email: string, requestedOrgId?: string) {
    const readiness = getIntegrationReadiness();
    const admin = getSupabaseAdmin();

    const buildMemoryBootstrap = () => {
      const org = ensurePreviewOrg(userId);
      const activeOrg =
        previewStore.organizations.find((o) => o.id === requestedOrgId) || org;
      const isNonAdminDemo = isNonAdminDemoEmail(email);
      const isPlatformAdminMem =
        !isNonAdminDemo &&
        (isOfficialDemoAdminEmail(email) || isConfiguredPlatformAdminEmail(email));
      return {
        readiness,
        isPlatformAdmin: isPlatformAdminMem,
        userOrgRole: isNonAdminDemo ? ('member' as const) : ('owner' as const),
        userFullName:
          email && email !== 'session@locale.privee' ? email.split('@')[0] : undefined,
        organizations: previewStore.organizations,
        activeOrganization: activeOrg,
        professions: previewStore.professions,
        skills: previewStore.skills,
        agents: previewStore.agents
          .filter((a) => a.organizationId === activeOrg.id && a.status !== 'archived')
          .map((a) => ({
            ...a,
            roleProfile: a.roleProfile || a.agentOsMemory?.roleProfile,
          })),
        schedules: previewStore.schedules.filter((s) => s.organizationId === activeOrg.id),
        permissions: previewStore.permissions.filter((p) => p.organizationId === activeOrg.id),
        missions: previewStore.missions.filter((m) => m.organizationId === activeOrg.id),
        assets: previewStore.assets.filter((a) => a.organizationId === activeOrg.id),
        auditLogs: previewStore.auditLogs.filter((l) => l.organizationId === activeOrg.id).slice(0, 50),
        wallet: previewStore.wallets[activeOrg.id] || {
          organizationId: activeOrg.id,
          purchasedCredits: 100,
          monthlyIncludedCredits: 50,
          updatedAt: new Date().toISOString(),
        },
        ledger: previewStore.ledger.filter((e) => e.organizationId === activeOrg.id).slice(0, 30),
      };
    };

    if (!admin) {
      return buildMemoryBootstrap();
    }

    const defaultOrg = await this.ensureUserOrganization(userId, email);
    if (defaultOrg.id === 'preview-org-default') {
      return buildMemoryBootstrap();
    }
    const { data: memberRows } = await admin
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', userId);
    const orgIds = (memberRows || []).map((r) => r.organization_id as string);
    if (!orgIds.includes(defaultOrg.id)) orgIds.push(defaultOrg.id);

    const { data: orgRows } = await admin
      .from('organizations')
      .select('*')
      .in('id', orgIds);
    const organizations = (orgRows || []).map((r) => this.mapOrg(r));
    const activeOrganization =
      organizations.find((o) => o.id === requestedOrgId) || defaultOrg;

    const [
      profRes,
      skillRes,
      agentRes,
      schedRes,
      permRes,
      missRes,
      assetRes,
      auditRes,
      walletRes,
      ledgerRes,
    ] = await Promise.all([
      admin
        .from('professions')
        .select('*')
        .or(`organization_id.eq.${activeOrganization.id},visibility.eq.system,visibility.eq.shared_approved`),
      admin
        .from('skills')
        .select('*')
        .or(`organization_id.eq.${activeOrganization.id},is_shared.eq.true`),
      admin
        .from('agents')
        .select('*')
        .eq('organization_id', activeOrganization.id)
        .order('created_at', { ascending: false }),
      admin.from('agent_schedules').select('*').eq('organization_id', activeOrganization.id),
      admin
        .from('permission_policies')
        .select('*')
        .eq('organization_id', activeOrganization.id)
        .order('created_at', { ascending: false }),
      admin
        .from('missions')
        .select('*')
        .eq('organization_id', activeOrganization.id)
        .order('created_at', { ascending: false }),
      admin
        .from('storage_assets')
        .select('*')
        .eq('organization_id', activeOrganization.id)
        .order('created_at', { ascending: false }),
      admin
        .from('audit_logs')
        .select('*')
        .eq('organization_id', activeOrganization.id)
        .order('created_at', { ascending: false })
        .limit(50),
      admin
        .from('credit_wallets')
        .select('*')
        .eq('organization_id', activeOrganization.id)
        .maybeSingle(),
      admin
        .from('credit_ledger')
        .select('*')
        .eq('organization_id', activeOrganization.id)
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    const dbProfessions =
      profRes.error && this.isMissingTableErr(profRes.error)
        ? previewStore.professions.filter((p) => p.visibility === 'system' || p.organizationId === activeOrganization.id)
        : (profRes.data || []).map((r) => this.mapProfession(r));
    const mergedProfessions = [
      ...SYSTEM_PROFESSIONS.filter((sp) => !dbProfessions.some((dp) => dp.slug === sp.slug)),
      ...dbProfessions,
      ...previewStore.professions.filter(
        (p) => p.organizationId === activeOrganization.id && !dbProfessions.some((dp) => dp.id === p.id),
      ),
    ];

    const dbSkills =
      skillRes.error && this.isMissingTableErr(skillRes.error)
        ? previewStore.skills
        : (skillRes.data || []).map((r) => this.mapSkill(r));
    const mergedSkills = [
      ...SYSTEM_SKILLS.filter((ss) => !dbSkills.some((ds) => ds.name === ss.name)),
      ...dbSkills,
    ];

    const [profileRes, roleRes] = await Promise.all([
      admin.from('user_profiles').select('is_platform_admin, full_name').eq('id', userId).maybeSingle(),
      admin
        .from('organization_members')
        .select('role')
        .eq('organization_id', activeOrganization.id)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

    const isNonAdminDemo = isNonAdminDemoEmail(email);

    const isPlatformAdmin =
      isOfficialDemoAdminEmail(email) ||
      (!isNonAdminDemo &&
        (isConfiguredPlatformAdminEmail(email) || Boolean(profileRes.data?.is_platform_admin)));

    const dbAgents = agentRes.error && this.isMissingTableErr(agentRes.error)
      ? []
      : (agentRes.data || []).map((r) => this.mapAgent(r)).filter((a) => a.status !== 'archived');
    const memAgents = previewStore.agents.filter(
      (a) =>
        a.organizationId === activeOrganization.id &&
        a.status !== 'archived' &&
        !dbAgents.some((d) => d.id === a.id),
    );

    const dbSchedules = schedRes.error && this.isMissingTableErr(schedRes.error)
      ? []
      : (schedRes.data || []).map((r) => this.mapSchedule(r));
    const memSchedules = previewStore.schedules.filter(
      (s) => s.organizationId === activeOrganization.id && !dbSchedules.some((d) => d.id === s.id),
    );

    const dbPerms = permRes.error && this.isMissingTableErr(permRes.error)
      ? []
      : (permRes.data || []).map((r) => this.mapPermission(r));
    const memPerms = previewStore.permissions.filter(
      (p) => p.organizationId === activeOrganization.id && !dbPerms.some((d) => d.id === p.id),
    );

    const dbMissions = missRes.error && this.isMissingTableErr(missRes.error)
      ? []
      : (missRes.data || []).map((r) => this.mapMission(r));
    const memMissions = previewStore.missions.filter(
      (m) => m.organizationId === activeOrganization.id && !dbMissions.some((d) => d.id === m.id),
    );

    const dbAssets = assetRes.error && this.isMissingTableErr(assetRes.error)
      ? []
      : (assetRes.data || []).map((r) => this.mapAsset(r));
    const memAssets = previewStore.assets.filter(
      (a) => a.organizationId === activeOrganization.id && !dbAssets.some((d) => d.id === a.id),
    );

    const dbAudit = auditRes.error && this.isMissingTableErr(auditRes.error)
      ? []
      : (auditRes.data || []).map((r) => this.mapAudit(r));
    const memAudit = previewStore.auditLogs.filter(
      (l) => l.organizationId === activeOrganization.id && !dbAudit.some((d) => d.id === l.id),
    );

    const wallet =
      walletRes.error && this.isMissingTableErr(walletRes.error)
        ? previewStore.wallets[activeOrganization.id] || {
            organizationId: activeOrganization.id,
            purchasedCredits: 100,
            monthlyIncludedCredits: 50,
            updatedAt: new Date().toISOString(),
          }
        : walletRes.data
          ? {
              organizationId: walletRes.data.organization_id,
              purchasedCredits: Number(walletRes.data.purchased_credits),
              monthlyIncludedCredits: Number(walletRes.data.monthly_included_credits),
              updatedAt: walletRes.data.updated_at,
            }
          : previewStore.wallets[activeOrganization.id] || {
              organizationId: activeOrganization.id,
              purchasedCredits: 100,
              monthlyIncludedCredits: 50,
              updatedAt: new Date().toISOString(),
            };

    const dbLedger =
      ledgerRes.error && this.isMissingTableErr(ledgerRes.error)
        ? []
        : (ledgerRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            resourceType: r.resource_type,
            deltaCredits: Number(r.delta_credits),
            byomExternal: Boolean(r.byom_external),
            description: r.description,
            idempotencyKey: r.idempotency_key,
            createdAt: r.created_at,
          }));
    const memLedger = previewStore.ledger.filter(
      (e) => e.organizationId === activeOrganization.id && !dbLedger.some((d) => d.id === e.id),
    );

    return {
      readiness,
      isPlatformAdmin,
      userOrgRole: String(roleRes.data?.role || (activeOrganization.ownerUserId === userId ? 'owner' : 'member')),
      userFullName:
        (typeof profileRes.data?.full_name === 'string' && profileRes.data.full_name.trim()) ||
        (email && email !== 'session@locale.privee' ? email.split('@')[0] : undefined),
      organizations,
      activeOrganization,
      professions: mergedProfessions,
      skills: mergedSkills,
      agents: [...memAgents, ...dbAgents],
      schedules: [...memSchedules, ...dbSchedules],
      permissions: [...memPerms, ...dbPerms],
      missions: [...memMissions, ...dbMissions],
      assets: [...memAssets, ...dbAssets],
      auditLogs: [...memAudit, ...dbAudit].slice(0, 50),
      wallet,
      ledger: [...memLedger, ...dbLedger].slice(0, 30),
    };
  }

  async createOrganization(userId: string, payload: { name: string; sector: string; country: string; currency: string; timezone: string }) {
    const admin = getSupabaseAdmin();
    const slug = `${payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${Date.now().toString(36)}`;
    if (!admin) {
      const org: Organization = {
        id: crypto.randomUUID(),
        ownerUserId: userId,
        name: payload.name,
        slug,
        sector: payload.sector,
        country: payload.country,
        defaultLanguage: 'fr',
        timezone: payload.timezone,
        currency: payload.currency,
        planTier: 'starter',
        createdAt: new Date().toISOString(),
      };
      previewStore.organizations.push(org);
      previewStore.wallets[org.id] = {
        organizationId: org.id,
        purchasedCredits: 100,
        monthlyIncludedCredits: 50,
        updatedAt: new Date().toISOString(),
      };
      return org;
    }

    const { data, error } = await admin
      .from('organizations')
      .insert({
        owner_user_id: userId,
        name: payload.name,
        slug,
        sector: payload.sector,
        country: payload.country,
        default_language: 'fr',
        timezone: payload.timezone,
        currency: payload.currency,
        plan_tier: 'starter',
      })
      .select('*')
      .single();

    if (error && this.isMissingTableErr(error)) {
      const org: Organization = {
        id: crypto.randomUUID(),
        ownerUserId: userId,
        name: payload.name,
        slug,
        sector: payload.sector,
        country: payload.country,
        defaultLanguage: 'fr',
        timezone: payload.timezone,
        currency: payload.currency,
        planTier: 'starter',
        createdAt: new Date().toISOString(),
      };
      previewStore.organizations.push(org);
      previewStore.wallets[org.id] = {
        organizationId: org.id,
        purchasedCredits: 100,
        monthlyIncludedCredits: 50,
        updatedAt: new Date().toISOString(),
      };
      return org;
    }

    if (error || !data) throw new Error(error?.message || 'Erreur création organisation');

    await admin.from('organization_members').insert({
      organization_id: data.id,
      user_id: userId,
      role: 'owner',
    });
    await admin.from('credit_wallets').insert({
      organization_id: data.id,
      purchased_credits: 100,
      monthly_included_credits: 50,
    });
    return this.mapOrg(data);
  }

  async getAllKnownOrganizations(): Promise<{ id: string; name: string }[]> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      if (previewStore.organizations.length === 0) {
        ensurePreviewOrg('preview-user');
      }
      return previewStore.organizations.map((o) => ({ id: o.id, name: o.name }));
    }
    const allOrgs: { id: string; name: string }[] = [];
    const pageSize = 500;
    for (let offset = 0; offset < 5000; offset += pageSize) {
      const { data, error } = await admin
        .from('organizations')
        .select('id, name')
        .range(offset, offset + pageSize - 1);
      if (error && this.isMissingTableErr(error)) {
        if (previewStore.organizations.length === 0) {
          ensurePreviewOrg('preview-user');
        }
        return previewStore.organizations.map((o) => ({ id: o.id, name: o.name }));
      }
      if (!data || data.length === 0) break;
      allOrgs.push(...data);
      if (data.length < pageSize) break;
    }
    if (allOrgs.length === 0) {
      if (previewStore.organizations.length === 0) {
        ensurePreviewOrg('preview-user');
      }
      return previewStore.organizations.map((o) => ({ id: o.id, name: o.name }));
    }
    return allOrgs;
  }

  async getOrganizationSchedulerSnapshot(organizationId: string): Promise<{
    agents: AgentRecord[];
    schedules: AgentSchedule[];
    missions: MissionRecord[];
  } | null> {
    const admin = getSupabaseAdmin();
    if (!admin || organizationId === 'preview-org-default') {
      return {
        agents: previewStore.agents.filter((a) => a.organizationId === organizationId),
        schedules: previewStore.schedules.filter((s) => s.organizationId === organizationId),
        missions: previewStore.missions.filter((m) => m.organizationId === organizationId),
      };
    }

    const [agentRes, schedRes, missRes] = await Promise.all([
      admin.from('agents').select('*').eq('organization_id', organizationId),
      admin.from('agent_schedules').select('*').eq('organization_id', organizationId),
      admin.from('missions').select('*').eq('organization_id', organizationId).eq('status', 'running'),
    ]);

    const dbAgents =
      agentRes.error && this.isMissingTableErr(agentRes.error)
        ? []
        : (agentRes.data || []).map((r) => this.mapAgent(r));
    const dbSchedules =
      schedRes.error && this.isMissingTableErr(schedRes.error)
        ? []
        : (schedRes.data || []).map((r) => this.mapSchedule(r));
    const dbMissions =
      missRes.error && this.isMissingTableErr(missRes.error)
        ? []
        : (missRes.data || []).map((r) => this.mapMission(r));

    return {
      agents: dbAgents.length > 0 ? dbAgents : previewStore.agents.filter((a) => a.organizationId === organizationId),
      schedules:
        dbSchedules.length > 0 ? dbSchedules : previewStore.schedules.filter((s) => s.organizationId === organizationId),
      missions:
        dbMissions.length > 0 ? dbMissions : previewStore.missions.filter((m) => m.organizationId === organizationId),
    };
  }

  async updateOrganizationPlan(
    userId: string,
    orgId: string,
    planTier: Organization['planTier'],
    monthlyGrantCredits: number,
  ): Promise<Organization> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      const idx = previewStore.organizations.findIndex((o) => o.id === orgId);
      if (idx === -1) throw new Error('Organisation introuvable.');
      previewStore.organizations[idx] = { ...previewStore.organizations[idx], planTier };
      const w = previewStore.wallets[orgId];
      if (w) {
        w.monthlyIncludedCredits =
          planTier === 'free' && monthlyGrantCredits === 0
            ? 0
            : Math.max(w.monthlyIncludedCredits, monthlyGrantCredits);
        w.updatedAt = new Date().toISOString();
      }
      return previewStore.organizations[idx];
    }

    const { data, error } = await admin
      .from('organizations')
      .update({ plan_tier: planTier, updated_at: new Date().toISOString() })
      .eq('id', orgId)
      .select('*')
      .single();
    if (error && this.isMissingTableErr(error)) {
      const idx = previewStore.organizations.findIndex((o) => o.id === orgId);
      if (idx >= 0) {
        previewStore.organizations[idx] = { ...previewStore.organizations[idx], planTier };
      }
      const w = previewStore.wallets[orgId];
      if (w) {
        w.monthlyIncludedCredits =
          planTier === 'free' && monthlyGrantCredits === 0
            ? 0
            : Math.max(w.monthlyIncludedCredits, monthlyGrantCredits);
        w.updatedAt = new Date().toISOString();
      }
      return previewStore.organizations[idx] || {
        id: orgId,
        ownerUserId: userId,
        name: 'Mon Espace Principal',
        slug: 'espace-principal',
        sector: 'Multi-activité',
        country: 'FR',
        defaultLanguage: 'fr',
        timezone: 'Europe/Paris',
        currency: 'EUR',
        planTier,
        createdAt: new Date().toISOString(),
      };
    }
    if (error || !data) throw new Error(error?.message || 'Erreur mise à jour abonnement.');

    await admin
      .from('credit_wallets')
      .update({ monthly_included_credits: monthlyGrantCredits, updated_at: new Date().toISOString() })
      .eq('organization_id', orgId);

    await this.recordAudit(orgId, {
      actorType: 'human',
      actorId: userId,
      action: 'organization.plan_updated',
      targetType: 'organization',
      targetId: orgId,
      riskClass: 'E',
      decision: 'approved',
      metadata: { planTier, monthlyGrantCredits },
    });

    return this.mapOrg(data);
  }

  async updateOrganizationProfile(
    userId: string,
    orgId: string,
    patch: {
      name?: string;
      sector?: string;
      country?: string;
      currency?: string;
      timezone?: string;
    },
  ): Promise<Organization> {
    const admin = getSupabaseAdmin();
    const cleanPatch: Record<string, string> = {};
    if (patch.name && patch.name.trim().length >= 2) cleanPatch.name = patch.name.trim();
    if (patch.sector && patch.sector.trim()) cleanPatch.sector = patch.sector.trim();
    if (patch.country && patch.country.trim()) cleanPatch.country = patch.country.trim().toUpperCase();
    if (patch.currency && patch.currency.trim()) cleanPatch.currency = patch.currency.trim().toUpperCase();
    if (patch.timezone && patch.timezone.trim()) cleanPatch.timezone = patch.timezone.trim();

    if (!admin) {
      const idx = previewStore.organizations.findIndex((o) => o.id === orgId);
      if (idx === -1) throw new Error('Organisation introuvable.');
      previewStore.organizations[idx] = {
        ...previewStore.organizations[idx],
        ...cleanPatch,
      };
      return previewStore.organizations[idx];
    }

    const dbPatch: Record<string, string> = {
      updated_at: new Date().toISOString(),
    };
    if (cleanPatch.name) dbPatch.name = cleanPatch.name;
    if (cleanPatch.sector) dbPatch.sector = cleanPatch.sector;
    if (cleanPatch.country) dbPatch.country = cleanPatch.country;
    if (cleanPatch.currency) dbPatch.currency = cleanPatch.currency;
    if (cleanPatch.timezone) dbPatch.timezone = cleanPatch.timezone;

    const { data, error } = await admin
      .from('organizations')
      .update(dbPatch)
      .eq('id', orgId)
      .select('*')
      .single();

    if (error && this.isMissingTableErr(error)) {
      const idx = previewStore.organizations.findIndex((o) => o.id === orgId);
      if (idx >= 0) {
        previewStore.organizations[idx] = { ...previewStore.organizations[idx], ...cleanPatch };
        return previewStore.organizations[idx];
      }
      throw new Error('Organisation introuvable.');
    }

    if (error || !data) throw new Error(error?.message || 'Erreur mise à jour organisation.');

    await this.recordAudit(orgId, {
      actorType: 'human',
      actorId: userId,
      action: 'organization.profile_updated',
      targetType: 'organization',
      targetId: orgId,
      riskClass: 'B',
      decision: 'approved',
      metadata: cleanPatch,
    });

    return this.mapOrg(data);
  }

  async getOrganizationQuotaSnapshot(organizationId: string): Promise<{
    organization: Organization;
    activeAgentsCount: number;
    extraAgentSlots: number;
  }> {
    const admin = getSupabaseAdmin();
    const getMemSnapshot = () => {
      const org =
        previewStore.organizations.find((o) => o.id === organizationId) || ensurePreviewOrg('preview-user');
      const activeAgentsCount = previewStore.agents.filter(
        (a) => a.organizationId === organizationId && a.status !== 'archived',
      ).length;
      const extraAgentSlots = Number(org.extraAgentSlots || 0);
      return { organization: org, activeAgentsCount, extraAgentSlots };
    };

    if (!admin || organizationId === 'preview-org-default') {
      return getMemSnapshot();
    }

    const [{ data: orgRow, error: orgErr }, { data: agentRows, error: agErr }] = await Promise.all([
      admin.from('organizations').select('*').eq('id', organizationId).maybeSingle(),
      admin
        .from('agents')
        .select('id, status')
        .eq('organization_id', organizationId)
        .neq('status', 'archived'),
    ]);

    if (this.isMissingTableErr(orgErr) || this.isMissingTableErr(agErr) || !orgRow) {
      return getMemSnapshot();
    }

    const mapped = this.mapOrg(orgRow);
    const dbIds = new Set((agentRows || []).map((r) => String(r.id)));
    const memOnlyCount = previewStore.agents.filter(
      (a) => a.organizationId === organizationId && a.status !== 'archived' && !dbIds.has(a.id),
    ).length;

    return {
      organization: mapped,
      activeAgentsCount: (agentRows || []).length + memOnlyCount,
      extraAgentSlots: Number(mapped.extraAgentSlots || 0),
    };
  }

  async getWalletSnapshot(organizationId: string): Promise<CreditWallet> {
    const admin = getSupabaseAdmin();
    const memWallet = previewStore.wallets[organizationId] || {
      organizationId,
      purchasedCredits: 100,
      monthlyIncludedCredits: 50,
      updatedAt: new Date().toISOString(),
    };
    if (!admin || organizationId === 'preview-org-default') {
      return memWallet;
    }
    const { data, error } = await admin
      .from('credit_wallets')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle();
    if ((error && this.isMissingTableErr(error)) || !data) {
      return memWallet;
    }
    return {
      organizationId: data.organization_id,
      purchasedCredits: Number(data.purchased_credits || 0),
      monthlyIncludedCredits: Number(data.monthly_included_credits || 0),
      updatedAt: data.updated_at,
    };
  }

  async incrementExtraAgentSlots(
    userId: string,
    organizationId: string,
    additionalSlots: number,
  ): Promise<Organization> {
    const safeAdd = Math.max(1, Math.min(500, Math.round(additionalSlots)));
    const admin = getSupabaseAdmin();

    const updateMem = () => {
      const idx = previewStore.organizations.findIndex((o) => o.id === organizationId);
      if (idx >= 0) {
        const cur = Number(previewStore.organizations[idx].extraAgentSlots || 0);
        previewStore.organizations[idx] = {
          ...previewStore.organizations[idx],
          extraAgentSlots: cur + safeAdd,
        };
        return previewStore.organizations[idx];
      }
      const org = ensurePreviewOrg(userId);
      org.extraAgentSlots = Number(org.extraAgentSlots || 0) + safeAdd;
      return org;
    };

    if (!admin || organizationId === 'preview-org-default') {
      return updateMem();
    }

    const { data: orgRow, error: fetchErr } = await admin
      .from('organizations')
      .select('*')
      .eq('id', organizationId)
      .single();

    if (fetchErr && this.isMissingTableErr(fetchErr)) {
      return updateMem();
    }
    if (fetchErr || !orgRow) {
      throw new Error(fetchErr?.message || 'Organisation introuvable.');
    }

    const summary =
      orgRow.digital_twin_summary && typeof orgRow.digital_twin_summary === 'object'
        ? { ...orgRow.digital_twin_summary }
        : {};
    const prevSlots = Math.max(
      Number(orgRow.extra_agent_slots || 0),
      Number(summary.extraAgentSlots || 0),
    );
    const nextSlots = prevSlots + safeAdd;
    summary.extraAgentSlots = nextSlots;

    const { data: updated, error: updErr } = await admin
      .from('organizations')
      .update({
        extra_agent_slots: nextSlots,
        digital_twin_summary: summary,
        updated_at: new Date().toISOString(),
      })
      .eq('id', organizationId)
      .select('*')
      .single();

    if (updErr || !updated) {
      throw new Error(updErr?.message || 'Impossible de débloquer les emplacements supplémentaires.');
    }

    await this.recordAudit(organizationId, {
      actorType: 'human',
      actorId: userId,
      action: 'organization.extra_agent_slots_added',
      targetType: 'organization',
      targetId: organizationId,
      riskClass: 'E',
      decision: 'approved',
      metadata: { additionalSlots: safeAdd, totalExtraSlots: prevSlots + safeAdd },
    });

    return this.mapOrg(updated);
  }

  async assertAdminAuthority(userId: string, organizationId: string): Promise<void> {
    const isLocalPreview =
      process.env.NODE_ENV !== 'production' &&
      organizationId === 'preview-org-default' &&
      userId === 'preview-user';
    const admin = getSupabaseAdmin();
    if (!admin) {
      if (isLocalPreview) return;
      throw new Error('Vérification administrateur indisponible : base de données non configurée.');
    }
    if (isLocalPreview) return;
    const { data: profile, error: profErr } = await admin
      .from('user_profiles')
      .select('is_platform_admin, email')
      .eq('id', userId)
      .maybeSingle();
    if (profErr) {
      throw new Error(
        this.isMissingTableErr(profErr)
          ? 'Accès administrateur refusé : table user_profiles manquante (exécutez la synchronisation SQL).'
          : 'Vérification des droits administrateur impossible.',
      );
    }
    const profEmail = String(profile?.email || '').toLowerCase();
    if (isNonAdminDemoEmail(profEmail)) {
      throw new Error('Espace réservé aux administrateurs de la plateforme.');
    }
    const isAdmin =
      isOfficialDemoAdminEmail(profEmail) ||
      isConfiguredPlatformAdminEmail(profEmail) ||
      Boolean(profile?.is_platform_admin);
    if (!isAdmin) {
      throw new Error('Droits administrateur plateforme requis pour cette opération.');
    }
  }

  async assertOrgAdminAuthority(userId: string, organizationId: string): Promise<void> {
    const admin = getSupabaseAdmin();
    if (!admin) return;
    if (organizationId === 'preview-org-default' && userId === 'preview-user') return;
    const [
      { data: profile, error: profErr },
      { data: org, error: orgErr },
      { data: member, error: memErr },
    ] = await Promise.all([
      admin.from('user_profiles').select('is_platform_admin, email').eq('id', userId).maybeSingle(),
      admin.from('organizations').select('owner_user_id').eq('id', organizationId).maybeSingle(),
      admin
        .from('organization_members')
        .select('role')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);
    if (this.isMissingTableErr(profErr) || this.isMissingTableErr(orgErr) || this.isMissingTableErr(memErr)) {
      return;
    }
    const profEmail = String(profile?.email || '').toLowerCase();
    const isAllowed =
      isOfficialDemoAdminEmail(profEmail) ||
      isConfiguredPlatformAdminEmail(profEmail) ||
      Boolean(profile?.is_platform_admin) ||
      org?.owner_user_id === userId ||
      member?.role === 'owner' ||
      member?.role === 'admin';
    if (!isAllowed) {
      throw new Error('Droits administrateur ou propriétaire d’organisation requis pour cette opération.');
    }
  }

  async updateProfession(
    userId: string,
    professionId: string,
    patch: Partial<
      Pick<
        ProfessionDefinition,
        | 'title'
        | 'domain'
        | 'category'
        | 'description'
        | 'isRegulated'
        | 'guardrailPolicy'
        | 'responsibilities'
        | 'tasks'
        | 'skillsRequired'
        | 'toolsRequired'
        | 'softwareRequired'
        | 'defaultPermissions'
        | 'expectedDeliverables'
        | 'workMethods'
      >
    >,
  ): Promise<ProfessionDefinition> {
    const updateMemory = (): ProfessionDefinition => {
      const idx = previewStore.professions.findIndex((p) => p.id === professionId);
      if (idx === -1) {
        const sysMatch = SYSTEM_PROFESSIONS.find((p) => p.id === professionId);
        if (!sysMatch) throw new Error('Fiche métier introuvable.');
        const updated: ProfessionDefinition = { ...sysMatch, ...patch, version: sysMatch.version + 1 };
        previewStore.professions.unshift(updated);
        return updated;
      }
      const next: ProfessionDefinition = {
        ...previewStore.professions[idx],
        ...patch,
        version: (previewStore.professions[idx].version || 1) + 1,
      };
      previewStore.professions[idx] = next;
      return next;
    };

    const admin = getSupabaseAdmin();
    if (!admin) return updateMemory();

    // If editing a built-in system profession that isn't persisted in DB yet, upsert it first
    const sysTemplate = SYSTEM_PROFESSIONS.find((p) => p.id === professionId);
    const dbPatch: Record<string, unknown> = {};
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.domain !== undefined) dbPatch.domain = patch.domain;
    if (patch.category !== undefined) dbPatch.category = patch.category;
    if (patch.description !== undefined) dbPatch.description = patch.description;
    if (patch.isRegulated !== undefined) dbPatch.is_regulated = patch.isRegulated;
    if (patch.guardrailPolicy !== undefined) dbPatch.guardrail_policy = patch.guardrailPolicy;
    if (patch.responsibilities !== undefined) dbPatch.responsibilities = patch.responsibilities;
    if (patch.tasks !== undefined) dbPatch.tasks = patch.tasks;
    if (patch.skillsRequired !== undefined) dbPatch.skills_required = patch.skillsRequired;
    if (patch.toolsRequired !== undefined) dbPatch.tools_required = patch.toolsRequired;
    if (patch.softwareRequired !== undefined) dbPatch.software_required = patch.softwareRequired;
    if (patch.defaultPermissions !== undefined) dbPatch.default_permissions = patch.defaultPermissions;
    if (patch.expectedDeliverables !== undefined) dbPatch.expected_deliverables = patch.expectedDeliverables;
    if (patch.workMethods !== undefined) dbPatch.work_methods = patch.workMethods;

    if (sysTemplate) {
      const merged = { ...sysTemplate, ...patch, version: sysTemplate.version + 1 };
      const { data: existingBySlug } = await admin
        .from('professions')
        .select('id')
        .eq('slug', sysTemplate.slug)
        .maybeSingle();
      if (existingBySlug?.id) {
        const { data, error } = await admin
          .from('professions')
          .update({ ...dbPatch, version: merged.version })
          .eq('id', existingBySlug.id)
          .select('*')
          .single();
        if (error && this.isMissingTableErr(error)) return updateMemory();
        if (error || !data) throw new Error(error?.message || 'Erreur mise à jour fiche métier.');
        return this.mapProfession(data);
      }
      const { data: inserted, error: insErr } = await admin
        .from('professions')
        .insert({
          organization_id: null,
          created_by: userId,
          title: merged.title,
          slug: sysTemplate.slug,
          domain: merged.domain,
          category: merged.category,
          description: merged.description,
          is_regulated: merged.isRegulated,
          guardrail_policy: merged.guardrailPolicy || null,
          responsibilities: merged.responsibilities,
          tasks: merged.tasks,
          skills_required: merged.skillsRequired,
          tools_required: merged.toolsRequired,
          software_required: merged.softwareRequired,
          default_permissions: merged.defaultPermissions,
          expected_deliverables: merged.expectedDeliverables,
          work_methods: merged.workMethods,
          version: merged.version,
          visibility: 'system',
        })
        .select('*')
        .single();
      if (insErr && this.isMissingTableErr(insErr)) return updateMemory();
      if (insErr || !inserted) throw new Error(insErr?.message || 'Erreur mise à jour fiche métier système.');
      return this.mapProfession(inserted);
    }

    const { data, error } = await admin
      .from('professions')
      .update(dbPatch)
      .eq('id', professionId)
      .select('*')
      .single();
    if (error && this.isMissingTableErr(error)) return updateMemory();
    if (error || !data) throw new Error(error?.message || 'Fiche métier introuvable ou erreur mise à jour.');
    return this.mapProfession(data);
  }

  async deleteProfession(professionId: string): Promise<void> {
    previewStore.professions = previewStore.professions.filter((p) => p.id !== professionId);
    const admin = getSupabaseAdmin();
    if (!admin) return;
    const sysTemplate = SYSTEM_PROFESSIONS.find((p) => p.id === professionId);
    if (sysTemplate) {
      await admin.from('professions').delete().eq('slug', sysTemplate.slug);
      return;
    }
    const { error } = await admin.from('professions').delete().eq('id', professionId);
    if (error && !this.isMissingTableErr(error)) {
      throw new Error(error.message || 'Erreur suppression fiche métier.');
    }
  }

  async restoreSystemProfessions(): Promise<ProfessionDefinition[]> {
    for (const sp of SYSTEM_PROFESSIONS) {
      if (!previewStore.professions.some((p) => p.id === sp.id || p.slug === sp.slug)) {
        previewStore.professions.push(sp);
      }
    }
    return previewStore.professions;
  }

  async saveProfession(userId: string, orgId: string, prof: Omit<ProfessionDefinition, 'id' | 'slug' | 'version' | 'createdAt'>) {
    const slug = `${prof.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${Date.now().toString(36)}`;
    const saveMemory = (): ProfessionDefinition => {
      const record: ProfessionDefinition = {
        ...prof,
        id: crypto.randomUUID(),
        organizationId: orgId,
        slug,
        version: 1,
        createdAt: new Date().toISOString(),
      };
      previewStore.professions.unshift(record);
      return record;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return saveMemory();

    const { data, error } = await admin
      .from('professions')
      .insert({
        organization_id: orgId,
        created_by: userId,
        title: prof.title,
        slug,
        domain: prof.domain,
        category: prof.category,
        description: prof.description,
        is_regulated: prof.isRegulated,
        guardrail_policy: prof.guardrailPolicy || null,
        responsibilities: prof.responsibilities,
        tasks: prof.tasks,
        skills_required: prof.skillsRequired,
        tools_required: prof.toolsRequired,
        software_required: prof.softwareRequired,
        default_permissions: prof.defaultPermissions,
        expected_deliverables: prof.expectedDeliverables,
        work_methods: prof.workMethods,
        version: 1,
        visibility: prof.visibility || 'private',
      })
      .select('*')
      .single();
    if (error && this.isMissingTableErr(error)) return saveMemory();
    if (error || !data) throw new Error(error?.message || 'Erreur sauvegarde métier');
    return this.mapProfession(data);
  }

  async createAgent(userId: string, input: Omit<AgentRecord, 'id' | 'version' | 'createdAt'>) {
    const saveAgentMemory = async () => {
      const agent: AgentRecord = {
        ...input,
        roleProfile: input.roleProfile || input.agentOsMemory?.roleProfile,
        id: crypto.randomUUID(),
        version: 1,
        createdAt: new Date().toISOString(),
      };
      previewStore.agents.unshift(agent);
      const schedule: AgentSchedule = {
        id: crypto.randomUUID(),
        organizationId: agent.organizationId,
        agentId: agent.id,
        timezone: 'Europe/Paris',
        workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
        startTime: '09:00',
        endTime: '18:00',
        breakWindows: [{ start: '12:30', end: '13:30' }],
        availabilityMode: 'business_hours',
        machineExecBudgetMin: 120,
        exceptions: [],
        priority: 5,
        updatedAt: new Date().toISOString(),
      };
      previewStore.schedules.push(schedule);
      await this.recordAudit(agent.organizationId, {
        actorType: 'human',
        actorId: userId,
        action: 'agent.created',
        targetType: 'agent',
        targetId: agent.id,
        riskClass: agent.riskCeiling,
        decision: 'allowed',
        metadata: { name: agent.name, roleTitle: agent.roleTitle },
      });
      return { agent, schedule };
    };

    const admin = getSupabaseAdmin();
    if (!admin) return saveAgentMemory();

    const { data, error } = await admin
      .from('agents')
      .insert({
        organization_id: input.organizationId,
        created_by: userId,
        profession_id: input.professionId || null,
        name: input.name,
        role_title: input.roleTitle,
        department: input.department,
        mission_summary: input.missionSummary,
        autonomy_level: input.autonomyLevel,
        risk_ceiling: input.riskCeiling,
        preferred_model_tier: input.preferredModelTier,
        status: input.status,
        avatar_config: input.avatarConfig,
        agent_os_memory: input.agentOsMemory,
        version: 1,
      })
      .select('*')
      .single();

    if (error && this.isMissingTableErr(error)) return saveAgentMemory();
    if (error || !data) throw new Error(error?.message || 'Erreur création agent');
    const agent = this.mapAgent(data);

    const { data: schedRow, error: schedErr } = await admin
      .from('agent_schedules')
      .insert({
        organization_id: agent.organizationId,
        agent_id: agent.id,
        timezone: 'Europe/Paris',
        work_days: ['mon', 'tue', 'wed', 'thu', 'fri'],
        start_time: '09:00',
        end_time: '18:00',
        availability_mode: 'business_hours',
        machine_exec_budget_min: 120,
        priority: 5,
      })
      .select('*')
      .single();

    await this.recordAudit(agent.organizationId, {
      actorType: 'human',
      actorId: userId,
      action: 'agent.created',
      targetType: 'agent',
      targetId: agent.id,
      riskClass: agent.riskCeiling,
      decision: 'allowed',
      metadata: { name: agent.name, roleTitle: agent.roleTitle },
    });

    return { agent, schedule: !schedErr && schedRow ? this.mapSchedule(schedRow) : null };
  }

  async updateAgent(
    orgId: string,
    agentId: string,
    patch: Partial<
      Pick<
        AgentRecord,
        'name' | 'roleTitle' | 'department' | 'missionSummary' | 'status' | 'autonomyLevel' | 'riskCeiling' | 'avatarConfig' | 'agentOsMemory'
      >
    >,
  ) {
    const updateMemory = () => {
      const idx = previewStore.agents.findIndex((a) => a.id === agentId && a.organizationId === orgId);
      if (idx === -1) throw new Error('Agent introuvable');
      previewStore.agents[idx] = {
        ...previewStore.agents[idx],
        ...patch,
        roleProfile:
          patch.agentOsMemory?.roleProfile ||
          previewStore.agents[idx].roleProfile ||
          previewStore.agents[idx].agentOsMemory?.roleProfile,
      };
      return previewStore.agents[idx];
    };
    const admin = getSupabaseAdmin();
    if (!admin) return updateMemory();

    const updateFields: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.name !== undefined) updateFields.name = patch.name;
    if (patch.roleTitle !== undefined) updateFields.role_title = patch.roleTitle;
    if (patch.department !== undefined) updateFields.department = patch.department;
    if (patch.missionSummary !== undefined) updateFields.mission_summary = patch.missionSummary;
    if (patch.status !== undefined) updateFields.status = patch.status;
    if (patch.autonomyLevel !== undefined) updateFields.autonomy_level = patch.autonomyLevel;
    if (patch.riskCeiling !== undefined) updateFields.risk_ceiling = patch.riskCeiling;
    if (patch.avatarConfig !== undefined) updateFields.avatar_config = patch.avatarConfig;
    if (patch.agentOsMemory !== undefined) updateFields.agent_os_memory = patch.agentOsMemory;

    const { data, error } = await admin
      .from('agents')
      .update(updateFields)
      .eq('id', agentId)
      .eq('organization_id', orgId)
      .select('*')
      .single();
    if (error && this.isMissingTableErr(error)) return updateMemory();
    if (error || !data) throw new Error(error?.message || 'Erreur mise à jour agent');
    return this.mapAgent(data);
  }

  async findAgentById(agentId: string, organizationId?: string): Promise<AgentRecord | null> {
    const memMatch = previewStore.agents.find(
      (a) => a.id === agentId && (!organizationId || a.organizationId === organizationId),
    );
    const admin = getSupabaseAdmin();
    if (!admin) return memMatch || null;

    let query = admin.from('agents').select('*').eq('id', agentId);
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }
    const { data, error } = await query.maybeSingle();
    if ((error && this.isMissingTableErr(error)) || !data) {
      return memMatch || null;
    }
    return this.mapAgent(data);
  }

  async listAgents(organizationId: string): Promise<AgentRecord[]> {
    const memAgents = previewStore.agents
      .filter((a) => a.organizationId === organizationId && a.status !== 'archived')
      .map((a) => ({
        ...a,
        roleProfile: a.roleProfile || a.agentOsMemory?.roleProfile,
      }));
    const admin = getSupabaseAdmin();
    if (!admin || organizationId === 'preview-org-default') {
      return memAgents;
    }
    const { data, error } = await admin
      .from('agents')
      .select('*')
      .eq('organization_id', organizationId)
      .neq('status', 'archived')
      .order('created_at', { ascending: false });
    if (error && this.isMissingTableErr(error)) {
      return memAgents;
    }
    const dbAgents = (data || []).map((r) => this.mapAgent(r));
    const memOnly = memAgents.filter((m) => !dbAgents.some((d) => d.id === m.id));
    return [...memOnly, ...dbAgents];
  }

  async dismissAgentAndCascade(
    userId: string,
    orgId: string,
    agentId: string,
    options?: { positionId?: string; reason?: string },
  ): Promise<{ dismissedAgentId: string; removedPositionIds: string[] }> {
    const existing = await this.findAgentById(agentId, orgId);

    // 1. Remove from in-memory core stores
    previewStore.agents = previewStore.agents.filter(
      (a) => !(a.id === agentId && a.organizationId === orgId),
    );
    previewStore.schedules = previewStore.schedules.filter(
      (s) => !(s.agentId === agentId && s.organizationId === orgId),
    );
    previewStore.permissions = previewStore.permissions.filter(
      (p) => !(p.agentId === agentId && p.organizationId === orgId),
    );
    previewStore.missions = previewStore.missions.filter(
      (m) => !(m.agentId === agentId && m.organizationId === orgId),
    );

    // 2. Purge Phase23 (positions, assignments, avatars, movements), Agent Desk, & Intelligence Cache
    const [{ phase23Repo }, { purgeAgentFromDeskStore }, { purgeAgentIntelligenceCache }] =
      await Promise.all([
        import('./repositoryPhase23.ts'),
        import('./agentDeskEngine.ts'),
        import('./grandRagAndCacheService.ts'),
      ]);

    const removedPositionIds = await phase23Repo.purgeAgentAndPosition(
      orgId,
      agentId,
      options?.positionId,
    );
    await purgeAgentFromDeskStore(orgId, agentId).catch(() => undefined);
    await purgeAgentIntelligenceCache(orgId, agentId).catch(() => undefined);

    // 3. Remove from Supabase core tables + agent row itself
    const admin = getSupabaseAdmin();
    if (admin) {
      await Promise.all([
        admin.from('agent_schedules').delete().eq('organization_id', orgId).eq('agent_id', agentId),
        admin.from('permission_policies').delete().eq('organization_id', orgId).eq('agent_id', agentId),
        admin.from('missions').delete().eq('organization_id', orgId).eq('agent_id', agentId),
      ]).catch(() => undefined);

      const { error: delErr } = await admin
        .from('agents')
        .delete()
        .eq('id', agentId)
        .eq('organization_id', orgId);
      if (delErr && !this.isMissingTableErr(delErr)) {
        throw new Error(delErr.message || 'Impossible de licencier cet agent.');
      }
    }

    // 4. Record compliance audit trail
    await this.recordAudit(orgId, {
      actorType: 'human',
      actorId: userId,
      action: 'agent.dismissed_cascade',
      targetType: 'agent',
      targetId: agentId,
      riskClass: 'D',
      decision: 'approved',
      metadata: {
        agentName: existing?.name || 'Agent',
        roleTitle: existing?.roleTitle || '',
        removedPositionIds,
        reason: options?.reason || 'Licenciement et suppression complète du poste recruté',
      },
    });

    return {
      dismissedAgentId: agentId,
      removedPositionIds,
    };
  }

  async upsertSchedule(orgId: string, agentId: string, schedule: Omit<AgentSchedule, 'id' | 'organizationId' | 'agentId' | 'updatedAt'>) {
    const upsertMemory = (): AgentSchedule => {
      const idx = previewStore.schedules.findIndex((s) => s.agentId === agentId && s.organizationId === orgId);
      const record: AgentSchedule = {
        ...schedule,
        id: idx >= 0 ? previewStore.schedules[idx].id : crypto.randomUUID(),
        organizationId: orgId,
        agentId,
        updatedAt: new Date().toISOString(),
      };
      if (idx >= 0) previewStore.schedules[idx] = record;
      else previewStore.schedules.push(record);
      return record;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return upsertMemory();

    const { data, error } = await admin
      .from('agent_schedules')
      .upsert(
        {
          organization_id: orgId,
          agent_id: agentId,
          timezone: schedule.timezone,
          work_days: schedule.workDays,
          start_time: schedule.startTime,
          end_time: schedule.endTime,
          break_windows: schedule.breakWindows,
          availability_mode: schedule.availabilityMode,
          machine_exec_budget_min: schedule.machineExecBudgetMin,
          exceptions: schedule.exceptions,
          priority: schedule.priority,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'agent_id' },
      )
      .select('*')
      .single();
    if (error && this.isMissingTableErr(error)) return upsertMemory();
    if (error || !data) throw new Error(error?.message || 'Erreur horaire');
    return this.mapSchedule(data);
  }

  async createPermissionPolicy(userId: string, policy: Omit<PermissionPolicy, 'id' | 'createdAt' | 'revokedAt'>) {
    const createMemory = async (): Promise<PermissionPolicy> => {
      const record: PermissionPolicy = {
        ...policy,
        id: crypto.randomUUID(),
        revokedAt: null,
        createdAt: new Date().toISOString(),
      };
      previewStore.permissions.unshift(record);
      await this.recordAudit(policy.organizationId, {
        actorType: 'human',
        actorId: userId,
        action: 'permission.granted',
        targetType: 'agent',
        targetId: policy.agentId,
        riskClass: policy.riskClass,
        decision: 'allowed',
        metadata: { scopeTarget: policy.scopeTarget, summary: policy.compiledSummary },
      });
      return record;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMemory();

    const { data, error } = await admin
      .from('permission_policies')
      .insert({
        organization_id: policy.organizationId,
        agent_id: policy.agentId,
        created_by: userId,
        natural_language_rule: policy.naturalLanguageRule,
        compiled_summary: policy.compiledSummary,
        access_levels: policy.accessLevels,
        scope_type: policy.scopeType,
        scope_target: policy.scopeTarget,
        risk_class: policy.riskClass,
        requires_explicit_approval: policy.requiresExplicitApproval,
        expires_at: policy.expiresAt || null,
      })
      .select('*')
      .single();
    if (error && this.isMissingTableErr(error)) return createMemory();
    if (error || !data) throw new Error(error?.message || 'Erreur création permission');

    await this.recordAudit(policy.organizationId, {
      actorType: 'human',
      actorId: userId,
      action: 'permission.granted',
      targetType: 'agent',
      targetId: policy.agentId,
      riskClass: policy.riskClass,
      decision: 'allowed',
      metadata: { scopeTarget: policy.scopeTarget },
    });
    return this.mapPermission(data);
  }

  async revokePermissionPolicy(userId: string, orgId: string, policyId: string) {
    const now = new Date().toISOString();
    const revokeMemory = async () => {
      const idx = previewStore.permissions.findIndex((p) => p.id === policyId && p.organizationId === orgId);
      if (idx === -1) throw new Error('Permission introuvable');
      previewStore.permissions[idx] = { ...previewStore.permissions[idx], revokedAt: now };
      await this.recordAudit(orgId, {
        actorType: 'human',
        actorId: userId,
        action: 'permission.revoked',
        targetType: 'permission_policy',
        targetId: policyId,
        riskClass: previewStore.permissions[idx].riskClass,
        decision: 'blocked',
        metadata: {},
      });
      return previewStore.permissions[idx];
    };
    const admin = getSupabaseAdmin();
    if (!admin) return revokeMemory();

    const { data, error } = await admin
      .from('permission_policies')
      .update({ revoked_at: now })
      .eq('id', policyId)
      .eq('organization_id', orgId)
      .select('*')
      .single();
    if (error && this.isMissingTableErr(error)) return revokeMemory();
    if (error || !data) throw new Error(error?.message || 'Erreur révocation permission');
    await this.recordAudit(orgId, {
      actorType: 'human',
      actorId: userId,
      action: 'permission.revoked',
      targetType: 'permission_policy',
      targetId: policyId,
      riskClass: data.risk_class,
      decision: 'blocked',
      metadata: {},
    });
    return this.mapPermission(data);
  }

  async createMission(userId: string, mission: Omit<MissionRecord, 'id' | 'createdAt'>) {
    const createMemory = async () => {
      const duplicate = previewStore.missions.find(
        (m) => m.deduplicationKey === mission.deduplicationKey,
      );
      if (duplicate) {
        return { mission: duplicate, deduplicated: true };
      }
      const record: MissionRecord = {
        ...mission,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      previewStore.missions.unshift(record);
      await this.meterCredits(mission.organizationId, 'ai_reasoning', -mission.creditsSpent, `Mission : ${mission.title}`, `mission-${record.id}`);
      await this.recordAudit(mission.organizationId, {
        actorType: 'agent',
        actorId: mission.agentId,
        action: 'mission.executed',
        targetType: 'mission',
        targetId: record.id,
        riskClass: record.riskClass,
        decision: record.status === 'awaiting_approval' ? 'pending_approval' : 'allowed',
        metadata: { title: record.title, modelUsed: record.modelUsed },
      });
      return { mission: record, deduplicated: false };
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMemory();

    // Deduplication check
    const { data: existing, error: exErr } = await admin
      .from('missions')
      .select('*')
      .eq('deduplication_key', mission.deduplicationKey)
      .maybeSingle();

    if (exErr && this.isMissingTableErr(exErr)) return createMemory();
    if (existing) {
      return { mission: this.mapMission(existing), deduplicated: true };
    }

    const { data, error } = await admin
      .from('missions')
      .insert({
        organization_id: mission.organizationId,
        agent_id: mission.agentId,
        created_by: userId,
        title: mission.title,
        objective: mission.objective,
        trigger_type: mission.triggerType,
        status: mission.status,
        risk_class: mission.riskClass,
        deduplication_key: mission.deduplicationKey,
        steps: mission.steps,
        result_summary: mission.resultSummary || null,
        deliverable_asset_ids: mission.deliverableAssetIds,
        model_used: mission.modelUsed || null,
        credits_spent: mission.creditsSpent,
      })
      .select('*')
      .single();

    if (error && this.isMissingTableErr(error)) return createMemory();
    if (error || !data) throw new Error(error?.message || 'Erreur création mission');
    const created = this.mapMission(data);

    await this.meterCredits(
      mission.organizationId,
      'ai_reasoning',
      -mission.creditsSpent,
      `Mission UAIE : ${mission.title}`,
      `mission-${created.id}`,
    );

    await this.recordAudit(mission.organizationId, {
      actorType: 'agent',
      actorId: mission.agentId,
      action: 'mission.executed',
      targetType: 'mission',
      targetId: created.id,
      riskClass: created.riskClass,
      decision: created.status === 'awaiting_approval' ? 'pending_approval' : 'allowed',
      metadata: { title: created.title, modelUsed: created.modelUsed },
    });

    return { mission: created, deduplicated: false };
  }

  async resolveMissionApproval(userId: string, orgId: string, missionId: string, decision: 'approve' | 'cancel') {
    const admin = getSupabaseAdmin();
    const nextStatus = decision === 'approve' ? 'completed' : 'cancelled';

    const resolveMemory = async () => {
      const idx = previewStore.missions.findIndex((m) => m.id === missionId && m.organizationId === orgId);
      if (idx === -1) throw new Error('Mission introuvable');
      const m = previewStore.missions[idx];
      const updatedSteps = m.steps.map((s) =>
        s.status === 'awaiting_approval'
          ? { ...s, status: decision === 'approve' ? ('completed' as const) : ('blocked' as const) }
          : s,
      );
      previewStore.missions[idx] = { ...m, status: nextStatus, steps: updatedSteps };
      await this.recordAudit(orgId, {
        actorType: 'human',
        actorId: userId,
        action: `mission.${decision}`,
        targetType: 'mission',
        targetId: missionId,
        riskClass: m.riskClass,
        decision: decision === 'approve' ? 'approved' : 'blocked',
        metadata: { title: m.title },
      });
      return previewStore.missions[idx];
    };

    if (!admin) return resolveMemory();

    const { data: current, error: currErr } = await admin
      .from('missions')
      .select('*')
      .eq('id', missionId)
      .eq('organization_id', orgId)
      .single();
    if (currErr && this.isMissingTableErr(currErr)) return resolveMemory();
    if (!current) {
      if (previewStore.missions.some((m) => m.id === missionId && m.organizationId === orgId)) {
        return resolveMemory();
      }
      throw new Error('Mission introuvable');
    }

    const steps = ((current.steps as MissionRecord['steps']) || []).map((s) =>
      s.status === 'awaiting_approval'
        ? { ...s, status: decision === 'approve' ? 'completed' : 'blocked' }
        : s,
    );

    const { data, error } = await admin
      .from('missions')
      .update({ status: nextStatus, steps, updated_at: new Date().toISOString() })
      .eq('id', missionId)
      .eq('organization_id', orgId)
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message || 'Erreur validation mission');

    await this.recordAudit(orgId, {
      actorType: 'human',
      actorId: userId,
      action: `mission.${decision}`,
      targetType: 'mission',
      targetId: missionId,
      riskClass: current.risk_class,
      decision: decision === 'approve' ? 'approved' : 'blocked',
      metadata: { title: current.title },
    });

    return this.mapMission(data);
  }

  async findMission(orgId: string, missionId: string): Promise<MissionRecord | null> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return previewStore.missions.find((m) => m.id === missionId && m.organizationId === orgId) || null;
    }
    const { data, error } = await admin
      .from('missions')
      .select('*')
      .eq('id', missionId)
      .eq('organization_id', orgId)
      .maybeSingle();
    if (error && this.isMissingTableErr(error)) {
      return previewStore.missions.find((m) => m.id === missionId && m.organizationId === orgId) || null;
    }
    return data
      ? this.mapMission(data)
      : previewStore.missions.find((m) => m.id === missionId && m.organizationId === orgId) || null;
  }

  async updateMission(
    userId: string,
    orgId: string,
    missionId: string,
    patch: Partial<
      Pick<
        MissionRecord,
        'title' | 'objective' | 'agentId' | 'triggerType' | 'status' | 'riskClass' | 'steps' | 'resultSummary' | 'modelUsed' | 'interventionCountry'
      >
    >,
  ): Promise<MissionRecord> {
    const updateMemory = async (): Promise<MissionRecord> => {
      const idx = previewStore.missions.findIndex((m) => m.id === missionId && m.organizationId === orgId);
      if (idx === -1) throw new Error('Mission introuvable');
      const next: MissionRecord = {
        ...previewStore.missions[idx],
        ...patch,
      };
      previewStore.missions[idx] = next;
      await this.recordAudit(orgId, {
        actorType: 'human',
        actorId: userId,
        action: 'mission.updated',
        targetType: 'mission',
        targetId: missionId,
        riskClass: next.riskClass,
        decision: 'allowed',
        metadata: { title: next.title, status: next.status },
      });
      return next;
    };

    const admin = getSupabaseAdmin();
    if (!admin) return updateMemory();

    const updateFields: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.title !== undefined) updateFields.title = patch.title;
    if (patch.objective !== undefined) updateFields.objective = patch.objective;
    if (patch.agentId !== undefined) updateFields.agent_id = patch.agentId;
    if (patch.triggerType !== undefined) updateFields.trigger_type = patch.triggerType;
    if (patch.status !== undefined) updateFields.status = patch.status;
    if (patch.riskClass !== undefined) updateFields.risk_class = patch.riskClass;
    if (patch.steps !== undefined) updateFields.steps = patch.steps;
    if (patch.resultSummary !== undefined) updateFields.result_summary = patch.resultSummary;
    if (patch.modelUsed !== undefined) updateFields.model_used = patch.modelUsed;

    const { data, error } = await admin
      .from('missions')
      .update(updateFields)
      .eq('id', missionId)
      .eq('organization_id', orgId)
      .select('*')
      .single();

    if (error && this.isMissingTableErr(error)) return updateMemory();
    if (!data) {
      if (previewStore.missions.some((m) => m.id === missionId && m.organizationId === orgId)) {
        return updateMemory();
      }
      throw new Error(error?.message || 'Mission introuvable');
    }

    const mapped = this.mapMission(data);
    if (patch.interventionCountry !== undefined) mapped.interventionCountry = patch.interventionCountry;

    await this.recordAudit(orgId, {
      actorType: 'human',
      actorId: userId,
      action: 'mission.updated',
      targetType: 'mission',
      targetId: missionId,
      riskClass: mapped.riskClass,
      decision: 'allowed',
      metadata: { title: mapped.title, status: mapped.status },
    });

    return mapped;
  }

  async deleteMission(userId: string, orgId: string, missionId: string): Promise<void> {
    previewStore.missions = previewStore.missions.filter(
      (m) => !(m.id === missionId && m.organizationId === orgId),
    );
    const admin = getSupabaseAdmin();
    if (admin) {
      const { error } = await admin
        .from('missions')
        .delete()
        .eq('id', missionId)
        .eq('organization_id', orgId);
      if (error && !this.isMissingTableErr(error)) {
        throw new Error(error.message || 'Erreur suppression mission');
      }
    }
    await this.recordAudit(orgId, {
      actorType: 'human',
      actorId: userId,
      action: 'mission.deleted',
      targetType: 'mission',
      targetId: missionId,
      riskClass: 'D',
      decision: 'approved',
      metadata: {},
    });
  }

  async registerAsset(userId: string, asset: Omit<StorageAsset, 'id' | 'createdAt' | 'signedUrl'>) {
    const saveMemory = async () => {
      const record: StorageAsset = {
        ...asset,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      previewStore.assets.unshift(record);
      await this.recordAudit(asset.organizationId, {
        actorType: 'human',
        actorId: userId,
        action: 'asset.uploaded_r2',
        targetType: 'storage_asset',
        targetId: record.id,
        riskClass: 'A',
        decision: 'allowed',
        metadata: { filename: record.filename, bucket: record.r2Bucket, key: record.r2ObjectKey },
      });
      return record;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return saveMemory();

    const { data, error } = await admin
      .from('storage_assets')
      .insert({
        organization_id: asset.organizationId,
        owner_user_id: userId,
        agent_id: asset.agentId || null,
        mission_id: asset.missionId || null,
        category: asset.category,
        filename: asset.filename,
        mime_type: asset.mimeType,
        size_bytes: asset.sizeBytes,
        r2_bucket: asset.r2Bucket,
        r2_object_key: asset.r2ObjectKey,
        sha256_checksum: asset.sha256Checksum,
        visibility: asset.visibility,
      })
      .select('*')
      .single();
    if (error && this.isMissingTableErr(error)) return saveMemory();
    if (error || !data) throw new Error(error?.message || 'Erreur lors de l’enregistrement du fichier sécurisé');

    await this.recordAudit(asset.organizationId, {
      actorType: 'human',
      actorId: userId,
      action: 'asset.uploaded_r2',
      targetType: 'storage_asset',
      targetId: data.id,
      riskClass: 'A',
      decision: 'allowed',
      metadata: { filename: asset.filename, bucket: asset.r2Bucket },
    });
    return this.mapAsset(data);
  }

  async findAsset(orgId: string, assetId: string): Promise<StorageAsset | null> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return previewStore.assets.find((a) => a.id === assetId && a.organizationId === orgId) || null;
    }
    const { data, error } = await admin
      .from('storage_assets')
      .select('*')
      .eq('id', assetId)
      .eq('organization_id', orgId)
      .maybeSingle();
    if (error && this.isMissingTableErr(error)) {
      return previewStore.assets.find((a) => a.id === assetId && a.organizationId === orgId) || null;
    }
    return data ? this.mapAsset(data) : previewStore.assets.find((a) => a.id === assetId && a.organizationId === orgId) || null;
  }

  async deleteAssetRecord(userId: string, orgId: string, assetId: string) {
    const admin = getSupabaseAdmin();
    previewStore.assets = previewStore.assets.filter(
      (a) => !(a.id === assetId && a.organizationId === orgId),
    );
    if (!admin) return;
    await admin.from('storage_assets').delete().eq('id', assetId).eq('organization_id', orgId);
    await this.recordAudit(orgId, {
      actorType: 'human',
      actorId: userId,
      action: 'asset.deleted_r2',
      targetType: 'storage_asset',
      targetId: assetId,
      riskClass: 'D',
      decision: 'approved',
      metadata: {},
    });
  }

  private walletLocks = new Map<string, Promise<void>>();

  private async withOrgWalletLock<T>(orgId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.walletLocks.get(orgId) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => gate);
    this.walletLocks.set(orgId, chained);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.walletLocks.get(orgId) === chained) {
        this.walletLocks.delete(orgId);
      }
    }
  }

  async meterCredits(
    orgId: string,
    resourceType: CreditLedgerEntry['resourceType'],
    deltaCredits: number,
    description: string,
    idempotencyKey: string,
  ) {
    return this.withOrgWalletLock(orgId, async () => {
      const meterMemory = () => {
        if (previewStore.ledger.some((l) => l.idempotencyKey === idempotencyKey)) return;
        previewStore.ledger.unshift({
          id: crypto.randomUUID(),
          organizationId: orgId,
          resourceType,
          deltaCredits,
          byomExternal: false,
          description,
          idempotencyKey,
          createdAt: new Date().toISOString(),
        });
        const wallet = previewStore.wallets[orgId] || {
          organizationId: orgId,
          purchasedCredits: 100,
          monthlyIncludedCredits: 50,
          updatedAt: new Date().toISOString(),
        };
        const spend = deltaCredits < 0 ? Math.abs(deltaCredits) : 0;
        const creditAdd = deltaCredits > 0 ? deltaCredits : 0;
        if (creditAdd > 0) {
          wallet.purchasedCredits = Number((wallet.purchasedCredits + creditAdd).toFixed(4));
        } else if (spend > 0) {
          if (wallet.monthlyIncludedCredits >= spend) {
            wallet.monthlyIncludedCredits = Number((wallet.monthlyIncludedCredits - spend).toFixed(4));
          } else {
            const rem = spend - wallet.monthlyIncludedCredits;
            wallet.monthlyIncludedCredits = 0;
            wallet.purchasedCredits = Math.max(0, Number((wallet.purchasedCredits - rem).toFixed(4)));
          }
        }
        wallet.updatedAt = new Date().toISOString();
        previewStore.wallets[orgId] = wallet;
      };

      const admin = getSupabaseAdmin();
      if (!admin) {
        meterMemory();
        return;
      }

      const { error } = await admin.from('credit_ledger').insert({
        organization_id: orgId,
        resource_type: resourceType,
        delta_credits: deltaCredits,
        byom_external: false,
        description,
        idempotency_key: idempotencyKey,
      });
      if (error) {
        if (this.isMissingTableErr(error)) {
          meterMemory();
          return;
        }
        if (error.code === '23505') {
          return;
        }
        console.warn('[CreditLedger] Insert warning:', error.message);
        return;
      }

      for (let attempt = 0; attempt < 4; attempt++) {
        const { data: wallet } = await admin
          .from('credit_wallets')
          .select('*')
          .eq('organization_id', orgId)
          .maybeSingle();

        if (!wallet) {
          const initialPurchased = deltaCredits > 0 ? Number((100 + deltaCredits).toFixed(4)) : 100;
          const initialMonthly =
            deltaCredits < 0 ? Math.max(0, Number((50 + deltaCredits).toFixed(4))) : 50;
          const { error: initErr } = await admin.from('credit_wallets').insert({
            organization_id: orgId,
            purchased_credits: initialPurchased,
            monthly_included_credits: initialMonthly,
            updated_at: new Date().toISOString(),
          });
          if (!initErr) return;
          continue;
        }

        const curPurchased = Number(wallet.purchased_credits);
        const curMonthly = Number(wallet.monthly_included_credits);
        let nextPurchased = curPurchased;
        let nextMonthly = curMonthly;

        if (deltaCredits > 0) {
          nextPurchased = Number((curPurchased + deltaCredits).toFixed(4));
        } else if (deltaCredits < 0) {
          const spend = Math.abs(deltaCredits);
          if (curMonthly >= spend) {
            nextMonthly = Number((curMonthly - spend).toFixed(4));
          } else {
            const rem = spend - curMonthly;
            nextMonthly = 0;
            nextPurchased = Math.max(0, Number((curPurchased - rem).toFixed(4)));
          }
        }

        const { data: updated } = await admin
          .from('credit_wallets')
          .update({
            monthly_included_credits: nextMonthly,
            purchased_credits: nextPurchased,
            updated_at: new Date().toISOString(),
          })
          .eq('organization_id', orgId)
          .eq('monthly_included_credits', wallet.monthly_included_credits)
          .eq('purchased_credits', wallet.purchased_credits)
          .select('organization_id')
          .maybeSingle();

        if (updated) return;
      }
      console.error(`[CreditWallet] Optimistic CAS failed after retries for org=${orgId}`);
    });
  }

  async recordAudit(
    orgId: string,
    entry: Omit<AuditLogRecord, 'id' | 'organizationId' | 'createdAt'>,
  ) {
    const pushMem = () => {
      previewStore.auditLogs.unshift({
        ...entry,
        id: crypto.randomUUID(),
        organizationId: orgId,
        createdAt: new Date().toISOString(),
      });
    };
    const admin = getSupabaseAdmin();
    if (!admin) {
      pushMem();
      return;
    }

    const { error } = await admin.from('audit_logs').insert({
      organization_id: orgId,
      actor_type: entry.actorType,
      actor_id: entry.actorId,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId || null,
      risk_class: entry.riskClass,
      decision: entry.decision,
      metadata: entry.metadata,
    });
    if (error && this.isMissingTableErr(error)) pushMem();
  }

  private mapOrg(r: Record<string, any>): Organization {
    const summary =
      r.digital_twin_summary && typeof r.digital_twin_summary === 'object'
        ? (r.digital_twin_summary as Record<string, unknown>)
        : {};
    return {
      id: r.id,
      ownerUserId: r.owner_user_id,
      name: r.name,
      slug: r.slug,
      sector: r.sector,
      country: r.country,
      defaultLanguage: r.default_language,
      timezone: r.timezone,
      currency: r.currency,
      planTier: r.plan_tier,
      extraAgentSlots: Math.max(Number(r.extra_agent_slots || 0), Number(summary.extraAgentSlots || 0)),
      createdAt: r.created_at,
    };
  }

  private mapProfession(r: Record<string, any>): ProfessionDefinition {
    return {
      id: r.id,
      organizationId: r.organization_id,
      title: r.title,
      slug: r.slug,
      domain: r.domain,
      category: r.category,
      description: r.description,
      isRegulated: Boolean(r.is_regulated),
      guardrailPolicy: r.guardrail_policy,
      responsibilities: r.responsibilities || [],
      tasks: r.tasks || [],
      skillsRequired: r.skills_required || [],
      toolsRequired: r.tools_required || [],
      softwareRequired: r.software_required || [],
      defaultPermissions: r.default_permissions || [],
      expectedDeliverables: r.expected_deliverables || [],
      workMethods: r.work_methods || [],
      version: r.version || 1,
      visibility: r.visibility,
      createdAt: r.created_at,
    };
  }

  private mapSkill(r: Record<string, any>): SkillDefinition {
    return {
      id: r.id,
      organizationId: r.organization_id,
      name: r.name,
      category: r.category,
      description: r.description,
      riskClass: r.risk_class,
      triggerConditions: r.trigger_conditions || [],
      inputsSchema: r.inputs_schema || [],
      outputsSchema: r.outputs_schema || [],
      executionSteps: r.execution_steps || [],
      failureModes: r.failure_modes || [],
      version: r.version || 1,
      isShared: Boolean(r.is_shared),
      createdAt: r.created_at,
    };
  }

  private mapAgent(r: Record<string, any>): AgentRecord {
    const memory = r.agent_os_memory || { facts: [], procedures: [], preferences: [] };
    return {
      id: r.id,
      organizationId: r.organization_id,
      professionId: r.profession_id,
      name: r.name,
      roleTitle: r.role_title,
      department: r.department,
      missionSummary: r.mission_summary,
      autonomyLevel: r.autonomy_level,
      riskCeiling: r.risk_ceiling,
      preferredModelTier: r.preferred_model_tier,
      status: r.status,
      avatarConfig: r.avatar_config || { style: 'monogram', accentColor: '#0284C7' },
      agentOsMemory: memory,
      roleProfile: memory.roleProfile || undefined,
      version: r.version || 1,
      createdAt: r.created_at,
    };
  }

  private mapSchedule(r: Record<string, any>): AgentSchedule {
    return {
      id: r.id,
      organizationId: r.organization_id,
      agentId: r.agent_id,
      timezone: r.timezone,
      workDays: r.work_days || [],
      startTime: r.start_time,
      endTime: r.end_time,
      breakWindows: r.break_windows || [],
      availabilityMode: r.availability_mode,
      machineExecBudgetMin: r.machine_exec_budget_min,
      exceptions: r.exceptions || [],
      priority: r.priority,
      updatedAt: r.updated_at,
    };
  }

  private mapPermission(r: Record<string, any>): PermissionPolicy {
    return {
      id: r.id,
      organizationId: r.organization_id,
      agentId: r.agent_id,
      naturalLanguageRule: r.natural_language_rule,
      compiledSummary: r.compiled_summary,
      accessLevels: r.access_levels || [],
      scopeType: r.scope_type,
      scopeTarget: r.scope_target,
      riskClass: r.risk_class,
      requiresExplicitApproval: Boolean(r.requires_explicit_approval),
      expiresAt: r.expires_at,
      revokedAt: r.revoked_at,
      createdAt: r.created_at,
    };
  }

  private mapMission(r: Record<string, any>): MissionRecord {
    return {
      id: r.id,
      organizationId: r.organization_id,
      agentId: r.agent_id,
      title: r.title,
      objective: r.objective,
      triggerType: r.trigger_type,
      status: r.status,
      riskClass: r.risk_class,
      deduplicationKey: r.deduplication_key,
      steps: r.steps || [],
      resultSummary: r.result_summary,
      deliverableAssetIds: r.deliverable_asset_ids || [],
      modelUsed: r.model_used,
      creditsSpent: Number(r.credits_spent || 0),
      createdAt: r.created_at,
    };
  }

  private mapAsset(r: Record<string, any>): StorageAsset {
    return {
      id: r.id,
      organizationId: r.organization_id,
      agentId: r.agent_id,
      missionId: r.mission_id,
      category: r.category,
      filename: r.filename,
      mimeType: r.mime_type,
      sizeBytes: Number(r.size_bytes),
      r2Bucket: r.r2_bucket,
      r2ObjectKey: r.r2_object_key,
      sha256Checksum: r.sha256_checksum,
      visibility: r.visibility,
      createdAt: r.created_at,
    };
  }

  private mapAudit(r: Record<string, any>): AuditLogRecord {
    return {
      id: r.id,
      organizationId: r.organization_id,
      actorType: r.actor_type,
      actorId: r.actor_id,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      riskClass: r.risk_class,
      decision: r.decision,
      metadata: r.metadata || {},
      createdAt: r.created_at,
    };
  }
}

export const repository = new WorkforceRepository();
