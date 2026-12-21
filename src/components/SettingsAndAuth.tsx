import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  Globe2,
  KeyRound,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
  UserCircle2,
  Users,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type {
  AgentRecord,
  AgentSchedule,
  IntegrationReadiness,
  Organization,
  PermissionPolicy,
  ProfessionDefinition,
  UiMode,
  UserTwoFactorStatus,
} from '../shared/types';
import {
  apiFetch,
  getPlatformSessionToken,
  getSupabaseBrowserClient,
  isActionCancelled,
  setPlatformSessionToken,
} from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { CountrySelect } from './CountrySelect';
import { WhatsAdsStorefrontButton } from './WhatsAdsStorefrontButton';
import { UserProfileSettingsTab } from './UserProfileSettingsTab';
import { TeamAndAiWorkforceTab } from './TeamAndAiWorkforceTab';
import { BusinessNetworkSettingsTab } from './BusinessNetworkSettingsTab';

export type SettingsTabId = 'org_security' | 'profile' | 'team' | 'network_visibility';

interface SettingsViewProps {
  uiMode: UiMode;
  readiness: IntegrationReadiness;
  organizations: Organization[];
  activeOrganization: Organization;
  authUser: User | null;
  platformUserEmail?: string | null;
  agents?: AgentRecord[];
  professions?: ProfessionDefinition[];
  schedules?: AgentSchedule[];
  permissions?: PermissionPolicy[];
  initialTab?: SettingsTabId;
  prefillDemandQuery?: string;
  onSelectOrganization: (orgId: string) => void;
  onRefresh: () => Promise<void>;
  onNavigateToWorkforce?: () => void;
  onOpenAgentDesk?: (agentId: string) => void;
  onOpenProPage?: (slug: string) => void;
  onOpenExplorer?: () => void;
  onSignedOut?: () => void;
}

const CAPABILITIES_SUMMARY = [
  { area: 'Socle & Confidentialité', title: 'Espaces cloisonnés, double sécurité interne et coffre documentaire chiffré', state: 'Actif' },
  { area: 'Authentification & Anti-Fraude', title: 'Google / Facebook / X, OTP 6 chiffres cryptographique et bouclier e-mails', state: 'Actif' },
  { area: 'Studio des Équipes', title: 'Création d’agents, organigramme complet, métiers du monde & avatars', state: 'Actif' },
  { area: 'Pédagogie & Classe', title: 'Répétiteur scolaire multimodal, explication pédagogique des cours & assistant enseignant avec barèmes', state: 'Actif' },
  { area: 'Studios & Appareils', title: 'Équipe de tournage et de production, exports PDF/Word/Excel/PPT/Audio, audit web, atelier code & procédures', state: 'Actif' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  uiMode,
  readiness,
  organizations,
  activeOrganization,
  authUser,
  platformUserEmail,
  agents = [],
  professions = [],
  schedules = [],
  permissions = [],
  initialTab = 'org_security',
  prefillDemandQuery = '',
  onSelectOrganization,
  onRefresh,
  onNavigateToWorkforce,
  onOpenAgentDesk,
  onOpenProPage,
  onOpenExplorer,
  onSignedOut,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [orgName, setOrgName] = useState('');
  const [sector, setSector] = useState('Agence / Services');
  const [country, setCountry] = useState('FR');
  const [currency, setCurrency] = useState('EUR');
  const [timezone, setTimezone] = useState('Europe/Paris');
  const [creatingOrg, setCreatingOrg] = useState(false);

  const [authErr, setAuthErr] = useState<string | null>(null);
  const [twoFaStatus, setTwoFaStatus] = useState<UserTwoFactorStatus | null>(null);
  const [mfaQrDataUrl, setMfaQrDataUrl] = useState<string | null>(null);
  const [mfaManualSecret, setMfaManualSecret] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaStatusMsg, setMfaStatusMsg] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableCode, setDisableCode] = useState('');

  const effectiveEmail = platformUserEmail || authUser?.email || 'session@locale.privee';

  async function loadTwoFactorStatus() {
    try {
      const status = await apiFetch<UserTwoFactorStatus>('/api/auth/2fa/status');
      setTwoFaStatus(status);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadTwoFactorStatus();
  }, [activeOrganization.id]);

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
    } catch (err: any) {
      if (!isActionCancelled(err)) {
        setAuthErr(err?.message || 'Impossible de créer l’espace.');
      }
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleSignOut() {
    await confirmAndRunAction(
      {
        title: 'Se déconnecter',
        description: 'Confirmez votre déconnexion de l’espace de travail.',
        confirmLabel: 'Se déconnecter',
        tone: 'danger',
        successMessage: 'Vous êtes déconnecté.',
      },
      async () => {
        setPlatformSessionToken(null);
        const client = getSupabaseBrowserClient();
        if (client) {
          await client.auth.signOut().catch(() => null);
        }
        if (onSignedOut) onSignedOut();
      },
    );
  }

  async function handleSetupTotp() {
    setAuthErr(null);
    setMfaStatusMsg(null);
    setRecoveryCodes(null);
    try {
      const data = await apiFetch<{ secretBase32: string; qrDataUrl: string }>('/api/auth/2fa/totp/setup', {
        method: 'POST',
      });
      setMfaQrDataUrl(data.qrDataUrl);
      setMfaManualSecret(data.secretBase32);
      setMfaStatusMsg('Scannez ce QR Code dans Google Authenticator, Authy, 1Password ou Apple Passwords puis validez avec le code à 6 chiffres.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setAuthErr(err?.message || 'Erreur initialisation 2FA.');
    }
  }

  async function handleConfirmTotp() {
    if (!mfaCode.trim()) return;
    setAuthErr(null);
    try {
      const res = await apiFetch<{ enabled: boolean; recoveryCodes: string[] }>('/api/auth/2fa/totp/confirm', {
        method: 'POST',
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      setMfaQrDataUrl(null);
      setMfaManualSecret(null);
      setMfaCode('');
      setRecoveryCodes(res.recoveryCodes);
      setMfaStatusMsg('Authentification à double facteur (TOTP) activée avec succès.');
      await loadTwoFactorStatus();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setAuthErr(err?.message || 'Code TOTP invalide.');
    }
  }

  async function handleEnableEmail2fa() {
    setAuthErr(null);
    setMfaStatusMsg(null);
    try {
      const res = await apiFetch<{ enabled: boolean; recoveryCodes: string[] }>('/api/auth/2fa/email/enable', {
        method: 'POST',
      });
      setMfaQrDataUrl(null);
      setRecoveryCodes(res.recoveryCodes);
      setMfaStatusMsg('Double facteur par OTP E-mail activé.');
      await loadTwoFactorStatus();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setAuthErr(err?.message || 'Erreur activation 2FA e-mail.');
    }
  }

  async function handleDisable2fa() {
    setAuthErr(null);
    setMfaStatusMsg(null);
    try {
      await apiFetch('/api/auth/2fa/disable', {
        method: 'POST',
        body: JSON.stringify({ code: disableCode.trim() || undefined }),
      });
      setDisableCode('');
      setRecoveryCodes(null);
      setMfaStatusMsg('Double facteur désactivé.');
      await loadTwoFactorStatus();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setAuthErr(err?.message || 'Impossible de désactiver la 2FA.');
    }
  }

  const isAuthenticated = Boolean(authUser || getPlatformSessionToken() || platformUserEmail);

  const settingsTabs: {
    id: SettingsTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'org_security', label: 'Organisations & Sécurité (2FA)', icon: ShieldCheck },
    { id: 'profile', label: 'Mon Profil & Identité', icon: UserCircle2 },
    { id: 'network_visibility', label: 'Visibilité & Demandes', icon: Globe2 },
    { id: 'team', label: `Studio d’équipe (${agents.filter((a) => a.status !== 'archived').length})`, icon: Users },
  ];

  return (
    <div className="space-y-6 studio-enter">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          {uiMode === 'simple'
            ? 'Organisations, Profil, Équipe & Sécurité'
            : 'Gestion des espaces isolés, Profil Utilisateur, Équipes & 2FA interne'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configurez votre identité complète (avatar, nom, contact, mot de passe), gérez vos collaborateurs humains et tout le personnel IA, ainsi que vos organisations et la sécurité 2FA.
        </p>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
        {settingsTabs.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'profile' && (
        <UserProfileSettingsTab
          currentEmail={effectiveEmail}
          onProfileUpdated={() => {
            void onRefresh();
          }}
        />
      )}

      {activeTab === 'team' && (
        <TeamAndAiWorkforceTab
          organizationId={activeOrganization.id}
          organizationName={activeOrganization.name}
          country={activeOrganization.country}
          agents={agents}
          professions={professions}
          schedules={schedules}
          permissions={permissions}
          onRefreshWorkspace={onRefresh}
          onNavigateToWorkforce={onNavigateToWorkforce}
          onOpenAgentDesk={onOpenAgentDesk}
        />
      )}

      {activeTab === 'network_visibility' && (
        <BusinessNetworkSettingsTab
          organization={activeOrganization}
          prefillDemandQuery={prefillDemandQuery}
          onOpenProPage={onOpenProPage}
          onOpenExplorer={onOpenExplorer}
        />
      )}

      {activeTab === 'org_security' && (
        <div className="space-y-8">
      {/* Account & Internal 2FA Section */}
      <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Identité et Double Facteur Interne (2FA)
            </h2>
          </div>
          <span
            className={`text-xs font-medium inline-flex items-center gap-1 ${
              twoFaStatus?.enabled
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            {twoFaStatus?.enabled
              ? `2FA Active (${twoFaStatus.method === 'totp' ? 'Application TOTP' : 'OTP E-mail'})`
              : twoFaStatus?.isPlatformAdmin
                ? '2FA Désactivée (Optionnelle pour Admin)'
                : '2FA Désactivée (Optionnelle)'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Compte actif : {effectiveEmail}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {twoFaStatus?.enabled
                ? `Codes de secours restants : ${twoFaStatus.recoveryCodesRemaining}`
                : 'Activez la protection à 2 facteurs par application TOTP (RFC 6238) ou code e-mail 6 chiffres.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!twoFaStatus?.enabled ? (
              <>
                <button
                  type="button"
                  onClick={handleSetupTotp}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 text-white"
                >
                  Configurer App 2FA (QR Code)
                </button>
                <button
                  type="button"
                  onClick={handleEnableEmail2fa}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-sky-700 text-sky-800 dark:text-sky-300 dark:border-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/30 inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" /> Activer 2FA par E-mail
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                {twoFaStatus.method === 'totp' && (
                  <input
                    type="text"
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value)}
                    placeholder="Code TOTP ou secours"
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                )}
                <button
                  type="button"
                  onClick={handleDisable2fa}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  Désactiver la 2FA
                </button>
              </div>
            )}

            {isAuthenticated && (
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> Se déconnecter
              </button>
            )}
          </div>
        </div>

        {mfaStatusMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{mfaStatusMsg}</p>}
        {authErr && <p className="text-xs text-red-600 dark:text-red-400">{authErr}</p>}

        {mfaQrDataUrl && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-5 bg-slate-50 dark:bg-slate-950/40">
            <img
              src={mfaQrDataUrl}
              alt="Code QR TOTP 2FA"
              className="w-36 h-36 rounded-lg bg-white p-1.5 border border-slate-200 shrink-0"
            />
            <div className="space-y-2.5 flex-1 w-full">
              {mfaManualSecret && (
                <div className="text-xs">
                  <span className="text-slate-500">Clé manuelle Base32 :</span>{' '}
                  <code className="font-mono-tabular font-semibold bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                    {mfaManualSecret}
                  </code>
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Code à 6 chiffres"
                  className="flex-1 px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={handleConfirmTotp}
                  disabled={mfaCode.length !== 6}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
                >
                  Activer et générer secours
                </button>
              </div>
            </div>
          </div>
        )}

        {recoveryCodes && recoveryCodes.length > 0 && (
          <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Codes de secours à usage unique (enregistrez-les maintenant, ils ne seront plus affichés)
              </span>
              <button
                type="button"
                onClick={() =>
                  void confirmAndRunAction(
                    {
                      title: 'Copier les codes de secours',
                      description: 'Confirmez la copie de vos codes de secours 2FA dans le presse-papiers.',
                      successMessage: 'Codes de secours copiés.',
                    },
                    async () => {
                      await navigator.clipboard?.writeText(recoveryCodes.join('\n'));
                    },
                  )
                }
                className="text-xs font-semibold inline-flex items-center gap-1 text-amber-900 dark:text-amber-200 hover:underline"
              >
                <Copy className="w-3.5 h-3.5" /> Copier
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {recoveryCodes.map((c) => (
                <code
                  key={c}
                  className="px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 text-xs font-mono-tabular text-center font-semibold"
                >
                  {c}
                </code>
              ))}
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
              <div
                key={org.id}
                className={`p-4 rounded-lg border transition-colors flex flex-col justify-between gap-3 ${
                  active
                    ? 'border-sky-600 bg-sky-50/60 dark:bg-sky-950/30 dark:border-sky-500'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (org.id === activeOrganization.id) return;
                    void confirmAndRunAction(
                      {
                        title: `Changer vers « ${org.name} »`,
                        description: 'Confirmez le basculement vers cet espace de travail isolé.',
                        successMessage: `Espace actif : ${org.name}.`,
                      },
                      () => onSelectOrganization(org.id),
                    );
                  }}
                  className="text-left w-full"
                >
                  <div className="font-medium text-sm text-slate-900 dark:text-slate-100">
                    {org.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {org.sector} · {org.country} · {org.currency} · {org.planTier}
                  </div>
                </button>
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
                  <WhatsAdsStorefrontButton
                    organizationId={org.id}
                    geniisBusinessId={org.id}
                    businessName={org.name}
                    category={org.sector}
                    countryCode={org.country}
                    currency={org.currency}
                    compact
                  />
                </div>
              </div>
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
          <CountrySelect
            value={country}
            onChange={setCountry}
            showCurrency={false}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
      )}
    </div>
  );
};
