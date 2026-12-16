import React, { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Copy,
  Database,
  KeyRound,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AuthSecurityEventRecord,
  AuthSecuritySettings,
  CustomEmailDomainRule,
  DemoAccountRecord,
  DemoKey,
  EmailProviderConfigPublic,
  EmailProviderType,
  OAuthProviderConfigPublic,
  OAuthProviderId,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';

interface SecurityOverviewPayload {
  oauthConfigs: OAuthProviderConfigPublic[];
  emailProviders: EmailProviderConfigPublic[];
  settings: AuthSecuritySettings;
  demos: DemoAccountRecord[];
  domainRules: CustomEmailDomainRule[];
  securityEvents: AuthSecurityEventRecord[];
  migrationStatus: { ready: boolean; missingTables: string[] };
}

type ConsoleTab = 'demos' | 'oauth' | 'email_otp' | 'shield_2fa';

export const AdminSecurityConsole: React.FC<{
  organizationId: string;
  onRefreshWorkspace: () => Promise<void>;
}> = ({ organizationId, onRefreshWorkspace }) => {
  const [tab, setTab] = useState<ConsoleTab>('demos');
  const [overview, setOverview] = useState<SecurityOverviewPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Confirm permanent demo delete inline
  const [confirmDeleteDemo, setConfirmDeleteDemo] = useState<DemoKey | null>(null);

  // OAuth form drafts
  const [oauthDrafts, setOauthDrafts] = useState<
    Record<OAuthProviderId, { enabled: boolean; clientId: string; clientSecret: string; scopes: string }>
  >({
    google: { enabled: false, clientId: '', clientSecret: '', scopes: 'openid email profile' },
    facebook: { enabled: false, clientId: '', clientSecret: '', scopes: 'email public_profile' },
    x: { enabled: false, clientId: '', clientSecret: '', scopes: 'tweet.read users.read offline.access' },
  });

  // New / Custom Email Provider form
  const [providerType, setProviderType] = useState<EmailProviderType>('smtp');
  const [providerLabel, setProviderLabel] = useState('');
  const [fromEmail, setFromEmail] = useState('');
  const [fromName, setFromName] = useState('Geniis');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [providerSecret, setProviderSecret] = useState('');
  const [activateOnSave, setActivateOnSave] = useState(true);
  const [testRecipient, setTestRecipient] = useState('');

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<AuthSecuritySettings | null>(null);

  // Custom domain rule draft
  const [newRuleDomain, setNewRuleDomain] = useState('');
  const [newRuleAction, setNewRuleAction] = useState<'block' | 'allow'>('block');
  const [newRuleReason, setNewRuleReason] = useState('');

  async function loadSecurityOverview() {
    setError(null);
    try {
      const data = await apiFetch<SecurityOverviewPayload>(
        `/api/auth/admin/security-overview?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setOverview(data);
      setSettingsDraft(data.settings);
      setOauthDrafts((prev) => {
        const next = { ...prev };
        for (const cfg of data.oauthConfigs) {
          next[cfg.provider] = {
            enabled: cfg.enabled,
            clientId: cfg.clientId,
            clientSecret: '',
            scopes: cfg.scopes,
          };
        }
        return next;
      });
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur chargement console sécurité.');
    }
  }

  useEffect(() => {
    loadSecurityOverview();
  }, [organizationId]);

  async function handleDemoAction(
    demoKey: DemoKey,
    action: 'archive' | 'reactivate' | 'reset' | 'delete_permanent',
  ) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/auth/admin/demos/${demoKey}/action`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, action }),
      });
      setConfirmDeleteDemo(null);
      const labels = {
        archive: 'Compte démo archivé et masqué de l’écran de connexion (réversible).',
        reactivate: 'Compte démo réactivé et de nouveau accessible.',
        reset: 'Compte démo réinitialisé avec des données propres.',
        delete_permanent: 'Compte démo et ses données supprimés définitivement de la base.',
      };
      setNotice(labels[action]);
      await Promise.all([loadSecurityOverview(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur gestion compte démo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreAllDemos() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/auth/admin/demos/restore-all', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setConfirmDeleteDemo(null);
      setNotice('Les 3 comptes démo (Administrateur, Entreprise et Particulier) ont été remis en service.');
      await Promise.all([loadSecurityOverview(), onRefreshWorkspace()]);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la restauration des comptes démo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveOAuth(provider: OAuthProviderId) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const draft = oauthDrafts[provider];
      await apiFetch(`/api/auth/admin/oauth/${provider}`, {
        method: 'PUT',
        body: JSON.stringify({
          organizationId,
          enabled: draft.enabled,
          clientId: draft.clientId,
          clientSecret: draft.clientSecret || undefined,
          scopes: draft.scopes,
        }),
      });
      setNotice(`Clés ${provider.toUpperCase()} enregistrées et chiffrées côté serveur.`);
      await loadSecurityOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur sauvegarde clés OAuth.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddEmailProvider(e: React.FormEvent) {
    e.preventDefault();
    if (!providerLabel.trim() || !fromEmail.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/auth/admin/email-providers', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          providerType,
          label: providerLabel.trim(),
          fromEmail: fromEmail.trim(),
          fromName: fromName.trim(),
          smtpHost: providerType === 'smtp' ? smtpHost.trim() : undefined,
          smtpPort: providerType === 'smtp' ? Number(smtpPort || 587) : undefined,
          smtpSecure: providerType === 'smtp' ? smtpSecure : undefined,
          smtpUser: providerType === 'smtp' ? smtpUser.trim() : undefined,
          endpointUrl: providerType === 'custom_http' ? endpointUrl.trim() : undefined,
          secretValue: providerSecret.trim(),
          isActive: activateOnSave,
        }),
      });
      setProviderLabel('');
      setProviderSecret('');
      setNotice('Fournisseur e-mail OTP enregistré et chiffré.');
      await loadSecurityOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur ajout fournisseur e-mail.');
    } finally {
      setBusy(false);
    }
  }

  async function handleActivateProvider(id: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/auth/admin/email-providers/${id}/activate`, {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      setNotice('Fournisseur e-mail OTP actif basculé.');
      await loadSecurityOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur activation fournisseur.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTestEmailProvider(id: string) {
    if (!testRecipient.trim()) {
      setError('Saisissez une adresse e-mail de test ci-dessus avant de lancer le test.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; statusText: string }>(
        `/api/auth/admin/email-providers/${id}/test`,
        {
          method: 'POST',
          body: JSON.stringify({ organizationId, testEmail: testRecipient.trim() }),
        },
      );
      if (res.ok) setNotice(res.statusText);
      else setError(res.statusText);
      await loadSecurityOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Test d’envoi échoué.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteEmailProvider(id: string) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(
        `/api/auth/admin/email-providers/${id}?organizationId=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' },
      );
      await loadSecurityOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur suppression fournisseur.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings() {
    if (!settingsDraft) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/auth/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ organizationId, ...settingsDraft }),
      });
      setNotice('Paramètres OTP, Bouclier E-mail et Politique 2FA enregistrés.');
      await loadSecurityOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur enregistrement paramètres.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddDomainRule(e: React.FormEvent) {
    e.preventDefault();
    if (!newRuleDomain.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/auth/admin/domain-rules', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          domain: newRuleDomain.trim(),
          action: newRuleAction,
          reason: newRuleReason.trim() || undefined,
        }),
      });
      setNewRuleDomain('');
      setNewRuleReason('');
      await loadSecurityOverview();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur ajout règle de domaine.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteDomainRule(domain: string) {
    setBusy(true);
    try {
      await apiFetch(
        `/api/auth/admin/domain-rules/${encodeURIComponent(domain)}?organizationId=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' },
      );
      await loadSecurityOverview();
    } catch (err: any) {
      if (!isActionCancelled(err)) {
        setError(err?.message || 'Erreur suppression règle de domaine.');
      }
    } finally {
      setBusy(false);
    }
  }

  function copyText(text: string) {
    void confirmAndRunAction(
      {
        title: 'Copier l’URL de redirection',
        description: 'Confirmez la copie de cette URL de callback OAuth dans votre presse-papiers.',
        successMessage: 'URL de redirection copiée.',
      },
      async () => {
        await navigator.clipboard?.writeText(text);
        setNotice(`Copié : ${text}`);
      },
    );
  }

  if (!overview) {
    return (
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-500">
        Chargement du centre de gouvernance Identité, OTP, 2FA et Démos...
      </div>
    );
  }

  return (
    <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            Gouvernance Authentification, OTP 6 chiffres, Bouclier E-mail, 2FA & Démos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Contrôlez les clés sociales (Google, Facebook, X), le moteur OTP e-mail, le filtrage anti-fraude et le cycle de vie des comptes démo.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'demos' as const, label: 'Comptes Démo', icon: Users },
              { id: 'oauth' as const, label: 'Clés Google / FB / X', icon: KeyRound },
              { id: 'email_otp' as const, label: 'Moteur OTP & E-mails', icon: Mail },
              { id: 'shield_2fa' as const, label: 'Bouclier & 2FA', icon: Shield },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-sky-700 text-white'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {!overview.migrationStatus.ready && overview.migrationStatus.missingTables.length > 0 && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
          <div className="font-semibold flex items-center gap-1.5">
            <Database className="w-4 h-4 shrink-0" />
            Migration SQL 006 prête à être exécutée dans Supabase
          </div>
          <p>
            Les tables suivantes ne sont pas encore détectées dans votre projet Supabase ({overview.migrationStatus.missingTables.join(', ')}). Exécutez le fichier{' '}
            <span className="font-mono-tabular font-semibold">supabase/migrations/006_auth_otp_2fa_demo_security.sql</span> dans votre éditeur SQL Supabase pour activer la persistance totale sur disque ; en attendant, le stockage sécurisé en mémoire prend le relais.
          </p>
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: 3 DEMO ACCOUNTS LIFECYCLE */}
      {tab === 'demos' && (
        <div className="space-y-4">
          {overview.demos.some((d) => d.status !== 'active') && (
            <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-sky-900 dark:text-sky-200">
                Un ou plusieurs comptes démo sont actuellement masqués ou supprimés de l’écran de connexion.
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleRestoreAllDemos}
                className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Remettre les 3 comptes démo actifs
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {overview.demos.map((demo) => {
              const statusBadge =
                demo.status === 'active'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : demo.status === 'archived'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300';

              const statusLabel =
                demo.status === 'active'
                  ? 'Actif'
                  : demo.status === 'archived'
                    ? 'Archivé (masqué)'
                    : 'Supprimé de la base';

              return (
                <div
                  key={demo.demoKey}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {demo.displayName}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${statusBadge}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-sky-700 dark:text-sky-400">
                      {demo.roleLabel}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {demo.description}
                    </p>
                    <div className="text-[11px] font-mono-tabular text-slate-500">
                      {demo.demoEmail} · Réinit. : {demo.resetCount}
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap gap-1.5">
                      {demo.status === 'active' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDemoAction(demo.demoKey, 'archive')}
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <Archive className="w-3.5 h-3.5" /> Archiver
                        </button>
                      )}

                      {demo.status === 'archived' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDemoAction(demo.demoKey, 'reactivate')}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Réactiver
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDemoAction(demo.demoKey, 'reset')}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {demo.status === 'deleted' ? 'Recréer à neuf' : 'Réinitialiser'}
                      </button>
                    </div>

                    {demo.status !== 'deleted' && (
                      confirmDeleteDemo === demo.demoKey ? (
                        <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 space-y-2 text-[11px]">
                          <p className="font-semibold text-red-800 dark:text-red-300">
                            Supprimer définitivement ce compte démo et toutes ses données ?
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDemoAction(demo.demoKey, 'delete_permanent')}
                              className="flex-1 py-1 rounded bg-red-700 hover:bg-red-800 text-white font-semibold"
                            >
                              Confirmer suppression
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDemo(null)}
                              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                            >
                              Annuler
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteDemo(demo.demoKey)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Supprimer définitivement
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: OAUTH KEYS (GOOGLE, FACEBOOK, X) */}
      {tab === 'oauth' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {overview.oauthConfigs.map((cfg) => {
            const draft = oauthDrafts[cfg.provider];
            const title =
              cfg.provider === 'google'
                ? 'Google OAuth 2.0'
                : cfg.provider === 'facebook'
                  ? 'Facebook Login'
                  : 'X (Twitter) OAuth 2.0 PKCE';
            const callbackUrl = `${window.location.origin}/auth/callback/${cfg.provider}`;
            return (
              <div
                key={cfg.provider}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {title}
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(e) =>
                        setOauthDrafts((p) => ({
                          ...p,
                          [cfg.provider]: { ...p[cfg.provider], enabled: e.target.checked },
                        }))
                      }
                    />
                    <span className="font-medium">{draft.enabled ? 'Activé' : 'Désactivé'}</span>
                  </label>
                </div>

                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-[11px] text-slate-500">URL de redirection (Callback URI) :</div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-[11px] font-mono-tabular break-all text-slate-800 dark:text-slate-200">
                      {callbackUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText(callbackUrl)}
                      aria-label="Copier l'URL de callback"
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium mb-1">Client ID</label>
                  <input
                    type="text"
                    value={draft.clientId}
                    onChange={(e) =>
                      setOauthDrafts((p) => ({
                        ...p,
                        [cfg.provider]: { ...p[cfg.provider], clientId: e.target.value },
                      }))
                    }
                    placeholder="Client ID du fournisseur"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    Client Secret {cfg.hasSecret && `(enregistré : ${cfg.secretMasked})`}
                  </label>
                  <input
                    type="password"
                    value={draft.clientSecret}
                    onChange={(e) =>
                      setOauthDrafts((p) => ({
                        ...p,
                        [cfg.provider]: { ...p[cfg.provider], clientSecret: e.target.value },
                      }))
                    }
                    placeholder={cfg.hasSecret ? 'Laisser vide pour conserver le secret' : 'Collez le Client Secret'}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium mb-1">Scopes OAuth</label>
                  <input
                    type="text"
                    value={draft.scopes}
                    onChange={(e) =>
                      setOauthDrafts((p) => ({
                        ...p,
                        [cfg.provider]: { ...p[cfg.provider], scopes: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSaveOAuth(cfg.provider)}
                  className="w-full py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white font-semibold"
                >
                  Chiffrer et enregistrer
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: OTP ENGINE & MULTI-PROVIDER EMAIL DISPATCHER */}
      {tab === 'email_otp' && settingsDraft && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {/* Add / Switch Email Provider */}
          <div className="lg:col-span-6 space-y-4">
            <form
              onSubmit={handleAddEmailProvider}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Plus className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                Ajouter un fournisseur d’envoi réel d’e-mails OTP
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Type de fournisseur</label>
                  <select
                    value={providerType}
                    onChange={(e) => setProviderType(e.target.value as EmailProviderType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="smtp">Serveur SMTP (Gmail, OVH, Zoho, Pro)</option>
                    <option value="resend">Resend (API)</option>
                    <option value="brevo">Brevo / Sendinblue (API)</option>
                    <option value="sendgrid">SendGrid (API)</option>
                    <option value="custom_http">Autre fournisseur (Webhook HTTPS)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Nom de la configuration</label>
                  <input
                    type="text"
                    required
                    value={providerLabel}
                    onChange={(e) => setProviderLabel(e.target.value)}
                    placeholder="Ex. : SMTP Production / Resend"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium mb-1">E-mail expéditeur (From)</label>
                  <input
                    type="email"
                    required
                    value={fromEmail}
                    onChange={(e) => setFromEmail(e.target.value)}
                    placeholder="securite@votredomaine.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Nom expéditeur</label>
                  <input
                    type="text"
                    value={fromName}
                    onChange={(e) => setFromName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              {providerType === 'smtp' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium mb-1">Hôte SMTP</label>
                    <input
                      type="text"
                      value={smtpHost}
                      onChange={(e) => setSmtpHost(e.target.value)}
                      placeholder="smtp.gmail.com ou ssl0.ovh.net"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Port</label>
                    <input
                      type="number"
                      value={smtpPort}
                      onChange={(e) => setSmtpPort(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium mb-1">Utilisateur SMTP</label>
                    <input
                      type="text"
                      value={smtpUser}
                      onChange={(e) => setSmtpUser(e.target.value)}
                      placeholder="Identifiant SMTP"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <label className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      checked={smtpSecure}
                      onChange={(e) => setSmtpSecure(e.target.checked)}
                    />
                    TLS/SSL (465)
                  </label>
                </div>
              )}

              {providerType === 'custom_http' && (
                <div>
                  <label className="block text-[11px] font-medium mb-1">URL HTTPS du relais e-mail</label>
                  <input
                    type="url"
                    value={endpointUrl}
                    onChange={(e) => setEndpointUrl(e.target.value)}
                    placeholder="https://api.votre-relais.com/send-otp"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium mb-1">
                  {providerType === 'smtp' ? 'Mot de passe SMTP / App Password' : 'Clé API / Jeton Bearer'}
                </label>
                <input
                  type="password"
                  value={providerSecret}
                  onChange={(e) => setProviderSecret(e.target.value)}
                  placeholder="Chiffré en AES-256-GCM côté serveur"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                />
              </div>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={activateOnSave}
                  onChange={(e) => setActivateOnSave(e.target.checked)}
                />
                Définir comme fournisseur OTP actif immédiatement
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
              >
                Enregistrer ce fournisseur e-mail
              </button>
            </form>

            {/* Configured providers + Real Email Test */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="font-semibold text-sm">Fournisseurs enregistrés ({overview.emailProviders.length})</h4>
                <input
                  type="email"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="E-mail pour test réel"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              {overview.emailProviders.length === 0 ? (
                <p className="text-slate-500">
                  Aucun fournisseur e-mail configuré. Ajoutez votre serveur SMTP, Resend, Brevo ou autre ci-dessus pour envoyer les vrais codes à 6 chiffres.
                </p>
              ) : (
                <div className="space-y-2">
                  {overview.emailProviders.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold flex items-center gap-2">
                          <span>{p.label}</span>
                          <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                            {p.providerType}
                          </span>
                          {p.isActive && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold">
                              Actif
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {p.fromEmail} · Clé : {p.secretMasked || '—'}
                          {p.lastTestStatus && ` · ${p.lastTestStatus}`}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {!p.isActive && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleActivateProvider(p.id)}
                            className="px-2.5 py-1 rounded border border-sky-600 text-sky-700 dark:text-sky-400 font-medium"
                          >
                            Activer
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTestEmailProvider(p.id)}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                        >
                          Tester envoi
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteEmailProvider(p.id)}
                          className="px-2 py-1 rounded border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Hardened 6-Digit OTP Algorithm Parameters */}
          <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-4 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Lock className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              Paramètres du moteur OTP cryptographique à 6 chiffres
            </h3>
            <p className="text-slate-600 dark:text-slate-400">
              Les codes à 6 chiffres sont générés par CSPRNG et stockés uniquement sous forme de condensats HMAC-SHA256 salés (comparaison en temps constant, usage unique strict).
            </p>

            <div className="space-y-2.5">
              <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span>
                  Exiger un code OTP à 6 chiffres à l’inscription{' '}
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    (Obligatoire · toujours actif)
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={true}
                  disabled
                  aria-label="Vérification OTP obligatoire à l'inscription"
                />
              </label>
              <label className="flex items-center justify-between p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span>Exiger un code OTP e-mail à chaque connexion</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.otpRequiredOnLogin}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, otpRequiredOnLogin: e.target.checked })
                  }
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium mb-1">Expiration (minutes)</label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={settingsDraft.otpExpiryMinutes}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, otpExpiryMinutes: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Essais max par code</label>
                <input
                  type="number"
                  min={3}
                  max={10}
                  value={settingsDraft.otpMaxAttempts}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, otpMaxAttempts: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Délai renvoi (secondes)</label>
                <input
                  type="number"
                  min={30}
                  max={300}
                  value={settingsDraft.otpResendCooldownSeconds}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      otpResendCooldownSeconds: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Verrouillage abus (min)</label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={settingsDraft.otpLockoutMinutes}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, otpLockoutMinutes: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleSaveSettings}
              className="w-full py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
            >
              Sauvegarder la politique OTP
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: EMAIL SHIELD, 2FA POLICY & SECURITY EVENTS */}
      {tab === 'shield_2fa' && settingsDraft && (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-3">
              <h3 className="text-sm font-semibold">Bouclier Anti-E-mails & Politique 2FA</h3>
              {[
                {
                  key: 'blockDisposableEmails' as const,
                  label: 'Bloquer les e-mails jetables / temporaires (Yopmail, Mailinator, TempMail...)',
                },
                {
                  key: 'blockFakeAndTestEmails' as const,
                  label: 'Bloquer les e-mails de test, factices et motifs clavier (test@, fake@, example.com...)',
                },
                {
                  key: 'blockDuplicateCanonicalEmails' as const,
                  label: 'Bloquer les doubles comptes canoniques (+tag, points Gmail, alias googlemail)',
                },
                {
                  key: 'verifyMxRecords' as const,
                  label: 'Vérifier les enregistrements DNS / MX du domaine en temps réel',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={settingsDraft[item.key]}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, [item.key]: e.target.checked })
                    }
                  />
                </label>
              ))}

              <div className="pt-2">
                <label className="block text-[11px] font-medium mb-1">
                  Politique Double Facteur (2FA interne TOTP / E-mail) — Jamais imposée à l’Admin
                </label>
                <select
                  value={settingsDraft.twoFactorPolicy}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsDraft,
                      twoFactorPolicy: e.target.value as AuthSecuritySettings['twoFactorPolicy'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="optional">Optionnelle pour tous (Admin inclus)</option>
                  <option value="recommended">Recommandée dans les paramètres (Admin libre)</option>
                  <option value="required_non_admin">Renforcée utilisateurs (2FA toujours optionnelle pour l’Admin)</option>
                </select>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleSaveSettings}
                className="w-full py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold"
              >
                Appliquer la protection
              </button>
            </div>

            <div className="lg:col-span-6 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-semibold">Règles de domaines personnalisées (Blocage / Autorisation)</h3>
              <form onSubmit={handleAddDomainRule} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={newRuleDomain}
                  onChange={(e) => setNewRuleDomain(e.target.value)}
                  placeholder="domaine.com"
                  className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
                />
                <select
                  value={newRuleAction}
                  onChange={(e) => setNewRuleAction(e.target.value as 'block' | 'allow')}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="block">Bloquer</option>
                  <option value="allow">Autoriser</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 text-white font-semibold"
                >
                  Ajouter
                </button>
              </form>

              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {overview.domainRules.length === 0 ? (
                  <p className="text-slate-500">Aucune règle personnalisée ajoutée (la base intégrée de 300+ domaines jetables reste active).</p>
                ) : (
                  overview.domainRules.map((r) => (
                    <div
                      key={r.domain}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                    >
                      <div>
                        <span className="font-mono-tabular font-semibold">{r.domain}</span>{' '}
                        <span
                          className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            r.action === 'block'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {r.action === 'block' ? 'Bloqué' : 'Autorisé'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDomainRule(r.domain)}
                        className="text-red-600 hover:underline"
                      >
                        Retirer
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold">
              Journal de sécurité Authentification & Anti-Fraude ({overview.securityEvents.length})
            </h3>
            {overview.securityEvents.length === 0 ? (
              <p className="text-slate-500">Aucun événement de sécurité récent enregistré.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                      <th className="py-2 pr-3">Événement</th>
                      <th className="py-2 pr-3">E-mail (masqué)</th>
                      <th className="py-2 pr-3">Canal</th>
                      <th className="py-2 pr-3">Détail</th>
                      <th className="py-2">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {overview.securityEvents.slice(0, 20).map((ev) => (
                      <tr key={ev.id} className="text-[11px]">
                        <td className="py-2 pr-3 font-mono-tabular font-semibold">{ev.eventType}</td>
                        <td className="py-2 pr-3 font-mono-tabular">{ev.emailMasked || '—'}</td>
                        <td className="py-2 pr-3">{ev.provider || '—'}</td>
                        <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">{ev.riskReason || '—'}</td>
                        <td className="py-2 font-mono-tabular text-slate-500">
                          {new Date(ev.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
