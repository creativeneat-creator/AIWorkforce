import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  GraduationCap,
  KeyRound,
  Loader2,
  Phone,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AdminAntiAbuseRadarPayload,
  AntiAbuseGlobalConfig,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';

interface AdminAntiAbuseRadarTabProps {
  organizationId: string;
}

export const AdminAntiAbuseRadarTab: React.FC<AdminAntiAbuseRadarTabProps> = ({
  organizationId,
}) => {
  const [radar, setRadar] = useState<AdminAntiAbuseRadarPayload | null>(null);
  const [configDraft, setConfigDraft] = useState<AntiAbuseGlobalConfig | null>(null);
  const [twilioAccountSid, setTwilioAccountSid] = useState('');
  const [twilioAuthToken, setTwilioAuthToken] = useState('');
  const [twilioFromNumber, setTwilioFromNumber] = useState('');
  const [twilioVerifySid, setTwilioVerifySid] = useState('');
  const [whitelistNotes, setWhitelistNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function syncPayload(data: AdminAntiAbuseRadarPayload) {
    setRadar(data);
    setConfigDraft(data.config);
    setTwilioFromNumber(data.twilio.fromNumber || '');
  }

  async function loadRadar() {
    setError(null);
    try {
      const data = await apiFetch<AdminAntiAbuseRadarPayload>(
        `/api/admin/anti-abuse?organizationId=${encodeURIComponent(organizationId)}`,
      );
      syncPayload(data);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de charger le Radar Anti-Abus.');
    }
  }

  useEffect(() => {
    void loadRadar();
  }, [organizationId]);

  async function handleSaveConfig(overridePatch?: Partial<AntiAbuseGlobalConfig>) {
    if (!configDraft) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload = overridePatch ? { ...configDraft, ...overridePatch } : configDraft;
      const data = await apiFetch<AdminAntiAbuseRadarPayload>('/api/admin/anti-abuse/config', {
        method: 'PUT',
        body: JSON.stringify({ organizationId, ...payload }),
      });
      syncPayload(data);
      setNotice('Paramètres du bouclier anti-abus mis à jour.');
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur sauvegarde bouclier anti-abus.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTwilio(clearCredentials = false) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiFetch<AdminAntiAbuseRadarPayload>('/api/admin/anti-abuse/twilio', {
        method: 'PUT',
        body: JSON.stringify({
          organizationId,
          ...(clearCredentials
            ? { clearCredentials: true }
            : {
                ...(twilioAccountSid.trim() ? { accountSid: twilioAccountSid.trim() } : {}),
                ...(twilioAuthToken.trim() ? { authToken: twilioAuthToken.trim() } : {}),
                fromNumber: twilioFromNumber.trim(),
                ...(twilioVerifySid.trim() ? { verifyServiceSid: twilioVerifySid.trim() } : {}),
              }),
        }),
      });
      syncPayload(data);
      setTwilioAccountSid('');
      setTwilioAuthToken('');
      setTwilioVerifySid('');
      setNotice(
        clearCredentials
          ? 'Identifiants Twilio supprimés du coffre Admin.'
          : 'Configuration Twilio SMS enregistrée dans le coffre chiffré.',
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur sauvegarde Twilio.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTestTwilio() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message: string;
        radar: AdminAntiAbuseRadarPayload;
      }>('/api/admin/anti-abuse/twilio/test', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
      syncPayload(res.radar);
      if (res.ok) setNotice(res.message);
      else setError(res.message);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Échec du test de connexion Twilio.');
    } finally {
      setBusy(false);
    }
  }

  async function handleClusterAction(
    clusterId: string,
    action:
      | 'whitelist'
      | 'unwhitelist'
      | 'require_phone_otp'
      | 'soft_degrade'
      | 'clear_degrade'
      | 'reset_cluster_quota',
  ) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiFetch<AdminAntiAbuseRadarPayload>(
        `/api/admin/anti-abuse/clusters/${encodeURIComponent(clusterId)}/action`,
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            action,
            note: whitelistNotes[clusterId] || undefined,
          }),
        },
      );
      syncPayload(data);
      setNotice(`Action « ${action} » appliquée sur le cluster ${clusterId.slice(0, 12)}.`);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de l’action sur le cluster.');
    } finally {
      setBusy(false);
    }
  }

  if (!radar || !configDraft) {
    return (
      <div className="p-8 flex items-center justify-center text-xs text-slate-500 gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Chargement du Radar Anti-Abus & Twilio OTP...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5 text-xs">
      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Top Radar KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="text-[11px] text-slate-500">Clusters multi-comptes</div>
          <div className="text-lg font-bold font-mono-tabular text-slate-900 dark:text-slate-100 mt-1">
            {radar.stats.multiAccountClustersCount}
            <span className="text-[11px] font-normal text-slate-500 ml-1">
              / {radar.stats.activeClustersCount} clusters
            </span>
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="text-[11px] text-slate-500">Relais filigranés détectés</div>
          <div className="text-lg font-bold font-mono-tabular text-rose-700 dark:text-rose-400 mt-1">
            {radar.stats.watermarkRelayDetections}
            <span className="text-[11px] font-normal text-slate-500 ml-1">
              · {radar.stats.shadowThrottledRequestsToday} bloquées/j
            </span>
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20">
          <div className="text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
            <GraduationCap className="w-3.5 h-3.5" />
            Parents / Écoles protégés
          </div>
          <div className="text-lg font-bold font-mono-tabular text-emerald-700 dark:text-emerald-300 mt-1">
            {radar.stats.pedagogicalCohortExemptionsToday}
            <span className="text-[11px] font-normal opacity-80 ml-1">0 faux positif</span>
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/60 dark:bg-sky-950/20">
          <div className="text-[11px] text-sky-800 dark:text-sky-300 flex items-center gap-1">
            <Phone className="w-3.5 h-3.5" />
            Twilio Phone OTP
          </div>
          <div className="text-lg font-bold font-mono-tabular text-sky-700 dark:text-sky-300 mt-1">
            {radar.stats.phoneVerifiedOrgsCount} vérifié(s)
            <span className="text-[11px] font-normal opacity-80 ml-1">
              · {radar.stats.stepUpPendingCount} en doute
            </span>
          </div>
        </div>
      </div>

      {/* Twilio SMS Configuration Card */}
      <div className="p-4 sm:p-5 rounded-2xl border border-sky-200 dark:border-sky-900/70 bg-gradient-to-br from-sky-50/60 via-white to-indigo-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/20 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              Passerelle SMS Twilio (Phone OTP uniquement en cas de doute)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              Stockage chiffré côté serveur (Vault Admin). Utilise Twilio Verify Service SID ou Programmable SMS (Account SID + From Number).
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border self-start ${
              radar.twilio.status === 'verified'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : radar.twilio.isConfigured
                ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
            }`}
          >
            {radar.twilio.status === 'verified'
              ? 'Twilio Vérifié'
              : radar.twilio.isConfigured
              ? `Configuré (${radar.twilio.source})`
              : 'Non configuré'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Twilio Account SID {radar.twilio.accountSidMasked ? `(${radar.twilio.accountSidMasked})` : ''}
            </label>
            <input
              type="text"
              value={twilioAccountSid}
              onChange={(e) => setTwilioAccountSid(e.target.value)}
              placeholder={radar.twilio.accountSidMasked || 'ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Twilio Auth Token {radar.twilio.hasAuthToken ? '(enregistré)' : ''}
            </label>
            <input
              type="password"
              value={twilioAuthToken}
              onChange={(e) => setTwilioAuthToken(e.target.value)}
              placeholder={radar.twilio.hasAuthToken ? '•••••••• (laisser vide pour conserver)' : 'Auth Token secret'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Numéro SMS Expéditeur (From)
            </label>
            <input
              type="text"
              value={twilioFromNumber}
              onChange={(e) => setTwilioFromNumber(e.target.value)}
              placeholder="+14155552671"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Verify Service SID (optionnel)
            </label>
            <input
              type="text"
              value={twilioVerifySid}
              onChange={(e) => setTwilioVerifySid(e.target.value)}
              placeholder={radar.twilio.verifyServiceSidMasked || 'VAxxxxxxxxxxxxxxxx'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
          </div>
        </div>

        {radar.twilio.lastError && (
          <p className="text-[11px] text-red-600 dark:text-red-400">
            Dernier message Twilio : {radar.twilio.lastError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSaveTwilio(false)}
            className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-semibold"
          >
            Sauvegarder Twilio
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleTestTwilio}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tester la connexion Twilio
          </button>
          {radar.twilio.source === 'admin_vault' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSaveTwilio(true)}
              className="px-3 py-2 rounded-xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Retirer du coffre
            </button>
          )}
        </div>
      </div>

      {/* 5-Layer Policy Switches & Thresholds */}
      <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Règles du Bouclier Anti-Abus (5 Couches) & Séparation Parents/Écoles
          </h3>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSaveConfig()}
            className="px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold"
          >
            Appliquer les seuils
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              key: 'enabled' as const,
              label: 'Bouclier Anti-Abus actif',
              desc: 'Analyse appareil, IP/ASN et signaux en continu.',
            },
            {
              key: 'shadowThrottlingEnabled' as const,
              label: 'Shadow Throttling (Quota Cluster)',
              desc: 'Partage silencieusement 1 quota/jour entre comptes d’un même fraudeur.',
            },
            {
              key: 'watermarkingEnabled' as const,
              label: 'Filigrane invisible (Zero-Width)',
              desc: 'Détecte le copier-coller de réponses gratuites entre deux comptes.',
            },
            {
              key: 'semanticDnaEnabled' as const,
              label: 'ADN Entreprise & Continuité Chat',
              desc: 'Repère la reprise du même dossier privé ou poste sur un nouveau compte.',
            },
            {
              key: 'pedagogicalCohortExemptionEnabled' as const,
              label: 'Protection Parents / Écoles',
              desc: '2 parents de la même classe sur appareils distincts ne sont jamais bloqués.',
            },
            {
              key: 'twilioStepUpEnabled' as const,
              label: 'Twilio Phone OTP en cas de doute',
              desc: 'Demande un SMS uniquement quand le risque dépasse le seuil.',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-start gap-2.5 cursor-pointer"
            >
              <input
                type="checkbox"
                className="mt-0.5"
                checked={configDraft[item.key]}
                onChange={(e) => {
                  const next = { ...configDraft, [item.key]: e.target.checked };
                  setConfigDraft(next);
                  void handleSaveConfig({ [item.key]: e.target.checked });
                }}
              />
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">{item.label}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.desc}</div>
              </div>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Seuil Phone OTP (0–100)
            </label>
            <input
              type="number"
              min={10}
              max={95}
              value={configDraft.stepUpRiskThreshold}
              onChange={(e) =>
                setConfigDraft({
                  ...configDraft,
                  stepUpRiskThreshold: Number(e.target.value || 55),
                })
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Seuil Mode Léger (0–100)
            </label>
            <input
              type="number"
              min={15}
              max={100}
              value={configDraft.shadowThrottleRiskThreshold}
              onChange={(e) =>
                setConfigDraft({
                  ...configDraft,
                  shadowThrottleRiskThreshold: Number(e.target.value || 65),
                })
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              Comptes gratuits max / Tél
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={configDraft.maxAccountsPerVerifiedPhone}
              onChange={(e) =>
                setConfigDraft({
                  ...configDraft,
                  maxAccountsPerVerifiedPhone: Number(e.target.value || 1),
                })
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">
              SMS max / 24h / appareil
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={configDraft.maxSmsPerDevicePer24h}
              onChange={(e) =>
                setConfigDraft({
                  ...configDraft,
                  maxSmsPerDevicePer24h: Number(e.target.value || 2),
                })
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={configDraft.blockVoipNumbers}
            onChange={(e) => {
              const next = { ...configDraft, blockVoipNumbers: e.target.checked };
              setConfigDraft(next);
              void handleSaveConfig({ blockVoipNumbers: e.target.checked });
            }}
          />
          <span>Rejeter automatiquement les numéros virtuels / VoIP jetables lors de l’envoi OTP</span>
        </label>
      </div>

      {/* Clusters & Surveillance List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Eye className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            Graphe des Clusters & Organisations Surveillées ({radar.clusters.length})
          </h3>
          <button
            type="button"
            disabled={busy}
            onClick={() => loadRadar()}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualiser
          </button>
        </div>

        {radar.clusters.length === 0 ? (
          <div className="p-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500">
            Aucun espace gratuit analysé pour le moment. Les clusters apparaissent dès les premières requêtes Découverte.
          </div>
        ) : (
          <div className="space-y-3">
            {radar.clusters.map((cl) => (
              <div
                key={cl.clusterId}
                className={`p-4 rounded-2xl border space-y-3 ${
                  cl.isWhitelisted
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/15'
                    : cl.riskScore >= 60 || cl.linkedOrgIds.length > 1
                    ? 'border-amber-300 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/15'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded font-mono-tabular font-bold text-[11px] ${
                          cl.isWhitelisted
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                            : cl.riskScore >= 75
                            ? 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200'
                            : cl.riskScore >= 50
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        Risque {cl.riskScore}/100
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {cl.linkedOrgNames.join(' + ')}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        ({cl.linkedOrgIds.length} espace(s) · {cl.linkedEmailsMasked.join(', ')})
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Signal dominant : <strong>{cl.topReason}</strong> · Quota cluster aujourd’hui :{' '}
                      <span className="font-mono-tabular font-semibold">
                        {cl.clusterDailyUsed}/{cl.clusterDailyCap}
                      </span>
                      {cl.watermarkRelayHits > 0 && ` · ${cl.watermarkRelayHits} relais filigrané(s)`}
                      {cl.pedagogicalCohortExemptions > 0 &&
                        ` · ${cl.pedagogicalCohortExemptions} exemption(s) parent/école`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {cl.isWhitelisted ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleClusterAction(cl.clusterId, 'unwhitelist')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
                      >
                        Retirer liste blanche
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleClusterAction(cl.clusterId, 'whitelist')}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        Liste Blanche École/Campus
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleClusterAction(cl.clusterId, 'require_phone_otp')}
                      className="px-2.5 py-1.5 rounded-lg border border-sky-300 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-medium inline-flex items-center gap-1"
                    >
                      <Phone className="w-3 h-3" />
                      Exiger SMS
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleClusterAction(
                          cl.clusterId,
                          cl.softDegraded ? 'clear_degrade' : 'soft_degrade',
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-medium inline-flex items-center gap-1"
                    >
                      <ShieldAlert className="w-3 h-3" />
                      {cl.softDegraded ? 'Lever mode léger' : 'Mode léger'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleClusterAction(cl.clusterId, 'reset_cluster_quota')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset quota
                    </button>
                  </div>
                </div>

                {cl.signalSources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {cl.signalSources.map((src) => (
                      <span
                        key={src}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono-tabular text-[10px]"
                      >
                        {src}
                      </span>
                    ))}
                  </div>
                )}

                {!cl.isWhitelisted && (
                  <input
                    type="text"
                    value={whitelistNotes[cl.clusterId] || ''}
                    onChange={(e) =>
                      setWhitelistNotes((prev) => ({
                        ...prev,
                        [cl.clusterId]: e.target.value,
                      }))
                    }
                    placeholder="Note facultative (ex : École Sainte-Marie CM2 — Wi-Fi partagé autorisé)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/70 text-[11px]"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
