import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { IntegrationReadiness, SupportedLanguage, ThemeMode } from '../shared/types';
import { getSupabaseBrowserClient } from '../lib/supabaseClient';
import { getUiTexts } from '../lib/i18n';
import type { SupportedCurrency } from '../lib/localeCurrency';
import { LocaleCurrencySelector } from './LocaleCurrencySelector';
import type { LegalDocTab } from './LegalPagesView';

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
  onSuccessOrPreview: (previewMode?: boolean) => void;
}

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
  onSuccessOrPreview,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const authServiceReady = Boolean(readiness?.supabaseAuthReady);
  const texts = getUiTexts(language, 'simple');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError('Le service d’authentification est momentanément indisponible. Réessayez ou utilisez l’accès temporaire.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: err } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() || undefined },
          },
        });
        if (err) throw err;
        if (data.session) {
          onSuccessOrPreview(false);
        } else {
          setMessage('Compte créé. Vérifiez votre boîte e-mail pour confirmer votre adresse puis connectez-vous.');
          setMode('signin');
        }
      } else {
        const { error: err } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (err) throw err;
        onSuccessOrPreview(false);
      }
    } catch (err: any) {
      setError(err?.message || 'Impossible de valider vos identifiants.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    const client = getSupabaseBrowserClient();
    if (!client) return;
    await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Creative Architectural Showcase */}
      <div className="lg:col-span-6 relative min-h-[300px] lg:min-h-screen bg-slate-900 overflow-hidden flex flex-col justify-between">
        <img
          src="/src/assets/images/ai_auth_command_1797196759487.jpg"
          alt="Poste de commandement souverain privé supervisant les départements IA et la gouvernance globale de l'entreprise"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-slate-950/30" />

        <div className="relative z-10 p-8 lg:p-12 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 backdrop-blur text-xs font-semibold text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {texts.homeSite}
          </button>
          <span className="font-display font-semibold text-sm text-white/90">
            Universal AI Workforce
          </span>
        </div>

        <div className="relative z-10 p-8 lg:p-12 space-y-6 text-white max-w-xl">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-sky-300">
              Espace souverain pour entreprises et particuliers
            </p>
            <h2
              className="font-display text-2xl lg:text-4xl font-bold leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Un bureau privé pour diriger tous les métiers du monde.
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              Dès votre connexion, accédez à votre tableau de bord vierge prêt à accueillir vos équipes,
              vos documents chiffrés et vos missions sous validation humaine.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-white/15 text-xs text-slate-100">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>Isolation hermétique et coffre documentaire chiffré</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>Zéro revente de données · Double protection disponible</span>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <div className="flex -space-x-2">
              {[
                '/src/assets/images/avatar_exec_classic_1797192275768.jpg',
                '/src/assets/images/avatar_creative_studio_1797192275289.jpg',
                '/src/assets/images/avatar_global_heritage_1797192277674.jpg',
                '/src/assets/images/avatar_tutor_pedagogy_1797192276921.jpg',
              ].map((src) => (
                <img
                  key={src}
                  src={src}
                  alt="Spécialiste métier"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border-2 border-slate-900"
                />
              ))}
            </div>
            <span className="text-xs text-slate-200">
              Tous les secteurs et métiers mondiaux inclus dès l’ouverture.
            </span>
          </div>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="lg:col-span-6 flex flex-col justify-between px-6 py-8 lg:px-14 lg:py-12">
        <div className="flex items-center justify-end gap-2">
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
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="max-w-md w-full mx-auto my-auto py-8 space-y-6">
          <div>
            <h1 className="font-display text-2xl lg:text-3xl font-bold tracking-tight">
              {mode === 'signup' ? 'Ouvrir votre espace privé' : 'Accéder à votre espace'}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Retrouvez vos équipes, vos métiers personnalisés et vos fichiers protégés.
            </p>
          </div>

          <div className="flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'signup'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Inscription
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'signin'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Connexion
            </button>
          </div>

          {!authServiceReady && (
            <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 space-y-2.5">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Activation du service de connexion en cours
              </div>
              <p className="leading-relaxed">
                L’administrateur de la plateforme finalise la liaison du portail d’identification. Vous pouvez ouvrir
                dès maintenant un espace de travail local vierge.
              </p>
              <button
                type="button"
                onClick={() => onSuccessOrPreview(true)}
                className="w-full py-2.5 px-3 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold hover:bg-slate-800 dark:hover:bg-sky-600 transition-colors"
              >
                Ouvrir mon espace de travail
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium mb-1.5">Nom complet ou raison sociale</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex. Aminata Diallo ou Groupe Horizon"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1.5">Adresse e-mail</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@entreprise.com"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5">Mot de passe</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6 caractères minimum"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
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
              disabled={busy || !authServiceReady}
              className="w-full py-2.5 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              {busy
                ? 'Vérification en cours...'
                : mode === 'signup'
                  ? 'Créer mon compte sécurisé'
                  : 'Accéder au tableau de bord'}
            </button>
          </form>

          {authServiceReady && (
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
            >
              Continuer avec Google
            </button>
          )}
        </div>

        <div className="max-w-md w-full mx-auto pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-slate-500 dark:text-slate-400">
          <button type="button" onClick={() => onOpenLegal('legal')} className="hover:text-slate-900 dark:hover:text-slate-200">
            {texts.legalNotice}
          </button>
          <button type="button" onClick={() => onOpenLegal('privacy')} className="hover:text-slate-900 dark:hover:text-slate-200">
            {texts.privacyPolicy}
          </button>
          <button type="button" onClick={() => onOpenLegal('terms')} className="hover:text-slate-900 dark:hover:text-slate-200">
            {texts.termsOfUse}
          </button>
        </div>
      </div>
    </div>
  );
};
