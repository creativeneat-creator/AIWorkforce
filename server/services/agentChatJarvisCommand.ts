import crypto from 'node:crypto';
import type {
  AgentChatJarvisClientAction,
  AgentChatJarvisCommandState,
  AgentRecord,
  DeskChatMessage,
  DeskChatThread,
  SupportedLanguage,
} from '../../src/shared/types.ts';
import { detectInputLanguage } from '../../src/shared/languageDetector.ts';
import {
  DEFAULT_ABSENCE_ACCESS_MODULES,
  DEFAULT_BLACKOUT_RED_LINES,
  getOrgAbsenceMandate,
  revokeOrExpireOrgAbsenceMandate,
  saveOrgAbsenceMandate,
} from './absenceDelegationService.ts';
import { translateUiBatch } from './uiTranslatorService.ts';

function normalizeCmd(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDurationFromText(text: string): {
  durationMinutes: number | null;
  durationLabel: string | null;
  endDateIso: string | null;
} {
  const numMatch = text.match(
    /\b(\d{1,3})\s*(h|heure|heures|hour|hours|j|jour|jours|day|days|semaine|semaines|week|weeks)\b/i,
  );
  if (numMatch) {
    const val = Math.max(1, Number(numMatch[1]));
    const unit = numMatch[2].toLowerCase();
    let minutes = val * 60;
    let label = `${val} heure(s)`;
    if (unit.startsWith('j') || unit.startsWith('d')) {
      minutes = val * 24 * 60;
      label = `${val} jour(s)`;
    } else if (unit.startsWith('s') || unit.startsWith('w')) {
      minutes = val * 7 * 24 * 60;
      label = `${val} semaine(s)`;
    }
    return {
      durationMinutes: minutes,
      durationLabel: label,
      endDateIso: new Date(Date.now() + minutes * 60_000).toISOString(),
    };
  }

  const weekdayMatch = normalizeCmd(text).match(
    /\b(?:jusqu['’ ]?[aà]|until|hasta|bis|fino\s+a|au|for|pour|jusquau)\s+(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow)\b/i,
  );
  if (weekdayMatch) {
    const targetWord = weekdayMatch[1].toLowerCase();
    const mapDay: Record<string, number> = {
      dimanche: 0, sunday: 0,
      lundi: 1, monday: 1,
      mardi: 2, tuesday: 2,
      mercredi: 3, wednesday: 3,
      jeudi: 4, thursday: 4,
      vendredi: 5, friday: 5,
      samedi: 6, saturday: 6,
    };
    const now = new Date();
    if (targetWord === 'demain' || targetWord === 'tomorrow') {
      const target = new Date(now.getTime() + 24 * 3600_000);
      return {
        durationMinutes: 24 * 60,
        durationLabel: `Jusqu’à demain (${target.toLocaleDateString('fr-FR')})`,
        endDateIso: target.toISOString(),
      };
    }
    if (mapDay[targetWord] !== undefined) {
      const targetIdx = mapDay[targetWord];
      let deltaDays = (targetIdx - now.getDay() + 7) % 7;
      if (deltaDays === 0) deltaDays = 7;
      const target = new Date(now);
      target.setDate(now.getDate() + deltaDays);
      target.setHours(18, 0, 0, 0);
      const mins = Math.max(240, Math.round((target.getTime() - now.getTime()) / 60_000));
      return {
        durationMinutes: mins,
        durationLabel: `Jusqu’à ${weekdayMatch[1]} (${target.toLocaleDateString('fr-FR')})`,
        endDateIso: target.toISOString(),
      };
    }
  }

  return { durationMinutes: null, durationLabel: null, endDateIso: null };
}

function findMentionedAgent(text: string, agents: AgentRecord[]): AgentRecord | null {
  const norm = normalizeCmd(text);
  let best: AgentRecord | null = null;
  let bestWeight = 0;

  for (const ag of agents) {
    const nameNorm = normalizeCmd(ag.name);
    const roleNorm = normalizeCmd(ag.roleTitle);
    const deptNorm = normalizeCmd(ag.department || '');

    if (nameNorm.length >= 3 && norm.includes(nameNorm)) {
      return ag;
    }
    const roleTokens = roleNorm.split(' ').filter((w) => w.length >= 4);
    let hits = 0;
    for (const tok of roleTokens) {
      if (norm.includes(tok)) hits += 2;
    }
    for (const tok of deptNorm.split(' ').filter((w) => w.length >= 4)) {
      if (norm.includes(tok)) hits += 1;
    }
    if (hits > bestWeight) {
      bestWeight = hits;
      best = ag;
    }
  }
  return bestWeight >= 2 ? best : null;
}

function parseDelegationMode(
  text: string,
  agents: AgentRecord[],
  targetAgentId?: string | null,
): {
  delegationType: 'supervisor_agent' | 'full_autopilot' | 'hybrid_risk' | null;
  supervisorAgent: AgentRecord | null;
} {
  const norm = normalizeCmd(text);
  if (/\b(autonome|autopilot|sans attendre|tout seul|full|plein pouvoir)\b/i.test(norm)) {
    return { delegationType: 'full_autopilot', supervisorAgent: null };
  }
  if (/\b(hybride|risque|mixte|hybrid|risk)\b/i.test(norm)) {
    const sup = findMentionedAgent(text, agents.filter((a) => a.id !== targetAgentId));
    return { delegationType: 'hybrid_risk', supervisorAgent: sup };
  }
  if (/\b(superviseur|hierarchique|delegue a|confie a|manager|supervisor|delegate to)\b/i.test(norm)) {
    const sup =
      findMentionedAgent(text, agents.filter((a) => a.id !== targetAgentId)) ||
      agents.find(
        (a) =>
          a.id !== targetAgentId &&
          (a.autonomyLevel >= 4 || /directeur|responsable|manager|chef|superviseur|director|head/i.test(a.roleTitle)),
      ) || null;
    return { delegationType: 'supervisor_agent', supervisorAgent: sup };
  }
  return { delegationType: null, supervisorAgent: null };
}

function parseFollowupClientActions(text: string, targetAgentId?: string | null): AgentChatJarvisClientAction[] {
  const norm = normalizeCmd(text);
  const actions: AgentChatJarvisClientAction[] = [];
  if (/\b(ouvre|ouvrir|va\s+sur|affiche|open|show|go\s+to)\b[^.!?\n]{0,35}\b(whatsads|whats\s*ads|wasad|pub|publicite|campagne)\b/i.test(norm)) {
    actions.push({
      kind: 'open_whatsads',
      section: 'revenue_hunter',
      label: 'Ouverture de WhatsAds',
    });
  } else if (/\b(ouvre|ouvrir|open|show)\b[^.!?\n]{0,35}\b(delegation|absence|mandat)\b/i.test(norm)) {
    actions.push({
      kind: 'open_section',
      section: 'delegation_absence',
      label: 'Ouverture Délégation & Absence',
    });
  } else if (/\b(ouvre|ouvrir|open|show)\b[^.!?\n]{0,35}\b(missions|validations)\b/i.test(norm)) {
    actions.push({
      kind: 'open_section',
      section: 'missions',
      label: 'Ouverture Missions & Validations',
    });
  } else if (targetAgentId && /\b(ouvre|ouvrir|open)\b[^.!?\n]{0,25}\b(reglages|acces|permissions)\b/i.test(norm)) {
    actions.push({
      kind: 'open_absence_modal',
      agentId: targetAgentId,
      label: 'Ouverture Accès Absence',
    });
  }
  return actions;
}

function computeMissingSlots(
  state: AgentChatJarvisCommandState,
): Array<'target_agent' | 'duration' | 'delegation_mode' | 'supervisor_agent'> {
  if (state.intent === 'disable_absence') {
    return state.targetScope === 'single_agent' && !state.targetAgentId ? ['target_agent'] : [];
  }
  const missing: Array<'target_agent' | 'duration' | 'delegation_mode' | 'supervisor_agent'> = [];
  if (state.targetScope === 'single_agent' && !state.targetAgentId) {
    missing.push('target_agent');
  }
  if (!state.durationMinutes) {
    missing.push('duration');
  }
  if (!state.delegationType) {
    missing.push('delegation_mode');
  } else if (state.delegationType === 'supervisor_agent' && !state.supervisorAgentId) {
    missing.push('supervisor_agent');
  }
  return missing;
}

async function localizeReply(textFr: string, targetLang: SupportedLanguage): Promise<string> {
  if (targetLang === 'fr') return textFr;
  const res = await translateUiBatch(targetLang, [textFr]).catch(() => null);
  return res?.translations?.[textFr] || textFr;
}

async function localizeChips(chips: string[], targetLang: SupportedLanguage): Promise<string[]> {
  if (targetLang === 'fr' || chips.length === 0) return chips;
  const res = await translateUiBatch(targetLang, chips).catch(() => null);
  if (!res?.translations) return chips;
  return chips.map((c) => res.translations[c] || c);
}

/**
 * Interprets and executes deterministic "Jarvis Operational Commands" spoken/typed directly
 * to ANY role agent or hierarchical manager inside AgentDeskView (0 LLM tokens).
 * Keeps Jarvis operational commands cleanly separate from business deliverables.
 */
export async function tryHandleAgentChatJarvisCommand(params: {
  organizationId: string;
  userId: string;
  thread: DeskChatThread;
  agents: AgentRecord[];
  primaryAgent: AgentRecord;
  userMessage: string;
  preferredLanguage: SupportedLanguage;
}): Promise<{
  handled: boolean;
  detectedLang: SupportedLanguage;
  nextPendingCommand: AgentChatJarvisCommandState | null;
  agentReplyText?: string;
  actionExecution?: DeskChatMessage['jarvisActionExecution'];
}> {
  const { organizationId, userId, thread, agents, primaryAgent, userMessage, preferredLanguage } = params;
  const text = (userMessage || '').trim();
  const detectedLang = detectInputLanguage(text, preferredLanguage);
  if (!text) {
    return { handled: false, detectedLang, nextPendingCommand: thread.pendingJarvisCommand || null };
  }

  const norm = normalizeCmd(text);
  const existingPending = thread.pendingJarvisCommand || null;

  // Check explicit cancellation of pending command
  if (existingPending && /\b(annul|stop|oublie|laisse tomber|cancel|abort|nevermind)\b/i.test(norm)) {
    const cancelText = await localizeReply(
      `Compris, j’annule cette configuration de mode absence. Je reste à votre disposition pour vos tâches métier habituelles.`,
      detectedLang,
    );
    return {
      handled: true,
      detectedLang,
      nextPendingCommand: null,
      agentReplyText: cancelText,
      actionExecution: {
        status: 'cancelled',
        actionType: 'absence_command_cancelled',
        summary: cancelText,
      },
    };
  }

  // Detect fresh operational command targeting absence / delegation (+ optional open WhatsAds)
  const isFreshDisableCmd =
    /\b(desactiv|arret|coup|retir|stop|disable|turn\s+off|end)\b[^.!?\n]{0,45}\b(absence|mandat|delegation|leave)\b/i.test(
      norm,
    );
  const isFreshEnableCmd =
    /\b(passe|mets?|active|demarr|lance|configur|switch|set|turn\s+on|enable|activate)\b[^.!?\n]{0,55}\b(absence|absent|voyage|mandat|delegation|mode\s+absence|absence\s+mode)\b/i.test(
      norm,
    );

  if (!existingPending && !isFreshDisableCmd && !isFreshEnableCmd) {
    return { handled: false, detectedLang, nextPendingCommand: null };
  }

  // If existing pending command, merge user's follow-up slots (or let business task proceed if totally unrelated)
  const isLikelyFollowUpSlot =
    Boolean(existingPending) &&
    (parseDurationFromText(text).durationMinutes !== null ||
      parseDelegationMode(text, agents, existingPending?.targetAgentId).delegationType !== null ||
      findMentionedAgent(text, agents) !== null ||
      /\b(oui|ok|valide|confirme|tous|tout|yes|confirm|all|autonome|hybride|superviseur)\b/i.test(norm));

  if (existingPending && !isFreshDisableCmd && !isFreshEnableCmd && !isLikelyFollowUpSlot) {
    // User moved on to a normal business task -> clear stale command and let AI agent answer
    return { handled: false, detectedLang, nextPendingCommand: null };
  }

  // Build / update command state
  let cmd: AgentChatJarvisCommandState;
  const mentionedAgent = findMentionedAgent(text, agents);
  const parsedDuration = parseDurationFromText(text);
  const followupActions = parseFollowupClientActions(text, mentionedAgent?.id || primaryAgent.id);

  if (isFreshDisableCmd) {
    const scopeAll = /\b(tous|toute\s+l\s*equipe|tout\s+le\s+monde|all\s+agents|everyone)\b/i.test(norm);
    const resolvedTarget = scopeAll ? null : mentionedAgent || primaryAgent;
    cmd = {
      commandId: `cmd-${crypto.randomUUID().slice(0, 8)}`,
      intent: 'disable_absence',
      targetScope: scopeAll ? 'all_agents' : 'single_agent',
      targetAgentId: resolvedTarget?.id || null,
      targetAgentName: resolvedTarget?.name || null,
      followupActions,
      missingSlots: [],
      language: detectedLang,
      createdAt: new Date().toISOString(),
    };
  } else if (!existingPending || isFreshEnableCmd) {
    const scopeAll = /\b(tous|toute\s+l\s*equipe|tout\s+le\s+monde|all\s+agents|everyone)\b/i.test(norm);
    const resolvedTarget = scopeAll ? null : mentionedAgent || primaryAgent;
    const modeParsed = parseDelegationMode(text, agents, resolvedTarget?.id);
    cmd = {
      commandId: `cmd-${crypto.randomUUID().slice(0, 8)}`,
      intent: 'enable_absence',
      targetScope: scopeAll ? 'all_agents' : 'single_agent',
      targetAgentId: resolvedTarget?.id || null,
      targetAgentName: resolvedTarget?.name || null,
      delegationType: modeParsed.delegationType,
      supervisorAgentId: modeParsed.supervisorAgent?.id || null,
      supervisorAgentName: modeParsed.supervisorAgent?.name || null,
      durationMinutes: parsedDuration.durationMinutes,
      durationLabel: parsedDuration.durationLabel,
      endDateIso: parsedDuration.endDateIso,
      reason: `Instruction directe dans le chat avec ${primaryAgent.name}`,
      followupActions,
      missingSlots: [],
      language: detectedLang,
      createdAt: new Date().toISOString(),
    };
  } else {
    // Merge new slot answers into existing pending command
    const prevTargetId = existingPending.targetAgentId;
    const modeParsed = parseDelegationMode(text, agents, prevTargetId);

    // If we were specifically waiting for a supervisor agent and user typed a colleague's name
    let nextSupervisorId = existingPending.supervisorAgentId || modeParsed.supervisorAgent?.id || null;
    let nextSupervisorName = existingPending.supervisorAgentName || modeParsed.supervisorAgent?.name || null;
    let nextTargetId = existingPending.targetAgentId;
    let nextTargetName = existingPending.targetAgentName;

    if (existingPending.missingSlots.includes('target_agent') && mentionedAgent) {
      nextTargetId = mentionedAgent.id;
      nextTargetName = mentionedAgent.name;
    } else if (existingPending.missingSlots.includes('supervisor_agent') && mentionedAgent) {
      nextSupervisorId = mentionedAgent.id;
      nextSupervisorName = mentionedAgent.name;
    }

    const mergedFollowups = [...(existingPending.followupActions || [])];
    for (const fa of followupActions) {
      if (!mergedFollowups.some((x) => x.kind === fa.kind && x.section === fa.section)) {
        mergedFollowups.push(fa);
      }
    }

    cmd = {
      ...existingPending,
      targetAgentId: nextTargetId,
      targetAgentName: nextTargetName,
      delegationType: modeParsed.delegationType || existingPending.delegationType || null,
      supervisorAgentId: nextSupervisorId,
      supervisorAgentName: nextSupervisorName,
      durationMinutes: parsedDuration.durationMinutes || existingPending.durationMinutes || null,
      durationLabel: parsedDuration.durationLabel || existingPending.durationLabel || null,
      endDateIso: parsedDuration.endDateIso || existingPending.endDateIso || null,
      followupActions: mergedFollowups,
      language: detectedLang,
    };
  }

  cmd.missingSlots = computeMissingSlots(cmd);

  // Case A: Some required info is still missing -> Ask ONLY for remaining details with quick-reply chips!
  if (cmd.missingSlots.length > 0) {
    const targetDisplay =
      cmd.targetScope === 'all_agents'
        ? 'toute l’équipe'
        : `${cmd.targetAgentName || primaryAgent.name}`;
    const alreadyKnown: string[] = [];
    if (cmd.targetAgentName) alreadyKnown.push(`Agent ciblé : ${cmd.targetAgentName}`);
    if (cmd.durationLabel) alreadyKnown.push(`Durée : ${cmd.durationLabel}`);
    if (cmd.followupActions?.length) {
      alreadyKnown.push(`Action suivante : ${cmd.followupActions.map((a) => a.label || a.kind).join(', ')}`);
    }

    const questions: string[] = [];
    const quickChipsFr: string[] = [];

    if (cmd.missingSlots.includes('target_agent')) {
      questions.push('• Quel agent précis doit passer en mode absence (ou toute l’équipe) ?');
      for (const ag of agents.slice(0, 3)) {
        quickChipsFr.push(ag.name);
      }
    }
    if (cmd.missingSlots.includes('duration')) {
      questions.push('• Quelle durée souhaitez-vous pour ce mode absence (ex. jusqu’à vendredi, 48 heures, 3 jours) ?');
      quickChipsFr.push('Jusqu’à vendredi', '48 heures', '3 jours');
    }
    if (cmd.missingSlots.includes('delegation_mode')) {
      questions.push(
        '• Quel mode de validation appliquer pendant votre absence : Autonomie complète encadrée, Hybride par risque A–E, ou Superviseur hiérarchique ?',
      );
      quickChipsFr.push('Hybride par risque', 'Autonome sans attendre');
      const otherSupervisor = agents.find(
        (a) =>
          a.id !== cmd.targetAgentId &&
          (a.autonomyLevel >= 4 || /directeur|responsable|manager|chef|superviseur|director|head/i.test(a.roleTitle)),
      );
      if (otherSupervisor) {
        quickChipsFr.push(`Superviseur ${otherSupervisor.name}`);
      } else if (agents.some((a) => a.id !== cmd.targetAgentId)) {
        const colleague = agents.find((a) => a.id !== cmd.targetAgentId)!;
        quickChipsFr.push(`Superviseur ${colleague.name}`);
      }
    } else if (cmd.missingSlots.includes('supervisor_agent')) {
      questions.push('• Quel agent superviseur doit valider à votre place pendant l’absence ?');
      for (const ag of agents.filter((a) => a.id !== cmd.targetAgentId).slice(0, 3)) {
        quickChipsFr.push(`Superviseur ${ag.name}`);
      }
    }

    const promptFr = [
      `Bien reçu (${targetDisplay}).`,
      alreadyKnown.length > 0 ? `Éléments déjà enregistrés : ${alreadyKnown.join(' · ')}.` : '',
      `Pour activer et synchroniser ce mandat immédiatement, précisez-moi uniquement :`,
      ...questions,
    ]
      .filter(Boolean)
      .join('\n');

    const [localizedText, localizedQuick] = await Promise.all([
      localizeReply(promptFr, detectedLang),
      localizeChips(quickChipsFr.slice(0, 4), detectedLang),
    ]);

    return {
      handled: true,
      detectedLang,
      nextPendingCommand: cmd,
      agentReplyText: localizedText,
      actionExecution: {
        status: 'needs_info',
        actionType: cmd.intent,
        summary: localizedText,
        targetAgentId: cmd.targetAgentId,
        targetAgentName: cmd.targetAgentName,
        quickReplies: localizedQuick,
      },
    };
  }

  // Case B: All slots complete -> Execute real absence/delegation mutation + chained actions!
  if (cmd.intent === 'disable_absence') {
    await revokeOrExpireOrgAbsenceMandate(organizationId, userId, false);
    const doneFr = [
      `C’est fait : le mode absence et les délégations actives ont été désactivés et synchronisés sur toute la plateforme.`,
      cmd.followupActions?.length ? `J’exécute maintenant : ${cmd.followupActions.map((a) => a.label).join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const localized = await localizeReply(doneFr, detectedLang);
    return {
      handled: true,
      detectedLang,
      nextPendingCommand: null,
      agentReplyText: localized,
      actionExecution: {
        status: 'executed',
        actionType: 'disable_absence',
        summary: localized,
        targetAgentId: cmd.targetAgentId,
        targetAgentName: cmd.targetAgentName,
        clientActions: cmd.followupActions || [],
      },
    };
  }

  const existingMandate = await getOrgAbsenceMandate(organizationId, true).catch(() => null);
  const effectiveDurationMins = cmd.durationMinutes || 48 * 60;
  const effectiveMode = cmd.delegationType || 'hybrid_risk';

  const { mandate, syncStats } = await saveOrgAbsenceMandate({
    organizationId,
    userId,
    agents,
    targetScope: cmd.targetScope,
    agentId: cmd.targetAgentId || undefined,
    delegationType: effectiveMode,
    supervisorAgentId: cmd.supervisorAgentId || undefined,
    deviceScope: existingMandate?.deviceScope || 'selected_apps',
    syncDevices: true,
    cmsAutopilotMode: existingMandate?.cmsAutopilotMode || 'semi_autonomous',
    grantedAccessModules: existingMandate?.grantedAccessModules || DEFAULT_ABSENCE_ACCESS_MODULES,
    allowVaultUploadAndExport: true,
    allowWhatsAdsSpend: Boolean(existingMandate?.allowWhatsAdsSpend),
    blackoutRedLines: existingMandate?.blackoutRedLines || DEFAULT_BLACKOUT_RED_LINES,
    durationMinutes: effectiveDurationMins,
    durationLabel: cmd.durationLabel || '48 heures',
    maxBudgetMinor: existingMandate?.maxBudgetMinor || 0,
    reason: cmd.reason || `Activé via commande directe dans le chat`,
  });

  const scopeLabel =
    mandate.targetScope === 'all_agents'
      ? 'toute votre équipe IA'
      : `${mandate.agentName || primaryAgent.name}`;
  const modeLabelFr =
    mandate.delegationType === 'full_autopilot'
      ? 'Autonomie contrôlée sans attente'
      : mandate.delegationType === 'supervisor_agent'
        ? `Délégation au superviseur ${mandate.supervisorAgentName || 'désigné'}`
        : 'Hybride par risque A–E';

  const doneFr = [
    `Mode absence activé et synchronisé pour ${scopeLabel}.`,
    `• Durée : ${mandate.durationLabel} (fin prévue le ${new Date(mandate.expiresAt).toLocaleString('fr-FR')}).`,
    `• Régime : ${modeLabelFr} (4 lignes rouges verrouillées · Clé HALT : ${mandate.emergencyFreezeKey}).`,
    `• Synchronisation : ${syncStats.policiesCreated} règle(s) agent, ${syncStats.syncedDevices} appareil(x), ${syncStats.syncedConnectors} connecteur(s).`,
    cmd.followupActions?.length
      ? `• Action enchaînée déclenchée : ${cmd.followupActions.map((a) => a.label).join(', ')}.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const localizedDone = await localizeReply(doneFr, detectedLang);

  return {
    handled: true,
    detectedLang,
    nextPendingCommand: null,
    agentReplyText: localizedDone,
    actionExecution: {
      status: 'executed',
      actionType: 'enable_absence',
      summary: localizedDone,
      targetAgentId: mandate.agentId,
      targetAgentName: mandate.agentName,
      clientActions: cmd.followupActions || [],
    },
  };
}
