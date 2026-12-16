import crypto from 'node:crypto';
import type {
  AgentAssignment,
  AgentRecord,
  AvatarProfile,
  GradebookEntry,
  JobPosition,
  StudentParentNote,
  StudentProfile,
  TeacherAssessment,
  TeacherClass,
  TutorMessage,
  TutorSession,
  TutorTeacherLink,
  WorkforceMovement,
  WorkforceMovementType,
} from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { repository } from './repository.ts';

interface Phase23PreviewState {
  positions: JobPosition[];
  assignments: AgentAssignment[];
  movements: WorkforceMovement[];
  avatars: AvatarProfile[];
  students: StudentProfile[];
  tutorSessions: TutorSession[];
  parentNotes: StudentParentNote[];
  classes: TeacherClass[];
  assessments: TeacherAssessment[];
  gradebook: GradebookEntry[];
  links: TutorTeacherLink[];
}

const g23 = globalThis as typeof globalThis & { __uawPreview23?: Phase23PreviewState };
const preview23: Phase23PreviewState =
  g23.__uawPreview23 ||
  (g23.__uawPreview23 = {
    positions: [],
    assignments: [],
    movements: [],
    avatars: [],
    students: [],
    tutorSessions: [],
    parentNotes: [],
    classes: [],
    assessments: [],
    gradebook: [],
    links: [],
  });

export interface DeterministicStudentRanking {
  studentName: string;
  weightedAverage: number;
  confirmedCount: number;
  pendingConfirmationCount: number;
  rank: number;
  isExAequo: boolean;
}

export function computeDeterministicGradebook(
  assessments: TeacherAssessment[],
  entries: GradebookEntry[],
  gradingScale = 20,
): {
  rankings: DeterministicStudentRanking[];
  classAverage: number | null;
  minAverage: number | null;
  maxAverage: number | null;
} {
  const assessmentMap = new Map(assessments.map((a) => [a.id, a]));
  const byStudent = new Map<string, GradebookEntry[]>();

  for (const e of entries) {
    const list = byStudent.get(e.studentName) || [];
    list.push(e);
    byStudent.set(e.studentName, list);
  }

  const rawRows: Omit<DeterministicStudentRanking, 'rank' | 'isExAequo'>[] = [];
  for (const [studentName, studentEntries] of byStudent.entries()) {
    let weightedSum = 0;
    let totalWeight = 0;
    let confirmedCount = 0;
    let pendingConfirmationCount = 0;

    for (const entry of studentEntries) {
      const assess = assessmentMap.get(entry.assessmentId);
      const maxScore = assess?.maxScore || gradingScale;
      const weight = assess?.weight || 1;
      const score =
        entry.isConfirmedByHuman && entry.humanFinalScore !== null && entry.humanFinalScore !== undefined
          ? entry.humanFinalScore
          : null;

      if (score !== null && maxScore > 0) {
        const normalized = (score / maxScore) * gradingScale;
        weightedSum += normalized * weight;
        totalWeight += weight;
        confirmedCount += 1;
      } else {
        pendingConfirmationCount += 1;
      }
    }

    if (confirmedCount > 0 || pendingConfirmationCount > 0) {
      const avg = totalWeight > 0 ? Number((weightedSum / totalWeight).toFixed(2)) : 0;
      rawRows.push({
        studentName,
        weightedAverage: avg,
        confirmedCount,
        pendingConfirmationCount,
      });
    }
  }

  const confirmedRows = rawRows
    .filter((r) => r.confirmedCount > 0)
    .sort((a, b) => b.weightedAverage - a.weightedAverage);

  const rankings: DeterministicStudentRanking[] = [];
  for (let i = 0; i < confirmedRows.length; i++) {
    const curr = confirmedRows[i];
    const prev = i > 0 ? confirmedRows[i - 1] : null;
    const next = i < confirmedRows.length - 1 ? confirmedRows[i + 1] : null;
    const tiedWithPrev = prev && prev.weightedAverage === curr.weightedAverage;
    const rank = tiedWithPrev ? rankings[i - 1].rank : i + 1;
    const isExAequo = Boolean(tiedWithPrev || (next && next.weightedAverage === curr.weightedAverage));
    rankings.push({ ...curr, rank, isExAequo });
  }

  // Append unconfirmed-only students at end without rank collision
  for (const r of rawRows.filter((x) => x.confirmedCount === 0)) {
    rankings.push({ ...r, rank: rankings.length + 1, isExAequo: false });
  }

  const confirmedAvgs = rankings.filter((r) => r.confirmedCount > 0).map((r) => r.weightedAverage);
  const classAverage =
    confirmedAvgs.length > 0
      ? Number((confirmedAvgs.reduce((a, b) => a + b, 0) / confirmedAvgs.length).toFixed(2))
      : null;
  const minAverage = confirmedAvgs.length > 0 ? Math.min(...confirmedAvgs) : null;
  const maxAverage = confirmedAvgs.length > 0 ? Math.max(...confirmedAvgs) : null;

  return { rankings, classAverage, minAverage, maxAverage };
}

export class Phase23Repository {
  async getPhase2State(organizationId: string) {
    const admin = getSupabaseAdmin();
    if (!admin || organizationId === 'preview-org-default') {
      return {
        positions: preview23.positions.filter((p) => p.organizationId === organizationId),
        assignments: preview23.assignments.filter((a) => a.organizationId === organizationId),
        movements: preview23.movements.filter((m) => m.organizationId === organizationId),
        avatars: preview23.avatars.filter((av) => av.organizationId === organizationId),
      };
    }

    const [posRes, assignRes, movRes, avRes] = await Promise.all([
      admin.from('job_positions').select('*').eq('organization_id', organizationId).order('hierarchy_tier'),
      admin.from('agent_assignments').select('*').eq('organization_id', organizationId),
      admin.from('workforce_movements').select('*').eq('organization_id', organizationId).order('created_at', { ascending: false }).limit(60),
      admin.from('avatar_profiles').select('*').eq('organization_id', organizationId),
    ]);

    const memPositions = preview23.positions.filter((p) => p.organizationId === organizationId);
    const memAssignments = preview23.assignments.filter((a) => a.organizationId === organizationId);
    const memMovements = preview23.movements.filter((m) => m.organizationId === organizationId);
    const memAvatars = preview23.avatars.filter((av) => av.organizationId === organizationId);

    const dbPositions =
      posRes.error && isMissingSchemaTableError(posRes.error)
        ? []
        : (posRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            title: r.title,
            department: r.department,
            professionId: r.profession_id,
            headcountTarget: r.headcount_target,
            managerPositionId: r.manager_position_id,
            hierarchyTier: r.hierarchy_tier,
            requiresHumanEscalation: Boolean(r.requires_human_escalation),
            requiredSoftware: r.required_software || [],
            responsibilities: r.responsibilities || [],
            status: r.status,
            createdAt: r.created_at,
          }));

    const dbAssignments =
      assignRes.error && isMissingSchemaTableError(assignRes.error)
        ? []
        : (assignRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            positionId: r.position_id,
            agentId: r.agent_id,
            teamName: r.team_name,
            managerAgentId: r.manager_agent_id,
            isPrimary: Boolean(r.is_primary),
            status: r.status,
            assignedAt: r.assigned_at,
            endedAt: r.ended_at,
          }));

    const dbMovements =
      movRes.error && isMissingSchemaTableError(movRes.error)
        ? []
        : (movRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            agentId: r.agent_id,
            movementType: r.movement_type,
            fromPositionId: r.from_position_id,
            toPositionId: r.to_position_id,
            replacementAgentId: r.replacement_agent_id,
            reason: r.reason,
            createdAt: r.created_at,
          }));

    const dbAvatars =
      avRes.error && isMissingSchemaTableError(avRes.error)
        ? []
        : (avRes.data || []).map((r) => ({
            id: r.id,
            organizationId: r.organization_id,
            agentId: r.agent_id,
            displayName: r.display_name,
            visualStyle: r.visual_style,
            palettePrimary: r.palette_primary,
            paletteAccent: r.palette_accent,
            culturalAttire: r.cultural_attire,
            voicePersona: r.voice_persona,
            spokenLanguages: r.spoken_languages || [],
            personalityTraits: r.personality_traits || [],
            professionalIdentity: r.professional_identity,
            imageUrl: r.image_url || null,
            createdAt: r.created_at,
          }));

    const { data: agentRows } = await admin
      .from('agents')
      .select('id, agent_os_memory')
      .eq('organization_id', organizationId);
    const agentMemoryMap = new Map<string, any>(
      (agentRows || []).map((a) => [a.id as string, a.agent_os_memory || {}]),
    );
    const allAssignments = [
      ...dbAssignments,
      ...memAssignments.filter((m) => !dbAssignments.some((d) => d.id === m.id)),
    ];
    const mergedPositions: JobPosition[] = [
      ...(dbPositions as JobPosition[]),
      ...memPositions.filter((m) => !dbPositions.some((d) => d.id === m.id)),
    ].map((pos) => {
      const memPos = memPositions.find((m) => m.id === pos.id);
      const assigned = allAssignments.find((a) => a.positionId === pos.id && a.status === 'active');
      const agentProfile = assigned ? agentMemoryMap.get(assigned.agentId)?.roleProfile : undefined;
      return {
        ...pos,
        roleProfile: pos.roleProfile || memPos?.roleProfile || agentProfile,
      };
    });

    return {
      positions: mergedPositions,
      assignments: allAssignments,
      movements: [
        ...memMovements.filter((m) => !dbMovements.some((d) => d.id === m.id)),
        ...dbMovements,
      ],
      avatars: [
        ...memAvatars.filter((m) => !dbAvatars.some((d) => d.id === m.id)),
        ...dbAvatars,
      ],
    };
  }

  async createPosition(input: Omit<JobPosition, 'id' | 'createdAt'>): Promise<JobPosition> {
    const createMem = (): JobPosition => {
      const record: JobPosition = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      preview23.positions.push(record);
      return record;
    };
    const admin = getSupabaseAdmin();
    if (!admin || input.organizationId === 'preview-org-default') return createMem();

    const { data, error } = await admin
      .from('job_positions')
      .insert({
        organization_id: input.organizationId,
        title: input.title,
        department: input.department,
        profession_id: input.professionId || null,
        headcount_target: input.headcountTarget,
        manager_position_id: input.managerPositionId || null,
        hierarchy_tier: input.hierarchyTier,
        requires_human_escalation: input.requiresHumanEscalation,
        required_software: input.requiredSoftware,
        responsibilities: input.responsibilities,
        status: input.status,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur création poste');
    return {
      id: data.id,
      organizationId: data.organization_id,
      title: data.title,
      department: data.department,
      professionId: data.profession_id,
      headcountTarget: data.headcount_target,
      managerPositionId: data.manager_position_id,
      hierarchyTier: data.hierarchy_tier,
      requiresHumanEscalation: Boolean(data.requires_human_escalation),
      requiredSoftware: data.required_software || [],
      responsibilities: data.responsibilities || [],
      performanceObjectives: input.performanceObjectives,
      kpiTargets: input.kpiTargets,
      status: data.status,
      createdAt: data.created_at,
    };
  }

  async updatePosition(
    organizationId: string,
    positionId: string,
    patch: Partial<
      Pick<
        JobPosition,
        | 'title'
        | 'department'
        | 'hierarchyTier'
        | 'requiresHumanEscalation'
        | 'requiredSoftware'
        | 'responsibilities'
        | 'performanceObjectives'
        | 'kpiTargets'
        | 'roleProfile'
        | 'status'
      >
    >,
  ): Promise<JobPosition> {
    const updateMem = (): JobPosition => {
      const idx = preview23.positions.findIndex(
        (p) => p.id === positionId && p.organizationId === organizationId,
      );
      if (idx === -1) throw new Error('Poste introuvable');
      preview23.positions[idx] = { ...preview23.positions[idx], ...patch };
      return preview23.positions[idx];
    };
    const admin = getSupabaseAdmin();
    if (!admin) return updateMem();

    const memIdx = preview23.positions.findIndex(
      (p) => p.id === positionId && p.organizationId === organizationId,
    );
    if (memIdx !== -1 && patch.roleProfile !== undefined) {
      preview23.positions[memIdx] = { ...preview23.positions[memIdx], roleProfile: patch.roleProfile };
    }

    const updateFields: Record<string, unknown> = {};
    if (patch.title !== undefined) updateFields.title = patch.title;
    if (patch.department !== undefined) updateFields.department = patch.department;
    if (patch.hierarchyTier !== undefined) updateFields.hierarchy_tier = patch.hierarchyTier;
    if (patch.requiresHumanEscalation !== undefined) {
      updateFields.requires_human_escalation = patch.requiresHumanEscalation;
    }
    if (patch.requiredSoftware !== undefined) updateFields.required_software = patch.requiredSoftware;
    if (patch.responsibilities !== undefined) updateFields.responsibilities = patch.responsibilities;
    if (patch.status !== undefined) updateFields.status = patch.status;

    const { data, error } = await admin
      .from('job_positions')
      .update(updateFields)
      .eq('id', positionId)
      .eq('organization_id', organizationId)
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return updateMem();
    if (error || !data) throw new Error(error?.message || 'Erreur mise à jour poste');
    return {
      id: data.id,
      organizationId: data.organization_id,
      title: data.title,
      department: data.department,
      professionId: data.profession_id,
      headcountTarget: data.headcount_target,
      managerPositionId: data.manager_position_id,
      hierarchyTier: data.hierarchy_tier,
      requiresHumanEscalation: Boolean(data.requires_human_escalation),
      requiredSoftware: data.required_software || [],
      responsibilities: data.responsibilities || [],
      performanceObjectives: patch.performanceObjectives,
      kpiTargets: patch.kpiTargets,
      roleProfile: patch.roleProfile,
      status: data.status,
      createdAt: data.created_at,
    };
  }

  async deletePosition(organizationId: string, positionId: string): Promise<void> {
    const deleteMem = () => {
      preview23.assignments = preview23.assignments.filter(
        (a) => !(a.positionId === positionId && a.organizationId === organizationId),
      );
      preview23.positions = preview23.positions.filter(
        (p) => !(p.id === positionId && p.organizationId === organizationId),
      );
    };
    const admin = getSupabaseAdmin();
    if (!admin) {
      deleteMem();
      return;
    }

    const { error: assignErr } = await admin
      .from('agent_assignments')
      .delete()
      .eq('position_id', positionId)
      .eq('organization_id', organizationId);
    if (assignErr && isMissingSchemaTableError(assignErr)) {
      deleteMem();
      return;
    }
    const { error } = await admin
      .from('job_positions')
      .delete()
      .eq('id', positionId)
      .eq('organization_id', organizationId);
    if (error && isMissingSchemaTableError(error)) {
      deleteMem();
      return;
    }
    if (error) throw new Error(error.message || 'Erreur suppression poste');
  }

  async createAssignmentAndMovement(
    userId: string,
    input: {
      organizationId: string;
      positionId: string;
      agentId: string;
      teamName: string;
      managerAgentId?: string | null;
      movementType: WorkforceMovementType;
      reason: string;
    },
  ) {
    const createMem = () => {
      const assignment: AgentAssignment = {
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        positionId: input.positionId,
        agentId: input.agentId,
        teamName: input.teamName,
        managerAgentId: input.managerAgentId || null,
        isPrimary: true,
        status: 'active',
        assignedAt: new Date().toISOString(),
      };
      preview23.assignments.push(assignment);
      const movement: WorkforceMovement = {
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        agentId: input.agentId,
        movementType: input.movementType,
        toPositionId: input.positionId,
        reason: input.reason,
        createdAt: new Date().toISOString(),
      };
      preview23.movements.unshift(movement);
      return { assignment, movement };
    };
    const admin = getSupabaseAdmin();
    if (!admin || input.organizationId === 'preview-org-default') return createMem();

    const { data: assignRow, error: aErr } = await admin
      .from('agent_assignments')
      .insert({
        organization_id: input.organizationId,
        position_id: input.positionId,
        agent_id: input.agentId,
        team_name: input.teamName,
        manager_agent_id: input.managerAgentId || null,
        is_primary: true,
        status: 'active',
      })
      .select('*')
      .single();
    if (aErr && isMissingSchemaTableError(aErr)) return createMem();
    if (aErr || !assignRow) throw new Error(aErr?.message || 'Erreur affectation agent');

    const { data: movRow } = await admin
      .from('workforce_movements')
      .insert({
        organization_id: input.organizationId,
        agent_id: input.agentId,
        movement_type: input.movementType,
        to_position_id: input.positionId,
        reason: input.reason,
        performed_by: userId,
      })
      .select('*')
      .single();

    return { assignment: assignRow, movement: movRow };
  }

  async performWorkforceMovement(
    userId: string,
    input: {
      organizationId: string;
      agentId: string;
      movementType: WorkforceMovementType;
      toPositionId?: string | null;
      replacementAgentId?: string | null;
      reason: string;
    },
  ) {
    const admin = getSupabaseAdmin();
    const now = new Date().toISOString();

    const performMem = async () => {
      const currentAssignments = preview23.assignments.filter(
        (a) => a.organizationId === input.organizationId && a.agentId === input.agentId && a.status === 'active',
      );
      const fromPos = currentAssignments[0]?.positionId || null;

      if (input.movementType === 'transferred' && input.toPositionId) {
        currentAssignments.forEach((a) => {
          a.status = 'archived';
          a.endedAt = now;
        });
        preview23.assignments.push({
          id: crypto.randomUUID(),
          organizationId: input.organizationId,
          positionId: input.toPositionId,
          agentId: input.agentId,
          teamName: 'Équipe transférée',
          isPrimary: true,
          status: 'active',
          assignedAt: now,
        });
      } else if (input.movementType === 'substituted' && input.replacementAgentId) {
        currentAssignments.forEach((a) => {
          a.status = 'substituted';
          a.endedAt = now;
          preview23.assignments.push({
            id: crypto.randomUUID(),
            organizationId: input.organizationId,
            positionId: a.positionId,
            agentId: input.replacementAgentId!,
            teamName: a.teamName,
            managerAgentId: a.managerAgentId,
            isPrimary: true,
            status: 'active',
            assignedAt: now,
          });
        });
        await repository.updateAgent(input.organizationId, input.agentId, { status: 'paused' });
      } else if (input.movementType === 'suspended') {
        currentAssignments.forEach((a) => {
          a.status = 'suspended';
        });
        await repository.updateAgent(input.organizationId, input.agentId, { status: 'suspended' });
      } else if (input.movementType === 'reactivated') {
        preview23.assignments
          .filter((a) => a.organizationId === input.organizationId && a.agentId === input.agentId && a.status === 'suspended')
          .forEach((a) => {
            a.status = 'active';
          });
        await repository.updateAgent(input.organizationId, input.agentId, { status: 'active' });
      } else if (input.movementType === 'archived') {
        currentAssignments.forEach((a) => {
          a.status = 'archived';
          a.endedAt = now;
        });
        await repository.updateAgent(input.organizationId, input.agentId, { status: 'archived' });
      }

      const mov: WorkforceMovement = {
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        agentId: input.agentId,
        movementType: input.movementType,
        fromPositionId: fromPos,
        toPositionId: input.toPositionId || null,
        replacementAgentId: input.replacementAgentId || null,
        reason: input.reason,
        createdAt: now,
      };
      preview23.movements.unshift(mov);
      await repository.recordAudit(input.organizationId, {
        actorType: 'human',
        actorId: userId,
        action: `workforce.${input.movementType}`,
        targetType: 'agent',
        targetId: input.agentId,
        riskClass: input.movementType === 'archived' ? 'D' : 'B',
        decision: 'approved',
        metadata: { reason: input.reason },
      });
      return mov;
    };

    if (!admin) return performMem();

    const { data: activeAssigns, error: activeErr } = await admin
      .from('agent_assignments')
      .select('*')
      .eq('organization_id', input.organizationId)
      .eq('agent_id', input.agentId)
      .eq('status', 'active');

    if (activeErr && isMissingSchemaTableError(activeErr)) return performMem();
    const fromPosId = activeAssigns?.[0]?.position_id || null;

    if (input.movementType === 'transferred' && input.toPositionId) {
      await admin
        .from('agent_assignments')
        .update({ status: 'archived', ended_at: now })
        .eq('organization_id', input.organizationId)
        .eq('agent_id', input.agentId)
        .eq('status', 'active');
      await admin.from('agent_assignments').insert({
        organization_id: input.organizationId,
        position_id: input.toPositionId,
        agent_id: input.agentId,
        team_name: 'Équipe transférée',
        is_primary: true,
        status: 'active',
      });
    } else if (input.movementType === 'substituted' && input.replacementAgentId) {
      for (const a of activeAssigns || []) {
        await admin
          .from('agent_assignments')
          .update({ status: 'substituted', ended_at: now })
          .eq('id', a.id);
        await admin.from('agent_assignments').insert({
          organization_id: input.organizationId,
          position_id: a.position_id,
          agent_id: input.replacementAgentId,
          team_name: a.team_name,
          manager_agent_id: a.manager_agent_id,
          is_primary: true,
          status: 'active',
        });
      }
      await repository.updateAgent(input.organizationId, input.agentId, { status: 'paused' });
    } else if (input.movementType === 'suspended') {
      await admin
        .from('agent_assignments')
        .update({ status: 'suspended' })
        .eq('organization_id', input.organizationId)
        .eq('agent_id', input.agentId)
        .eq('status', 'active');
      await repository.updateAgent(input.organizationId, input.agentId, { status: 'suspended' });
    } else if (input.movementType === 'reactivated') {
      await admin
        .from('agent_assignments')
        .update({ status: 'active' })
        .eq('organization_id', input.organizationId)
        .eq('agent_id', input.agentId)
        .eq('status', 'suspended');
      await repository.updateAgent(input.organizationId, input.agentId, { status: 'active' });
    } else if (input.movementType === 'archived') {
      await admin
        .from('agent_assignments')
        .update({ status: 'archived', ended_at: now })
        .eq('organization_id', input.organizationId)
        .eq('agent_id', input.agentId);
      await repository.updateAgent(input.organizationId, input.agentId, { status: 'archived' });
    }

    const { data: movRow } = await admin
      .from('workforce_movements')
      .insert({
        organization_id: input.organizationId,
        agent_id: input.agentId,
        movement_type: input.movementType,
        from_position_id: fromPosId,
        to_position_id: input.toPositionId || null,
        replacement_agent_id: input.replacementAgentId || null,
        reason: input.reason,
        performed_by: userId,
      })
      .select('*')
      .single();

    await repository.recordAudit(input.organizationId, {
      actorType: 'human',
      actorId: userId,
      action: `workforce.${input.movementType}`,
      targetType: 'agent',
      targetId: input.agentId,
      riskClass: input.movementType === 'archived' ? 'D' : 'B',
      decision: 'approved',
      metadata: { reason: input.reason },
    });

    return movRow;
  }

  async saveAvatarProfile(input: Omit<AvatarProfile, 'id' | 'createdAt'>): Promise<AvatarProfile> {
    const saveMem = (): AvatarProfile => {
      if (input.agentId) {
        const idx = preview23.avatars.findIndex(
          (av) => av.organizationId === input.organizationId && av.agentId === input.agentId,
        );
        if (idx >= 0) {
          preview23.avatars[idx] = { ...preview23.avatars[idx], ...input };
          return preview23.avatars[idx];
        }
      }
      const record: AvatarProfile = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      preview23.avatars.unshift(record);
      return record;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return saveMem();

    const basePayload = {
      organization_id: input.organizationId,
      agent_id: input.agentId || null,
      display_name: input.displayName,
      visual_style: input.visualStyle,
      palette_primary: input.palettePrimary,
      palette_accent: input.paletteAccent,
      cultural_attire: input.culturalAttire,
      voice_persona: input.voicePersona,
      spoken_languages: input.spokenLanguages,
      personality_traits: input.personalityTraits,
      professional_identity: input.professionalIdentity,
    };

    if (input.agentId) {
      const { data: existingAv } = await admin
        .from('avatar_profiles')
        .select('id')
        .eq('organization_id', input.organizationId)
        .eq('agent_id', input.agentId)
        .maybeSingle();

      if (existingAv?.id) {
        let { data: upData, error: upErr } = await admin
          .from('avatar_profiles')
          .update({ ...basePayload, image_url: input.imageUrl || null })
          .eq('id', existingAv.id)
          .select('*')
          .single();
        if (upErr && isMissingSchemaTableError(upErr) && String(upErr.message || '').toLowerCase().includes('image_url')) {
          const retryUp = await admin.from('avatar_profiles').update(basePayload).eq('id', existingAv.id).select('*').single();
          upData = retryUp.data;
          upErr = retryUp.error;
        }
        if (upErr && isMissingSchemaTableError(upErr)) return saveMem();
        if (!upErr && upData) {
          return {
            id: upData.id,
            organizationId: upData.organization_id,
            agentId: upData.agent_id,
            displayName: upData.display_name,
            visualStyle: upData.visual_style,
            palettePrimary: upData.palette_primary,
            paletteAccent: upData.palette_accent,
            culturalAttire: upData.cultural_attire,
            voicePersona: upData.voice_persona,
            spokenLanguages: upData.spoken_languages || [],
            personalityTraits: upData.personality_traits || [],
            professionalIdentity: upData.professional_identity,
            imageUrl: upData.image_url || input.imageUrl || null,
            createdAt: upData.created_at,
          };
        }
      }
    }

    let { data, error } = await admin
      .from('avatar_profiles')
      .insert({ ...basePayload, image_url: input.imageUrl || null })
      .select('*')
      .single();

    if (error && isMissingSchemaTableError(error) && String(error.message || '').toLowerCase().includes('image_url')) {
      const retry = await admin.from('avatar_profiles').insert(basePayload).select('*').single();
      data = retry.data;
      error = retry.error;
    }

    if (error && isMissingSchemaTableError(error)) return saveMem();
    if (error || !data) throw new Error(error?.message || 'Erreur sauvegarde avatar');
    return {
      id: data.id,
      organizationId: data.organization_id,
      agentId: data.agent_id,
      displayName: data.display_name,
      visualStyle: data.visual_style,
      palettePrimary: data.palette_primary,
      paletteAccent: data.palette_accent,
      culturalAttire: data.cultural_attire,
      voicePersona: data.voice_persona,
      spokenLanguages: data.spoken_languages || [],
      personalityTraits: data.personality_traits || [],
      professionalIdentity: data.professional_identity,
      imageUrl: data.image_url || input.imageUrl || null,
      createdAt: data.created_at,
    };
  }

  // --- Phase 3: EdTech Persistence ---

  async getPhase3State(organizationId: string) {
    const admin = getSupabaseAdmin();
    if (!admin) {
      return {
        students: preview23.students.filter((s) => s.organizationId === organizationId),
        tutorSessions: preview23.tutorSessions.filter((t) => t.organizationId === organizationId),
        parentNotes: preview23.parentNotes.filter((n) => n.organizationId === organizationId),
        classes: preview23.classes.filter((c) => c.organizationId === organizationId),
        assessments: preview23.assessments.filter((a) => a.organizationId === organizationId),
        gradebook: preview23.gradebook.filter((g) => g.organizationId === organizationId),
        links: preview23.links.filter((l) => l.organizationId === organizationId),
      };
    }

    const [stRes, sessRes, notesRes, clsRes, assRes, gbRes, lnkRes] = await Promise.all([
      admin.from('student_profiles').select('*').eq('organization_id', organizationId),
      admin.from('tutor_sessions').select('*').eq('organization_id', organizationId).order('updated_at', { ascending: false }),
      admin.from('student_parent_notes').select('*').eq('organization_id', organizationId).order('created_at', { ascending: false }).limit(40),
      admin.from('teacher_classes').select('*').eq('organization_id', organizationId),
      admin.from('teacher_assessments').select('*').eq('organization_id', organizationId).order('created_at', { ascending: false }),
      admin.from('gradebook_entries').select('*').eq('organization_id', organizationId).order('created_at', { ascending: false }),
      admin.from('tutor_teacher_links').select('*').eq('organization_id', organizationId),
    ]);

    const dbStudents = stRes.error && isMissingSchemaTableError(stRes.error)
      ? []
      : (stRes.data || []).map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          fullName: r.full_name,
          country: r.country,
          curriculum: r.curriculum,
          gradeLevel: r.grade_level,
          isMinor: Boolean(r.is_minor),
          parentSupervisionEnabled: Boolean(r.parent_supervision_enabled),
          targetSubjects: r.target_subjects || [],
          createdAt: r.created_at,
        }));
    const dbSessions = sessRes.error && isMissingSchemaTableError(sessRes.error)
      ? []
      : (sessRes.data || []).map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          studentId: r.student_id,
          subject: r.subject,
          topic: r.topic,
          mode: r.mode,
          messages: r.messages || [],
          masteryNotes: r.mastery_notes || [],
          nextReviewAt: r.next_review_at,
          createdAt: r.created_at,
        }));
    const dbNotes = notesRes.error && isMissingSchemaTableError(notesRes.error)
      ? []
      : (notesRes.data || []).map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          studentId: r.student_id,
          authorName: r.author_name,
          note: r.note,
          createdAt: r.created_at,
        }));
    const dbClasses = clsRes.error && isMissingSchemaTableError(clsRes.error)
      ? []
      : (clsRes.data || []).map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          name: r.name,
          country: r.country,
          gradeLevel: r.grade_level,
          subject: r.subject,
          gradingScale: Number(r.grading_scale),
          archived: Boolean(r.archived),
          sharedTeacherEmails: r.shared_teacher_emails || [],
          createdAt: r.created_at,
        }));
    const dbAssessments = assRes.error && isMissingSchemaTableError(assRes.error)
      ? []
      : (assRes.data || []).map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          classId: r.class_id,
          title: r.title,
          maxScore: Number(r.max_score),
          weight: Number(r.weight),
          rubric: r.rubric || [],
          lessonPlan: r.lesson_plan,
          createdAt: r.created_at,
        }));
    const dbGradebook = gbRes.error && isMissingSchemaTableError(gbRes.error)
      ? []
      : (gbRes.data || []).map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          classId: r.class_id,
          assessmentId: r.assessment_id,
          studentName: r.student_name,
          aiSuggestedScore: r.ai_suggested_score !== null ? Number(r.ai_suggested_score) : null,
          humanFinalScore: r.human_final_score !== null ? Number(r.human_final_score) : null,
          isConfirmedByHuman: Boolean(r.is_confirmed_by_human),
          uncertaintyFlags: r.uncertainty_flags || [],
          extractedText: r.extracted_text,
          factualFeedback: r.factual_feedback,
          remediationPlan: r.remediation_plan,
          r2AssetId: r.r2_asset_id,
          createdAt: r.created_at,
        }));
    const dbLinks = lnkRes.error && isMissingSchemaTableError(lnkRes.error)
      ? []
      : (lnkRes.data || []).map((r) => ({
          id: r.id,
          organizationId: r.organization_id,
          studentId: r.student_id,
          classId: r.class_id,
          consentGranted: Boolean(r.consent_granted),
          shareProgressOnly: Boolean(r.share_progress_only),
          consentedAt: r.consented_at,
          revokedAt: r.revoked_at,
        }));

    return {
      students: [
        ...dbStudents,
        ...preview23.students.filter((m) => m.organizationId === organizationId && !dbStudents.some((d) => d.id === m.id)),
      ],
      tutorSessions: [
        ...preview23.tutorSessions.filter((m) => m.organizationId === organizationId && !dbSessions.some((d) => d.id === m.id)),
        ...dbSessions,
      ],
      parentNotes: [
        ...preview23.parentNotes.filter((m) => m.organizationId === organizationId && !dbNotes.some((d) => d.id === m.id)),
        ...dbNotes,
      ],
      classes: [
        ...dbClasses,
        ...preview23.classes.filter((m) => m.organizationId === organizationId && !dbClasses.some((d) => d.id === m.id)),
      ],
      assessments: [
        ...preview23.assessments.filter((m) => m.organizationId === organizationId && !dbAssessments.some((d) => d.id === m.id)),
        ...dbAssessments,
      ],
      gradebook: [
        ...preview23.gradebook.filter((m) => m.organizationId === organizationId && !dbGradebook.some((d) => d.id === m.id)),
        ...dbGradebook,
      ],
      links: [
        ...dbLinks,
        ...preview23.links.filter((m) => m.organizationId === organizationId && !dbLinks.some((d) => d.id === m.id)),
      ],
    };
  }

  async createStudent(input: Omit<StudentProfile, 'id' | 'createdAt'>): Promise<StudentProfile> {
    const createMem = (): StudentProfile => {
      const s: StudentProfile = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
      preview23.students.push(s);
      return s;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();
    const { data, error } = await admin
      .from('student_profiles')
      .insert({
        organization_id: input.organizationId,
        full_name: input.fullName,
        country: input.country,
        curriculum: input.curriculum,
        grade_level: input.gradeLevel,
        is_minor: input.isMinor,
        parent_supervision_enabled: input.parentSupervisionEnabled,
        target_subjects: input.targetSubjects,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur création profil élève');
    return {
      id: data.id,
      organizationId: data.organization_id,
      fullName: data.full_name,
      country: data.country,
      curriculum: data.curriculum,
      gradeLevel: data.grade_level,
      isMinor: Boolean(data.is_minor),
      parentSupervisionEnabled: Boolean(data.parent_supervision_enabled),
      targetSubjects: data.target_subjects || [],
      createdAt: data.created_at,
    };
  }

  async upsertTutorSession(input: {
    sessionId?: string;
    organizationId: string;
    studentId: string;
    subject: string;
    topic: string;
    mode: 'socratic' | 'quiz' | 'research_outline';
    newMessages: TutorMessage[];
    masteryNote?: string;
    nextReviewDays?: number;
  }): Promise<TutorSession> {
    const nextReviewAt = input.nextReviewDays
      ? new Date(Date.now() + input.nextReviewDays * 86400 * 1000).toISOString()
      : null;

    const upsertMem = (): TutorSession => {
      const existing = input.sessionId
        ? preview23.tutorSessions.find((s) => s.id === input.sessionId && s.organizationId === input.organizationId)
        : undefined;
      if (existing) {
        existing.messages.push(...input.newMessages);
        if (input.masteryNote) existing.masteryNotes.push(input.masteryNote);
        if (nextReviewAt) existing.nextReviewAt = nextReviewAt;
        return existing;
      }
      const created: TutorSession = {
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        studentId: input.studentId,
        subject: input.subject,
        topic: input.topic,
        mode: input.mode,
        messages: [...input.newMessages],
        masteryNotes: input.masteryNote ? [input.masteryNote] : [],
        nextReviewAt,
        createdAt: new Date().toISOString(),
      };
      preview23.tutorSessions.unshift(created);
      return created;
    };

    const admin = getSupabaseAdmin();
    if (!admin) return upsertMem();

    if (input.sessionId) {
      const { data: curr, error: currErr } = await admin
        .from('tutor_sessions')
        .select('*')
        .eq('id', input.sessionId)
        .eq('organization_id', input.organizationId)
        .maybeSingle();
      if (currErr && isMissingSchemaTableError(currErr)) return upsertMem();
      if (curr) {
        const mergedMessages = [...(curr.messages || []), ...input.newMessages];
        const mergedNotes = input.masteryNote
          ? [...(curr.mastery_notes || []), input.masteryNote]
          : curr.mastery_notes || [];
        const { data: upd } = await admin
          .from('tutor_sessions')
          .update({
            messages: mergedMessages,
            mastery_notes: mergedNotes,
            next_review_at: nextReviewAt || curr.next_review_at,
            updated_at: new Date().toISOString(),
          })
          .eq('id', curr.id)
          .select('*')
          .single();
        if (upd) {
          return {
            id: upd.id,
            organizationId: upd.organization_id,
            studentId: upd.student_id,
            subject: upd.subject,
            topic: upd.topic,
            mode: upd.mode,
            messages: upd.messages || [],
            masteryNotes: upd.mastery_notes || [],
            nextReviewAt: upd.next_review_at,
            createdAt: upd.created_at,
          };
        }
      }
    }

    const { data, error } = await admin
      .from('tutor_sessions')
      .insert({
        organization_id: input.organizationId,
        student_id: input.studentId,
        subject: input.subject,
        topic: input.topic,
        mode: input.mode,
        messages: input.newMessages,
        mastery_notes: input.masteryNote ? [input.masteryNote] : [],
        next_review_at: nextReviewAt,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return upsertMem();
    if (error || !data) throw new Error(error?.message || 'Erreur sauvegarde séance répétiteur');
    return {
      id: data.id,
      organizationId: data.organization_id,
      studentId: data.student_id,
      subject: data.subject,
      topic: data.topic,
      mode: data.mode,
      messages: data.messages || [],
      masteryNotes: data.mastery_notes || [],
      nextReviewAt: data.next_review_at,
      createdAt: data.created_at,
    };
  }

  async getTutorSessionById(organizationId: string, sessionId: string): Promise<TutorSession | null> {
    const mem = preview23.tutorSessions.find(
      (s) => s.id === sessionId && s.organizationId === organizationId,
    );
    const admin = getSupabaseAdmin();
    if (!admin) return mem || null;

    const { data, error } = await admin
      .from('tutor_sessions')
      .select('*')
      .eq('id', sessionId)
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (error && isMissingSchemaTableError(error)) return mem || null;
    if (!data) return mem || null;
    return {
      id: data.id,
      organizationId: data.organization_id,
      studentId: data.student_id,
      subject: data.subject,
      topic: data.topic,
      mode: data.mode,
      messages: data.messages || [],
      masteryNotes: data.mastery_notes || [],
      nextReviewAt: data.next_review_at,
      createdAt: data.created_at,
    };
  }

  async replaceTutorSessionMessages(
    organizationId: string,
    sessionId: string,
    messages: TutorMessage[],
  ): Promise<TutorSession | null> {
    const mem = preview23.tutorSessions.find(
      (s) => s.id === sessionId && s.organizationId === organizationId,
    );
    if (mem) {
      mem.messages = messages;
    }

    const admin = getSupabaseAdmin();
    if (!admin) return mem || null;

    const { data, error } = await admin
      .from('tutor_sessions')
      .update({
        messages,
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId)
      .eq('organization_id', organizationId)
      .select('*')
      .maybeSingle();

    if (error && isMissingSchemaTableError(error)) return mem || null;
    if (!data) return mem || null;
    return {
      id: data.id,
      organizationId: data.organization_id,
      studentId: data.student_id,
      subject: data.subject,
      topic: data.topic,
      mode: data.mode,
      messages: data.messages || [],
      masteryNotes: data.mastery_notes || [],
      nextReviewAt: data.next_review_at,
      createdAt: data.created_at,
    };
  }

  async createTeacherClass(input: Omit<TeacherClass, 'id' | 'createdAt'>): Promise<TeacherClass> {
    const createMem = (): TeacherClass => {
      const c: TeacherClass = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
      preview23.classes.push(c);
      return c;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();
    const { data, error } = await admin
      .from('teacher_classes')
      .insert({
        organization_id: input.organizationId,
        name: input.name,
        country: input.country,
        grade_level: input.gradeLevel,
        subject: input.subject,
        grading_scale: input.gradingScale,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur création classe');
    return {
      id: data.id,
      organizationId: data.organization_id,
      name: data.name,
      country: data.country,
      gradeLevel: data.grade_level,
      subject: data.subject,
      gradingScale: Number(data.grading_scale),
      archived: Boolean(data.archived),
      sharedTeacherEmails: data.shared_teacher_emails || [],
      createdAt: data.created_at,
    };
  }

  async createParentNote(input: Omit<StudentParentNote, 'id' | 'createdAt'>): Promise<StudentParentNote> {
    const createMem = (): StudentParentNote => {
      const note: StudentParentNote = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      preview23.parentNotes.unshift(note);
      return note;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();
    const { data, error } = await admin
      .from('student_parent_notes')
      .insert({
        organization_id: input.organizationId,
        student_id: input.studentId,
        author_name: input.authorName,
        note: input.note,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur ajout note parentale.');
    return {
      id: data.id,
      organizationId: data.organization_id,
      studentId: data.student_id,
      authorName: data.author_name,
      note: data.note,
      createdAt: data.created_at,
    };
  }

  async archiveTeacherClass(organizationId: string, classId: string, archived: boolean): Promise<TeacherClass> {
    const archiveMem = () => {
      const idx = preview23.classes.findIndex((c) => c.organizationId === organizationId && c.id === classId);
      if (idx === -1) throw new Error('Classe introuvable.');
      preview23.classes[idx] = { ...preview23.classes[idx], archived };
      return preview23.classes[idx];
    };
    const admin = getSupabaseAdmin();
    if (!admin) return archiveMem();
    const { data, error } = await admin
      .from('teacher_classes')
      .update({ archived })
      .eq('id', classId)
      .eq('organization_id', organizationId)
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return archiveMem();
    if (error || !data) throw new Error(error?.message || 'Erreur archivage classe.');
    return {
      id: data.id,
      organizationId: data.organization_id,
      name: data.name,
      country: data.country,
      gradeLevel: data.grade_level,
      subject: data.subject,
      gradingScale: Number(data.grading_scale),
      archived: Boolean(data.archived),
      sharedTeacherEmails: data.shared_teacher_emails || [],
      createdAt: data.created_at,
    };
  }

  async shareTeacherClass(organizationId: string, classId: string, email: string): Promise<TeacherClass> {
    const cleanEmail = email.trim().toLowerCase();
    const shareMem = () => {
      const idx = preview23.classes.findIndex((c) => c.organizationId === organizationId && c.id === classId);
      if (idx === -1) throw new Error('Classe introuvable.');
      const existing = preview23.classes[idx].sharedTeacherEmails || [];
      if (!existing.includes(cleanEmail)) existing.push(cleanEmail);
      preview23.classes[idx] = { ...preview23.classes[idx], sharedTeacherEmails: existing };
      return preview23.classes[idx];
    };
    const admin = getSupabaseAdmin();
    if (!admin) return shareMem();
    const { data: curr, error: currErr } = await admin
      .from('teacher_classes')
      .select('shared_teacher_emails')
      .eq('id', classId)
      .eq('organization_id', organizationId)
      .single();
    if (currErr && isMissingSchemaTableError(currErr)) return shareMem();
    const next = Array.from(new Set([...(curr?.shared_teacher_emails || []), cleanEmail]));
    const { data, error } = await admin
      .from('teacher_classes')
      .update({ shared_teacher_emails: next })
      .eq('id', classId)
      .eq('organization_id', organizationId)
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return shareMem();
    if (error || !data) throw new Error(error?.message || 'Erreur partage classe.');
    return {
      id: data.id,
      organizationId: data.organization_id,
      name: data.name,
      country: data.country,
      gradeLevel: data.grade_level,
      subject: data.subject,
      gradingScale: Number(data.grading_scale),
      archived: Boolean(data.archived),
      sharedTeacherEmails: data.shared_teacher_emails || [],
      createdAt: data.created_at,
    };
  }

  async createAssessment(input: Omit<TeacherAssessment, 'id' | 'createdAt'>): Promise<TeacherAssessment> {
    const createMem = (): TeacherAssessment => {
      const a: TeacherAssessment = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
      preview23.assessments.unshift(a);
      return a;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();
    const { data, error } = await admin
      .from('teacher_assessments')
      .insert({
        organization_id: input.organizationId,
        class_id: input.classId,
        title: input.title,
        max_score: input.maxScore,
        weight: input.weight,
        rubric: input.rubric,
        lesson_plan: input.lessonPlan || null,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur création évaluation');
    return {
      id: data.id,
      organizationId: data.organization_id,
      classId: data.class_id,
      title: data.title,
      maxScore: Number(data.max_score),
      weight: Number(data.weight),
      rubric: data.rubric || [],
      lessonPlan: data.lesson_plan,
      createdAt: data.created_at,
    };
  }

  async createGradebookEntry(input: Omit<GradebookEntry, 'id' | 'createdAt'>): Promise<GradebookEntry> {
    const createMem = (): GradebookEntry => {
      const g: GradebookEntry = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
      preview23.gradebook.unshift(g);
      return g;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return createMem();
    const { data, error } = await admin
      .from('gradebook_entries')
      .insert({
        organization_id: input.organizationId,
        class_id: input.classId,
        assessment_id: input.assessmentId,
        student_name: input.studentName,
        ai_suggested_score: input.aiSuggestedScore ?? null,
        human_final_score: input.humanFinalScore ?? null,
        is_confirmed_by_human: input.isConfirmedByHuman,
        uncertainty_flags: input.uncertaintyFlags,
        extracted_text: input.extractedText || null,
        factual_feedback: input.factualFeedback || null,
        remediation_plan: input.remediationPlan || null,
        r2_asset_id: input.r2AssetId || null,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return createMem();
    if (error || !data) throw new Error(error?.message || 'Erreur ajout note');
    return {
      id: data.id,
      organizationId: data.organization_id,
      classId: data.class_id,
      assessmentId: data.assessment_id,
      studentName: data.student_name,
      aiSuggestedScore: data.ai_suggested_score !== null ? Number(data.ai_suggested_score) : null,
      humanFinalScore: data.human_final_score !== null ? Number(data.human_final_score) : null,
      isConfirmedByHuman: Boolean(data.is_confirmed_by_human),
      uncertaintyFlags: data.uncertainty_flags || [],
      extractedText: data.extracted_text,
      factualFeedback: data.factual_feedback,
      remediationPlan: data.remediation_plan,
      r2AssetId: data.r2_asset_id,
      createdAt: data.created_at,
    };
  }

  async confirmGradebookEntry(organizationId: string, entryId: string, humanFinalScore: number): Promise<GradebookEntry> {
    const confirmMem = () => {
      const idx = preview23.gradebook.findIndex((g) => g.id === entryId && g.organizationId === organizationId);
      if (idx === -1) throw new Error('Copie introuvable');
      preview23.gradebook[idx] = {
        ...preview23.gradebook[idx],
        humanFinalScore,
        isConfirmedByHuman: true,
      };
      return preview23.gradebook[idx];
    };
    const admin = getSupabaseAdmin();
    if (!admin) return confirmMem();
    const { data, error } = await admin
      .from('gradebook_entries')
      .update({ human_final_score: humanFinalScore, is_confirmed_by_human: true })
      .eq('id', entryId)
      .eq('organization_id', organizationId)
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return confirmMem();
    if (error || !data) throw new Error(error?.message || 'Erreur confirmation note');
    return {
      id: data.id,
      organizationId: data.organization_id,
      classId: data.class_id,
      assessmentId: data.assessment_id,
      studentName: data.student_name,
      aiSuggestedScore: data.ai_suggested_score !== null ? Number(data.ai_suggested_score) : null,
      humanFinalScore: data.human_final_score !== null ? Number(data.human_final_score) : null,
      isConfirmedByHuman: Boolean(data.is_confirmed_by_human),
      uncertaintyFlags: data.uncertainty_flags || [],
      extractedText: data.extracted_text,
      factualFeedback: data.factual_feedback,
      remediationPlan: data.remediation_plan,
      r2AssetId: data.r2_asset_id,
      createdAt: data.created_at,
    };
  }

  async upsertTutorTeacherLink(input: {
    organizationId: string;
    studentId: string;
    classId: string;
    consentGranted: boolean;
  }): Promise<TutorTeacherLink> {
    const now = new Date().toISOString();
    const upsertMem = (): TutorTeacherLink => {
      const existing = preview23.links.find(
        (l) => l.organizationId === input.organizationId && l.studentId === input.studentId && l.classId === input.classId,
      );
      if (existing) {
        existing.consentGranted = input.consentGranted;
        existing.consentedAt = input.consentGranted ? now : existing.consentedAt;
        existing.revokedAt = !input.consentGranted ? now : null;
        return existing;
      }
      const created: TutorTeacherLink = {
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        studentId: input.studentId,
        classId: input.classId,
        consentGranted: input.consentGranted,
        shareProgressOnly: true,
        consentedAt: input.consentGranted ? now : null,
        revokedAt: !input.consentGranted ? now : null,
      };
      preview23.links.push(created);
      return created;
    };
    const admin = getSupabaseAdmin();
    if (!admin) return upsertMem();

    const { data: existing, error: exErr } = await admin
      .from('tutor_teacher_links')
      .select('*')
      .eq('organization_id', input.organizationId)
      .eq('student_id', input.studentId)
      .eq('class_id', input.classId)
      .maybeSingle();

    if (exErr && isMissingSchemaTableError(exErr)) return upsertMem();

    if (existing) {
      const { data } = await admin
        .from('tutor_teacher_links')
        .update({
          consent_granted: input.consentGranted,
          consented_at: input.consentGranted ? now : existing.consented_at,
          revoked_at: !input.consentGranted ? now : null,
        })
        .eq('id', existing.id)
        .select('*')
        .single();
      return {
        id: data.id,
        organizationId: data.organization_id,
        studentId: data.student_id,
        classId: data.class_id,
        consentGranted: Boolean(data.consent_granted),
        shareProgressOnly: Boolean(data.share_progress_only),
        consentedAt: data.consented_at,
        revokedAt: data.revoked_at,
      };
    }

    const { data, error } = await admin
      .from('tutor_teacher_links')
      .insert({
        organization_id: input.organizationId,
        student_id: input.studentId,
        class_id: input.classId,
        consent_granted: input.consentGranted,
        share_progress_only: true,
        consented_at: input.consentGranted ? now : null,
      })
      .select('*')
      .single();
    if (error && isMissingSchemaTableError(error)) return upsertMem();
    if (error || !data) throw new Error(error?.message || 'Erreur lien consentement');
    return {
      id: data.id,
      organizationId: data.organization_id,
      studentId: data.student_id,
      classId: data.class_id,
      consentGranted: Boolean(data.consent_granted),
      shareProgressOnly: Boolean(data.share_progress_only),
      consentedAt: data.consented_at,
      revokedAt: data.revoked_at,
    };
  }

  async findLinkedAgentIdsForPosition(organizationId: string, positionId: string): Promise<string[]> {
    const ids = new Set<string>();
    for (const a of preview23.assignments) {
      if (a.organizationId === organizationId && a.positionId === positionId && a.agentId) {
        ids.add(a.agentId);
      }
    }
    const admin = getSupabaseAdmin();
    if (admin) {
      const { data, error } = await admin
        .from('agent_assignments')
        .select('agent_id')
        .eq('organization_id', organizationId)
        .eq('position_id', positionId);
      if (!error && Array.isArray(data)) {
        for (const r of data) {
          if (r.agent_id) ids.add(String(r.agent_id));
        }
      }
    }
    return Array.from(ids);
  }

  async purgeAgentAndPosition(
    organizationId: string,
    agentId?: string,
    positionId?: string,
  ): Promise<string[]> {
    const positionIdsToDelete = new Set<string>();
    if (positionId) positionIdsToDelete.add(positionId);

    if (agentId) {
      for (const a of preview23.assignments) {
        if (a.organizationId === organizationId && a.agentId === agentId && a.positionId) {
          positionIdsToDelete.add(a.positionId);
        }
      }
    }

    const admin = getSupabaseAdmin();
    if (admin && agentId) {
      const { data: assignRows } = await admin
        .from('agent_assignments')
        .select('position_id')
        .eq('organization_id', organizationId)
        .eq('agent_id', agentId);
      if (Array.isArray(assignRows)) {
        for (const r of assignRows) {
          if (r.position_id) positionIdsToDelete.add(String(r.position_id));
        }
      }
    }

    // Purge in-memory Phase23 records
    if (agentId) {
      preview23.assignments = preview23.assignments.filter(
        (a) => !(a.organizationId === organizationId && a.agentId === agentId),
      );
      preview23.avatars = preview23.avatars.filter(
        (av) => !(av.organizationId === organizationId && av.agentId === agentId),
      );
      preview23.movements = preview23.movements.filter(
        (m) => !(m.organizationId === organizationId && m.agentId === agentId),
      );
    }
    for (const posId of positionIdsToDelete) {
      preview23.assignments = preview23.assignments.filter(
        (a) => !(a.organizationId === organizationId && a.positionId === posId),
      );
      preview23.positions = preview23.positions.filter(
        (p) => !(p.organizationId === organizationId && p.id === posId),
      );
    }

    if (admin && organizationId !== 'preview-org-default') {
      if (agentId) {
        await admin
          .from('agent_assignments')
          .delete()
          .eq('organization_id', organizationId)
          .eq('agent_id', agentId)
          .then(() => undefined, () => undefined);
        await admin
          .from('avatar_profiles')
          .delete()
          .eq('organization_id', organizationId)
          .eq('agent_id', agentId)
          .then(() => undefined, () => undefined);
        await admin
          .from('workforce_movements')
          .delete()
          .eq('organization_id', organizationId)
          .eq('agent_id', agentId)
          .then(() => undefined, () => undefined);
      }
      for (const posId of positionIdsToDelete) {
        await admin
          .from('agent_assignments')
          .delete()
          .eq('organization_id', organizationId)
          .eq('position_id', posId)
          .then(() => undefined, () => undefined);
        await admin
          .from('workforce_movements')
          .update({ from_position_id: null })
          .eq('organization_id', organizationId)
          .eq('from_position_id', posId)
          .then(() => undefined, () => undefined);
        await admin
          .from('workforce_movements')
          .update({ to_position_id: null })
          .eq('organization_id', organizationId)
          .eq('to_position_id', posId)
          .then(() => undefined, () => undefined);
        await admin
          .from('job_positions')
          .delete()
          .eq('organization_id', organizationId)
          .eq('id', posId)
          .then(() => undefined, () => undefined);
      }
    }

    return Array.from(positionIdsToDelete);
  }

  async ensurePositionForAgent(userId: string, agent: AgentRecord): Promise<JobPosition> {
    const state = await this.getPhase2State(agent.organizationId);
    const activeAssign = state.assignments.find(
      (a) =>
        a.agentId === agent.id &&
        a.status === 'active' &&
        state.positions.some((p) => p.id === a.positionId),
    );
    if (activeAssign) {
      const existingPos = state.positions.find((p) => p.id === activeAssign.positionId);
      if (existingPos) return existingPos;
    }

    const assignedPosIds = new Set(
      state.assignments.filter((a) => a.status === 'active').map((a) => a.positionId),
    );
    const matchingOpenPos = state.positions.find(
      (p) =>
        !assignedPosIds.has(p.id) &&
        p.title.trim().toLowerCase() === (agent.roleTitle || agent.name).trim().toLowerCase() &&
        p.department.trim().toLowerCase() === (agent.department || 'Opérations').trim().toLowerCase(),
    );

    const pos =
      matchingOpenPos ||
      (await this.createPosition({
        organizationId: agent.organizationId,
        title: (agent.roleTitle || agent.name).trim(),
        department: (agent.department || 'Opérations').trim(),
        professionId: agent.professionId || null,
        headcountTarget: 1,
        managerPositionId: null,
        hierarchyTier: agent.autonomyLevel >= 3 ? 1 : 2,
        requiresHumanEscalation: ['C', 'D', 'E'].includes(agent.riskCeiling),
        requiredSoftware: [],
        responsibilities: agent.missionSummary ? [agent.missionSummary] : [],
        performanceObjectives: agent.agentOsMemory?.procedures || [],
        kpiTargets: [],
        roleProfile: agent.roleProfile || agent.agentOsMemory?.roleProfile,
        status: 'filled',
      }));

    if (matchingOpenPos && matchingOpenPos.status !== 'filled') {
      await this.updatePosition(agent.organizationId, pos.id, { status: 'filled' });
    }

    await this.createAssignmentAndMovement(userId, {
      organizationId: agent.organizationId,
      positionId: pos.id,
      agentId: agent.id,
      teamName: (agent.department || 'Opérations').trim(),
      managerAgentId: null,
      movementType: 'recruited',
      reason: 'Synchronisation 1 poste = 1 agent',
    });

    return pos;
  }

  async reconcileAgentsAndPositions(
    userId: string,
    organizationId: string,
    agents: AgentRecord[],
  ): Promise<void> {
    const activeAgents = agents.filter((a) => a.status !== 'archived');
    const activeAgentIds = new Set(activeAgents.map((a) => a.id));
    const state = await this.getPhase2State(organizationId);

    // 1. Clean orphaned active assignments/filled positions whose agent no longer exists
    const orphanedAssignments = state.assignments.filter(
      (a) => a.status === 'active' && !activeAgentIds.has(a.agentId),
    );
    const orphanPosIdsToDelete = new Set<string>();
    for (const oa of orphanedAssignments) {
      const pos = state.positions.find((p) => p.id === oa.positionId);
      const hasValidOtherAgent = state.assignments.some(
        (other) =>
          other.positionId === oa.positionId &&
          other.status === 'active' &&
          activeAgentIds.has(other.agentId),
      );
      if (pos && pos.status === 'filled' && !hasValidOtherAgent) {
        orphanPosIdsToDelete.add(pos.id);
      }
      await this.purgeAgentAndPosition(organizationId, oa.agentId, undefined).catch(() => undefined);
    }
    for (const posId of orphanPosIdsToDelete) {
      await this.deletePosition(organizationId, posId).catch(() => undefined);
    }

    // 2. Ensure every active agent has a linked JobPosition & active AgentAssignment (1:1)
    for (const agent of activeAgents) {
      const hasValidAssign = state.assignments.some(
        (a) =>
          a.agentId === agent.id &&
          a.status === 'active' &&
          state.positions.some((p) => p.id === a.positionId && !orphanPosIdsToDelete.has(p.id)),
      );
      if (!hasValidAssign) {
        await this.ensurePositionForAgent(userId, agent).catch(() => undefined);
      }
    }
  }
}

export const phase23Repo = new Phase23Repository();
