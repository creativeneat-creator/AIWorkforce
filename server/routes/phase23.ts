import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import {
  SUPPORTED_LANGUAGES,
  type CompanyBlueprintProposal,
  type SupportedLanguage,
  type WorkforceMovementType,
} from '../../src/shared/types.ts';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import {
  computeDeterministicGradebook,
  phase23Repo,
} from '../services/repositoryPhase23.ts';
import {
  evaluateStudentCopyWithUAIE,
  generateAdaptiveQuizWithUAIE,
  generateCompanyBlueprintWithUAIE,
  generateLessonAndExamWithUAIE,
  orchestrateDirectorReportWithUAIE,
  runSocraticTutorTurnWithUAIE,
} from '../services/geminiPhase23.ts';
import { planAndRunMissionWithUAIE } from '../services/gemini.ts';
import { isR2Configured, uploadBufferToR2 } from '../services/r2.ts';
import { generateSpeechWavWithGemini, transcribeAudioWithGemini } from '../services/byomRouter.ts';
import { exportToDocxBuffer, exportToPdfBuffer, exportToXlsxBuffer } from '../services/documentExporter.ts';

const router = express.Router();
const copyUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function getActorId(req: AuthenticatedRequest) {
  return req.authUser?.id || 'preview-user';
}

async function ensureAccess(req: AuthenticatedRequest, orgId: string) {
  if (req.isPreviewSession || !req.authUser) return;
  await repository.assertOrganizationAccess(req.authUser.id, orgId);
}

// ==================== PHASE 2 ROUTES ====================

router.get('/phase2/state', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const state = await phase23Repo.getPhase2State(orgId);
    res.json(state);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur de chargement de la structure.' });
  }
});

router.post('/phase2/company-blueprint', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, description, country = 'FR', language = 'fr' } = req.body || {};
    if (!organizationId || !description || typeof description !== 'string') {
      res.status(400).json({ error: 'Description de l’entreprise requise.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const result = await generateCompanyBlueprintWithUAIE({
      description: description.trim(),
      country: String(country),
      language: (SUPPORTED_LANGUAGES.includes(language) ? language : 'fr') as SupportedLanguage,
    });
    await repository.meterCredits(
      String(organizationId),
      'ai_reasoning',
      -1.0,
      `Architecture d’équipe : ${result.blueprint.companyName}`,
      `blueprint-${Date.now()}`,
    );
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors de la génération de l’architecture.' });
  }
});

router.post('/phase2/company-recruit-blueprint', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, blueprint } = req.body as {
      organizationId: string;
      blueprint: CompanyBlueprintProposal;
    };
    if (!organizationId || !blueprint || !Array.isArray(blueprint.positions)) {
      res.status(400).json({ error: 'Blueprint invalide.' });
      return;
    }
    await ensureAccess(req, organizationId);

    const createdPositionByTitle = new Map<string, string>();
    const createdAgentByTitle = new Map<string, string>();
    const recruitedAgents: string[] = [];

    // Sort by hierarchy tier so managers are created first
    const ordered = [...blueprint.positions].sort((a, b) => a.hierarchyTier - b.hierarchyTier);

    for (const pos of ordered) {
      const managerPosId = pos.reportsToTitle ? createdPositionByTitle.get(pos.reportsToTitle) || null : null;
      const managerAgentId = pos.reportsToTitle ? createdAgentByTitle.get(pos.reportsToTitle) || null : null;

      const jobPos = await phase23Repo.createPosition({
        organizationId,
        title: pos.title,
        department: pos.department,
        professionId: null,
        headcountTarget: pos.headcount,
        managerPositionId: managerPosId,
        hierarchyTier: pos.hierarchyTier,
        requiresHumanEscalation: Boolean(pos.requiresHumanEscalation),
        requiredSoftware: pos.requiredSoftware || [],
        responsibilities: pos.responsibilities || [],
        status: 'filled',
      });
      createdPositionByTitle.set(pos.title, jobPos.id);

      for (let i = 1; i <= pos.headcount; i++) {
        const suffix = pos.headcount > 1 ? ` #${i}` : '';
        const { agent } = await repository.createAgent(userId, {
          organizationId,
          professionId: null,
          name: `${pos.title}${suffix}`,
          roleTitle: pos.title,
          department: pos.department,
          missionSummary: (pos.responsibilities || []).join(' · ') || pos.title,
          autonomyLevel: pos.recommendedAutonomy || 2,
          riskCeiling: pos.recommendedRiskCeiling || 'B',
          preferredModelTier: 'balanced',
          status: 'active',
          avatarConfig: { style: '2D', accentColor: pos.hierarchyTier === 1 ? '#0F4C81' : '#0284C7' },
          agentOsMemory: {
            facts: [`Département : ${pos.department}`, `Logiciels : ${(pos.requiredSoftware || []).join(', ')}`],
            procedures: pos.requiresHumanEscalation
              ? ['Escalade humaine obligatoire pour toute décision financière, administrative ou publication externe.']
              : [],
            preferences: [],
          },
        });

        await phase23Repo.createAssignmentAndMovement(userId, {
          organizationId,
          positionId: jobPos.id,
          agentId: agent.id,
          teamName: pos.department,
          managerAgentId,
          movementType: 'recruited',
          reason: `Recrutement collectif depuis AI Company Builder (${blueprint.companyName})`,
        });

        await phase23Repo.saveAvatarProfile({
          organizationId,
          agentId: agent.id,
          displayName: agent.name,
          visualStyle: '2D',
          palettePrimary: pos.hierarchyTier === 1 ? '#0F4C81' : '#0284C7',
          paletteAccent: '#38BDF8',
          culturalAttire: 'professionnel-neutre',
          voicePersona: 'clair-professionnel',
          spokenLanguages: ['fr'],
          personalityTraits: ['Rigoureux', 'Collaboratif'],
          professionalIdentity: `${pos.title} · ${pos.department}`,
        });

        if (!createdAgentByTitle.has(pos.title)) {
          createdAgentByTitle.set(pos.title, agent.id);
        }
        recruitedAgents.push(agent.id);
      }
    }

    res.status(201).json({ recruitedCount: recruitedAgents.length });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur recrutement collectif.' });
  }
});

router.post('/phase2/positions', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.organizationId || !body.title || !body.department) {
      res.status(400).json({ error: 'Organisation, poste et département requis.' });
      return;
    }
    await ensureAccess(req, String(body.organizationId));
    const position = await phase23Repo.createPosition({
      organizationId: String(body.organizationId),
      title: String(body.title).trim(),
      department: String(body.department).trim(),
      professionId: body.professionId || null,
      headcountTarget: Math.max(1, Number(body.headcountTarget) || 1),
      managerPositionId: body.managerPositionId || null,
      hierarchyTier: Math.min(5, Math.max(1, Number(body.hierarchyTier) || 2)),
      requiresHumanEscalation: Boolean(body.requiresHumanEscalation),
      requiredSoftware: Array.isArray(body.requiredSoftware) ? body.requiredSoftware : [],
      responsibilities: Array.isArray(body.responsibilities) ? body.responsibilities : [],
      status: 'open',
    });
    res.status(201).json({ position });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création poste.' });
  }
});

router.post('/phase2/recruit', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, positionId, agentName, roleTitle, department, teamName, managerAgentId } = req.body || {};
    if (!organizationId || !positionId || !agentName) {
      res.status(400).json({ error: 'Organisation, poste et nom de l’agent requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    const { agent } = await repository.createAgent(userId, {
      organizationId: String(organizationId),
      professionId: null,
      name: String(agentName).trim(),
      roleTitle: String(roleTitle || agentName).trim(),
      department: String(department || 'Opérations'),
      missionSummary: `Recruté sur le poste ${roleTitle || agentName}`,
      autonomyLevel: 2,
      riskCeiling: 'B',
      preferredModelTier: 'balanced',
      status: 'active',
      avatarConfig: { style: '2D', accentColor: '#0284C7' },
      agentOsMemory: { facts: [], procedures: [], preferences: [] },
    });

    const assigned = await phase23Repo.createAssignmentAndMovement(userId, {
      organizationId: String(organizationId),
      positionId: String(positionId),
      agentId: agent.id,
      teamName: String(teamName || department || 'Opérations'),
      managerAgentId: managerAgentId ? String(managerAgentId) : null,
      movementType: 'recruited',
      reason: 'Recrutement individuel',
    });

    res.status(201).json({ agent, ...assigned });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur recrutement agent.' });
  }
});

router.post('/phase2/movements', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, agentId, movementType, toPositionId, replacementAgentId, reason } = req.body || {};
    if (!organizationId || !agentId || !movementType) {
      res.status(400).json({ error: 'Paramètres de mouvement RH incomplets.' });
      return;
    }
    const allowedMovements: WorkforceMovementType[] = [
      'recruited',
      'transferred',
      'substituted',
      'suspended',
      'reactivated',
      'archived',
    ];
    if (!allowedMovements.includes(movementType)) {
      res.status(400).json({ error: 'Type de mouvement RH invalide.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const movement = await phase23Repo.performWorkforceMovement(userId, {
      organizationId: String(organizationId),
      agentId: String(agentId),
      movementType: movementType as WorkforceMovementType,
      toPositionId: toPositionId ? String(toPositionId) : null,
      replacementAgentId: replacementAgentId ? String(replacementAgentId) : null,
      reason: String(reason || 'Décision organisationnelle'),
    });
    res.json({ movement });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur mouvement RH.' });
  }
});

router.post('/phase2/avatars', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.organizationId || !body.displayName) {
      res.status(400).json({ error: 'Nom d’affichage et organisation requis.' });
      return;
    }
    await ensureAccess(req, String(body.organizationId));
    const avatar = await phase23Repo.saveAvatarProfile({
      organizationId: String(body.organizationId),
      agentId: body.agentId ? String(body.agentId) : null,
      displayName: String(body.displayName).trim(),
      visualStyle: body.visualStyle || '2D',
      palettePrimary: String(body.palettePrimary || '#0F4C81'),
      paletteAccent: String(body.paletteAccent || '#38BDF8'),
      culturalAttire: String(body.culturalAttire || 'standard'),
      voicePersona: String(body.voicePersona || 'clair-professionnel'),
      spokenLanguages: Array.isArray(body.spokenLanguages) ? body.spokenLanguages : ['fr'],
      personalityTraits: Array.isArray(body.personalityTraits) ? body.personalityTraits : ['Précis'],
      professionalIdentity: String(body.professionalIdentity || ''),
      imageUrl: body.imageUrl ? String(body.imageUrl) : null,
    });
    res.status(201).json({ avatar });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création avatar.' });
  }
});

// Mandatory End-to-End Integration Test Scenario ("Agence de Communication", Addendum §L)
router.post('/phase2/scenario-communication-agency', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const { organizationId, language = 'fr' } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    // 1. Create positions & recruit full team:
    // 1 Marketing Director, 2 Community Managers, 1 Graphic Designer, 1 Video Editor, 1 Developer
    const directorPos = await phase23Repo.createPosition({
      organizationId,
      title: 'Directeur Marketing',
      department: 'Direction & Stratégie',
      headcountTarget: 1,
      hierarchyTier: 1,
      requiresHumanEscalation: true,
      requiredSoftware: ['WordPress', 'Figma'],
      responsibilities: ['Répartir les missions', 'Vérifier les livrables', 'Présenter le rapport au propriétaire'],
      status: 'filled',
    });

    const { agent: director } = await repository.createAgent(userId, {
      organizationId,
      professionId: null,
      name: 'Nadia · Directrice Marketing',
      roleTitle: 'Directeur Marketing',
      department: 'Direction & Stratégie',
      missionSummary: 'Supervise la campagne de l’agence de communication et vérifie chaque livrable.',
      autonomyLevel: 3,
      riskCeiling: 'C',
      preferredModelTier: 'balanced',
      status: 'active',
      avatarConfig: { style: 'editorial', accentColor: '#0F4C81' },
      agentOsMemory: {
        facts: ['Agence de communication digitale', 'Escalade humaine obligatoire avant publication'],
        procedures: ['Vérifier visuels, vidéos, plan éditorial et site WordPress avant rapport final.'],
        preferences: [],
      },
    });
    await phase23Repo.createAssignmentAndMovement(userId, {
      organizationId,
      positionId: directorPos.id,
      agentId: director.id,
      teamName: 'Direction',
      movementType: 'recruited',
      reason: 'Scénario Agence de Communication (Addendum §L)',
    });

    const rolesSpec = [
      { name: 'Sami · Community Manager 1', role: 'Community Manager', dept: 'Réseaux Sociaux', sw: ['Canva'], task: 'Planifier la semaine de publications LinkedIn et Instagram (à valider).' },
      { name: 'Léa · Community Manager 2', role: 'Community Manager', dept: 'Réseaux Sociaux', sw: ['Canva'], task: 'Préparer le calendrier éditorial et les légendes multi-formats (à valider).' },
      { name: 'Yanis · Graphiste', role: 'Graphiste', dept: 'Studio Créatif', sw: ['Photoshop', 'Figma'], task: 'Concevoir les briefs visuels et déclinaisons graphiques de la campagne.' },
      { name: 'Clara · Vidéaste', role: 'Vidéaste', dept: 'Studio Vidéo', sw: ['Premiere Pro', 'DaVinci Resolve'], task: 'Préparer le script, découpage montage et plan d’export vidéo 16:9 & 9:16.' },
      { name: 'Kofi · Développeur WordPress', role: 'Développeur Web', dept: 'Ingénierie Web', sw: ['VS Code', 'WordPress'], task: 'Préparer la mise à jour de la page d’atterrissage WordPress avec contrôle avant mise en ligne.' },
    ];

    const teamSummaries: { agentName: string; roleTitle: string; deliverableTitle: string; output: string }[] = [];

    for (const r of rolesSpec) {
      const pos = await phase23Repo.createPosition({
        organizationId,
        title: r.role,
        department: r.dept,
        headcountTarget: 1,
        managerPositionId: directorPos.id,
        hierarchyTier: 2,
        requiresHumanEscalation: r.role === 'Développeur Web' || r.role === 'Community Manager',
        requiredSoftware: r.sw,
        responsibilities: [r.task],
        status: 'filled',
      });

      const { agent } = await repository.createAgent(userId, {
        organizationId,
        professionId: null,
        name: r.name,
        roleTitle: r.role,
        department: r.dept,
        missionSummary: r.task,
        autonomyLevel: 2,
        riskCeiling: r.role === 'Développeur Web' ? 'D' : 'C',
        preferredModelTier: 'balanced',
        status: 'active',
        avatarConfig: { style: '2D', accentColor: '#0284C7' },
        agentOsMemory: { facts: [`Logiciels : ${r.sw.join(', ')}`], procedures: [], preferences: [] },
      });

      await phase23Repo.createAssignmentAndMovement(userId, {
        organizationId,
        positionId: pos.id,
        agentId: agent.id,
        teamName: r.dept,
        managerAgentId: director.id,
        movementType: 'recruited',
        reason: 'Scénario Agence de Communication',
      });

      await phase23Repo.saveAvatarProfile({
        organizationId,
        agentId: agent.id,
        displayName: agent.name,
        visualStyle: '2D',
        palettePrimary: '#0F4C81',
        paletteAccent: '#38BDF8',
        culturalAttire: 'professionnel-neutre',
        voicePersona: 'dynamique',
        spokenLanguages: ['fr'],
        personalityTraits: ['Créatif', 'Précis'],
        professionalIdentity: r.role,
      });

      // Dispatch and execute real Gemini UAIE mission for this team member
      const planned = await planAndRunMissionWithUAIE({
        title: `Campagne Agence · ${r.role}`,
        objective: r.task,
        agentName: agent.name,
        agentRole: agent.roleTitle,
        agentAutonomy: agent.autonomyLevel,
        agentRiskCeiling: agent.riskCeiling,
        language: language as SupportedLanguage,
      });

      const needsApproval = planned.steps.some((s) => s.status === 'awaiting_approval');
      await repository.createMission(userId, {
        organizationId,
        agentId: agent.id,
        title: `Campagne Agence · ${r.role}`,
        objective: r.task,
        triggerType: 'multi_agent',
        status: needsApproval ? 'awaiting_approval' : 'completed',
        riskClass: planned.overallRiskClass,
        deduplicationKey: crypto.randomUUID(),
        steps: planned.steps,
        resultSummary: planned.resultSummary,
        deliverableAssetIds: [],
        modelUsed: planned.modelUsed,
        creditsSpent: 0.75,
      });

      teamSummaries.push({
        agentName: agent.name,
        roleTitle: agent.roleTitle,
        deliverableTitle: `Campagne Agence · ${r.role}`,
        output: planned.resultSummary,
      });
    }

    // 2. Director verifies team outputs and produces executive report for human owner
    const report = await orchestrateDirectorReportWithUAIE({
      directorName: director.name,
      campaignObjective: 'Lancement complet Agence de Communication (visuels, vidéos, réseaux sociaux, WordPress)',
      teamSummaries,
      language: language as SupportedLanguage,
    });

    await repository.recordAudit(organizationId, {
      actorType: 'agent',
      actorId: director.id,
      action: 'workflow.communication_agency_verified',
      targetType: 'organization',
      targetId: organizationId,
      riskClass: 'C',
      decision: 'pending_approval',
      metadata: { teamCount: teamSummaries.length },
    });

    res.status(201).json({
      director,
      teamCount: teamSummaries.length,
      report,
    });
  } catch (err: any) {
    console.error('Communication agency scenario error:', err);
    res.status(500).json({ error: err?.message || 'Erreur lors du scénario Agence de Communication.' });
  }
});

// ==================== PHASE 3 ROUTES (EDTECH) ====================

router.get('/phase3/state', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const state = await phase23Repo.getPhase3State(orgId);

    // Deterministic gradebook per class
    const gradebooksByClass: Record<string, ReturnType<typeof computeDeterministicGradebook>> = {};
    for (const cls of state.classes) {
      const clsAssess = state.assessments.filter((a) => a.classId === cls.id);
      const clsEntries = state.gradebook.filter((g) => g.classId === cls.id);
      gradebooksByClass[cls.id] = computeDeterministicGradebook(clsAssess, clsEntries, cls.gradingScale);
    }

    res.json({ ...state, gradebooksByClass });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement Phase 3.' });
  }
});

router.post('/phase3/tutor/students', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.organizationId || !body.fullName) {
      res.status(400).json({ error: 'Organisation et nom de l’élève requis.' });
      return;
    }
    await ensureAccess(req, String(body.organizationId));
    const student = await phase23Repo.createStudent({
      organizationId: String(body.organizationId),
      fullName: String(body.fullName).trim(),
      country: String(body.country || 'FR'),
      curriculum: String(body.curriculum || 'Programme National'),
      gradeLevel: String(body.gradeLevel || 'Lycée'),
      isMinor: body.isMinor !== false,
      parentSupervisionEnabled: body.parentSupervisionEnabled !== false,
      targetSubjects: Array.isArray(body.targetSubjects) ? body.targetSubjects : ['Mathématiques', 'Français'],
    });
    res.status(201).json({ student });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création élève.' });
  }
});

router.post(
  '/phase3/tutor/message',
  verifySupabaseAuth,
  copyUpload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const {
        organizationId,
        sessionId,
        studentId,
        studentName,
        country = 'FR',
        curriculum = 'Programme National',
        gradeLevel = 'Lycée',
        isMinor = 'true',
        subject,
        topic,
        mode = 'socratic',
        history = '[]',
        message,
        language = 'fr',
      } = req.body || {};

      if (!organizationId || !studentId || (!message && !req.file)) {
        res.status(400).json({ error: 'Élève et message ou photo d’exercice requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));

      const safeMode =
        mode === 'quiz' || mode === 'research_outline' ? mode : 'socratic';

      let parsedHistory: { role: string; content: string }[] = [];
      if (Array.isArray(history)) {
        parsedHistory = history;
      } else if (typeof history === 'string') {
        try {
          const h = JSON.parse(history);
          if (Array.isArray(h)) parsedHistory = h;
        } catch {
          parsedHistory = [];
        }
      }

      let filePart: { mimeType: string; base64Data: string } | undefined;
      if (req.file) {
        const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
        if (!allowed.includes(req.file.mimetype)) {
          res.status(400).json({ error: 'Format accepté : PNG, JPEG, WEBP ou PDF.' });
          return;
        }
        filePart = {
          mimeType: req.file.mimetype,
          base64Data: req.file.buffer.toString('base64'),
        };
      }

      const studentMsg = String(message || 'Analyse cet exercice et guide-moi étape par étape.').trim();
      const aiReply = await runSocraticTutorTurnWithUAIE({
        studentName: String(studentName || 'Élève'),
        country: String(country),
        curriculum: String(curriculum),
        gradeLevel: String(gradeLevel),
        isMinor: isMinor === true || isMinor === 'true',
        subject: String(subject || 'Général'),
        topic: String(topic || 'Révision'),
        mode: safeMode,
        history: parsedHistory,
        studentPrompt: studentMsg,
        filePart,
        language: language as SupportedLanguage,
      });

      const now = new Date().toISOString();
      const session = await phase23Repo.upsertTutorSession({
        sessionId,
        organizationId: String(organizationId),
        studentId: String(studentId),
        subject: String(subject || 'Général'),
        topic: String(topic || 'Révision'),
        mode: safeMode,
        newMessages: [
          {
            role: 'student',
            content: studentMsg,
            imageAttachmentName: req.file?.originalname,
            createdAt: now,
          },
          { role: 'tutor', content: aiReply.reply, createdAt: now },
        ],
        masteryNote: aiReply.masteryObservation,
        nextReviewDays: aiReply.suggestedNextReviewDays || 3,
      });

      res.json({ session, aiReply });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur séance répétiteur.' });
    }
  },
);

router.post('/phase3/tutor/tts', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, text, voiceName = 'Kore' } = req.body || {};
    if (!organizationId || !text) {
      res.status(400).json({ error: 'Organisation et texte requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const { wavBuffer, mimeType } = await generateSpeechWavWithGemini({
      text: String(text),
      voiceName: String(voiceName),
    });
    res.json({
      audioBase64: wavBuffer.toString('base64'),
      mimeType,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur synthèse vocale.' });
  }
});

router.post(
  '/phase3/tutor/transcribe',
  verifySupabaseAuth,
  copyUpload.single('audio'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { organizationId } = req.body || {};
      if (!organizationId || !req.file) {
        res.status(400).json({ error: 'Organisation et fichier audio requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));
      const transcript = await transcribeAudioWithGemini({
        base64Audio: req.file.buffer.toString('base64'),
        mimeType: req.file.mimetype || 'audio/webm',
      });
      res.json({ transcript });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur transcription vocale.' });
    }
  },
);

router.post('/phase3/tutor/parent-notes', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, studentId, authorName = 'Parent / Tuteur', note } = req.body || {};
    if (!organizationId || !studentId || !note) {
      res.status(400).json({ error: 'Élève et note parentale requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const saved = await phase23Repo.createParentNote({
      organizationId: String(organizationId),
      studentId: String(studentId),
      authorName: String(authorName).trim(),
      note: String(note).trim(),
    });
    res.status(201).json({ note: saved });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur ajout note parentale.' });
  }
});

router.get('/phase3/tutor/sessions/:id/export', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    const format = req.query.format === 'docx' ? 'docx' : 'pdf';
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const state = await phase23Repo.getPhase3State(orgId);
    const session = state.tutorSessions.find((s) => s.id === req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Séance introuvable.' });
      return;
    }
    const student = state.students.find((st) => st.id === session.studentId);
    const sections = [
      {
        heading: 'Synthèse de maîtrise & prochaine révision',
        body: [
          ...(session.masteryNotes || []),
          session.nextReviewAt ? `Prochaine révision recommandée : ${new Date(session.nextReviewAt).toLocaleDateString('fr-FR')}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
      {
        heading: 'Échanges pédagogiques de la séance',
        body: (session.messages || [])
          .map((m: { role: string; content: string }) => `[${m.role === 'student' ? student?.fullName || 'Élève' : 'Répétiteur'}] ${m.content}`)
          .join('\n\n'),
      },
    ];

    const title = `Fiche de révision — ${session.subject} (${session.topic})`;
    const subtitle = `Élève : ${student?.fullName || 'Élève'} · Niveau : ${student?.gradeLevel || ''} · Programme : ${student?.curriculum || ''}`;
    if (format === 'docx') {
      const buf = await exportToDocxBuffer({ title, subtitle, sections });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.setHeader('Content-Disposition', `attachment; filename="fiche-revision-${session.id.slice(0, 8)}.docx"`);
      res.send(buf);
    } else {
      const buf = await exportToPdfBuffer({ title, subtitle, sections });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="fiche-revision-${session.id.slice(0, 8)}.pdf"`);
      res.send(buf);
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur export fiche de révision.' });
  }
});

router.post('/phase3/tutor/quiz', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, country = 'FR', gradeLevel = 'Lycée', subject, topic, language = 'fr' } =
      req.body || {};
    if (!organizationId || !subject || !topic) {
      res.status(400).json({ error: 'Matière et thème requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const questions = await generateAdaptiveQuizWithUAIE({
      country: String(country),
      gradeLevel: String(gradeLevel),
      subject: String(subject),
      topic: String(topic),
      language: language as SupportedLanguage,
    });
    res.json({ questions });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur génération quiz.' });
  }
});

router.post('/phase3/teacher/classes', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    if (!body.organizationId || !body.name || !body.subject) {
      res.status(400).json({ error: 'Nom de classe et matière requis.' });
      return;
    }
    await ensureAccess(req, String(body.organizationId));
    const cls = await phase23Repo.createTeacherClass({
      organizationId: String(body.organizationId),
      name: String(body.name).trim(),
      country: String(body.country || 'FR'),
      gradeLevel: String(body.gradeLevel || 'Lycée'),
      subject: String(body.subject).trim(),
      gradingScale: Number(body.gradingScale || 20),
    });
    res.status(201).json({ teacherClass: cls });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création classe.' });
  }
});

router.post('/phase3/teacher/assessments', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      classId,
      title,
      country = 'FR',
      gradeLevel = 'Lycée',
      subject = 'Général',
      maxScore = 20,
      weight = 1,
      generateWithAI = true,
      language = 'fr',
    } = req.body || {};
    if (!organizationId || !classId || !title) {
      res.status(400).json({ error: 'Classe et titre d’évaluation requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));

    let lessonPlan: string | null = null;
    let rubric: { criterion: string; maxPoints: number }[] = [
      { criterion: 'Compréhension & exactitude', maxPoints: Number(maxScore) / 2 },
      { criterion: 'Méthode & justification', maxPoints: Number(maxScore) / 2 },
    ];

    if (generateWithAI) {
      const generated = await generateLessonAndExamWithUAIE({
        country: String(country),
        gradeLevel: String(gradeLevel),
        subject: String(subject),
        topic: String(title),
        maxScore: Number(maxScore),
        language: language as SupportedLanguage,
      });
      lessonPlan = generated.lessonPlan;
      rubric = generated.rubric;
    }

    const assessment = await phase23Repo.createAssessment({
      organizationId: String(organizationId),
      classId: String(classId),
      title: String(title).trim(),
      maxScore: Number(maxScore),
      weight: Number(weight),
      rubric,
      lessonPlan,
    });
    res.status(201).json({ assessment });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur création évaluation.' });
  }
});

router.post(
  '/phase3/teacher/evaluate-copy',
  verifySupabaseAuth,
  copyUpload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const userId = getActorId(req);
      const {
        organizationId,
        classId,
        assessmentId,
        studentName,
        subject = 'Général',
        maxScore = '20',
        rubricJson = '[]',
        copyText = '',
        language = 'fr',
      } = req.body || {};

      if (!organizationId || !classId || !assessmentId || !studentName) {
        res.status(400).json({ error: 'Classe, évaluation et nom de l’élève requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));

      let r2AssetId: string | null = null;
      let filePart: { mimeType: string; base64Data: string } | undefined;

      if (req.file) {
        const allowedCopyMimes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
        if (!allowedCopyMimes.includes(req.file.mimetype)) {
          res.status(400).json({ error: 'Format de copie accepté : PNG, JPEG, WEBP ou PDF.' });
          return;
        }
        filePart = {
          mimeType: req.file.mimetype,
          base64Data: req.file.buffer.toString('base64'),
        };

        // Store original copy on Cloudflare R2 if configured
        if (isR2Configured()) {
          const uploaded = await uploadBufferToR2({
            organizationId: String(organizationId),
            category: 'copy',
            filename: req.file.originalname,
            mimeType: req.file.mimetype,
            buffer: req.file.buffer,
          });
          const asset = await repository.registerAsset(userId, {
            organizationId: String(organizationId),
            category: 'copy',
            filename: req.file.originalname,
            mimeType: req.file.mimetype,
            sizeBytes: uploaded.sizeBytes,
            r2Bucket: uploaded.r2Bucket,
            r2ObjectKey: uploaded.r2ObjectKey,
            sha256Checksum: uploaded.sha256Checksum,
            visibility: 'private',
          });
          r2AssetId = asset.id;
        }
      }

      let rubric: { criterion: string; maxPoints: number }[] = [];
      try {
        const parsed = JSON.parse(typeof rubricJson === 'string' ? rubricJson : '[]');
        if (Array.isArray(parsed)) rubric = parsed;
      } catch {
        rubric = [];
      }
      const parsedMax = Number(maxScore);
      const boundedMaxScore = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 20;

      const aiEval = await evaluateStudentCopyWithUAIE({
        studentName: String(studentName).trim(),
        subject: String(subject),
        maxScore: boundedMaxScore,
        rubric,
        copyText: copyText ? String(copyText).trim() : undefined,
        filePart,
        language: language as SupportedLanguage,
      });

      const entry = await phase23Repo.createGradebookEntry({
        organizationId: String(organizationId),
        classId: String(classId),
        assessmentId: String(assessmentId),
        studentName: String(studentName).trim(),
        aiSuggestedScore: aiEval.aiSuggestedScore,
        humanFinalScore: null,
        isConfirmedByHuman: false,
        uncertaintyFlags: aiEval.uncertaintyFlags || [],
        extractedText: aiEval.extractedText,
        factualFeedback: aiEval.factualFeedback,
        remediationPlan: aiEval.remediationPlan,
        r2AssetId,
      });

      res.status(201).json({ entry });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur lors de la correction assistée.' });
    }
  },
);

router.post('/phase3/teacher/confirm-grade', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, entryId, humanFinalScore } = req.body || {};
    if (!organizationId || !entryId || humanFinalScore === undefined) {
      res.status(400).json({ error: 'Note finale humaine et identifiant de copie requis.' });
      return;
    }
    const parsedScore = Number(humanFinalScore);
    if (!Number.isFinite(parsedScore) || parsedScore < 0) {
      res.status(400).json({ error: 'Note finale invalide.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const entry = await phase23Repo.confirmGradebookEntry(
      String(organizationId),
      String(entryId),
      parsedScore,
    );
    res.json({ entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur confirmation de note.' });
  }
});

router.post('/phase3/tutor-teacher-link', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, studentId, classId, consentGranted } = req.body || {};
    if (!organizationId || !studentId || !classId) {
      res.status(400).json({ error: 'Élève et classe requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const link = await phase23Repo.upsertTutorTeacherLink({
      organizationId: String(organizationId),
      studentId: String(studentId),
      classId: String(classId),
      consentGranted: Boolean(consentGranted),
    });
    res.json({ link });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur liaison consentie Répétiteur/Enseignant.' });
  }
});

router.post('/phase3/teacher/import-roster-csv', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, csvText, country = 'FR', gradeLevel = 'Lycée', subject = 'Général' } = req.body || {};
    if (!organizationId || !csvText) {
      res.status(400).json({ error: 'Organisation et contenu CSV requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const lines = String(csvText)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const created: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (i === 0 && /nom|name|eleve|student/i.test(line)) continue;
      const cols = line.split(/[;,]/).map((c) => c.trim().replace(/^"|"$/g, ''));
      const fullName = cols[0];
      if (!fullName) continue;
      const st = await phase23Repo.createStudent({
        organizationId: String(organizationId),
        fullName,
        country: cols[1] || String(country),
        curriculum: 'Programme National',
        gradeLevel: cols[2] || String(gradeLevel),
        isMinor: true,
        parentSupervisionEnabled: true,
        targetSubjects: [cols[3] || String(subject)],
      });
      created.push(st.id);
    }
    res.status(201).json({ importedCount: created.length });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur import CSV.' });
  }
});

router.post(
  '/phase3/teacher/evaluate-batch',
  verifySupabaseAuth,
  copyUpload.array('files', 20),
  async (req: AuthenticatedRequest, res) => {
    try {
      const userId = getActorId(req);
      const { organizationId, classId, assessmentId, subject = 'Général', maxScore = '20', rubricJson = '[]', language = 'fr' } =
        req.body || {};
      const files = (req.files as Express.Multer.File[]) || [];
      if (!organizationId || !classId || !assessmentId || files.length === 0) {
        res.status(400).json({ error: 'Classe, évaluation et au moins une copie requis.' });
        return;
      }
      await ensureAccess(req, String(organizationId));
      let rubric: { criterion: string; maxPoints: number }[] = [];
      try {
        const parsed = JSON.parse(typeof rubricJson === 'string' ? rubricJson : '[]');
        if (Array.isArray(parsed)) rubric = parsed;
      } catch {
        rubric = [];
      }
      const boundedMaxScore = Math.max(1, Number(maxScore) || 20);
      const entries = [];

      for (const file of files) {
        const derivedName = file.originalname.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Élève';
        let r2AssetId: string | null = null;
        if (isR2Configured()) {
          const uploaded = await uploadBufferToR2({
            organizationId: String(organizationId),
            category: 'copy',
            filename: file.originalname,
            mimeType: file.mimetype,
            buffer: file.buffer,
          });
          const asset = await repository.registerAsset(userId, {
            organizationId: String(organizationId),
            category: 'copy',
            filename: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: uploaded.sizeBytes,
            r2Bucket: uploaded.r2Bucket,
            r2ObjectKey: uploaded.r2ObjectKey,
            sha256Checksum: uploaded.sha256Checksum,
            visibility: 'private',
          });
          r2AssetId = asset.id;
        }
        const aiEval = await evaluateStudentCopyWithUAIE({
          studentName: derivedName,
          subject: String(subject),
          maxScore: boundedMaxScore,
          rubric,
          filePart: { mimeType: file.mimetype, base64Data: file.buffer.toString('base64') },
          language: language as SupportedLanguage,
        });
        const entry = await phase23Repo.createGradebookEntry({
          organizationId: String(organizationId),
          classId: String(classId),
          assessmentId: String(assessmentId),
          studentName: derivedName,
          aiSuggestedScore: aiEval.aiSuggestedScore,
          humanFinalScore: null,
          isConfirmedByHuman: false,
          uncertaintyFlags: aiEval.uncertaintyFlags || [],
          extractedText: aiEval.extractedText,
          factualFeedback: aiEval.factualFeedback,
          remediationPlan: aiEval.remediationPlan,
          r2AssetId,
        });
        entries.push(entry);
      }
      res.status(201).json({ count: entries.length, entries });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Erreur correction par lot.' });
    }
  },
);

router.patch('/phase3/teacher/classes/:id/archive', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, archived } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const teacherClass = await phase23Repo.archiveTeacherClass(
      String(organizationId),
      req.params.id,
      Boolean(archived),
    );
    res.json({ teacherClass });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur archivage classe.' });
  }
});

router.post('/phase3/teacher/classes/:id/share', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, email } = req.body || {};
    if (!organizationId || !email) {
      res.status(400).json({ error: 'Email du co-enseignant requis.' });
      return;
    }
    await ensureAccess(req, String(organizationId));
    const teacherClass = await phase23Repo.shareTeacherClass(
      String(organizationId),
      req.params.id,
      String(email),
    );
    res.json({ teacherClass });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur partage classe.' });
  }
});

router.get('/phase3/teacher/classes/:id/export-report', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    const format = req.query.format === 'xlsx' ? 'xlsx' : req.query.format === 'docx' ? 'docx' : 'pdf';
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await ensureAccess(req, orgId);
    const state = await phase23Repo.getPhase3State(orgId);
    const cls = state.classes.find((c) => c.id === req.params.id);
    if (!cls) {
      res.status(404).json({ error: 'Classe introuvable.' });
      return;
    }
    const clsAssess = state.assessments.filter((a) => a.classId === cls.id);
    const clsEntries = state.gradebook.filter((g) => g.classId === cls.id);
    const calc = computeDeterministicGradebook(clsAssess, clsEntries, cls.gradingScale);

    if (format === 'xlsx') {
      const buf = await exportToXlsxBuffer({
        sheetName: cls.name,
        headers: ['Rang', 'Élève', `Moyenne (/${cls.gradingScale})`, 'Ex-aequo', 'Notes confirmées', 'En attente'],
        rows: calc.rankings.map((r) => [
          r.rank,
          r.studentName,
          r.weightedAverage,
          r.isExAequo ? 'Oui' : 'Non',
          r.confirmedCount,
          r.pendingConfirmationCount,
        ]),
      });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="bulletin-${cls.id.slice(0, 8)}.xlsx"`);
      res.send(buf);
      return;
    }

    const sections = [
      {
        heading: 'Statistiques de la classe (notes validées par l’enseignant)',
        body: `Moyenne de classe : ${calc.classAverage ?? 'N/A'} / ${cls.gradingScale} | Min : ${calc.minAverage ?? 'N/A'} | Max : ${calc.maxAverage ?? 'N/A'}`,
      },
      {
        heading: 'Classement pondéré',
        body:
          calc.rankings.length > 0
            ? calc.rankings
                .map(
                  (r) =>
                    `#${r.rank}${r.isExAequo ? ' (ex-aequo)' : ''} — ${r.studentName} : ${r.weightedAverage}/${cls.gradingScale} (${r.confirmedCount} validées, ${r.pendingConfirmationCount} en attente)`,
                )
                .join('\n')
            : 'Aucune note enregistrée.',
      },
    ];
    const title = `Bulletin de classe — ${cls.name}`;
    const subtitle = `${cls.subject} · ${cls.gradeLevel} (${cls.country})`;
    if (format === 'docx') {
      const buf = await exportToDocxBuffer({ title, subtitle, sections });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.setHeader('Content-Disposition', `attachment; filename="bulletin-${cls.id.slice(0, 8)}.docx"`);
      res.send(buf);
    } else {
      const buf = await exportToPdfBuffer({ title, subtitle, sections });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="bulletin-${cls.id.slice(0, 8)}.pdf"`);
      res.send(buf);
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur export bulletin.' });
  }
});

export default router;
