import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import type {
  DemoKey,
  EmailProviderType,
  OAuthProviderId,
} from '../../src/shared/types.ts';
import {
  getSupabaseAdmin,
  getSupabasePublic,
  verifySupabaseAuth,
  type AuthenticatedRequest,
} from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { phase23Repo } from '../services/repositoryPhase23.ts';
import { authSecurityStore, getAppBaseUrl } from '../services/authSecurityStore.ts';
import {
  canonicalizeEmail,
  maskEmailAddress,
  validateEmailWithShield,
} from '../services/emailShield.ts';
import {
  computeOtpHmac,
  dispatchOtpEmail,
  generateCryptographicSixDigitOtp,
  verifyOtpHmacConstantTime,
  type OtpPurpose,
} from '../services/otpEngine.ts';
import {
  buildOtpAuthUri,
  consumeRecoveryCode,
  generateRecoveryCodes,
  generateTotpQrDataUrl,
  generateTotpSecret,
  verifyTotpWithReplayProtection,
} from '../services/totpEngine.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthStateEntry,
  consumePopupOAuthResult,
  createOAuthStateEntry,
  createPending2faTicket,
  createPkcePair,
  createPlatformSessionToken,
  renderOAuthCallbackHtml,
  storePopupOAuthResult,
  verifyPending2faTicket,
} from '../services/oauthAndSession.ts';
import {
  getDemoAdminAuthStatus,
  isConfiguredPlatformAdminEmail,
  isNonAdminDemoEmail,
  isOfficialDemoAdminEmail,
  verifyOrClaimDemoAdminPasscode,
} from '../services/adminIdentity.ts';

export const authSecurityApiRouter = express.Router();
export const authOAuthCallbackRouter = express.Router();

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || 'preview-user';
}

async function findExistingRegisteredUserId(cleanEmail: string): Promise<string | undefined> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return authSecurityStore.hasLocalPreviewPassword(cleanEmail) ? `local:${cleanEmail}` : undefined;
  }

  const { data: existingCanonical } = await admin
    .from('user_canonical_emails')
    .select('user_id')
    .eq('raw_email', cleanEmail)
    .maybeSingle();
  if (existingCanonical?.user_id) {
    return String(existingCanonical.user_id);
  }

  const { data: prof } = await admin
    .from('user_profiles')
    .select('id')
    .eq('email', cleanEmail)
    .maybeSingle();
  if (prof?.id) {
    return String(prof.id);
  }

  // Paginate auth.users cleanly so lookup works beyond page 1
  for (let page = 1; page <= 5; page += 1) {
    const { data: listed } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const users = listed?.users || [];
    const found = users.find((u) => (u.email || '').toLowerCase() === cleanEmail);
    if (found) return found.id;
    if (users.length < 200) break;
  }

  return undefined;
}

async function ensureAuthAdminUser(params: {
  email: string;
  password?: string;
  fullName?: string;
  isPlatformAdmin?: boolean;
  demoKey?: DemoKey;
  forbidExistingUser?: boolean;
}): Promise<{ userId: string; email: string; fullName: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const fullName = (params.fullName || cleanEmail.split('@')[0]).trim();
  const admin = getSupabaseAdmin();

  if (!admin) {
    if (params.forbidExistingUser && authSecurityStore.hasLocalPreviewPassword(cleanEmail)) {
      throw new Error('Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou utilisez une autre adresse.');
    }
    if (params.password) {
      authSecurityStore.setLocalPreviewPassword(cleanEmail, params.password);
    }
    const deterministicUuid = crypto
      .createHash('sha256')
      .update(`uaw-preview-user:${cleanEmail}`)
      .digest('hex')
      .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-4$3-8$4-$5');
    if (params.forbidExistingUser) {
      await authSecurityStore.registerCanonicalEmail(cleanEmail, deterministicUuid, true);
    }
    return { userId: deterministicUuid, email: cleanEmail, fullName };
  }

  let userId = await findExistingRegisteredUserId(cleanEmail);
  if (params.forbidExistingUser && userId) {
    throw new Error('Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou utilisez une autre adresse.');
  }

  if (!userId) {
    const { data: created, error } = await admin.auth.admin.createUser({
      email: cleanEmail,
      password: params.password || crypto.randomBytes(24).toString('base64url'),
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        demo_key: params.demoKey || null,
      },
    });
    if (error || !created?.user) {
      throw new Error(error?.message || 'Impossible de créer le compte utilisateur.');
    }
    userId = created.user.id;
  }

  await admin
    .from('user_profiles')
    .upsert({
      id: userId,
      email: cleanEmail,
      full_name: fullName,
      is_platform_admin: Boolean(params.isPlatformAdmin),
    });

  await authSecurityStore.registerCanonicalEmail(cleanEmail, userId, true);
  return { userId, email: cleanEmail, fullName };
}

async function seedDemoWorkspaceIfNeeded(params: {
  demoKey: DemoKey;
  userId: string;
  email: string;
}): Promise<string> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return 'preview-org';
  }

  const org = await repository.ensureUserOrganization(params.userId, params.email);
  if (org.id === 'preview-org-default') {
    return org.id;
  }
  const [{ data: existingAgents, error: agentsErr }, { data: priorDismissals }] = await Promise.all([
    admin.from('agents').select('id').eq('organization_id', org.id).limit(1),
    admin
      .from('audit_logs')
      .select('id')
      .eq('organization_id', org.id)
      .in('action', ['agent.dismissed_cascade', 'agent.created'])
      .limit(1),
  ]);

  if (agentsErr) {
    return org.id;
  }

  // Only seed starter demo agents on brand-new demo workspace (never re-seed after user dismissals)
  if ((!existingAgents || existingAgents.length === 0) && (!priorDismissals || priorDismissals.length === 0)) {
    if (params.demoKey === 'admin') {
      await admin
        .from('organizations')
        .update({ name: 'Plateforme Administration Démo', sector: 'Gouvernance & Sécurité', plan_tier: 'enterprise' })
        .eq('id', org.id);
      const { agent } = await repository.createAgent(params.userId, {
        organizationId: org.id,
        professionId: null,
        name: 'Sentinelle Gouvernance',
        roleTitle: 'Superviseur Sécurité & Conformité',
        department: 'Administration',
        missionSummary: 'Contrôle les accès, audits de sécurité et validations critiques.',
        autonomyLevel: 3,
        riskCeiling: 'C',
        preferredModelTier: 'balanced',
        status: 'active',
        avatarConfig: { style: 'monogram', accentColor: '#0284C7' },
        agentOsMemory: { facts: ['Mode Administration active'], procedures: ['Vérification double facteur optionnelle'], preferences: [] },
      });
      await phase23Repo.ensurePositionForAgent(params.userId, agent).catch(() => undefined);
    } else if (params.demoKey === 'enterprise') {
      await admin
        .from('organizations')
        .update({ name: 'Groupe Horizon Entreprise (Démo)', sector: 'Conseil & Opérations', plan_tier: 'business' })
        .eq('id', org.id);
      const { agent: camille } = await repository.createAgent(params.userId, {
        organizationId: org.id,
        professionId: null,
        name: 'Camille Stratège',
        roleTitle: 'Directrice Opérations & Croissance',
        department: 'Direction',
        missionSummary: 'Coordonne les briefs hebdomadaires, campagnes et livrables validés par la direction.',
        autonomyLevel: 3,
        riskCeiling: 'B',
        preferredModelTier: 'balanced',
        status: 'active',
        avatarConfig: { style: 'monogram', accentColor: '#0F766E' },
        agentOsMemory: { facts: ['Organisation Entreprise Démo'], procedures: ['Validation humaine requise niveau C+'], preferences: [] },
      });
      await phase23Repo.ensurePositionForAgent(params.userId, camille).catch(() => undefined);
      const { agent: kofi } = await repository.createAgent(params.userId, {
        organizationId: org.id,
        professionId: null,
        name: 'Kofi Analytique',
        roleTitle: 'Analyste Finance & Audit',
        department: 'Finance',
        missionSummary: 'Synthétise les indicateurs et prépare les rapports mensuels.',
        autonomyLevel: 2,
        riskCeiling: 'B',
        preferredModelTier: 'balanced',
        status: 'active',
        avatarConfig: { style: 'monogram', accentColor: '#1D4ED8' },
        agentOsMemory: { facts: ['Respect strict conformité'], procedures: [], preferences: [] },
      });
      await phase23Repo.ensurePositionForAgent(params.userId, kofi).catch(() => undefined);
    } else {
      await admin
        .from('organizations')
        .update({ name: 'Espace Personnel (Démo Particulier)', sector: 'Personnel & Éducation', plan_tier: 'free' })
        .eq('id', org.id);
      const { agent: lea } = await repository.createAgent(params.userId, {
        organizationId: org.id,
        professionId: null,
        name: 'Léa Répétitrice',
        roleTitle: 'Tutrice Pédagogique Adaptative',
        department: 'Apprentissage',
        missionSummary: 'Accompagne les révisions et projets personnels étape par étape.',
        autonomyLevel: 2,
        riskCeiling: 'A',
        preferredModelTier: 'balanced',
        status: 'active',
        avatarConfig: { style: 'monogram', accentColor: '#7C3AED' },
        agentOsMemory: { facts: ['Pédagogie socratique'], procedures: [], preferences: [] },
      });
      await phase23Repo.ensurePositionForAgent(params.userId, lea).catch(() => undefined);
    }
  }

  return org.id;
}

async function runEmailValidation(email: string, checkDuplicate: boolean) {
  const settings = await authSecurityStore.getSecuritySettings();
  const customRules = await authSecurityStore.listCustomDomainRules();
  const demos = await authSecurityStore.listDemoAccounts();

  const customBlockedDomains = new Set(
    customRules.filter((r) => r.action === 'block').map((r) => r.domain),
  );
  const customAllowedDomains = new Set(
    customRules.filter((r) => r.action === 'allow').map((r) => r.domain),
  );
  const officialDemoEmails = new Set(demos.map((d) => d.demoEmail.toLowerCase()));

  return validateEmailWithShield(email, {
    blockDisposableEmails: settings.blockDisposableEmails,
    blockFakeAndTestEmails: settings.blockFakeAndTestEmails,
    blockDuplicateCanonicalEmails: checkDuplicate && settings.blockDuplicateCanonicalEmails,
    verifyMxRecords: settings.verifyMxRecords,
    customBlockedDomains,
    customAllowedDomains,
    officialDemoEmails,
    isDuplicateCanonical: (hash) => authSecurityStore.isCanonicalEmailRegistered(hash),
  });
}

async function issueOtpAndSend(params: {
  email: string;
  purpose: OtpPurpose;
  requesterIp: string;
}) {
  const settings = await authSecurityStore.getSecuritySettings();
  const canon = canonicalizeEmail(params.email);
  const { items, ipCountLastHour } = await authSecurityStore.listRecentOtpsForGuard(
    canon.canonicalHash,
    params.purpose,
    params.requesterIp,
  );

  // Check active lockout after failed attempts
  const lockoutCutoff = Date.now() - settings.otpLockoutMinutes * 60 * 1000;
  const recentLocked = items.find(
    (c) =>
      c.attempts >= c.maxAttempts &&
      new Date(c.createdAt).getTime() >= lockoutCutoff,
  );
  if (recentLocked) {
    await authSecurityStore.logSecurityEvent({
      eventType: 'otp_locked',
      emailMasked: maskEmailAddress(params.email),
      ipAddress: params.requesterIp,
      riskReason: 'Trop de tentatives erronées récentes',
    });
    throw new Error(
      `Par mesure de sécurité, cette adresse est temporairement verrouillée pendant ${settings.otpLockoutMinutes} minutes suite à plusieurs essais incorrects.`,
    );
  }

  // Cooldown check
  if (items.length > 0) {
    const latestTs = new Date(items[0].createdAt).getTime();
    const elapsedSec = Math.floor((Date.now() - latestTs) / 1000);
    if (elapsedSec < settings.otpResendCooldownSeconds) {
      const remaining = settings.otpResendCooldownSeconds - elapsedSec;
      throw new Error(
        `Merci de patienter encore ${remaining} secondes avant de demander un nouveau code.`,
      );
    }
  }

  // Hourly quota checks
  if (items.length >= 6) {
    throw new Error(
      'Limite horaire de codes atteinte pour cette adresse. Réessayez dans quelques instants.',
    );
  }
  if (ipCountLastHour >= 20) {
    throw new Error('Trop de demandes de codes depuis cette connexion. Veuillez patienter.');
  }

  await authSecurityStore.revokeActiveOtps(canon.canonicalHash, params.purpose);

  const challengeId = crypto.randomUUID();
  const salt = crypto.randomBytes(16).toString('hex');
  const code = generateCryptographicSixDigitOtp();
  const codeHmacHash = computeOtpHmac({
    challengeId,
    salt,
    canonicalHash: canon.canonicalHash,
    purpose: params.purpose,
    code,
  });

  const now = new Date();
  const expiresAt = new Date(now.getTime() + settings.otpExpiryMinutes * 60 * 1000).toISOString();

  await authSecurityStore.createOtpChallenge({
    id: challengeId,
    email: canon.normalizedEmail,
    canonicalHash: canon.canonicalHash,
    purpose: params.purpose,
    codeHmacHash,
    salt,
    attempts: 0,
    maxAttempts: settings.otpMaxAttempts,
    requesterIp: params.requesterIp,
    expiresAt,
    consumedAt: null,
    revokedAt: null,
    createdAt: now.toISOString(),
  });

  const activeProvider = await authSecurityStore.getActiveEmailProviderRuntime();
  const dispatch = await dispatchOtpEmail(activeProvider, {
    to: canon.normalizedEmail,
    code,
    purpose: params.purpose,
    expiryMinutes: settings.otpExpiryMinutes,
  });

  await authSecurityStore.logSecurityEvent({
    eventType: 'otp_sent',
    emailMasked: maskEmailAddress(canon.normalizedEmail),
    provider: dispatch.providerLabel,
    ipAddress: params.requesterIp,
    riskReason: dispatch.dispatched ? 'E-mail OTP envoyé' : dispatch.error || 'Mode aperçu sans SMTP',
  });

  const allowOtpPreview =
    process.env.NODE_ENV !== 'production' && process.env.ALLOW_OTP_PREVIEW !== 'false';

  if (!dispatch.dispatched && !dispatch.previewMode) {
    await authSecurityStore.updateOtpChallengeState(challengeId, {
      revokedAt: new Date().toISOString(),
    });
    throw new Error(
      `Impossible d’envoyer le code OTP par e-mail (${dispatch.error || 'erreur fournisseur mail'}). Vérifiez la configuration SMTP/e-mail ou contactez l’administrateur.`,
    );
  }

  if (dispatch.previewMode && !allowOtpPreview) {
    await authSecurityStore.updateOtpChallengeState(challengeId, {
      revokedAt: new Date().toISOString(),
    });
    throw new Error(
      'Aucun fournisseur d’envoi d’e-mail actif n’est configuré pour délivrer votre code de vérification à 6 chiffres. Contactez l’administrateur.',
    );
  }

  return {
    challengeId,
    expiresInMinutes: settings.otpExpiryMinutes,
    cooldownSeconds: settings.otpResendCooldownSeconds,
    emailMasked: maskEmailAddress(canon.normalizedEmail),
    realEmailDispatched: dispatch.dispatched,
    previewMode: dispatch.previewMode && allowOtpPreview,
    dispatchError: dispatch.error,
    // Expose preview code ONLY in non-production / explicit preview mode when no email provider is configured
    previewCode: dispatch.previewMode && allowOtpPreview ? code : undefined,
  };
}

async function verifyOtpChallengeCode(params: {
  challengeId: string;
  code: string;
  purpose: OtpPurpose;
  requesterIp: string;
}): Promise<{ email: string; canonicalHash: string }> {
  const challenge = await authSecurityStore.getOtpChallengeById(params.challengeId);
  if (!challenge || challenge.purpose !== params.purpose) {
    throw new Error('Demande de vérification introuvable ou expirée.');
  }
  if (challenge.consumedAt) {
    throw new Error('Ce code a déjà été utilisé. Demandez un nouveau code.');
  }
  if (challenge.revokedAt) {
    throw new Error('Ce code a été remplacé ou invalidé par sécurité. Demandez un nouveau code.');
  }
  if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
    throw new Error('Ce code a expiré. Demandez un nouveau code à 6 chiffres.');
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    throw new Error('Nombre maximal de tentatives dépassé. Demandez un nouveau code plus tard.');
  }

  const cleanCode = params.code.replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Veuillez saisir exactement les 6 chiffres du code reçu.');
  }

  const candidateHash = computeOtpHmac({
    challengeId: challenge.id,
    salt: challenge.salt,
    canonicalHash: challenge.canonicalHash,
    purpose: challenge.purpose,
    code: cleanCode,
  });

  const ok = verifyOtpHmacConstantTime(challenge.codeHmacHash, candidateHash);
  if (!ok) {
    const nextAttempts = challenge.attempts + 1;
    const isExhausted = nextAttempts >= challenge.maxAttempts;
    await authSecurityStore.updateOtpChallengeState(challenge.id, {
      attempts: nextAttempts,
      revokedAt: isExhausted ? new Date().toISOString() : null,
    });
    await authSecurityStore.logSecurityEvent({
      eventType: 'otp_failed',
      emailMasked: maskEmailAddress(challenge.email),
      ipAddress: params.requesterIp,
      riskReason: `Code incorrect (${nextAttempts}/${challenge.maxAttempts})`,
    });
    const remaining = Math.max(0, challenge.maxAttempts - nextAttempts);
    throw new Error(
      remaining > 0
        ? `Code à 6 chiffres incorrect. Il vous reste ${remaining} essai(s).`
        : 'Trop d’essais incorrects. Ce code est invalidé par sécurité.',
    );
  }

  const claimed = await authSecurityStore.consumeOtpChallengeAtomically(challenge.id);
  if (!claimed) {
    throw new Error('Ce code a déjà été utilisé ou invalidé. Demandez un nouveau code.');
  }
  await authSecurityStore.logSecurityEvent({
    eventType: 'otp_verified',
    emailMasked: maskEmailAddress(challenge.email),
    ipAddress: params.requesterIp,
  });

  return { email: challenge.email, canonicalHash: challenge.canonicalHash };
}

// ==================== PUBLIC AUTH DISCOVERY ====================

authSecurityApiRouter.get('/auth/providers/public', async (_req, res) => {
  try {
    const [oauth, demos, settings] = await Promise.all([
      authSecurityStore.listOAuthConfigsPublic(),
      authSecurityStore.listDemoAccounts(),
      authSecurityStore.getSecuritySettings(),
    ]);
    const adminStatus = getDemoAdminAuthStatus();
    const visibleDemos = demos.filter((d) => {
      if (d.status !== 'active') return false;
      if (d.demoKey === 'admin' && adminStatus.isProduction && (!adminStatus.enabledInEnv || !adminStatus.hasEnvPasscode)) {
        return false;
      }
      return true;
    });
    res.json({
      oauthProviders: oauth.map((o) => ({
        provider: o.provider,
        enabled: o.enabled,
      })),
      demos: visibleDemos,
      adminDemoAuth: {
        requiresPasscode: true,
        requiresFirstRunClaim: !adminStatus.hasEnvPasscode && !adminStatus.hasClaimedPasscode && !adminStatus.enabledInEnv,
        bypassedInDevEnv: !adminStatus.isProduction && adminStatus.enabledInEnv && !adminStatus.hasEnvPasscode,
      },
      otpRequiredOnSignup: true,
      otpRequiredOnLogin: settings.otpRequiredOnLogin,
      twoFactorPolicy: settings.twoFactorPolicy,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement options de connexion.' });
  }
});

// ==================== 5-LAYER EMAIL SHIELD & AUTH RATE GUARD ====================

const emailValidateRateWindow = new Map<string, number[]>();
const authAttemptRateWindow = new Map<string, number[]>();

function isAuthRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const windowStart = now - windowMs;
  const recent = (authAttemptRateWindow.get(key) || []).filter((ts) => ts >= windowStart);
  if (recent.length >= maxRequests) {
    authAttemptRateWindow.set(key, recent);
    return true;
  }
  recent.push(now);
  authAttemptRateWindow.set(key, recent);
  if (authAttemptRateWindow.size > 2000) {
    for (const [k, list] of authAttemptRateWindow.entries()) {
      if (list.every((ts) => ts < windowStart)) {
        authAttemptRateWindow.delete(k);
      }
    }
  }
  return false;
}

function isEmailValidateRateLimited(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (emailValidateRateWindow.get(ip) || []).filter((ts) => ts >= windowStart);
  if (recent.length >= 25) {
    emailValidateRateWindow.set(ip, recent);
    return true;
  }
  recent.push(now);
  emailValidateRateWindow.set(ip, recent);
  if (emailValidateRateWindow.size > 500) {
    for (const [key, list] of emailValidateRateWindow.entries()) {
      if (list.every((ts) => ts < windowStart)) {
        emailValidateRateWindow.delete(key);
      }
    }
  }
  return false;
}

authSecurityApiRouter.post('/auth/email/validate', async (req, res) => {
  try {
    const clientIp = getClientIp(req);
    if (isEmailValidateRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Trop de vérifications d’adresses e-mail en peu de temps. Réessayez dans une minute.',
      });
      return;
    }
    const { email, checkDuplicate = true } = req.body || {};
    if (!email || typeof email !== 'string') {
      res.status(400).json({ error: 'Adresse e-mail requise.' });
      return;
    }
    const result = await runEmailValidation(email, Boolean(checkDuplicate));
    if (!result.valid) {
      await authSecurityStore.logSecurityEvent({
        eventType: `email_blocked_${result.reasonCode || 'invalid'}`,
        emailMasked: maskEmailAddress(email),
        ipAddress: clientIp,
        riskReason: result.reasonCode || 'invalid',
      });
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur validation e-mail.' });
  }
});

// ==================== 6-DIGIT OTP SIGNUP FLOW (MANDATORY ON ALL SIGNUPS) ====================

authSecurityApiRouter.post('/auth/signup/request-otp', async (req, res) => {
  try {
    const { email, password, fullName } = req.body || {};
    if (!email || typeof email !== 'string') {
      res.status(400).json({ error: 'Adresse e-mail requise.' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Votre mot de passe doit contenir au moins 8 caractères.' });
      return;
    }
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Merci d’indiquer votre nom complet ou raison sociale.' });
      return;
    }

    const validation = await runEmailValidation(email, true);
    if (!validation.valid) {
      await authSecurityStore.logSecurityEvent({
        eventType: `email_blocked_${validation.reasonCode || 'invalid'}`,
        emailMasked: maskEmailAddress(email),
        ipAddress: getClientIp(req),
        riskReason: validation.message,
      });
      res.status(400).json({
        error: validation.message,
        reasonCode: validation.reasonCode,
        suggestion: validation.suggestion,
      });
      return;
    }

    // Never allow signup OTP flow to target an already-registered user
    const existingUserId = await findExistingRegisteredUserId(validation.normalizedEmail);
    if (existingUserId) {
      res.status(400).json({
        error: 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou utilisez une autre adresse.',
        reasonCode: 'duplicate_canonical',
      });
      return;
    }

    // OTP verification is unconditionally mandatory before account creation
    const otpMeta = await issueOtpAndSend({
      email: validation.normalizedEmail,
      purpose: 'signup_verify',
      requesterIp: getClientIp(req),
    });

    res.json({
      otpRequired: true,
      ...otpMeta,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible d’envoyer le code de vérification.' });
  }
});

authSecurityApiRouter.post('/auth/signup/verify-otp', async (req, res) => {
  try {
    const { challengeId, code, password, fullName } = req.body || {};
    if (!challengeId || !code || !password) {
      res.status(400).json({ error: 'Code de vérification et mot de passe requis.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Votre mot de passe doit contenir au moins 8 caractères.' });
      return;
    }
    if (fullName !== undefined && (typeof fullName !== 'string' || fullName.trim().length < 2)) {
      res.status(400).json({ error: 'Merci d’indiquer votre nom complet ou raison sociale (2 caractères minimum).' });
      return;
    }

    const verified = await verifyOtpChallengeCode({
      challengeId: String(challengeId),
      code: String(code),
      purpose: 'signup_verify',
      requesterIp: getClientIp(req),
    });

    const settings = await authSecurityStore.getSecuritySettings();
    if (
      settings.blockDuplicateCanonicalEmails &&
      (await authSecurityStore.isCanonicalEmailRegistered(verified.canonicalHash))
    ) {
      res.status(400).json({
        error: 'Un compte existe déjà pour cette boîte e-mail. Connectez-vous à votre compte existant.',
        reasonCode: 'duplicate_canonical',
      });
      return;
    }

    const user = await ensureAuthAdminUser({
      email: verified.email,
      password: String(password),
      fullName: typeof fullName === 'string' ? fullName.trim() : undefined,
      forbidExistingUser: true,
    });

    const sessionToken = createPlatformSessionToken({
      sub: user.userId,
      email: user.email,
      fullName: user.fullName,
      authProvider: 'email_otp',
    });

    res.status(201).json({ sessionToken, user });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Code de vérification invalide.' });
  }
});

// ==================== PASSWORD LOGIN + 2FA GATE ====================

authSecurityApiRouter.post('/auth/login', async (req, res) => {
  try {
    const clientIp = getClientIp(req);
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ error: 'Adresse e-mail et mot de passe requis.' });
      return;
    }
    const cleanEmail = String(email).trim().toLowerCase();
    if (
      isAuthRateLimited(`login:ip:${clientIp}`, 20, 15 * 60_000) ||
      isAuthRateLimited(`login:email:${cleanEmail}`, 10, 15 * 60_000)
    ) {
      res.status(429).json({
        error: 'Trop de tentatives de connexion. Patientez 15 minutes avant de réessayer.',
      });
      return;
    }

    const supaPublic = getSupabasePublic();
    let userId = '';
    let fullName = '';

    if (supaPublic) {
      const { data, error } = await supaPublic.auth.signInWithPassword({
        email: cleanEmail,
        password: String(password),
      });
      if (error || !data?.user) {
        res.status(401).json({ error: 'Identifiants incorrects ou compte introuvable.' });
        return;
      }
      userId = data.user.id;
      fullName = String(data.user.user_metadata?.full_name || '');
    } else {
      const validLocal = authSecurityStore.verifyLocalPreviewPassword(cleanEmail, String(password));
      if (!validLocal) {
        res.status(401).json({
          error: 'Identifiants incorrects ou compte non enregistré localement (utilisez l’inscription ou la connexion démo).',
        });
        return;
      }
      const user = await ensureAuthAdminUser({ email: cleanEmail });
      userId = user.userId;
      fullName = user.fullName;
    }

    const twoFa = await authSecurityStore.getUser2faConfig(userId);
    const settings = await authSecurityStore.getSecuritySettings();

    if (twoFa && twoFa.enabled && (twoFa.method === 'totp' || twoFa.method === 'email_otp')) {
      let otpChallengeId: string | undefined;
      let otpMeta: Record<string, unknown> = {};
      if (twoFa.method === 'email_otp') {
        const sent = await issueOtpAndSend({
          email: cleanEmail,
          purpose: 'login_2fa',
          requesterIp: getClientIp(req),
        });
        otpChallengeId = sent.challengeId;
        otpMeta = {
          emailMasked: sent.emailMasked,
          realEmailDispatched: sent.realEmailDispatched,
          previewCode: sent.previewCode,
        };
      }
      const challengeToken = createPending2faTicket({
        sub: userId,
        email: cleanEmail,
        fullName,
        authProvider: 'email_otp',
        method: twoFa.method,
        otpChallengeId,
      });
      res.json({
        requires2fa: true,
        method: twoFa.method,
        challengeToken,
        ...otpMeta,
      });
      return;
    }

    // Optional login OTP if enabled by Admin
    if (settings.otpRequiredOnLogin) {
      const sent = await issueOtpAndSend({
        email: cleanEmail,
        purpose: 'login_2fa',
        requesterIp: getClientIp(req),
      });
      const challengeToken = createPending2faTicket({
        sub: userId,
        email: cleanEmail,
        fullName,
        authProvider: 'email_otp',
        method: 'email_otp',
        otpChallengeId: sent.challengeId,
      });
      res.json({
        requires2fa: true,
        method: 'email_otp',
        challengeToken,
        emailMasked: sent.emailMasked,
        realEmailDispatched: sent.realEmailDispatched,
        previewCode: sent.previewCode,
      });
      return;
    }

    const sessionToken = createPlatformSessionToken({
      sub: userId,
      email: cleanEmail,
      fullName,
      authProvider: 'email_otp',
    });

    res.json({
      requires2fa: false,
      sessionToken,
      user: { userId, email: cleanEmail, fullName },
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur lors de la connexion.' });
  }
});

// ==================== GOOGLE / FACEBOOK / X OAUTH 2.0 POPUP FLOW ====================

authSecurityApiRouter.get('/auth/oauth/:provider/url', async (req, res) => {
  try {
    const provider = req.params.provider as OAuthProviderId;
    if (!['google', 'facebook', 'x'].includes(provider)) {
      res.status(400).json({ error: 'Fournisseur OAuth non pris en charge.' });
      return;
    }

    const cfg = await authSecurityStore.getOAuthConfig(provider);
    if (!cfg.enabled || !cfg.clientId || !cfg.clientSecret) {
      res.status(400).json({
        error: `La connexion via ${provider.toUpperCase()} n’est pas encore activée par l’administrateur.`,
      });
      return;
    }

    const redirectUri = `${getAppBaseUrl()}/auth/callback/${provider}`;
    let codeVerifier: string | undefined;
    let codeChallenge: string | undefined;
    if (provider === 'x' || provider === 'google') {
      const pkce = createPkcePair();
      codeVerifier = pkce.codeVerifier;
      codeChallenge = pkce.codeChallenge;
    }

    const { state, nonce } = createOAuthStateEntry(provider, codeVerifier);
    res.cookie(STATE_COOKIE_NAME, nonce, { ...BASE_COOKIE_OPTIONS, maxAge: 600_000 });

    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: cfg.scopes,
      state,
    });

    if (codeChallenge) {
      params.set('code_challenge', codeChallenge);
      params.set('code_challenge_method', 'S256');
    }

    let authorizeBase = '';
    if (provider === 'google') {
      authorizeBase = 'https://accounts.google.com/o/oauth2/v2/auth';
      params.set('access_type', 'offline');
      params.set('prompt', 'select_account');
    } else if (provider === 'facebook') {
      authorizeBase = 'https://www.facebook.com/v19.0/dialog/oauth';
    } else {
      authorizeBase = 'https://twitter.com/i/oauth2/authorize';
    }

    res.json({ url: `${authorizeBase}?${params.toString()}` });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur initialisation OAuth.' });
  }
});

async function handleOAuthCallback(req: Request, res: Response) {
  const provider = req.params.provider as OAuthProviderId;
  if (!['google', 'facebook', 'x'].includes(provider)) {
    res.status(400).send(renderOAuthCallbackHtml(false, 'Fournisseur inconnu.'));
    return;
  }

  const incomingError = typeof req.query.error === 'string' ? req.query.error : '';
  if (incomingError) {
    res.status(400).send(renderOAuthCallbackHtml(false, `Autorisation refusée (${incomingError}).`));
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const cookieNonce = (req.cookies?.[STATE_COOKIE_NAME] as string | undefined) || undefined;
  res.clearCookie(STATE_COOKIE_NAME, BASE_COOKIE_OPTIONS);

  const stateCheck = consumeOAuthStateEntry(provider, state, cookieNonce);
  if (!stateCheck.valid || !code) {
    res
      .status(400)
      .send(renderOAuthCallbackHtml(false, 'Session OAuth expirée ou invalide. Veuillez réessayer.'));
    return;
  }

  try {
    const cfg = await authSecurityStore.getOAuthConfig(provider);
    if (!cfg.enabled || !cfg.clientId || !cfg.clientSecret) {
      res.status(400).send(renderOAuthCallbackHtml(false, 'Configuration OAuth inactive.'));
      return;
    }

    const redirectUri = `${getAppBaseUrl()}/auth/callback/${provider}`;
    let email = '';
    let fullName = '';

    if (provider === 'google') {
      const body = new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      });
      if (stateCheck.codeVerifier) body.set('code_verifier', stateCheck.codeVerifier);

      const tokResp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      const tokJson = (await tokResp.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
      if (!tokResp.ok || !tokJson.access_token) {
        throw new Error(tokJson.error_description || 'Échec échange jeton Google.');
      }

      const infoResp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokJson.access_token}` },
      });
      const info = (await infoResp.json().catch(() => ({}))) as { email?: string; name?: string };
      email = String(info.email || '').trim().toLowerCase();
      fullName = String(info.name || '');
    } else if (provider === 'facebook') {
      const tokParams = new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: redirectUri,
        code,
      });
      const tokResp = await fetch(
        `https://graph.facebook.com/v19.0/oauth/access_token?${tokParams.toString()}`,
      );
      const tokJson = (await tokResp.json().catch(() => ({}))) as { access_token?: string; error?: { message?: string } };
      if (!tokResp.ok || !tokJson.access_token) {
        throw new Error(tokJson.error?.message || 'Échec échange jeton Facebook.');
      }
      const meResp = await fetch(
        `https://graph.facebook.com/v19.0/me?fields=id,name,email&access_token=${encodeURIComponent(tokJson.access_token)}`,
      );
      const me = (await meResp.json().catch(() => ({}))) as { id?: string; name?: string; email?: string };
      fullName = String(me.name || '');
      email = String(me.email || (me.id ? `fb_${me.id}@oauth-facebook.local` : '')).trim().toLowerCase();
    } else {
      const body = new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: cfg.clientId,
        redirect_uri: redirectUri,
      });
      if (stateCheck.codeVerifier) body.set('code_verifier', stateCheck.codeVerifier);

      const basicAuth = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
      const tokResp = await fetch('https://api.twitter.com/2/oauth2/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${basicAuth}`,
        },
        body,
      });
      const tokJson = (await tokResp.json().catch(() => ({}))) as { access_token?: string; error_description?: string };
      if (!tokResp.ok || !tokJson.access_token) {
        throw new Error(tokJson.error_description || 'Échec échange jeton X.');
      }

      const meResp = await fetch('https://api.twitter.com/2/users/me?user.fields=id,name,username', {
        headers: { Authorization: `Bearer ${tokJson.access_token}` },
      });
      const meWrap = (await meResp.json().catch(() => ({}))) as { data?: { id?: string; name?: string; username?: string } };
      const u = meWrap.data;
      if (!u?.id) throw new Error('Profil X introuvable.');
      fullName = String(u.name || u.username || 'Utilisateur X');
      email = `x_${u.id}@x-oauth.workforce.user`;
    }

    if (!email) {
      throw new Error('Adresse e-mail non transmise par le fournisseur.');
    }

    const user = await ensureAuthAdminUser({ email, fullName });
    await authSecurityStore.logSecurityEvent({
      eventType: 'oauth_login',
      emailMasked: maskEmailAddress(email),
      provider,
      ipAddress: getClientIp(req),
    });

    const twoFa = await authSecurityStore.getUser2faConfig(user.userId);
    let sessionKey = '';

    if (twoFa && twoFa.enabled && (twoFa.method === 'totp' || twoFa.method === 'email_otp')) {
      const ticket = createPending2faTicket({
        sub: user.userId,
        email: user.email,
        fullName: user.fullName,
        authProvider: provider,
        method: twoFa.method,
      });
      sessionKey = storePopupOAuthResult({
        sessionToken: '',
        requires2faTicket: ticket,
        method: twoFa.method,
      });
    } else {
      const sessionToken = createPlatformSessionToken({
        sub: user.userId,
        email: user.email,
        fullName: user.fullName,
        authProvider: provider,
      });
      sessionKey = storePopupOAuthResult({
        sessionToken,
        user: { userId: user.userId, email: user.email, fullName: user.fullName },
      });
    }

    res.cookie(SESSION_COOKIE_NAME, sessionKey, { ...BASE_COOKIE_OPTIONS, maxAge: 300_000 });
    res.send(renderOAuthCallbackHtml(true));
  } catch (err: any) {
    console.error(`OAuth callback error (${provider}):`, err);
    res
      .status(500)
      .send(renderOAuthCallbackHtml(false, err?.message || 'Erreur lors de l’échange OAuth.'));
  }
}

authOAuthCallbackRouter.get('/auth/callback/:provider', handleOAuthCallback);
authOAuthCallbackRouter.get('/auth/callback/:provider/', handleOAuthCallback);

authSecurityApiRouter.post('/auth/oauth/popup-result', (req, res) => {
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite === 'cross-site') {
    res.status(403).json({ authenticated: false, error: 'Requête cross-site refusée.' });
    return;
  }
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : '';
  if (originHeader && hostHeader) {
    try {
      const parsedOrigin = new URL(originHeader);
      if (parsedOrigin.host !== hostHeader) {
        res.status(403).json({ authenticated: false, error: 'Origine non autorisée.' });
        return;
      }
    } catch {
      res.status(403).json({ authenticated: false });
      return;
    }
  }

  const sessionKey = (req.cookies?.[SESSION_COOKIE_NAME] as string | undefined) || undefined;
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  const result = consumePopupOAuthResult(sessionKey);
  if (!result) {
    res.status(404).json({ authenticated: false });
    return;
  }
  if (result.requires2faTicket) {
    res.json({
      authenticated: false,
      requires2fa: true,
      challengeToken: result.requires2faTicket,
      method: result.method || 'totp',
    });
    return;
  }
  res.json({
    authenticated: true,
    sessionToken: result.sessionToken,
    user: result.user,
  });
});

// ==================== 3 DEMO ACCOUNTS LOGIN ====================

authSecurityApiRouter.post('/auth/demo/login', async (req, res) => {
  try {
    const clientIp = getClientIp(req);
    if (isAuthRateLimited(`demo:ip:${clientIp}`, 20, 15 * 60_000)) {
      res.status(429).json({ error: 'Trop de tentatives de connexion démo. Patientez quelques minutes.' });
      return;
    }

    const demoKey = String(req.body?.demoKey || '') as DemoKey;
    if (!['admin', 'enterprise', 'individual'].includes(demoKey)) {
      res.status(400).json({ error: 'Profil démo inconnu.' });
      return;
    }

    if (demoKey === 'admin') {
      const check = verifyOrClaimDemoAdminPasscode(req.body?.passcode);
      if (!check.ok) {
        await authSecurityStore.logSecurityEvent({
          eventType: 'demo_admin_gate_blocked',
          emailMasked: 'demo.admin@workforce.demo',
          provider: 'demo',
          ipAddress: clientIp,
          riskReason: check.code,
        });
        res.status(check.code === 'ADMIN_DEMO_DISABLED' ? 403 : 401).json({
          error: check.message,
          code: check.code,
        });
        return;
      }
    }

    const demo = await authSecurityStore.getDemoAccount(demoKey);
    if (demo.status !== 'active') {
      res.status(403).json({
        error:
          demo.status === 'archived'
            ? 'Ce compte démo est actuellement archivé par l’administrateur.'
            : 'Ce compte démo a été supprimé définitivement par l’administrateur.',
      });
      return;
    }

    const user = await ensureAuthAdminUser({
      email: demo.demoEmail,
      fullName: demo.displayName,
      isPlatformAdmin: demoKey === 'admin',
      demoKey,
    });
    const orgId = await seedDemoWorkspaceIfNeeded({
      demoKey,
      userId: user.userId,
      email: user.email,
    });

    await authSecurityStore.upsertDemoAccount({
      ...demo,
      userId: user.userId,
      organizationId: orgId,
      updatedAt: new Date().toISOString(),
    });

    const sessionToken = createPlatformSessionToken({
      sub: user.userId,
      email: user.email,
      fullName: user.fullName,
      authProvider: 'demo',
      demoKey,
      isPlatformAdmin: demoKey === 'admin',
    });

    res.json({
      sessionToken,
      user,
      demoKey,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur ouverture session démo.' });
  }
});

// ==================== INTERNAL 2FA (TOTP + EMAIL OTP + RECOVERY CODES) ====================

authSecurityApiRouter.get('/auth/2fa/status', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const email = (req.authUser?.email || '').toLowerCase();
    const [cfg, settings] = await Promise.all([
      authSecurityStore.getUser2faConfig(userId),
      authSecurityStore.getSecuritySettings(),
    ]);
    const isAdmin =
      isOfficialDemoAdminEmail(email) ||
      (!isNonAdminDemoEmail(email) &&
        (isConfiguredPlatformAdminEmail(email) || Boolean(req.platformSession?.isPlatformAdmin)));

    res.json({
      enabled: Boolean(cfg?.enabled),
      method: cfg?.enabled ? cfg.method : 'none',
      verifiedAt: cfg?.verifiedAt || null,
      recoveryCodesRemaining: cfg?.recoveryCodesHashes.length || 0,
      policy: settings.twoFactorPolicy,
      isPlatformAdmin: isAdmin,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur statut 2FA.' });
  }
});

authSecurityApiRouter.post('/auth/2fa/totp/setup', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const email = req.authUser?.email || 'utilisateur@workforce.local';
    const secret = generateTotpSecret();
    const otpAuthUri = buildOtpAuthUri({ secretBase32: secret, accountEmail: email });
    const qrDataUrl = await generateTotpQrDataUrl(otpAuthUri);

    const existing = await authSecurityStore.getUser2faConfig(userId);
    await authSecurityStore.saveUser2faConfig({
      userId,
      method: existing?.enabled ? existing.method : 'none',
      enabled: Boolean(existing?.enabled),
      totpSecret: secret,
      recoveryCodesHashes: existing?.recoveryCodesHashes || [],
      lastUsedTotpStep: existing?.lastUsedTotpStep ?? null,
      failedAttempts: 0,
      lockedUntil: null,
      verifiedAt: existing?.verifiedAt || null,
      updatedAt: new Date().toISOString(),
    });

    res.json({
      secretBase32: secret,
      otpAuthUri,
      qrDataUrl,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur préparation 2FA TOTP.' });
  }
});

authSecurityApiRouter.post('/auth/2fa/totp/confirm', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const code = String(req.body?.code || '');
    const cfg = await authSecurityStore.getUser2faConfig(userId);
    if (!cfg || !cfg.totpSecret) {
      res.status(400).json({ error: 'Initialisez d’abord le QR Code 2FA.' });
      return;
    }

    const check = verifyTotpWithReplayProtection({
      secretBase32: cfg.totpSecret,
      code,
      lastUsedStep: cfg.lastUsedTotpStep,
    });
    if (!check.valid || check.matchedStep === null) {
      res.status(400).json({
        error: check.replayBlocked
          ? 'Ce code vient déjà d’être utilisé. Attendez le prochain code à 6 chiffres.'
          : 'Code à 6 chiffres invalide. Vérifiez l’heure de votre appareil et réessayez.',
      });
      return;
    }

    const recovery = generateRecoveryCodes(8);
    const now = new Date().toISOString();
    await authSecurityStore.saveUser2faConfig({
      ...cfg,
      method: 'totp',
      enabled: true,
      recoveryCodesHashes: recovery.hashedCodes,
      lastUsedTotpStep: check.matchedStep,
      failedAttempts: 0,
      lockedUntil: null,
      verifiedAt: now,
      updatedAt: now,
    });

    await authSecurityStore.logSecurityEvent({
      eventType: '2fa_enabled',
      emailMasked: maskEmailAddress(req.authUser?.email || ''),
      provider: 'totp',
      ipAddress: getClientIp(req),
    });

    res.json({
      enabled: true,
      method: 'totp',
      recoveryCodes: recovery.plaintextCodes,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur activation 2FA.' });
  }
});

authSecurityApiRouter.post('/auth/2fa/email/enable', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const recovery = generateRecoveryCodes(8);
    const existing = await authSecurityStore.getUser2faConfig(userId);
    const now = new Date().toISOString();

    await authSecurityStore.saveUser2faConfig({
      userId,
      method: 'email_otp',
      enabled: true,
      totpSecret: existing?.totpSecret || '',
      recoveryCodesHashes: recovery.hashedCodes,
      lastUsedTotpStep: existing?.lastUsedTotpStep ?? null,
      failedAttempts: 0,
      lockedUntil: null,
      verifiedAt: now,
      updatedAt: now,
    });

    await authSecurityStore.logSecurityEvent({
      eventType: '2fa_enabled',
      emailMasked: maskEmailAddress(req.authUser?.email || ''),
      provider: 'email_otp',
      ipAddress: getClientIp(req),
    });

    res.json({
      enabled: true,
      method: 'email_otp',
      recoveryCodes: recovery.plaintextCodes,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur activation 2FA e-mail.' });
  }
});

authSecurityApiRouter.post('/auth/2fa/disable', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = getActorId(req);
    const cfg = await authSecurityStore.getUser2faConfig(userId);
    if (!cfg || !cfg.enabled) {
      res.json({ enabled: false });
      return;
    }

    const code = String(req.body?.code || '').trim();
    const challengeId = String(req.body?.challengeId || '').trim();
    if (!code) {
      res.status(400).json({ error: 'Code de sécurité ou code de secours requis pour désactiver la 2FA.' });
      return;
    }

    const rec = consumeRecoveryCode(cfg.recoveryCodesHashes, code);
    let verified = rec.matched;

    if (!verified && cfg.method === 'totp' && cfg.totpSecret) {
      const check = verifyTotpWithReplayProtection({
        secretBase32: cfg.totpSecret,
        code,
        lastUsedStep: cfg.lastUsedTotpStep,
      });
      verified = check.valid;
    } else if (!verified && cfg.method === 'email_otp' && challengeId) {
      await verifyOtpChallengeCode({
        challengeId,
        code,
        purpose: 'login_2fa',
        requesterIp: getClientIp(req),
      }).then(
        () => {
          verified = true;
        },
        () => {
          verified = false;
        },
      );
    }

    if (!verified) {
      res.status(400).json({ error: 'Code de sécurité, code e-mail ou code de secours invalide.' });
      return;
    }

    await authSecurityStore.saveUser2faConfig({
      ...cfg,
      method: 'none',
      enabled: false,
      totpSecret: '',
      recoveryCodesHashes: [],
      failedAttempts: 0,
      lockedUntil: null,
      updatedAt: new Date().toISOString(),
    });

    res.json({ enabled: false });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur désactivation 2FA.' });
  }
});

authSecurityApiRouter.post('/auth/2fa/verify-login', async (req, res) => {
  try {
    const { challengeToken, code } = req.body || {};
    if (!challengeToken || !code) {
      res.status(400).json({ error: 'Jeton et code à 6 chiffres requis.' });
      return;
    }

    const ticket = verifyPending2faTicket(String(challengeToken));
    if (!ticket) {
      res.status(401).json({ error: 'Session de vérification 2FA expirée. Reconnectez-vous.' });
      return;
    }

    const cfg = await authSecurityStore.getUser2faConfig(ticket.sub);
    if (cfg?.lockedUntil && new Date(cfg.lockedUntil).getTime() > Date.now()) {
      res.status(429).json({
        error: 'Trop de tentatives 2FA erronées. Patientez quelques minutes avant de réessayer.',
      });
      return;
    }

    let verified = false;
    let nextHashes = cfg?.recoveryCodesHashes || [];
    let nextStep = cfg?.lastUsedTotpStep ?? null;

    if (ticket.method === 'email_otp' && ticket.otpChallengeId) {
      await verifyOtpChallengeCode({
        challengeId: ticket.otpChallengeId,
        code: String(code),
        purpose: 'login_2fa',
        requesterIp: getClientIp(req),
      });
      verified = true;
    } else if (cfg && cfg.totpSecret) {
      const totpRes = verifyTotpWithReplayProtection({
        secretBase32: cfg.totpSecret,
        code: String(code),
        lastUsedStep: cfg.lastUsedTotpStep,
      });
      if (totpRes.replayBlocked) {
        res.status(400).json({ error: 'Code déjà consommé. Utilisez le prochain code généré.' });
        return;
      }
      if (totpRes.valid && totpRes.matchedStep !== null) {
        verified = true;
        nextStep = totpRes.matchedStep;
      } else {
        const rec = consumeRecoveryCode(cfg.recoveryCodesHashes, String(code));
        if (rec.matched) {
          verified = true;
          nextHashes = rec.remainingHashes;
        }
      }
    }

    if (!verified) {
      if (cfg) {
        const nextFails = cfg.failedAttempts + 1;
        const lockUntil =
          nextFails >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
        await authSecurityStore.saveUser2faConfig({
          ...cfg,
          failedAttempts: nextFails,
          lockedUntil: lockUntil,
          updatedAt: new Date().toISOString(),
        });
      }
      await authSecurityStore.logSecurityEvent({
        eventType: '2fa_failed',
        emailMasked: maskEmailAddress(ticket.email),
        provider: ticket.method,
        ipAddress: getClientIp(req),
      });
      res.status(401).json({ error: 'Code double facteur ou code de secours invalide.' });
      return;
    }

    if (cfg) {
      await authSecurityStore.saveUser2faConfig({
        ...cfg,
        recoveryCodesHashes: nextHashes,
        lastUsedTotpStep: nextStep,
        failedAttempts: 0,
        lockedUntil: null,
        updatedAt: new Date().toISOString(),
      });
    }

    await authSecurityStore.logSecurityEvent({
      eventType: '2fa_verified',
      emailMasked: maskEmailAddress(ticket.email),
      provider: ticket.method,
      ipAddress: getClientIp(req),
    });

    const sessionToken = createPlatformSessionToken({
      sub: ticket.sub,
      email: ticket.email,
      fullName: ticket.fullName,
      authProvider: ticket.authProvider,
    });

    res.json({
      sessionToken,
      user: { userId: ticket.sub, email: ticket.email, fullName: ticket.fullName },
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur vérification 2FA.' });
  }
});

// ==================== ADMIN BACK-OFFICE: OAUTH KEYS, EMAIL PROVIDERS, OTP, SHIELD, 2FA POLICY & DEMOS ====================

async function requireAdmin(req: AuthenticatedRequest, orgId: string) {
  const userId = getActorId(req);
  const email = (req.authUser?.email || '').toLowerCase();
  if (email === 'demo.entreprise@workforce.demo' || email === 'demo.particulier@workforce.demo') {
    throw new Error('Espace réservé aux administrateurs de la plateforme.');
  }
  if (!req.isPreviewSession && req.authUser) {
    await repository.assertOrganizationAccess(req.authUser.id, orgId);
  }
  await repository.assertAdminAuthority(userId, orgId);
}

authSecurityApiRouter.get('/auth/admin/security-overview', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireAdmin(req, orgId);
    const [oauthConfigs, emailProviders, settings, demos, domainRules, securityEvents, migrationStatus] =
      await Promise.all([
        authSecurityStore.listOAuthConfigsPublic(),
        authSecurityStore.listEmailProvidersPublic(),
        authSecurityStore.getSecuritySettings(),
        authSecurityStore.listDemoAccounts(),
        authSecurityStore.listCustomDomainRules(),
        authSecurityStore.listSecurityEvents(40),
        authSecurityStore.checkMigrationReady(),
      ]);

    res.json({
      oauthConfigs,
      emailProviders,
      settings,
      demos,
      domainRules,
      securityEvents,
      migrationStatus,
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès réservé aux administrateurs.' });
  }
});

authSecurityApiRouter.put('/auth/admin/oauth/:provider', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const provider = req.params.provider as OAuthProviderId;
    if (!['google', 'facebook', 'x'].includes(provider)) {
      res.status(400).json({ error: 'Fournisseur OAuth invalide.' });
      return;
    }
    const { organizationId, enabled, clientId, clientSecret, scopes } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireAdmin(req, String(organizationId));
    const saved = await authSecurityStore.saveOAuthConfig({
      provider,
      enabled: Boolean(enabled),
      clientId: String(clientId || ''),
      clientSecret: typeof clientSecret === 'string' ? clientSecret : undefined,
      scopes: typeof scopes === 'string' ? scopes : undefined,
    });
    res.json({ config: saved });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur configuration OAuth.' });
  }
});

authSecurityApiRouter.post('/auth/admin/email-providers', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId,
      id,
      providerType,
      label,
      fromEmail,
      fromName,
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser,
      endpointUrl,
      secretValue,
      isActive,
    } = req.body || {};
    if (!organizationId || !providerType || !label || !fromEmail) {
      res.status(400).json({ error: 'Organisation, type, nom et adresse d’expédition requis.' });
      return;
    }
    await requireAdmin(req, String(organizationId));

    const validTypes: EmailProviderType[] = ['smtp', 'resend', 'brevo', 'sendgrid', 'custom_http'];
    if (!validTypes.includes(providerType)) {
      res.status(400).json({ error: 'Fournisseur e-mail non supporté.' });
      return;
    }

    const saved = await authSecurityStore.saveEmailProvider({
      id: typeof id === 'string' ? id : undefined,
      providerType,
      label: String(label),
      fromEmail: String(fromEmail),
      fromName: String(fromName || 'Geniis'),
      smtpHost: smtpHost ? String(smtpHost) : undefined,
      smtpPort: smtpPort ? Number(smtpPort) : undefined,
      smtpSecure: Boolean(smtpSecure),
      smtpUser: smtpUser ? String(smtpUser) : undefined,
      endpointUrl: endpointUrl ? String(endpointUrl) : undefined,
      secretValue: typeof secretValue === 'string' ? secretValue : undefined,
      isActive: Boolean(isActive),
    });

    res.status(201).json({ provider: saved });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur enregistrement fournisseur e-mail.' });
  }
});

authSecurityApiRouter.post('/auth/admin/email-providers/:id/activate', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireAdmin(req, String(organizationId));
    await authSecurityStore.activateEmailProvider(req.params.id);
    res.json({ activated: true });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur activation fournisseur.' });
  }
});

authSecurityApiRouter.post('/auth/admin/email-providers/:id/test', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, testEmail } = req.body || {};
    if (!organizationId || !testEmail) {
      res.status(400).json({ error: 'organizationId et e-mail destinataire requis.' });
      return;
    }
    await requireAdmin(req, String(organizationId));
    await authSecurityStore.activateEmailProvider(req.params.id);
    const runtimeCfg = await authSecurityStore.getActiveEmailProviderRuntime();
    const resSend = await dispatchOtpEmail(runtimeCfg, {
      to: String(testEmail).trim(),
      code: generateCryptographicSixDigitOtp(),
      purpose: 'signup_verify',
      expiryMinutes: 10,
    });
    const statusText = resSend.dispatched
      ? 'OK · E-mail réel envoyé'
      : `Échec : ${resSend.error || 'Non envoyé'}`;
    await authSecurityStore.recordEmailProviderTest(req.params.id, statusText);
    res.json({ ok: resSend.dispatched, statusText });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur test fournisseur e-mail.' });
  }
});

authSecurityApiRouter.delete('/auth/admin/email-providers/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireAdmin(req, orgId);
    await authSecurityStore.deleteEmailProvider(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur suppression fournisseur.' });
  }
});

authSecurityApiRouter.put('/auth/admin/settings', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, ...patch } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireAdmin(req, String(organizationId));
    const settings = await authSecurityStore.updateSecuritySettings(patch);
    res.json({ settings });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur mise à jour paramètres sécurité.' });
  }
});

authSecurityApiRouter.post('/auth/admin/domain-rules', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId, domain, action, reason } = req.body || {};
    if (!organizationId || !domain || !['block', 'allow'].includes(action)) {
      res.status(400).json({ error: 'Domaine et action (block/allow) requis.' });
      return;
    }
    await requireAdmin(req, String(organizationId));
    const rule = await authSecurityStore.upsertCustomDomainRule(String(domain), action, reason);
    res.status(201).json({ rule });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur ajout règle domaine.' });
  }
});

authSecurityApiRouter.delete('/auth/admin/domain-rules/:domain', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || '');
    if (!orgId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireAdmin(req, orgId);
    await authSecurityStore.deleteCustomDomainRule(req.params.domain);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur suppression règle domaine.' });
  }
});

// ==================== ADMIN DEMO LIFECYCLE (ARCHIVE, REACTIVATE, RESET, HARD DELETE) ====================

authSecurityApiRouter.post('/auth/admin/demos/:demoKey/action', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const demoKey = req.params.demoKey as DemoKey;
    if (!['admin', 'enterprise', 'individual'].includes(demoKey)) {
      res.status(400).json({ error: 'Profil démo inconnu.' });
      return;
    }
    const { organizationId, action } = req.body || {};
    if (!organizationId || !['archive', 'reactivate', 'reset', 'delete_permanent'].includes(action)) {
      res.status(400).json({ error: 'Action démo invalide.' });
      return;
    }

    await requireAdmin(req, String(organizationId));
    const current = await authSecurityStore.getDemoAccount(demoKey);
    const now = new Date().toISOString();
    const admin = getSupabaseAdmin();

    if (action === 'archive') {
      const updated = await authSecurityStore.upsertDemoAccount({
        ...current,
        status: 'archived',
        archivedAt: now,
        updatedAt: now,
      });
      await authSecurityStore.logSecurityEvent({
        eventType: 'demo_archived',
        emailMasked: current.demoEmail,
        provider: demoKey,
        ipAddress: getClientIp(req),
      });
      res.json({ demo: updated });
      return;
    }

    if (action === 'reactivate') {
      if (current.status === 'deleted') {
        res.status(400).json({
          error: 'Ce compte démo a été supprimé définitivement de la base. Utilisez « Réinitialiser / Recréer » si vous souhaitez le reconstruire à neuf.',
        });
        return;
      }
      const updated = await authSecurityStore.upsertDemoAccount({
        ...current,
        status: 'active',
        archivedAt: null,
        updatedAt: now,
      });
      await authSecurityStore.logSecurityEvent({
        eventType: 'demo_reactivated',
        emailMasked: current.demoEmail,
        provider: demoKey,
        ipAddress: getClientIp(req),
      });
      res.json({ demo: updated });
      return;
    }

    if (action === 'reset') {
      if (admin && current.organizationId) {
        await admin.from('agents').delete().eq('organization_id', current.organizationId);
        await admin.from('missions').delete().eq('organization_id', current.organizationId);
        await admin.from('permission_policies').delete().eq('organization_id', current.organizationId);
      }
      const user = await ensureAuthAdminUser({
        email: current.demoEmail,
        fullName: current.displayName,
        isPlatformAdmin: demoKey === 'admin',
        demoKey,
      });
      const orgId = await seedDemoWorkspaceIfNeeded({
        demoKey,
        userId: user.userId,
        email: user.email,
      });
      const updated = await authSecurityStore.upsertDemoAccount({
        ...current,
        userId: user.userId,
        organizationId: orgId,
        status: 'active',
        archivedAt: null,
        deletedAt: null,
        resetCount: current.resetCount + 1,
        updatedAt: now,
      });
      await authSecurityStore.logSecurityEvent({
        eventType: 'demo_reset',
        emailMasked: current.demoEmail,
        provider: demoKey,
        ipAddress: getClientIp(req),
      });
      res.json({ demo: updated });
      return;
    }

    // action === 'delete_permanent'
    if (admin) {
      if (current.organizationId) {
        await admin.from('organizations').delete().eq('id', current.organizationId);
      }
      if (current.userId) {
        await authSecurityStore.unregisterCanonicalEmailByUser(current.userId, current.demoEmail);
        await admin.auth.admin.deleteUser(current.userId).catch(() => null);
      }
    } else if (current.userId) {
      await authSecurityStore.unregisterCanonicalEmailByUser(current.userId, current.demoEmail);
    }

    const updated = await authSecurityStore.upsertDemoAccount({
      ...current,
      userId: null,
      organizationId: null,
      status: 'deleted',
      deletedAt: now,
      updatedAt: now,
    });
    await authSecurityStore.logSecurityEvent({
      eventType: 'demo_deleted',
      emailMasked: current.demoEmail,
      provider: demoKey,
      ipAddress: getClientIp(req),
      riskReason: 'Suppression définitive de la base par administrateur',
    });

    res.json({ demo: updated });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur gestion compte démo.' });
  }
});

authSecurityApiRouter.post('/auth/admin/demos/restore-all', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId } = req.body || {};
    if (!organizationId) {
      res.status(400).json({ error: 'organizationId requis.' });
      return;
    }
    await requireAdmin(req, String(organizationId));

    const order: DemoKey[] = ['admin', 'enterprise', 'individual'];
    const now = new Date().toISOString();
    const restored: any[] = [];

    for (const demoKey of order) {
      const current = await authSecurityStore.getDemoAccount(demoKey);
      const user = await ensureAuthAdminUser({
        email: current.demoEmail,
        fullName: current.displayName,
        isPlatformAdmin: demoKey === 'admin',
        demoKey,
      });
      const orgId = await seedDemoWorkspaceIfNeeded({
        demoKey,
        userId: user.userId,
        email: user.email,
      });
      const updated = await authSecurityStore.upsertDemoAccount({
        ...current,
        userId: user.userId,
        organizationId: orgId,
        status: 'active',
        archivedAt: null,
        deletedAt: null,
        updatedAt: now,
      });
      restored.push(updated);
    }

    await authSecurityStore.logSecurityEvent({
      eventType: 'demos_restored_all',
      provider: 'all',
      ipAddress: getClientIp(req),
    });

    res.json({ demos: restored });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur restauration des comptes démo.' });
  }
});

// ==================== User Profile & Identity Management ====================

authSecurityApiRouter.get('/user/profile', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.authUser?.id || 'preview-user';
    const email = req.authUser?.email || 'session@locale.privee';
    const profile = await authSecurityStore.getUserProfile(userId, email);
    res.json({ profile });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement profil utilisateur.' });
  }
});

authSecurityApiRouter.patch('/user/profile', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.authUser?.id || 'preview-user';
    const email = req.authUser?.email || 'session@locale.privee';
    const updates = req.body || {};
    const profile = await authSecurityStore.updateUserProfile(userId, email, updates);
    res.json({ profile, message: 'Profil utilisateur mis à jour avec succès.' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur mise à jour profil.' });
  }
});

authSecurityApiRouter.post('/user/change-password', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.authUser?.id;
    const email = (req.authUser?.email || '').toLowerCase();
    if (email.endsWith('@workforce.demo') || Boolean((req.authUser as any)?.demoKey)) {
      res.status(403).json({
        error: 'La modification du mot de passe est désactivée pour les comptes de démonstration partagés.',
      });
      return;
    }
    const { newPassword } = req.body || {};
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ error: 'Le nouveau mot de passe doit comporter au moins 8 caractères.' });
      return;
    }
    const admin = getSupabaseAdmin();
    if (admin && userId && !req.isPreviewSession) {
      const { error } = await admin.auth.admin.updateUserById(userId, {
        password: newPassword,
      });
      if (error) {
        throw new Error(error.message);
      }
    } else if (!admin && email && !req.isPreviewSession) {
      authSecurityStore.setLocalPreviewPassword(email, newPassword);
    } else {
      res.status(400).json({
        error: 'Modification de mot de passe indisponible en session temporaire sans compte persistant.',
      });
      return;
    }
    await authSecurityStore.logSecurityEvent({
      eventType: 'password_changed',
      emailMasked: email ? maskEmailAddress(email) : null,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, message: 'Mot de passe modifié avec succès.' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors du changement de mot de passe.' });
  }
});

// ==================== Organization Team Members Management ====================

authSecurityApiRouter.get('/organizations/:id/members', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.params.id || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'Identifiant organisation requis.' });
      return;
    }
    if (!req.isPreviewSession && req.authUser) {
      await repository.assertOrganizationAccess(req.authUser.id, orgId);
    }
    const members = await authSecurityStore.getOrganizationMembers(orgId);
    res.json({ members });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès refusé à cette équipe.' });
  }
});

authSecurityApiRouter.post('/organizations/:id/members', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.params.id || '').trim();
    if (!orgId) {
      res.status(400).json({ error: 'Identifiant organisation requis.' });
      return;
    }
    if (!req.isPreviewSession && req.authUser) {
      await repository.assertOrganizationAccess(req.authUser.id, orgId);
      await repository.assertOrgAdminAuthority(req.authUser.id, orgId);
    }
    const { email, fullName, role, department } = req.body || {};
    if (!email || typeof email !== 'string' || !fullName || typeof fullName !== 'string') {
      res.status(400).json({ error: 'E-mail et nom complet requis.' });
      return;
    }
    const inviteEmailCheck = await runEmailValidation(email, false);
    if (!inviteEmailCheck.valid) {
      res.status(400).json({ error: inviteEmailCheck.message });
      return;
    }
    const safeRole = ['admin', 'manager', 'viewer'].includes(String(role))
      ? (String(role) as 'admin' | 'manager' | 'viewer')
      : 'manager';
    const member = await authSecurityStore.addOrganizationMember({
      organizationId: orgId,
      email: String(email).trim().toLowerCase(),
      fullName: String(fullName).trim(),
      role: safeRole,
      department: department ? String(department).trim() : 'Général',
    });
    const members = await authSecurityStore.getOrganizationMembers(orgId);
    res.status(201).json({ member, members, message: 'Nouveau collaborateur invité avec succès.' });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur ajout collaborateur.' });
  }
});

authSecurityApiRouter.patch('/organizations/:id/members/:memberId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.params.id || '').trim();
    const memberId = String(req.params.memberId || '').trim();
    if (!orgId || !memberId) {
      res.status(400).json({ error: 'Identifiant organisation et membre requis.' });
      return;
    }
    if (!req.isPreviewSession && req.authUser) {
      await repository.assertOrganizationAccess(req.authUser.id, orgId);
      await repository.assertOrgAdminAuthority(req.authUser.id, orgId);
    }
    const { role } = req.body || {};
    if (!['admin', 'manager', 'viewer'].includes(String(role))) {
      res.status(400).json({ error: 'Rôle invalide (admin, manager ou viewer requis).' });
      return;
    }
    await authSecurityStore.updateOrganizationMemberRole(orgId, memberId, role);
    const members = await authSecurityStore.getOrganizationMembers(orgId);
    res.json({ members, message: 'Rôle du collaborateur mis à jour.' });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur mise à jour collaborateur.' });
  }
});

authSecurityApiRouter.delete('/organizations/:id/members/:memberId', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.params.id || '').trim();
    const memberId = String(req.params.memberId || '').trim();
    if (!orgId || !memberId) {
      res.status(400).json({ error: 'Identifiant organisation et membre requis.' });
      return;
    }
    if (!req.isPreviewSession && req.authUser) {
      await repository.assertOrganizationAccess(req.authUser.id, orgId);
      await repository.assertOrgAdminAuthority(req.authUser.id, orgId);
    }
    await authSecurityStore.removeOrganizationMember(orgId, memberId);
    const members = await authSecurityStore.getOrganizationMembers(orgId);
    res.json({ members, message: 'Collaborateur retiré de l’équipe.' });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Erreur suppression collaborateur.' });
  }
});

