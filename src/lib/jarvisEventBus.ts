import type { NavSectionId, SupportedLanguage } from '../shared/types';
import type { JarvisActionChip } from './jarvisEngine';

export interface JarvisContinuityState {
  sessionId: string;
  userId?: string | null;
  organizationId?: string | null;
  lastSection?: NavSectionId;
  lastStepLabel?: string;
  draftAgentRole?: string;
  preferredVoiceEnabled: boolean;
  fluencyScore: number; // 0..100 (Mood Engine)
  customMacros: Array<{ id: string; label: string; sequence: NavSectionId[]; createdAt: string }>;
  dismissedPrompts: Record<string, number>;
  updatedAt: string;
}

export interface JarvisProactiveTrigger {
  id: string;
  reason: 'inactivity' | 'rage_click' | 'tab_pingpong' | 'form_error' | 'step_completed' | 'landing_dwell' | 'macro_suggestion';
  message: string;
  chips: JarvisActionChip[];
}

const ANON_SESSION_KEY = 'geniis_jarvis_anon_session_v1';
const AUTH_CONTINUITY_PREFIX = 'geniis_jarvis_continuity_v1_';

function generateSessionId(): string {
  return `jvs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function loadJarvisContinuity(params: {
  isAuthenticated: boolean;
  userId?: string | null;
  organizationId?: string | null;
}): JarvisContinuityState {
  const defaultState: JarvisContinuityState = {
    sessionId: generateSessionId(),
    userId: params.userId || null,
    organizationId: params.organizationId || null,
    preferredVoiceEnabled: false,
    fluencyScore: 80,
    customMacros: [],
    dismissedPrompts: {},
    updatedAt: new Date().toISOString(),
  };

  try {
    if (!params.isAuthenticated) {
      // Anonymous visitors live strictly inside sessionStorage (purged automatically on close/signout)
      const raw = sessionStorage.getItem(ANON_SESSION_KEY);
      if (raw) {
        return { ...defaultState, ...(JSON.parse(raw) as Partial<JarvisContinuityState>) };
      }
      sessionStorage.setItem(ANON_SESSION_KEY, JSON.stringify(defaultState));
      return defaultState;
    }

    const storageKey = `${AUTH_CONTINUITY_PREFIX}${params.userId || 'usr'}_${params.organizationId || 'org'}`;
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      return { ...defaultState, ...(JSON.parse(raw) as Partial<JarvisContinuityState>) };
    }

    // Claim anonymous session seamlessly when signing up / signing in
    const anonRaw = sessionStorage.getItem(ANON_SESSION_KEY);
    if (anonRaw) {
      const anon = JSON.parse(anonRaw) as Partial<JarvisContinuityState>;
      const merged: JarvisContinuityState = {
        ...defaultState,
        ...anon,
        userId: params.userId || null,
        organizationId: params.organizationId || null,
        updatedAt: new Date().toISOString(),
      };
      sessionStorage.removeItem(ANON_SESSION_KEY);
      localStorage.setItem(storageKey, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // ignore storage limits
  }
  return defaultState;
}

export function saveJarvisContinuity(
  isAuthenticated: boolean,
  state: JarvisContinuityState,
): void {
  try {
    const next = { ...state, updatedAt: new Date().toISOString() };
    if (!isAuthenticated) {
      sessionStorage.setItem(ANON_SESSION_KEY, JSON.stringify(next));
      return;
    }
    const storageKey = `${AUTH_CONTINUITY_PREFIX}${next.userId || 'usr'}_${next.organizationId || 'org'}`;
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function purgeAnonymousJarvisSession(): void {
  try {
    sessionStorage.removeItem(ANON_SESSION_KEY);
  } catch {
    // ignore
  }
}

class JarvisBehavioralTracker {
  private navHistory: Array<{ section: NavSectionId; at: number }> = [];
  private clickTimestamps: number[] = [];
  private lastClickTarget = '';
  private formErrorsCount = 0;
  private lastProactiveAt = 0;

  recordNavigation(section: NavSectionId): JarvisProactiveTrigger | null {
    const now = Date.now();
    this.navHistory = [...this.navHistory.filter((h) => now - h.at < 24_000), { section, at: now }];

    // Detect ping-pong between 2 tabs (confusion)
    if (this.navHistory.length >= 4) {
      const last4 = this.navHistory.slice(-4).map((x) => x.section);
      const unique = new Set(last4);
      if (unique.size === 2 && now - this.lastProactiveAt > 45_000) {
        this.lastProactiveAt = now;
        const [a, b] = Array.from(unique);
        return {
          id: `pingpong-${a}-${b}`,
          reason: 'tab_pingpong',
          message:
            'Vous naviguez souvent entre ces deux espaces. Voulez-vous que je vous guide en 1 clic vers l’action exacte ?',
          chips: [
            { id: 'pp-del', label: 'Délégation & Absence', kind: 'navigate', section: 'delegation_absence' },
            { id: 'pp-desk', label: 'Bureau & Chat IA', kind: 'navigate', section: 'agent_desk' },
          ],
        };
      }
    }

    // Detect repeatable 3-step routine for 1-click Macro suggestion
    if (this.navHistory.length >= 6) {
      const seq1 = this.navHistory.slice(-6, -3).map((x) => x.section);
      const seq2 = this.navHistory.slice(-3).map((x) => x.section);
      if (
        seq1.join('>') === seq2.join('>') &&
        new Set(seq2).size >= 2 &&
        now - this.lastProactiveAt > 60_000
      ) {
        this.lastProactiveAt = now;
        return {
          id: `macro-${seq2.join('_')}`,
          reason: 'macro_suggestion',
          message: `Vous répétez souvent le parcours (${seq2.join(' → ')}). Voulez-vous l’enregistrer comme raccourci 1-clic dans Jarvis ?`,
          chips: [
            {
              id: 'save-macro',
              label: 'Enregistrer Macro 1-Clic',
              kind: 'apply_macro',
              payload: { sequence: seq2, label: `Routine ${seq2[seq2.length - 1]}` },
            },
          ],
        };
      }
    }

    return null;
  }

  recordClick(targetKey: string): JarvisProactiveTrigger | null {
    const now = Date.now();
    if (targetKey === this.lastClickTarget) {
      this.clickTimestamps = [...this.clickTimestamps.filter((t) => now - t < 1600), now];
    } else {
      this.lastClickTarget = targetKey;
      this.clickTimestamps = [now];
    }

    if (this.clickTimestamps.length >= 4 && now - this.lastProactiveAt > 45_000) {
      this.clickTimestamps = [];
      this.lastProactiveAt = now;
      return {
        id: `rage-${now}`,
        reason: 'rage_click',
        message: 'On dirait qu’un contrôle résiste ou prête à confusion. Je peux mettre en surbrillance l’endroit exact sur l’écran.',
        chips: [
          {
            id: 'rc-spot-desk',
            label: 'Aller au Bureau & Chat',
            kind: 'navigate',
            section: 'agent_desk',
          },
          {
            id: 'rc-spot-del',
            label: 'Ouvrir Délégation',
            kind: 'navigate',
            section: 'delegation_absence',
          },
        ],
      };
    }
    return null;
  }

  recordFormError(): JarvisProactiveTrigger | null {
    this.formErrorsCount += 1;
    const now = Date.now();
    if (this.formErrorsCount >= 2 && now - this.lastProactiveAt > 35_000) {
      this.formErrorsCount = 0;
      this.lastProactiveAt = now;
      return {
        id: `formerr-${now}`,
        reason: 'form_error',
        message: 'Deux erreurs de validation détectées sur ce formulaire. Voulez-vous un exemple pré-rempli ou l’explication de la règle ?',
        chips: [
          { id: 'fe-guide', label: 'Voir un profil type', kind: 'navigate', section: 'workforce' },
        ],
      };
    }
    return null;
  }

  buildInactivityTrigger(
    section: NavSectionId | undefined,
    appView: string,
    lang: SupportedLanguage,
  ): JarvisProactiveTrigger | null {
    const now = Date.now();
    if (now - this.lastProactiveAt < 50_000) return null;
    this.lastProactiveAt = now;

    if (appView === 'landing') {
      return {
        id: 'landing-dwell',
        reason: 'landing_dwell',
        message:
          lang === 'en'
            ? 'Curious how AI employees run your roles with strict human approval? Ask me anything or preview a profession (0 AI cost).'
            : 'Envie de tester comment un employé IA gère un métier sous votre contrôle humain ? Posez-moi n’importe quelle question ici.',
        chips: [
          { id: 'ld-wa', label: 'Découvrir WhatsAds', kind: 'open_whatsads' },
        ],
      };
    }

    if (section === 'workforce') {
      return {
        id: 'inact-workforce',
        reason: 'inactivity',
        message: 'Bloqué sur les qualifications ou la classe de risque d’un agent ? Je peux vous proposer un profil type pour ce métier.',
        chips: [
          { id: 'iw-tour', label: 'Lancer le guide 3 étapes', kind: 'navigate', section: 'workforce' },
        ],
      };
    }

    if (section === 'delegation_absence') {
      return {
        id: 'inact-del',
        reason: 'inactivity',
        message: 'Besoin de tester l’effet exact d’un mandat d’absence avant de l’activer ? Lancez une simulation Dry-Run instantanée.',
        chips: [
          { id: 'id-sim', label: 'Simuler l’impact (Dry-Run)', kind: 'simulate_dry_run' },
        ],
      };
    }

    return null;
  }
}

export const jarvisTracker = new JarvisBehavioralTracker();
