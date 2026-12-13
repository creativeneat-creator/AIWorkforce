import React, { useState } from 'react';
import { Building2, CheckCircle2, KeyRound, LogOut, ShieldAlert } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type { IntegrationReadiness, Organization, UiMode } from '../shared/types';
import { apiFetch, getSupabaseBrowserClient } from '../lib/supabaseClient';

interface SettingsViewProps {
  uiMode: UiMode;
  readiness: IntegrationReadiness;
  organizations: Organization[];
  activeOrganization: Organization;
  authUser: User | null;
  onSelectOrganization: (orgId: string) => void;
  onRefresh: () => Promise<void>;
}

const CAPABILITIES_SUMMARY = [
  { area: 'Socle & Confidentialité', title: 'Espaces cloisonnés, double sécurité et coffre documentaire chiffré', state: 'Actif' },
  { area: 'Studio des Équipes', title: 'Création d’agents, organigramme complet, métiers du monde & avatars', state: 'Actif' },
  { area: 'Pédagogie & Classe', title: 'Répétiteur scolaire multimodal & assistant enseignant avec barèmes', state: 'Actif' },
  { area: 'Studios & Appareils', title: 'Exports PDF/Word/Excel/PPT/Audio, audit web, atelier code & procédures', state: 'Actif' },
  { area: 'Réseau & Facturation', title: 'Bibliothèque partagée, modèles externes, abonnements multi-devises', state: 'Actif' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  uiMode,
  readiness,
  organizations,
  activeOrganization,
  authUser,
  onSelectOrganization,
  onRefresh,
}) => {
  const [orgName, setOrgName] = useState('');
  const [sector, setSector] = useState('Agence / Services');
  const [country, setCountry] = useState('FR');
  const [currency, setCurrency] = useState('EUR');
  const [timezone, setTimezone] = useState('Europe/Paris');
  const [creatingOrg, setCreatingOrg] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [mfaQrSvg, setMfaQrSvg] = useState<string | null>(null);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaStatus, setMfaStatus] = useState<string | null>(null);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!orgName.trim()) return;
    setCreatingOrg(true);
    try {
      const res = await apiFetch<{ organization: Organization }>('/api/organizations', {
        method: 'POST',
        body: JSON.stringify({ name: orgName.trim(), sector, country, currency, timezone }),
      });
      setOrgName('');
      await onRefresh();
      onSelectOrganization(res.organization.id);
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleEmailSignIn(mode: 'signin' | 'signup') {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    setAuthErr(null);
    setAuthMsg(null);
    if (mode === 'signin') {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) setAuthErr(error.message);
      else setAuthMsg('Connexion vérifiée.');
    } else {
      const { error } = await client.auth.signUp({ email, password });
      if (error) setAuthErr(error.message);
      else setAuthMsg('Compte créé. Vérifiez votre boîte mail si la confirmation est activée.');
    }
  }

  async function handleGoogleAuth() {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    setAuthErr(null);
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) setAuthErr(error.message);
  }

  async function handleSignOut() {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    await client.auth.signOut();
    setAuthMsg('Session fermée.');
  }

  async function handleEnrollMfa() {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    setAuthErr(null);
    setMfaStatus(null);
    const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp' });
    if (error) {
      setAuthErr(error.message);
      return;
    }
    setMfaFactorId(data.id);
    setMfaQrSvg(data.totp.qr_code);
    setMfaStatus('Scannez ce QR Code dans votre application d’authentification puis saisissez le code à 6 chiffres.');
  }

  async function handleVerifyMfa() {
    const client = getSupabaseBrowserClient();
    if (!client || !mfaFactorId || !mfaCode.trim()) return;
    setAuthErr(null);
    const { error } = await client.auth.mfa.challengeAndVerify({
      factorId: mfaFactorId,
      code: mfaCode.trim(),
    });
    if (error) {
      setAuthErr(error.message);
    } else {
      setMfaQrSvg(null);
      setMfaCode('');
      setMfaStatus('Double sécurité activée et vérifiée.');
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Organisations, sécurité du compte et état des services'
            : 'Gestion des espaces isolés, double sécurité et disponibilité'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Gérez vos organisations ou foyers, activez la double protection et consultez l’état de vos services.
        </p>
      </div>

      {/* Account & 2FA Section */}
      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Identité et double sécurité du compte
            </h2>
          </div>
          <span
            className={`text-xs font-medium ${
              readiness.supabaseAuthReady
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {readiness.supabaseAuthReady ? 'Portail actif' : 'En attente d’activation'}
          </span>
        </div>

        {!readiness.supabaseAuthReady ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Le service d’authentification permanente est en attente de finalisation par l’administrateur de la plateforme. Votre session locale reste utilisable entre-temps.
          </p>
        ) : authUser ? (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Connecté : {authUser.email}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                  Référence compte : {authUser.id}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleEnrollMfa}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-sky-700 text-sky-800 dark:text-sky-300 dark:border-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/30"
                >
                  Activer la double sécurité (2FA)
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" /> Se déconnecter
                </button>
              </div>
            </div>
            {mfaStatus && <p className="text-xs text-emerald-700 dark:text-emerald-400">{mfaStatus}</p>}
            {authErr && <p className="text-xs text-red-600 dark:text-red-400">{authErr}</p>}
            {mfaQrSvg && (
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-4">
                <img
                  src={mfaQrSvg}
                  alt="Code QR de double sécurité"
                  className="w-32 h-32 rounded bg-white p-1 border border-slate-200"
                />
                <div className="space-y-2 flex-1">
                  <input
                    type="text"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="Code à 6 chiffres"
                    className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyMfa}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 text-white"
                  >
                    Valider le code de sécurité
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Adresse email"
                className="px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mot de passe"
                className="px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            {authErr && <p className="text-xs text-red-600 dark:text-red-400">{authErr}</p>}
            {authMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{authMsg}</p>}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleEmailSignIn('signin')}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 text-white"
              >
                Connexion email
              </button>
              <button
                type="button"
                onClick={() => handleEmailSignIn('signup')}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Créer un compte
              </button>
              <button
                type="button"
                onClick={handleGoogleAuth}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Continuer avec Google
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Isolated Organizations */}
      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        <div className="flex items-center gap-2.5">
          <Building2 className="w-5 h-5 text-sky-700 dark:text-sky-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Vos espaces de travail isolés ({organizations.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {organizations.map((org) => {
            const active = org.id === activeOrganization.id;
            return (
              <button
                key={org.id}
                type="button"
                onClick={() => onSelectOrganization(org.id)}
                className={`p-4 rounded-lg border text-left transition-colors ${
                  active
                    ? 'border-sky-600 bg-sky-50/60 dark:bg-sky-950/30 dark:border-sky-500'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="font-medium text-sm text-slate-900 dark:text-slate-100">
                  {org.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {org.sector} · {org.country} · {org.currency} · {org.planTier}
                </div>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleCreateOrg} className="grid grid-cols-1 md:grid-cols-5 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <input
            type="text"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            placeholder="Nom nouvelle organisation ou foyer"
            className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            placeholder="Secteur"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Pays (FR, BJ, CA...)"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={creatingOrg || !orgName.trim()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white whitespace-nowrap"
          >
            {creatingOrg ? 'Création...' : 'Créer l’espace'}
          </button>
        </form>
      </div>

      {/* Service Availability & Capabilities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            État des services de sécurité et de sauvegarde
          </h2>
          <div className="space-y-2 text-xs">
            {[
              { label: 'Moteur d’intelligence opérationnelle', ok: readiness.geminiReady },
              { label: 'Portail d’authentification sécurisé', ok: readiness.supabaseAuthReady },
              { label: 'Sauvegarde cloud chiffrée permanente', ok: readiness.supabaseDbReady },
              { label: 'Coffre-fort documentaire (Médias & PDF)', ok: readiness.r2StorageReady },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <span className="font-medium text-slate-700 dark:text-slate-300">{item.label}</span>
                <span className={item.ok ? 'text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1' : 'text-amber-700 dark:text-amber-400 inline-flex items-center gap-1'}>
                  {item.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                  {item.ok ? 'Actif' : 'En attente'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Périmètre fonctionnel de votre plateforme
          </h2>
          <div className="space-y-2.5">
            {CAPABILITIES_SUMMARY.map((item) => (
              <div key={item.area} className="flex items-start justify-between gap-3 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{item.area}</div>
                  <div className="text-slate-600 dark:text-slate-400">{item.title}</div>
                </div>
                <span className="font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                  {item.state}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
