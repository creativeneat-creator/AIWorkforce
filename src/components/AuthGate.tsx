import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import type {
  DemoAccountRecord,
  DemoKey,
  IntegrationReadiness,
  OAuthProviderId,
  SitePublicSettings,
  SupportedLanguage,
  ThemeMode,
} from '../shared/types';
import {
  apiFetch,
  getSupabaseBrowserClient,
  isActionCancelled,
  setPlatformSessionToken,
} from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { getUiTexts } from '../lib/i18n';
import type { SupportedCurrency } from '../lib/localeCurrency';
import { LocaleCurrencySelector } from './LocaleCurrencySelector';
import type { LegalDocTab } from './LegalPagesView';
import { setVisitorDemographicContext, trackSiteAction } from '../lib/siteTracker';
import { SmartBrandLogo } from './SmartBrandLogo';

interface AuthGateProps {
  initialMode?: 'signin' | 'signup';
  readiness: IntegrationReadiness | null;
  language: SupportedLanguage;
  currency: SupportedCurrency;
  detectedCountryLabel?: string;
  theme: ThemeMode;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onChangeCurrency: (curr: SupportedCurrency) => void;
  onResetAuto?: () => void;
  onToggleTheme: () => void;
  onOpenLegal: (tab: LegalDocTab) => void;
  onBackToLanding: () => void;
  siteSettings?: SitePublicSettings | null;
  onSuccessOrPreview: (previewMode?: boolean, userInfo?: { userId: string; email: string; fullName?: string }) => void;
}

interface PublicProvidersState {
  oauthProviders: { provider: OAuthProviderId; enabled: boolean }[];
  demos: DemoAccountRecord[];
  otpRequiredOnSignup: boolean;
  otpRequiredOnLogin: boolean;
  adminDemoAuth?: {
    enabled: boolean;
    requiresPasscode: boolean;
    claimRequired: boolean;
  };
}

type AuthStep = 'form' | 'signup_otp' | 'two_factor';

function GoogleBrandIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function FacebookBrandIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971H15.83c-1.491 0-1.956.93-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
    </svg>
  );
}

function XBrandIcon() {
  return (
    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117Z" />
    </svg>
  );
}

const DEFAULT_PUBLIC_DEMOS: DemoAccountRecord[] = [
  {
    demoKey: 'admin',
    displayName: 'Démo Administrateur',
    roleLabel: 'Administrateur Plateforme',
    description:
      'Accès complet au Back-Office, gestion des clés OAuth, moteur OTP, bouclier e-mail et comptes démo.',
    demoEmail: 'demo.admin@workforce.demo',
    status: 'active',
    resetCount: 0,
    updatedAt: '',
  },
  {
    demoKey: 'enterprise',
    displayName: 'Démo Entreprise',
    roleLabel: 'Directeur Organisation',
    description:
      'Organisation multi-équipes pré-remplie avec départements IA, approbations et studio complet.',
    demoEmail: 'demo.entreprise@workforce.demo',
    status: 'active',
    resetCount: 0,
    updatedAt: '',
  },
  {
    demoKey: 'individual',
    displayName: 'Démo Particulier',
    roleLabel: 'Compte Personnel',
    description:
      'Espace individuel simplifié avec répétiteur adaptatif, studio créatif et coffre documentaire.',
    demoEmail: 'demo.particulier@workforce.demo',
    status: 'active',
    resetCount: 0,
    updatedAt: '',
  },
];

export const AuthGate: React.FC<AuthGateProps> = ({
  initialMode = 'signup',
  readiness,
  language,
  currency,
  detectedCountryLabel,
  theme,
  onChangeLanguage,
  onChangeCurrency,
  onResetAuto,
  onToggleTheme,
  onOpenLegal,
  onBackToLanding,
  siteSettings,
  onSuccessOrPreview,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [step, setStep] = useState<AuthStep>('form');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [ageRange, setAgeRange] = useState('');

  // OTP state
  const [otpChallengeId, setOtpChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpEmailMasked, setOtpEmailMasked] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpPreviewCode, setOtpPreviewCode] = useState<string | null>(null);

  // 2FA state
  const [twoFaChallengeToken, setTwoFaChallengeToken] = useState('');
  const [twoFaMethod, setTwoFaMethod] = useState<'totp' | 'email_otp'>('totp');
  const [twoFaCode, setTwoFaCode] = useState('');

  // Public discovery (OAuth + Demos)
  const [providersState, setProvidersState] = useState<PublicProvidersState>({
    oauthProviders: [
      { provider: 'google', enabled: false },
      { provider: 'facebook', enabled: false },
      { provider: 'x', enabled: false },
    ],
    demos: DEFAULT_PUBLIC_DEMOS,
    otpRequiredOnSignup: true,
    otpRequiredOnLogin: false,
  });

  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<OAuthProviderId | null>(null);
  const [oauthFallbackUrl, setOauthFallbackUrl] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState<DemoKey | null>(null);
  const [adminPasscodeModal, setAdminPasscodeModal] = useState<{
    open: boolean;
    claimRequired: boolean;
    passcode: string;
  }>({ open: false, claimRequired: false, passcode: '' });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emailSuggestion, setEmailSuggestion] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const onSuccessRef = useRef(onSuccessOrPreview);
  onSuccessRef.current = onSuccessOrPreview;
  const texts = getUiTexts(language, 'simple');

  async function loadPublicProviders(retried = false) {
    try {
      const data = await apiFetch<Partial<PublicProvidersState>>('/api/auth/providers/public');
      if (data && Array.isArray(data.oauthProviders)) {
        setProvidersState((prev) => ({
          oauthProviders: data.oauthProviders || prev.oauthProviders,
          demos: Array.isArray(data.demos) ? data.demos : prev.demos,
          otpRequiredOnSignup:
            typeof data.otpRequiredOnSignup === 'boolean'
              ? data.otpRequiredOnSignup
              : prev.otpRequiredOnSignup,
          otpRequiredOnLogin:
            typeof data.otpRequiredOnLogin === 'boolean'
              ? data.otpRequiredOnLogin
              : prev.otpRequiredOnLogin,
          adminDemoAuth: data.adminDemoAuth || prev.adminDemoAuth,
        }));
      }
    } catch {
      if (!retried) {
        setTimeout(() => {
          void loadPublicProviders(true);
        }, 1500);
      }
    }
  }

  useEffect(() => {
    void loadPublicProviders();
  }, []);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setInterval(() => {
      setOtpCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  // Strict same-origin listener for OAuth popup callback
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (popupRef.current && event.source && event.source !== popupRef.current) return;
      const payload = event.data;
      if (!payload || typeof payload !== 'object') return;

      if (payload.type === 'OAUTH_AUTH_SUCCESS') {
        popupRef.current = null;
        completeOAuthPopupSession();
      } else if (payload.type === 'OAUTH_AUTH_ERROR') {
        popupRef.current = null;
        setOauthBusy(null);
        setError(payload.error || 'Connexion sociale annulée ou échouée.');
      }
    }

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  async function completeOAuthPopupSession() {
    try {
      const res = await apiFetch<{
        authenticated: boolean;
        sessionToken?: string;
        requires2fa?: boolean;
        challengeToken?: string;
        method?: 'totp' | 'email_otp';
        user?: { userId: string; email: string; fullName?: string };
      }>('/api/auth/oauth/popup-result', { method: 'POST' });

      if (res.requires2fa && res.challengeToken) {
        setTwoFaChallengeToken(res.challengeToken);
        setTwoFaMethod(res.method || 'totp');
        setStep('two_factor');
        setOauthBusy(null);
        return;
      }

      if (res.authenticated && res.sessionToken) {
        setPlatformSessionToken(res.sessionToken);
        setOauthBusy(null);
        trackSiteAction({
          eventType: 'signin_completed',
          actionLabel: 'Connexion OAuth réussie',
          goalName: 'conversion_completed',
          serviceName: 'auth',
        });
        onSuccessRef.current(false, res.user);
        return;
      }
    } catch (err: any) {
      setError(err?.message || 'Impossible de finaliser la session OAuth.');
    } finally {
      setOauthBusy(null);
    }
  }

  async function handleSocialOAuth(provider: OAuthProviderId) {
    setError(null);
    setMessage(null);
    const oauthList = Array.isArray(providersState?.oauthProviders)
      ? providersState.oauthProviders
      : [];
    const isEnabled = oauthList.find((p) => p.provider === provider)?.enabled;

    if (!isEnabled) {
      // Fallback to Supabase Google OAuth only if Google is configured via Supabase Auth
      if (provider === 'google' && readiness?.supabaseAuthReady) {
        const client = getSupabaseBrowserClient();
        if (client) {
          await confirmAndRunAction(
            {
              title: 'Connexion Google OAuth',
              description: 'Confirmez la redirection sécurisée vers votre compte Google.',
              successMessage: 'Redirection Google initialisée.',
            },
            () =>
              client.auth.signInWithOAuth({
                provider: 'google',
                options: { redirectTo: window.location.origin },
              }),
          );
          return;
        }
      }
      setError(
        `La connexion via ${provider === 'x' ? 'X (Twitter)' : provider.charAt(0).toUpperCase() + provider.slice(1)} attend sa configuration par l’administrateur dans le tableau de bord.`,
      );
      return;
    }

    setOauthBusy(provider);
    setOauthFallbackUrl(null);
    try {
      const { url } = await apiFetch<{ url: string }>(`/api/auth/oauth/${provider}/url`);
      const popup = window.open(url, 'uaw_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setOauthBusy(null);
        setOauthFallbackUrl(url);
        setError('Votre navigateur ou l’iframe a bloqué la fenêtre contextuelle. Cliquez sur le lien direct ci-dessous pour finaliser la connexion.');
        return;
      }
      popupRef.current = popup;
      const poll = setInterval(() => {
        if (popup.closed) {
          clearInterval(poll);
          setTimeout(() => {
            if (popupRef.current === popup) {
              popupRef.current = null;
              completeOAuthPopupSession();
            }
          }, 350);
        }
      }, 450);
    } catch (err: any) {
      setOauthBusy(null);
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la connexion sociale.');
    }
  }

  async function handleDemoLogin(demoKey: DemoKey, adminPasscode?: string) {
    setError(null);
    setMessage(null);
    if (
      demoKey === 'admin' &&
      !adminPasscode &&
      providersState.adminDemoAuth?.requiresPasscode &&
      !adminPasscodeModal.open
    ) {
      setAdminPasscodeModal({
        open: true,
        claimRequired: Boolean(providersState.adminDemoAuth?.claimRequired),
        passcode: '',
      });
      return;
    }

    setDemoBusy(demoKey);
    try {
      const res = await apiFetch<{
        sessionToken: string;
        user: { userId: string; email: string; fullName?: string };
      }>('/api/auth/demo/login', {
        method: 'POST',
        body: JSON.stringify({
          demoKey,
          ...(adminPasscode ? { passcode: adminPasscode } : {}),
        }),
      });
      setAdminPasscodeModal({ open: false, claimRequired: false, passcode: '' });
      setPlatformSessionToken(res.sessionToken);
      onSuccessOrPreview(false, res.user);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      const code = String(err?.data?.code || '');
      if (
        demoKey === 'admin' &&
        (code === 'ADMIN_PASSCODE_CLAIM_REQUIRED' ||
          code === 'ADMIN_PASSCODE_REQUIRED' ||
          code === 'ADMIN_PASSCODE_INVALID')
      ) {
        setAdminPasscodeModal((prev) => ({
          open: true,
          claimRequired: code === 'ADMIN_PASSCODE_CLAIM_REQUIRED',
          passcode: code === 'ADMIN_PASSCODE_INVALID' ? '' : prev.passcode,
        }));
      }
      setError(err?.message || 'Ce compte démo n’est plus disponible.');
      await loadPublicProviders();
    } finally {
      setDemoBusy(null);
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setEmailSuggestion(null);
    setBusy(true);

    try {
      if (mode === 'signup') {
        let data: {
          otpRequired?: boolean;
          sessionToken?: string;
          user?: { userId: string; email: string; fullName?: string };
          challengeId?: string;
          emailMasked?: string;
          cooldownSeconds?: number;
          previewCode?: string | null;
          realEmailDispatched?: boolean;
        };
        try {
          data = await apiFetch('/api/auth/signup/request-otp', {
            method: 'POST',
            body: JSON.stringify({
              email: email.trim(),
              password,
              fullName: fullName.trim(),
            }),
            confirmTitle: 'Créer votre compte et valider votre e-mail',
            confirmDescription: `Confirmez l’inscription avec l’adresse ${email.trim()}.`,
          });
        } catch (signupErr: any) {
          if (signupErr?.data?.suggestion) {
            setEmailSuggestion(signupErr.data.suggestion);
          }
          throw signupErr;
        }

        if (data.otpRequired === false || !data.challengeId) {
          throw new Error(
            'La vérification par code OTP à 6 chiffres est obligatoire avant de finaliser l’inscription.',
          );
        }

        if (ageRange) setVisitorDemographicContext({ ageRange });
        trackSiteAction({
          eventType: 'signup_started',
          actionLabel: 'Demande OTP inscription',
          goalName: 'checkout_started',
          ageRange: ageRange || undefined,
          serviceName: 'auth',
        });
        setOtpChallengeId(data.challengeId);
        setOtpEmailMasked(data.emailMasked || email.trim());
        setOtpCooldown(Number(data.cooldownSeconds || 60));
        setOtpPreviewCode(data.previewCode || null);
        setOtpCode('');
        setStep('signup_otp');
        setMessage(
          data.realEmailDispatched
            ? `Un code de vérification à 6 chiffres vient d’être envoyé à ${data.emailMasked}.`
            : 'Code de vérification généré (configurez un fournisseur SMTP/e-mail dans Admin pour l’envoi réel).',
        );
      } else {
        const res = await apiFetch<{
          requires2fa: boolean;
          method?: 'totp' | 'email_otp';
          challengeToken?: string;
          sessionToken?: string;
          user?: { userId: string; email: string; fullName?: string };
          previewCode?: string;
          emailMasked?: string;
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });

        if (res.requires2fa && res.challengeToken) {
          setTwoFaChallengeToken(res.challengeToken);
          setTwoFaMethod(res.method || 'totp');
          setOtpPreviewCode(res.previewCode || null);
          setTwoFaCode('');
          setStep('two_factor');
          return;
        }

        if (res.sessionToken) {
          setPlatformSessionToken(res.sessionToken);
          trackSiteAction({
            eventType: 'signin_completed',
            actionLabel: 'Connexion réussie',
            goalName: 'conversion_completed',
            serviceName: 'auth',
          });
          onSuccessOrPreview(false, res.user);
        }
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Vérifiez vos informations et réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifySignupOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{
        sessionToken: string;
        user: { userId: string; email: string; fullName?: string };
      }>('/api/auth/signup/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          challengeId: otpChallengeId,
          code: otpCode.trim(),
          password,
          fullName: fullName.trim(),
        }),
      });
      setPlatformSessionToken(res.sessionToken);
      if (ageRange) setVisitorDemographicContext({ ageRange });
      trackSiteAction({
        eventType: 'signup_completed',
        actionLabel: 'Inscription OTP validée',
        goalName: 'conversion_completed',
        ageRange: ageRange || undefined,
        serviceName: 'auth',
      });
      onSuccessOrPreview(false, res.user);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Code à 6 chiffres incorrect.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResendSignupOtp() {
    if (otpCooldown > 0) return;
    setError(null);
    setBusy(true);
    try {
      const data = await apiFetch<{
        challengeId: string;
        cooldownSeconds: number;
        emailMasked: string;
        realEmailDispatched: boolean;
        previewCode?: string;
      }>('/api/auth/signup/request-otp', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
        }),
      });
      if (!data.challengeId) {
        throw new Error('Impossible de générer un nouveau code de vérification.');
      }
      setOtpChallengeId(data.challengeId);
      setOtpCooldown(Number(data.cooldownSeconds || 60));
      setOtpPreviewCode(data.previewCode || null);
      setOtpCode('');
      setMessage(
        data.realEmailDispatched
          ? `Nouveau code à 6 chiffres envoyé à ${data.emailMasked}.`
          : `Nouveau code à 6 chiffres généré pour ${data.emailMasked}.`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de renvoyer le code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify2faLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{
        sessionToken: string;
        user: { userId: string; email: string; fullName?: string };
      }>('/api/auth/2fa/verify-login', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: twoFaChallengeToken,
          code: twoFaCode.trim(),
        }),
      });
      setPlatformSessionToken(res.sessionToken);
      onSuccessOrPreview(false, res.user);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Code double facteur invalide.');
    } finally {
      setBusy(false);
    }
  }

  const demoIcon = (k: DemoKey) => {
    if (k === 'admin') return <Shield className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
    if (k === 'enterprise') return <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    return <UserIcon className="w-4 h-4 text-violet-600 dark:text-violet-400" />;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:grid lg:grid-cols-12">
      {/* Unified Native Mobile Top Bar (eliminates duplicate logo & scattered controls) */}
      <div className="lg:hidden sticky top-0 z-30 safe-pt bg-slate-950/90 backdrop-blur-md border-b border-white/10 text-white px-3.5 h-14 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 active:bg-white/20 text-[11.5px] font-semibold text-white whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>{texts.homeSite}</span>
        </button>

        <div className="flex items-center justify-center min-w-0">
          {(siteSettings?.logoUrl || siteSettings?.logoUrlLight || siteSettings?.logoUrlDark) &&
          (siteSettings?.seoConfig?.brandDisplayMode || 'logo_only') !== 'name_only' ? (
            <SmartBrandLogo
              src={siteSettings?.logoUrl}
              logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
              logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
              theme="dark"
              alt={siteSettings?.siteName || 'Geniis'}
              className="h-6 w-auto max-w-[104px] object-contain"
            />
          ) : (
            <span className="font-display font-bold text-sm truncate text-white">
              {siteSettings?.siteName || 'Geniis'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Basculer thème clair ou sombre"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-white/10 active:bg-white/20 text-white transition-colors"
          >
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Left Creative Architectural Showcase (compact panoramic visual on mobile, full height split on desktop) */}
      <div className="lg:col-span-6 relative h-[168px] sm:h-[210px] lg:h-auto lg:min-h-screen bg-slate-900 overflow-hidden flex flex-col justify-end lg:justify-between group shrink-0">
        <img
          src="/images/ai_auth_command.webp"
          alt="Poste de commandement souverain privé supervisant les départements IA et la gouvernance globale de l'entreprise"
          width={1080}
          height={806}
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center animate-auth-drift"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/20 lg:via-slate-950/65 lg:to-slate-950/35" />
        {/* Subtle holographic light scan layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-20 lg:h-32 bg-gradient-to-b from-sky-400/15 via-cyan-300/5 to-transparent animate-holo-scan"
        />

        {/* Desktop Showcase Top Bar */}
        <div className="hidden lg:flex relative z-10 p-12 items-center justify-between studio-enter">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 backdrop-blur text-xs font-semibold text-white transition-all duration-200 hover:-translate-x-0.5 active:scale-95"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {texts.homeSite}
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            {(siteSettings?.logoUrl || siteSettings?.logoUrlLight || siteSettings?.logoUrlDark) &&
            (siteSettings?.seoConfig?.brandDisplayMode || 'logo_only') !== 'name_only' ? (
              <>
                <SmartBrandLogo
                  src={siteSettings?.logoUrl}
                  logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
                  logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
                  theme="dark"
                  alt={siteSettings?.siteName || 'Geniis'}
                  className="h-9 w-auto max-w-[165px] object-contain"
                />
                {(siteSettings?.seoConfig?.brandDisplayMode || 'logo_only') === 'logo_and_name' && (
                  <span className="font-display font-semibold text-sm text-white/90 truncate">
                    {siteSettings?.siteName || 'Geniis'}
                  </span>
                )}
              </>
            ) : (
              <span className="font-display font-semibold text-sm text-white/90">
                {siteSettings?.siteName || 'Geniis'} · Groupe Genuis Box
              </span>
            )}
          </div>
        </div>

        {/* Mobile compact overlay headline & trust strip */}
        <div className="lg:hidden relative z-10 px-4 pb-8 pt-4 text-white space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1 truncate">
              <Sparkles className="w-3 h-3 shrink-0 animate-holo-flicker" />
              Espace souverain privé
            </span>
            <div className="flex -space-x-1.5 shrink-0">
              {[
                '/images/avatar_exec_classic.webp',
                '/images/avatar_creative_studio.webp',
                '/images/avatar_global_heritage.webp',
                '/images/avatar_tutor_pedagogy.webp',
              ].map((src) => (
                <img
                  key={src}
                  src={src}
                  alt="Spécialiste métier"
                  width={24}
                  height={24}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover border border-slate-900 shadow-sm"
                />
              ))}
            </div>
          </div>
          <h2 className="font-display text-lg font-bold leading-tight text-balance">
            Dirigez tous les métiers du monde depuis votre poche.
          </h2>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-[10.5px] text-slate-100/95">
            <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
              <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
              Anti-fraude
            </span>
            <span className="opacity-40">·</span>
            <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
              <Lock className="w-3 h-3 text-sky-300 shrink-0" />
              OTP 6 chiffres &amp; 2FA
            </span>
          </div>
        </div>

        {/* Desktop full showcase copy */}
        <div className="hidden lg:block relative z-10 p-12 space-y-6 text-white max-w-xl">
          <div className="space-y-3 studio-enter delay-75">
            <p className="text-xs font-semibold text-sky-300 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 animate-holo-flicker" />
              Espace souverain pour entreprises et particuliers
            </p>
            <h2 className="font-display text-4xl font-bold leading-tight text-balance">
              Un bureau privé protégé pour diriger tous les métiers du monde.
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              Vérification e-mail anti-fraude à 6 chiffres, connexion Google / Facebook / X et double facteur
              TOTP intégré sans dépendance externe.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-white/15 text-xs text-slate-100 studio-enter delay-150">
            <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all duration-200 hover:-translate-y-0.5">
              <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5 animate-orbit-pulse" />
              <span>Bouclier anti-adresses jetables, factices & doublons</span>
            </div>
            <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all duration-200 hover:-translate-y-0.5">
              <Lock className="w-4 h-4 text-sky-300 shrink-0 mt-0.5 animate-orbit-pulse" />
              <span>Code OTP 6 chiffres cryptographique + 2FA TOTP interne</span>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2 studio-enter delay-200">
            <div className="flex -space-x-2">
              {[
                '/images/avatar_exec_classic.webp',
                '/images/avatar_creative_studio.webp',
                '/images/avatar_global_heritage.webp',
                '/images/avatar_tutor_pedagogy.webp',
              ].map((src) => (
                <img
                  key={src}
                  src={src}
                  alt="Spécialiste métier"
                  width={36}
                  height={36}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border-2 border-slate-900 shadow-md transition-transform duration-200 hover:-translate-y-1 hover:scale-110 hover:z-10 animate-holo-float"
                />
              ))}
            </div>
            <span className="text-xs text-slate-200">
              Tous les secteurs et métiers mondiaux inclus dès l’ouverture.
            </span>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Panel (native overlapping sheet on mobile) */}
      <div className="lg:col-span-6 relative z-20 -mt-5 lg:mt-0 rounded-t-3xl lg:rounded-none bg-slate-50 dark:bg-slate-950 shadow-[0_-10px_28px_-14px_rgba(15,23,42,0.35)] lg:shadow-none flex-1 flex flex-col justify-between px-4 sm:px-6 pt-5 pb-6 lg:px-14 lg:py-10 overflow-y-auto safe-pb">
        {/* Mobile Locale & Currency bar inside the sheet (high contrast, zero crowding) */}
        <div className="lg:hidden flex items-center justify-between gap-2 pb-3 mb-2 border-b border-slate-200/70 dark:border-slate-800/80">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {detectedCountryLabel ? `Langue & devise · ${detectedCountryLabel}` : 'Langue & devise'}
          </span>
          <LocaleCurrencySelector
            language={language}
            currency={currency}
            detectedCountryLabel={detectedCountryLabel}
            onChangeLanguage={onChangeLanguage}
            onChangeCurrency={onChangeCurrency}
            onResetAuto={onResetAuto}
            compact
          />
        </div>

        {/* Desktop Controls (hidden on mobile because unified bar is at top) */}
        <div className="hidden lg:flex items-center justify-end gap-2 studio-enter">
          <div className="flex items-center gap-2">
            <LocaleCurrencySelector
              language={language}
              currency={currency}
              detectedCountryLabel={detectedCountryLabel}
              onChangeLanguage={onChangeLanguage}
              onChangeCurrency={onChangeCurrency}
              onResetAuto={onResetAuto}
              compact
            />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Basculer thème clair ou sombre"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-200 active:scale-95"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div key={step} className="max-w-md w-full mx-auto lg:my-auto py-1 sm:py-4 lg:py-6 space-y-4 sm:space-y-5 studio-enter">
          {step === 'signup_otp' ? (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight">
                  Vérification de votre e-mail
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Saisissez le code de sécurité à 6 chiffres envoyé à{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {otpEmailMasked}
                  </span>.
                </p>
              </div>

              {otpPreviewCode && (
                <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="font-semibold">Code OTP (mode aperçu sans serveur SMTP configuré)</div>
                  <div className="font-mono-tabular text-lg font-bold tracking-widest">
                    {otpPreviewCode}
                  </div>
                </div>
              )}

              <form onSubmit={handleVerifySignupOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5">Code de vérification à 6 chiffres</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-4 py-3 text-center text-2xl tracking-[0.45em] font-mono-tabular font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}
                {message && (
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
                    {message}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || otpCode.length !== 6}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                >
                  {busy ? 'Validation en cours...' : 'Confirmer et ouvrir mon espace'}
                </button>
              </form>

              <div className="flex items-center justify-between text-xs pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('form');
                    setError(null);
                    setMessage(null);
                  }}
                  className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                >
                  ← Modifier l’adresse e-mail
                </button>
                <button
                  type="button"
                  disabled={busy || otpCooldown > 0}
                  onClick={handleResendSignupOtp}
                  className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-400 disabled:opacity-50 font-medium"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {otpCooldown > 0 ? `Renvoyer (${otpCooldown}s)` : 'Renvoyer un code'}
                </button>
              </div>
            </div>
          ) : step === 'two_factor' ? (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight">
                  Double authentification (2FA)
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  {twoFaMethod === 'totp'
                    ? 'Saisissez le code à 6 chiffres de votre application d’authentification (ou un code de secours).'
                    : 'Saisissez le code à 6 chiffres envoyé sur votre boîte e-mail.'}
                </p>
              </div>

              {otpPreviewCode && (
                <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
                  Code OTP 2FA (aperçu sans SMTP) :{' '}
                  <span className="font-mono-tabular font-bold">{otpPreviewCode}</span>
                </div>
              )}

              <form onSubmit={handleVerify2faLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Code à 6 chiffres ou code de secours
                  </label>
                  <input
                    type="text"
                    required
                    value={twoFaCode}
                    onChange={(e) => setTwoFaCode(e.target.value)}
                    placeholder="123456 ou XXXX-XXXX-XX"
                    className="w-full px-4 py-3 text-center text-lg tracking-widest font-mono-tabular font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || !twoFaCode.trim()}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold"
                >
                  {busy ? 'Vérification...' : 'Valider et accéder au tableau de bord'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setStep('form');
                  setError(null);
                }}
                className="text-xs text-slate-600 dark:text-slate-400 hover:underline"
              >
                ← Retour à la connexion
              </button>
            </div>
          ) : (
            <>
              <div>
                <h1 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight">
                  {mode === 'signup' ? 'Ouvrir votre espace privé' : 'Accéder à votre espace'}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Connexion protégée par vérification OTP à 6 chiffres et bouclier anti-fraude.
                </p>
              </div>

              <div className="relative flex p-1 rounded-xl bg-slate-200/75 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div
                  aria-hidden="true"
                  className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-white dark:bg-slate-800 shadow-xs transition-transform duration-200 ease-out ${
                    mode === 'signin' ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                    setMessage(null);
                  }}
                  className={`relative z-10 flex-1 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors duration-200 ${
                    mode === 'signup'
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span className="sm:hidden">Inscription</span>
                  <span className="hidden sm:inline">Inscription vérifiée</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setMessage(null);
                  }}
                  className={`relative z-10 flex-1 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors duration-200 ${
                    mode === 'signin'
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Connexion
                </button>
              </div>

              <form onSubmit={handleFormSubmit} className="space-y-3.5">
                {mode === 'signup' && (
                  <div className="space-y-3 studio-enter">
                    <div>
                      <label className="block text-xs font-medium mb-1">Nom complet ou raison sociale</label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ex. Aminata Diallo ou Groupe Horizon"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-500/20 transition-all duration-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-slate-400">
                        Tranche d’âge (optionnel · statistique anonyme)
                      </label>
                      <select
                        value={ageRange}
                        onChange={(e) => setAgeRange(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:border-sky-600"
                      >
                        <option value="">Non renseigné</option>
                        <option value="18-24 ans">18–24 ans</option>
                        <option value="25-34 ans">25–34 ans</option>
                        <option value="35-44 ans">35–44 ans</option>
                        <option value="45-54 ans">45–54 ans</option>
                        <option value="55+ ans">55 ans et plus</option>
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium mb-1">Adresse e-mail permanente</label>
                  <div className="relative group">
                    <Mail className="w-4 h-4 text-slate-400 group-focus-within:text-sky-600 dark:group-focus-within:text-sky-400 transition-colors absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setEmailSuggestion(null);
                      }}
                      placeholder="vous@entreprise.com"
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-500/20 transition-all duration-200"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Mot de passe</label>
                  <div className="relative group">
                    <KeyRound className="w-4 h-4 text-slate-400 group-focus-within:text-sky-600 dark:group-focus-within:text-sky-400 transition-colors absolute left-3 top-3" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="8 caractères minimum"
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-500/20 transition-all duration-200"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 space-y-2 studio-enter">
                    <p>{error}</p>
                    {oauthFallbackUrl && (
                      <a
                        href={oauthFallbackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-sky-700 text-white font-semibold hover:bg-sky-800"
                      >
                        Ouvrir la connexion OAuth dans un nouvel onglet →
                      </a>
                    )}
                    {emailSuggestion && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmail(emailSuggestion);
                          setEmailSuggestion(null);
                          setError(null);
                        }}
                        className="px-2.5 py-1 rounded bg-red-100 dark:bg-red-900/50 text-red-900 dark:text-red-100 font-semibold"
                      >
                        Utiliser « {emailSuggestion} »
                      </button>
                    )}
                  </div>
                )}
                {message && (
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 studio-enter">
                    {message}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="group relative overflow-hidden w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shadow-sm hover:shadow-md"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0 group-hover:opacity-100 animate-shimmer-sweep"
                  />
                  <span className="relative z-10 inline-flex items-center justify-center gap-2">
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    {busy
                      ? 'Vérification en cours...'
                      : mode === 'signup'
                        ? 'Recevoir mon code à 6 chiffres'
                        : 'Accéder au tableau de bord'}
                  </span>
                </button>
              </form>

              {/* Social OAuth Providers: Google, Facebook, X with Native Brand Colors */}
              <div className="space-y-2.5 pt-1">
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                  <span className="shrink mx-3 text-[11px] text-slate-500 dark:text-slate-400">
                    ou continuer avec
                  </span>
                  <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        id: 'google' as const,
                        label: 'Google',
                        icon: <GoogleBrandIcon />,
                        brandClasses:
                          'bg-white hover:bg-slate-50 text-slate-800 border-slate-300 hover:border-[#4285F4] dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-white dark:border-slate-700 dark:hover:border-[#4285F4] shadow-xs hover:shadow-[0_6px_18px_-6px_rgba(66,133,244,0.45)]',
                        accentBar: 'from-[#4285F4] via-[#EA4335] via-[#FBBC05] to-[#34A853]',
                      },
                      {
                        id: 'facebook' as const,
                        label: 'Facebook',
                        icon: <FacebookBrandIcon />,
                        brandClasses:
                          'bg-[#1877F2] hover:bg-[#166FE5] text-white border-[#1877F2] shadow-sm shadow-[#1877F2]/25 hover:shadow-[0_6px_18px_-4px_rgba(24,119,242,0.55)]',
                        accentBar: 'from-white/40 via-white/80 to-white/40',
                      },
                      {
                        id: 'x' as const,
                        label: 'X',
                        icon: <XBrandIcon />,
                        brandClasses:
                          'bg-[#0F1419] hover:bg-[#1C232A] text-white border-[#0F1419] dark:bg-white dark:hover:bg-slate-100 dark:text-[#0F1419] dark:border-white shadow-sm hover:shadow-[0_6px_18px_-4px_rgba(15,20,25,0.4)] dark:hover:shadow-[0_6px_18px_-4px_rgba(255,255,255,0.3)]',
                        accentBar: 'from-sky-400/50 via-white/70 to-sky-400/50',
                      },
                    ]
                  ).map((item) => {
                    const oauthList = Array.isArray(providersState?.oauthProviders)
                      ? providersState.oauthProviders
                      : [];
                    const enabled =
                      oauthList.find((p) => p.provider === item.id)?.enabled ||
                      (item.id === 'google' && Boolean(readiness?.supabaseAuthReady));
                    const isBusy = oauthBusy === item.id;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={oauthBusy !== null}
                        onClick={() => handleSocialOAuth(item.id)}
                        title={
                          enabled
                            ? `Se connecter avec ${item.label}`
                            : `${item.label} (en attente de configuration par l’administrateur)`
                        }
                        className={`group relative overflow-hidden py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap ${item.brandClasses}`}
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0 group-hover:opacity-100 animate-shimmer-sweep"
                        />
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r ${item.accentBar} opacity-0 group-hover:opacity-100 transition-opacity duration-200`}
                        />
                        <span className="relative z-10 inline-flex items-center gap-2">
                          {isBusy ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : item.icon}
                          <span>{isBusy ? 'Connexion...' : item.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Demo Accounts (Admin, Entreprise, Particulier) */}
              {Array.isArray(providersState?.demos) && providersState.demos.length > 0 && (
                <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span className="sm:hidden">Accès Démo (3 profils)</span>
                      <span className="hidden sm:inline">Accès Démo instantané (3 profils)</span>
                    </span>
                    <span className="hidden sm:inline text-[11px] text-slate-500">Gérable par l’Admin</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-1 gap-2">
                    {providersState.demos.map((demo) => {
                      const shortDemoLabel =
                        demo.demoKey === 'admin'
                          ? 'Admin'
                          : demo.demoKey === 'enterprise'
                            ? 'Entreprise'
                            : 'Particulier';
                      return (
                        <button
                          key={demo.demoKey}
                          type="button"
                          disabled={demoBusy !== null}
                          onClick={() => handleDemoLogin(demo.demoKey)}
                          className="group w-full p-2.5 rounded-xl sm:rounded-lg border border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-500 bg-slate-50 dark:bg-slate-950/60 hover:bg-sky-50/50 dark:hover:bg-sky-950/20 sm:text-left transition-all duration-200 sm:hover:-translate-y-0.5 active:scale-[0.98] flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1.5 sm:gap-3 studio-enter"
                        >
                          <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 min-w-0">
                            <div className="p-1.5 rounded-lg sm:rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0 transition-transform duration-200 group-hover:scale-110">
                              {demoIcon(demo.demoKey)}
                            </div>
                            <div className="min-w-0 text-center sm:text-left">
                              <div className="sm:hidden text-[11px] font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                {demoBusy === demo.demoKey ? '...' : shortDemoLabel}
                              </div>
                              <div className="hidden sm:block text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {demo.displayName}
                              </div>
                              <div className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {demo.roleLabel}
                              </div>
                            </div>
                          </div>
                          <span className="hidden sm:inline text-[11px] font-semibold text-sky-700 dark:text-sky-400 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5">
                            {demoBusy === demo.demoKey ? 'Ouverture...' : 'Entrer →'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {adminPasscodeModal.open && (
                    <div className="p-3 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/30 space-y-2.5 studio-enter">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {adminPasscodeModal.claimRequired
                            ? 'Définir le code secret Administrateur (1re ouverture)'
                            : 'Code d’accès Administrateur requis'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAdminPasscodeModal({ open: false, claimRequired: false, passcode: '' })}
                          className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        >
                          Fermer
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {adminPasscodeModal.claimRequired
                          ? 'Choisissez un code d’au moins 8 caractères qui protégera cet accès Démo Administrateur.'
                          : 'Saisissez votre code administrateur pour ouvrir le Back-Office.'}
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          minLength={8}
                          value={adminPasscodeModal.passcode}
                          onChange={(e) =>
                            setAdminPasscodeModal((prev) => ({ ...prev, passcode: e.target.value }))
                          }
                          placeholder="8 caractères minimum"
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:border-sky-600"
                        />
                        <button
                          type="button"
                          disabled={demoBusy === 'admin' || adminPasscodeModal.passcode.trim().length < 8}
                          onClick={() => void handleDemoLogin('admin', adminPasscodeModal.passcode.trim())}
                          className="px-3 py-1.5 rounded-md bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold shrink-0"
                        >
                          {demoBusy === 'admin' ? 'Validation...' : 'Valider'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!readiness?.supabaseAuthReady && (
                <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-[11px] text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Mode aperçu local actif
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void confirmAndRunAction(
                        {
                          title: 'Ouvrir l’espace en mode aperçu local',
                          description: 'Confirmez l’entrée rapide dans l’espace de démonstration local.',
                          successMessage: 'Espace aperçu ouvert.',
                        },
                        () => onSuccessOrPreview(true),
                      )
                    }
                    className="font-semibold underline shrink-0"
                  >
                    Accès rapide
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="max-w-md w-full mx-auto mt-5 lg:mt-0 pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 sm:gap-x-5 gap-y-1.5">
            <button type="button" onClick={() => onOpenLegal('legal')} className="hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap">
              {texts.legalNotice}
            </button>
            <span className="sm:hidden opacity-40">·</span>
            <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap">
              {texts.privacyPolicy}
            </button>
            <span className="sm:hidden opacity-40">·</span>
            <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-slate-900 dark:hover:text-slate-200 whitespace-nowrap">
              {texts.termsOfUse}
            </button>
          </div>
          <div className="text-center font-medium text-slate-600 dark:text-slate-300">
            {(() => {
              const copy =
                siteSettings?.renderedCopyright ||
                `© ${new Date().getFullYear()} ${siteSettings?.siteName || 'Geniis'}`;
              return /genuis box/i.test(copy)
                ? copy
                : `${copy} · Propriété du groupe Genuis Box · Développé par ${siteSettings?.developerCreditName || 'Genuis Box'}`;
            })()}
          </div>
        </div>
      </div>
    </div>
  );
};
