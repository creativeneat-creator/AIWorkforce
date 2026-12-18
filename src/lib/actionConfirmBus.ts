export class ActionCancelledError extends Error {
  readonly isCancelled = true;
  constructor(message = 'Action annulée par l’utilisateur.') {
    super(message);
    this.name = 'ActionCancelledError';
  }
}

export function isActionCancelled(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      ((err as { isCancelled?: boolean }).isCancelled === true ||
        (err as { name?: string }).name === 'ActionCancelledError'),
  );
}

export interface ConfirmRequestPayload {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
}

export interface ToastPayload {
  id?: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message?: string;
}

interface FeedbackHostHandlers {
  confirm: (payload: ConfirmRequestPayload) => Promise<boolean>;
  toast: (payload: ToastPayload) => void;
}

let hostHandlers: FeedbackHostHandlers | null = null;

export function registerFeedbackHost(handlers: FeedbackHostHandlers | null) {
  hostHandlers = handlers;
}

export function emitGlobalToast(payload: ToastPayload) {
  hostHandlers?.toast({
    id: payload.id || `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ...payload,
  });
}

export async function requestGlobalConfirmation(payload: ConfirmRequestPayload): Promise<boolean> {
  if (!hostHandlers) return true;
  return hostHandlers.confirm(payload);
}

export async function confirmAndRunAction<T>(
  options: ConfirmRequestPayload & {
    pendingTitle?: string;
    successTitle?: string;
    successMessage?: string;
  },
  fn: () => Promise<T> | T,
): Promise<{ cancelled: boolean; result?: T }> {
  const confirmed = await requestGlobalConfirmation(options);
  if (!confirmed) {
    emitGlobalToast({
      type: 'warning',
      title: 'Action annulée',
      message: `${options.title} a été annulée.`,
    });
    return { cancelled: true };
  }

  emitGlobalToast({
    type: 'info',
    title: options.pendingTitle || 'Action confirmée · En cours',
    message: options.title,
  });

  try {
    const result = await fn();
    emitGlobalToast({
      type: 'success',
      title: options.successTitle || 'Confirmation effectuée',
      message: options.successMessage || `${options.title} terminée avec succès.`,
    });
    return { cancelled: false, result };
  } catch (err: any) {
    if (!isActionCancelled(err)) {
      emitGlobalToast({
        type: 'error',
        title: 'Échec de l’action',
        message: err?.message || `Impossible d’exécuter : ${options.title}`,
      });
    }
    throw err;
  }
}

export function shouldSkipAutoConfirm(url: string, method: string): boolean {
  const m = method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(m)) return true;
  const lower = url.toLowerCase();
  if (
    lower.includes('/api/site/track') ||
    lower.includes('/api/site/translate-batch') ||
    lower.includes('/api/jarvis/') ||
    lower.includes('/api/auth/validate-email') ||
    lower.includes('/api/auth/session/refresh') ||
    lower.includes('/api/agents/site-autopilot/analyze') ||
    lower.includes('/api/agents/site-autopilot/dry-run') ||
    lower.includes('/api/devices/autopilot/pair/') ||
    lower.includes('/api/devices/autopilot/analyze') ||
    lower.includes('/api/devices/autopilot/dry-run')
  ) {
    return true;
  }
  return false;
}

export function describeApiAction(url: string, method: string): {
  title: string;
  description: string;
  successTitle: string;
  tone: 'primary' | 'danger';
} {
  const m = method.toUpperCase();
  const u = url.toLowerCase();
  const isDanger =
    m === 'DELETE' ||
    u.includes('/revoke') ||
    u.includes('/reject') ||
    u.includes('/cancel') ||
    u.includes('/revert') ||
    u.includes('/delete') ||
    u.includes('/remove');

  const tone: 'primary' | 'danger' = isDanger ? 'danger' : 'primary';

  if (u.includes('/api/desk/threads/meeting')) {
    return {
      title: m === 'PATCH' ? 'Mettre à jour la réunion d’équipe' : 'Créer une réunion d’équipe IA',
      description:
        m === 'PATCH'
          ? 'Confirmez la modification du titre, de l’ordre du jour ou des participants de la réunion.'
          : 'Confirmez l’ouverture de cette salle de réunion avec les employés sélectionnés.',
      successTitle: 'Réunion enregistrée et prête.',
      tone,
    };
  }
  if (u.includes('/api/desk/threads/') && u.includes('/messages')) {
    return {
      title: 'Envoyer votre directive et fichiers à l’employé IA',
      description:
        'Confirmez l’envoi de ce message (et des éventuelles pièces jointes) pour lancer l’exécution et la mise à jour des tâches.',
      successTitle: 'Message traité et compte rendu mis à jour.',
      tone,
    };
  }
  if (u.includes('/api/desk/tasks/') && u.includes('/decision')) {
    return {
      title: isDanger ? 'Refuser / renvoyer cette tâche' : 'Valider et vérifier cette tâche',
      description: isDanger
        ? 'Confirmez le refus de cette tâche pour demander une reprise à l’employé.'
        : 'Confirmez votre vérification ou autorisation sur le livrable de cette tâche.',
      successTitle: 'Décision de validation enregistrée.',
      tone,
    };
  }
  if (u.includes('/api/desk/goals')) {
    return {
      title:
        m === 'DELETE'
          ? 'Supprimer cet objectif'
          : m === 'PATCH'
            ? 'Mettre à jour la progression de l’objectif'
            : 'Enregistrer ce nouvel objectif',
      description: 'Confirmez l’opération sur cet objectif de travail (Jour / Semaine / Mois / Année).',
      successTitle: 'Objectif mis à jour.',
      tone,
    };
  }
  if (u.includes('/api/missions/')) {
    return {
      title:
        m === 'DELETE'
          ? 'Supprimer cette mission'
          : u.includes('/resolve')
            ? 'Valider ou annuler la mission'
            : u.includes('/rerun')
              ? 'Relancer l’exécution de la mission'
              : u.includes('/run')
                ? 'Lancer cette nouvelle mission IA'
                : 'Modifier cette mission',
      description: 'Confirmez cette opération sur la mission et ses livrables.',
      successTitle: 'Mission mise à jour avec succès.',
      tone,
    };
  }
  if (u.includes('/api/devices/autopilot/disconnect')) {
    return {
      title: 'Couper la liaison avec l’appareil',
      description:
        'Confirmez la révocation immédiate des accès de cet employé IA sur votre PC ou téléphone sans impacter vos fichiers.',
      successTitle: 'Liaison appareil coupée immédiatement.',
      tone: 'danger',
    };
  }
  if (u.includes('/api/devices/autopilot/delegation')) {
    return {
      title: 'Modifier le Mandat d’Absence de l’appareil',
      description:
        'Confirmez l’activation ou la révocation de la délégation temporaire sur cet appareil.',
      successTitle: 'Mandat de délégation mis à jour.',
      tone: 'primary',
    };
  }
  if (u.includes('/api/devices/autopilot/rollback-action')) {
    return {
      title: 'Annuler l’action & restaurer le snapshot',
      description:
        'Confirmez le retour à l’état précédent enregistré avant l’intervention de l’agent.',
      successTitle: 'État restauré depuis la sauvegarde.',
      tone: 'primary',
    };
  }
  if (u.includes('/api/devices/autopilot/dispatch-task')) {
    return {
      title: 'Confier une tâche A→Z sur votre appareil',
      description:
        'Confirmez l’exécution encadrée de cette tâche sur le logiciel sélectionné (un snapshot de sécurité est créé avant toute modification).',
      successTitle: 'Tâche transmise à l’appareil.',
      tone: 'primary',
    };
  }
  if (u.includes('/api/devices/autopilot/connect')) {
    return {
      title: 'Activer la liaison Autopilot de l’appareil',
      description:
        'Confirmez la liaison sécurisée de l’employé IA avec votre PC ou téléphone selon son Passeport d’Autorisations.',
      successTitle: 'Appareil relié avec succès.',
      tone: 'primary',
    };
  }
  if (u.includes('/api/agents/site-autopilot/disconnect')) {
    return {
      title: 'Couper la liaison avec le site web',
      description:
        'Confirmez la révocation immédiate des accès de cet employé IA à votre site web sans impacter votre site.',
      successTitle: 'Liaison coupée immédiatement.',
      tone: 'danger',
    };
  }
  if (u.includes('/api/agents/site-autopilot/connect')) {
    return {
      title: 'Activer la liaison Autopilot du site',
      description: 'Confirmez la liaison sécurisée de l’employé IA avec votre site web selon son passeport d’autorisations.',
      successTitle: 'Site relié avec succès.',
      tone: 'primary',
    };
  }
  if (u.includes('/api/agents')) {
    return {
      title: m === 'PATCH' ? 'Modifier l’employé IA' : 'Créer / Recruter un employé IA',
      description: 'Confirmez l’enregistrement de la configuration de cet employé IA.',
      successTitle: 'Employé IA mis à jour.',
      tone,
    };
  }
  if (u.includes('/api/professions')) {
    return {
      title: 'Générer et enregistrer le métier',
      description: 'Confirmez la création de cette fiche métier avec l’IA.',
      successTitle: 'Métier créé avec succès.',
      tone,
    };
  }
  if (u.includes('/api/organizations/') && u.includes('/members')) {
    return {
      title:
        m === 'DELETE'
          ? 'Retirer ce collaborateur de l’équipe'
          : m === 'PATCH'
            ? 'Modifier le rôle du collaborateur'
            : 'Inviter ce collaborateur dans l’équipe',
      description: 'Confirmez la modification des accès d’équipe.',
      successTitle: 'Équipe mise à jour.',
      tone,
    };
  }
  if (u.includes('/api/organizations')) {
    return {
      title: m === 'PATCH' ? 'Mettre à jour l’organisation' : 'Créer une nouvelle organisation',
      description: 'Confirmez l’enregistrement des paramètres de cette organisation.',
      successTitle: 'Organisation enregistrée.',
      tone,
    };
  }
  if (u.includes('/api/schedules')) {
    return {
      title: 'Enregistrer les horaires de travail',
      description: 'Confirmez la plage horaire et les jours travaillés de cet employé.',
      successTitle: 'Horaires enregistrés.',
      tone,
    };
  }
  if (u.includes('/api/permissions')) {
    return {
      title: u.includes('/revoke') ? 'Révoquer cette règle d’accès' : 'Créer une règle d’autorisation',
      description: 'Confirmez l’application de cette règle de sécurité.',
      successTitle: 'Règle de sécurité mise à jour.',
      tone,
    };
  }
  if (u.includes('/api/assets')) {
    return {
      title: m === 'DELETE' ? 'Supprimer ce fichier du coffre' : 'Téléverser ce fichier dans le coffre',
      description:
        m === 'DELETE'
          ? 'Confirmez la suppression définitive de ce fichier.'
          : 'Confirmez le téléversement sécurisé de ce document.',
      successTitle: m === 'DELETE' ? 'Fichier supprimé.' : 'Fichier archivé avec succès.',
      tone,
    };
  }
  if (u.includes('/api/phase2/companies')) {
    return {
      title: 'Déployer le modèle d’entreprise et ses postes',
      description: 'Confirmez la création des postes, agents, avatars et horaires associés.',
      successTitle: 'Entreprise et équipe IA déployées.',
      tone,
    };
  }
  if (u.includes('/api/phase2/avatars')) {
    return {
      title: 'Enregistrer / personnaliser l’avatar',
      description: 'Confirmez la mise à jour de l’apparence de cet avatar.',
      successTitle: 'Avatar enregistré.',
      tone,
    };
  }
  if (u.includes('/api/phase3/tutor')) {
    return {
      title: 'Action Répétiteur & Suivi Élève',
      description: 'Confirmez l’envoi ou la génération pédagogique dans l’espace Répétiteur.',
      successTitle: 'Séance / contenu pédagogique prêt.',
      tone,
    };
  }
  if (u.includes('/api/phase3/teacher')) {
    return {
      title: 'Action Assistant Enseignant & Classe',
      description: 'Confirmez cette opération (classe, devoir, correction ou validation de note).',
      successTitle: 'Opération enseignant confirmée.',
      tone,
    };
  }
  if (u.includes('/api/phase46/creative')) {
    return {
      title: 'Studio Créatif & Production',
      description: 'Confirmez la génération ou l’archivage de ce livrable créatif.',
      successTitle: 'Création enregistrée avec succès.',
      tone,
    };
  }
  if (u.includes('/api/phase46/seo')) {
    return {
      title: 'Lancer l’audit SEO technique (32 points)',
      description: 'Confirmez l’analyse HTTP et technique complète de cette URL.',
      successTitle: 'Audit SEO terminé.',
      tone,
    };
  }
  if (u.includes('/api/phase46/dev')) {
    return {
      title: u.includes('/revert')
        ? 'Restaurer la version précédente'
        : u.includes('/apply')
          ? 'Appliquer ce correctif technique'
          : 'Générer la proposition technique',
      description: 'Confirmez cette action dans l’Atelier Technique.',
      successTitle: 'Proposition technique traitée.',
      tone,
    };
  }
  if (u.includes('/api/phase46/')) {
    return {
      title: 'Enregistrer la connexion / appareil / procédure',
      description: 'Confirmez la modification de cette intégration externe.',
      successTitle: 'Intégration mise à jour.',
      tone,
    };
  }
  if (u.includes('/api/phase711/payments') || u.includes('/api/phase711/plans')) {
    return {
      title: 'Confirmer l’opération de paiement / forfait',
      description: 'Confirmez cette action sur votre abonnement, ordre de paiement ou justificatif.',
      successTitle: 'Opération financière enregistrée.',
      tone,
    };
  }
  if (u.includes('/api/phase711/')) {
    return {
      title: 'Action Réseau / Modèles IA / Support',
      description: 'Confirmez l’exécution de cette action.',
      successTitle: 'Action effectuée avec succès.',
      tone,
    };
  }
  if (u.includes('/api/user/')) {
    return {
      title: u.includes('password') ? 'Modifier votre mot de passe' : 'Enregistrer votre profil',
      description: 'Confirmez la mise à jour de vos informations personnelles et de sécurité.',
      successTitle: 'Profil utilisateur mis à jour.',
      tone,
    };
  }
  if (u.includes('/api/site/contact')) {
    return {
      title: 'Envoyer votre message de contact',
      description: 'Confirmez l’envoi de votre demande à notre équipe.',
      successTitle: 'Message envoyé avec succès.',
      tone,
    };
  }
  if (u.includes('/api/site/') || u.includes('/api/admin/')) {
    return {
      title: m === 'DELETE' ? 'Supprimer cet élément système' : 'Enregistrer la configuration',
      description: 'Confirmez l’application de cette modification d’administration / SEO.',
      successTitle: 'Configuration enregistrée.',
      tone,
    };
  }
  if (u.includes('/api/auth/')) {
    return {
      title: 'Action d’authentification et sécurité',
      description: 'Confirmez cette action sur votre session ou votre sécurité 2FA.',
      successTitle: 'Opération de sécurité validée.',
      tone,
    };
  }

  return {
    title: m === 'DELETE' ? 'Supprimer cet élément' : 'Confirmer cette action',
    description:
      m === 'DELETE'
        ? 'Confirmez la suppression de cet élément.'
        : 'Voulez-vous confirmer et exécuter cette action maintenant ?',
    successTitle: 'Action effectuée avec succès.',
    tone,
  };
}
