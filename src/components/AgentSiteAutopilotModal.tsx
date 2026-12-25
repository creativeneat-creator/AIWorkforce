import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Flame,
  Globe,
  Key,
  Layers,
  Lock,
  Package,
  Radio,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type {
  AgentRecord,
  AgentSitePermissionItem,
  CmsConnection,
  CmsProvider,
  SiteAutopilotAnalysisPayload,
  SiteAutonomyLevel,
  SiteDetectedStack,
  SiteDryRunResult,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';

interface AgentSiteAutopilotModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  agents: AgentRecord[];
  initialAgentId?: string | null;
  onConnectionSuccess?: (connection: CmsConnection) => void;
  onOpenAgentDesk?: (agentId: string) => void;
  onOpenGenuisSeo?: (connection: CmsConnection) => void;
}

export const AgentSiteAutopilotModal: React.FC<AgentSiteAutopilotModalProps> = ({
  isOpen,
  onClose,
  organizationId,
  agents,
  initialAgentId,
  onConnectionSuccess,
  onOpenAgentDesk,
  onOpenGenuisSeo,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [siteUrl, setSiteUrl] = useState('');
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    initialAgentId || (agents[0]?.id || ''),
  );
  const [isScanning, setIsScanning] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Analysis result
  const [analysis, setAnalysis] = useState<SiteAutopilotAnalysisPayload | null>(null);

  // Form credentials
  const [username, setUsername] = useState('');
  const [secretToken, setSecretToken] = useState('');
  const [autonomyLevel, setAutonomyLevel] = useState<SiteAutonomyLevel>('assistant');
  const [permissions, setPermissions] = useState<AgentSitePermissionItem[]>([]);

  // Dry run result
  const [dryRun, setDryRun] = useState<SiteDryRunResult | null>(null);
  const [createdConnection, setCreatedConnection] = useState<CmsConnection | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [wooSyncing, setWooSyncing] = useState(false);
  const [wooSyncSummary, setWooSyncSummary] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setSiteUrl('');
    setSelectedAgentId(initialAgentId || agents[0]?.id || '');
    setError(null);
    setAnalysis(null);
    setUsername('');
    setSecretToken('');
    setAutonomyLevel('assistant');
    setPermissions([]);
    setDryRun(null);
    setCreatedConnection(null);
    setCopiedWebhook(false);
    setWooSyncSummary(null);
  }, [isOpen, initialAgentId]);

  if (!isOpen) return null;

  const selectedAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];

  // Step 1 -> 2 : Launch Scan
  async function handleLaunchScan(e: React.FormEvent) {
    e.preventDefault();
    const cleanUrl = siteUrl.trim();
    if (!cleanUrl) {
      setError('Veuillez renseigner l’URL de votre site internet.');
      return;
    }
    setError(null);
    setIsScanning(true);

    try {
      const res = await apiFetch<{ ok: boolean; payload: SiteAutopilotAnalysisPayload }>(
        '/api/agents/site-autopilot/analyze',
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            url: cleanUrl,
            agentId: selectedAgentId || undefined,
            organizationId,
          }),
        },
      );

      if (res.ok && res.payload) {
        setAnalysis(res.payload);
        setPermissions(res.payload.permissionsMatrix);
        setAutonomyLevel(res.payload.recommendedAutonomyLevel || 'assistant');
        setSiteUrl(res.payload.stack.normalizedUrl);
        setStep(2);
      } else {
        throw new Error('Réponse d’analyse invalide.');
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(
        err?.message ||
          'Impossible d’analyser le site web. Vérifiez que l’URL est accessible publiquement.',
      );
    } finally {
      setIsScanning(false);
    }
  }

  // Toggle permission item
  function togglePermission(id: string) {
    setPermissions((prev) =>
      prev.map((p) => {
        if (p.id === id && p.category !== 'forbidden') {
          return { ...p, granted: !p.granted };
        }
        return p;
      }),
    );
  }

  // Step 3 -> 4 : Dry Run Test & Prepare Connection
  async function handleTriggerDryRun() {
    if (!analysis) return;
    setError(null);
    setIsConnecting(true);

    try {
      const res = await apiFetch<{ ok: boolean; dryRun: SiteDryRunResult }>(
        '/api/agents/site-autopilot/dry-run',
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            siteUrl: analysis.stack.normalizedUrl,
            provider: analysis.stack.detectedCms === 'unknown' ? 'custom_rest' : analysis.stack.detectedCms,
            username: username.trim() || undefined,
            secretToken: secretToken.trim() || undefined,
            detectedStack: analysis.stack,
          }),
        },
      );

      if (res.ok && res.dryRun) {
        setDryRun(res.dryRun);
        setStep(4);
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors du test de liaison dry-run.');
    } finally {
      setIsConnecting(false);
    }
  }

  // Step 4 : Final Confirmation & Activation
  async function handleConfirmActivation() {
    if (!analysis || !dryRun) return;

    await confirmAndRunAction(
      {
        title: `Activer la liaison pour ${selectedAgent?.name || 'l’agent'}`,
        description: `Confirmez la liaison sécurisée avec « ${analysis.stack.pageTitle || analysis.stack.normalizedUrl} » en mode ${
          autonomyLevel === 'assistant'
            ? 'Assistant (validation requise)'
            : autonomyLevel === 'semi_autonomous'
              ? 'Semi-autonome'
              : 'Autopilot complet'
        }. L'agent recevra immédiatement sa notification de prise de poste.`,
        confirmLabel: 'Activer la liaison maintenant',
        successMessage: `Site relié avec succès ! ${selectedAgent?.name || 'L’agent'} a pris le contrôle en toute sécurité.`,
      },
      async () => {
        setIsConnecting(true);
        setError(null);
        try {
          const res = await apiFetch<{
            ok: boolean;
            connection: CmsConnection;
            dryRun: SiteDryRunResult;
            message: string;
          }>('/api/agents/site-autopilot/connect', {
            method: 'POST',
            skipConfirm: true,
            body: JSON.stringify({
              organizationId,
              agentId: selectedAgentId,
              siteUrl: analysis.stack.normalizedUrl,
              provider:
                analysis.stack.detectedCms === 'unknown'
                  ? 'custom_rest'
                  : analysis.stack.detectedCms,
              label: analysis.stack.pageTitle || analysis.stack.normalizedUrl,
              username: username.trim() || null,
              secretToken: secretToken.trim() || '',
              autonomyLevel,
              permissionsMatrix: permissions,
              detectedStack: analysis.stack,
            }),
          });

          if (res.ok && res.connection) {
            setCreatedConnection(res.connection);
            if (onConnectionSuccess) onConnectionSuccess(res.connection);
          } else {
            throw new Error('La liaison n’a pas pu être confirmée.');
          }
        } catch (err: any) {
          if (isActionCancelled(err)) return;
          setError(err?.message || 'Erreur lors de la validation finale.');
          throw err;
        } finally {
          setIsConnecting(false);
        }
      },
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                Liaison Autopilot de Site Web & Passeport d’Autorisations
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                  IA Autonome
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                L'agent inspecte votre site, détecte votre technologie et déduit la liste exacte des accès nécessaires.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper Progress */}
        <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium bg-white dark:bg-slate-900">
          {[
            { num: 1, label: '1. URL & Agent' },
            { num: 2, label: '2. Détection Stack' },
            { num: 3, label: '3. Passeport Droits' },
            { num: 4, label: '4. Test & Activation' },
          ].map((s) => (
            <div
              key={s.num}
              className={`py-2.5 px-3 text-center border-r last:border-r-0 border-slate-100 dark:border-slate-800 transition-colors ${
                step === s.num
                  ? 'bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 font-semibold border-b-2 border-b-sky-500'
                  : step > s.num
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {step > s.num ? `✓ ${s.label.split('. ')[1]}` : s.label}
            </div>
          ))}
        </div>

        {/* Body Content */}
        <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto thin-h-scrollbar">
          {error && (
            <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* ================= STEP 1 : URL & AGENT ================= */}
          {step === 1 && (
            <form onSubmit={handleLaunchScan} className="space-y-5">
              <div className="p-4 rounded-xl border border-sky-100 dark:border-sky-950/60 bg-sky-50/50 dark:bg-sky-950/20 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
                <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-sky-600" />
                  Comment fonctionne la liaison intelligente ?
                </span>
                <p>
                  Indiquez simplement l'adresse de votre site ou boutique. L'agent va lancer une sonde d'analyse automatique pour repérer s'il s'agit d'un WordPress, Shopify, Next.js ou autre, puis calculera sur-mesure les autorisations requises sans rien casser.
                </p>
              </div>

              {/* Agent Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Quel employé IA souhaitez-vous lier à ce site ? ({agents.length})
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {agents.map((agent) => {
                    const isSelected = selectedAgentId === agent.id;
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => setSelectedAgentId(agent.id)}
                        className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-all ${
                          isSelected
                            ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-950/40 shadow-xs ring-1 ring-sky-500'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-xs text-sky-600 shrink-0">
                          {agent.avatarConfig?.imageUrl ? (
                            <img
                              src={agent.avatarConfig.imageUrl}
                              alt=""
                              className="w-full h-full rounded-full object-cover"
                            />
                          ) : (
                            agent.name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-xs text-slate-900 dark:text-slate-100 truncate">
                            {agent.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {agent.roleTitle || agent.department}
                          </div>
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* URL Input */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  URL de votre site internet ou boutique en ligne
                </label>
                <div className="relative">
                  <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={siteUrl}
                    onChange={(e) => setSiteUrl(e.target.value)}
                    placeholder="https://mon-entreprise.com ou https://ma-boutique.shopify.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono"
                    required
                  />
                </div>
                <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-500">
                  <span>Exemples rapides :</span>
                  <button
                    type="button"
                    onClick={() => setSiteUrl('https://wordpress.org')}
                    className="underline hover:text-sky-600"
                  >
                    WordPress
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => setSiteUrl('https://shopify.com')}
                    className="underline hover:text-sky-600"
                  >
                    Shopify
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => setSiteUrl('https://nextjs.org')}
                    className="underline hover:text-sky-600"
                  >
                    Next.js / REST
                  </button>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isScanning}
                  className="px-5 py-2 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50"
                >
                  {isScanning ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Analyse de la stack en cours...
                    </>
                  ) : (
                    <>
                      <Search className="w-3.5 h-3.5" />
                      Lancer l'analyse automatique du site
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* ================= STEP 2 : STACK DETECTION RESULTS ================= */}
          {step === 2 && analysis && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <div>
                  <span className="font-semibold">Analyse terminée avec succès !</span>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    L'agent a inspecté « {analysis.stack.pageTitle} » ({analysis.stack.normalizedUrl}) en {analysis.stack.latencyMs} ms.
                  </p>
                </div>
              </div>

              {/* Detected Stack Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 uppercase flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-sky-600" />
                    Moteur & CMS
                  </div>
                  <div className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                    {analysis.stack.cmsLabel}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono truncate">
                    {analysis.stack.framework}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 uppercase flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Pare-feu & Sécurité
                  </div>
                  <div className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                    {analysis.stack.hasWaf ? analysis.stack.wafProvider : 'HTTPS Standard'}
                  </div>
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    Protocole sécurisé TLS/SSL
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 uppercase flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-amber-600" />
                    Points de Contact
                  </div>
                  <div className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                    {analysis.stack.discoveredEndpoints.length} canal(aux) actif(s)
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {analysis.stack.hasRestApi ? 'API REST · ' : ''}
                    {analysis.stack.hasSitemap ? 'Sitemap · ' : ''}
                    {analysis.stack.hasRss ? 'Flux RSS' : 'Direct'}
                  </div>
                </div>
              </div>

              {/* Detected Plugins */}
              {analysis.stack.detectedPlugins.length > 0 && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Extensions & modules détectés sur votre site :
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.stack.detectedPlugins.map((plug) => (
                      <span
                        key={plug}
                        className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                      >
                        {plug}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Agent Assignment Card */}
              <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-sky-950/20 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-sky-600 text-white font-bold text-xs">
                    {selectedAgent?.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Employé assigné : {selectedAgent?.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Rôle métier : {selectedAgent?.roleTitle || selectedAgent?.department}
                    </div>
                  </div>
                </div>
                <div className="text-right text-[11px] text-sky-700 dark:text-sky-300 font-medium">
                  Matrice adaptée automatiquement
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Modifier le site
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-5 py-2 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-2 shadow-xs transition-colors"
                >
                  Configurer le passeport d’autorisations
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 3 : PERMISSION PASSPORT & CREDENTIALS ================= */}
          {step === 3 && analysis && (
            <div className="space-y-6">
              {/* Role Synthesis Banner */}
              <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 flex items-start gap-3 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Synthèse claire du Passeport d’Autorisations
                  </div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    « {analysis.roleSynthesis} »
                  </p>
                </div>
              </div>

              {/* Autonomy Level Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Définissez le niveau d'autonomie de l'agent sur votre site :
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: 'assistant' as const,
                      badge: 'Recommandé',
                      title: 'Assistant & Brouillons',
                      desc: 'L’agent prépare tout en statut brouillon. Aucune publication sans votre clic de validation.',
                      icon: ShieldCheck,
                      color: 'text-sky-600',
                    },
                    {
                      id: 'semi_autonomous' as const,
                      badge: 'Équilibré',
                      title: 'Semi-Autonome',
                      desc: 'L’agent publie sur les catégories autorisées mais demande confirmation pour toute action sensible.',
                      icon: Zap,
                      color: 'text-amber-600',
                    },
                    {
                      id: 'autopilot' as const,
                      badge: 'Expert',
                      title: 'Autopilot Complet',
                      desc: 'L’agent opère de manière continue selon son planning de travail et vous rend compte chaque jour.',
                      icon: Flame,
                      color: 'text-emerald-600',
                    },
                  ].map((level) => {
                    const isPicked = autonomyLevel === level.id;
                    const Icon = level.icon;
                    return (
                      <button
                        key={level.id}
                        type="button"
                        onClick={() => setAutonomyLevel(level.id)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          isPicked
                            ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 shadow-xs ring-1 ring-sky-500'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <Icon className={`w-4 h-4 ${level.color}`} />
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {level.badge}
                          </span>
                        </div>
                        <div className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                          {level.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 line-clamp-3">
                          {level.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Permission Matrix (Allowed vs Forbidden) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-sky-600" />
                    Passeport de droits (Moindre privilège)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Ajustez les droits selon vos besoins
                  </span>
                </div>

                <div className="space-y-2">
                  {/* Allowed / Configurable permissions */}
                  {permissions
                    .filter((p) => p.category !== 'forbidden')
                    .map((perm) => (
                      <div
                        key={perm.id}
                        onClick={() => togglePermission(perm.id)}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer flex items-center justify-between gap-3 text-xs transition-colors"
                      >
                        <div className="space-y-0.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <span>{perm.label}</span>
                            {perm.isSensitive && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-semibold">
                                Sensible
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {perm.description}
                          </div>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
                            perm.granted
                              ? 'bg-sky-600 border-sky-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950'
                          }`}
                        >
                          {perm.granted && '✓'}
                        </div>
                      </div>
                    ))}

                  {/* Strictly Forbidden Safety Guards */}
                  <div className="mt-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 uppercase">
                      <Lock className="w-3.5 h-3.5 text-red-500" />
                      Garde-fous stricts (Toujours interdits à l'agent)
                    </div>
                    {permissions
                      .filter((p) => p.category === 'forbidden')
                      .map((f) => (
                        <div
                          key={f.id}
                          className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400"
                        >
                          <span className="text-red-500 font-bold shrink-0">✕</span>
                          <div>
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {f.label} :
                            </span>{' '}
                            {f.description}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              {/* Tailored Setup Instructions & Credentials */}
              <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-xs text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Key className="w-3.5 h-3.5 text-sky-600" />
                    {analysis.setupInstructions.title}
                  </div>
                  {analysis.setupInstructions.quickHelpLink &&
                    analysis.setupInstructions.quickHelpLink.startsWith('https://') && (
                      <a
                        href={analysis.setupInstructions.quickHelpLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors"
                      >
                        {analysis.stack.detectedCms === 'wordpress' ||
                        analysis.stack.detectedCms === 'woocommerce'
                          ? 'Créer le mot de passe d’application (pré-rempli)'
                          : 'Ouvrir l’espace d’accès du site'}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {analysis.setupInstructions.description}
                </p>

                <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-400 list-decimal pl-1">
                  {analysis.setupInstructions.steps.map((st, idx) => (
                    <div key={idx}>• {st}</div>
                  ))}
                </div>

                {analysis.setupInstructions.webhookSnippet && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-950 text-slate-100 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span className="font-mono uppercase">Connecteur Webhook Universel (JSON)</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(
                            analysis.setupInstructions.webhookSnippet || '',
                          );
                          setCopiedWebhook(true);
                          setTimeout(() => setCopiedWebhook(false), 2000);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                      >
                        {copiedWebhook ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" /> Copié
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copier
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="text-[10px] font-mono overflow-x-auto leading-relaxed">
                      {analysis.setupInstructions.webhookSnippet}
                    </pre>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      Identifiant ou email sur le site (optionnel)
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="admin ou contact@site.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      {analysis.setupInstructions.credentialLabel}
                    </label>
                    <input
                      type="password"
                      value={secretToken}
                      onChange={(e) => setSecretToken(e.target.value)}
                      placeholder={analysis.setupInstructions.credentialPlaceholder}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Retour diagnostic
                </button>
                <button
                  type="button"
                  onClick={handleTriggerDryRun}
                  disabled={isConnecting}
                  className="px-5 py-2 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50"
                >
                  {isConnecting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Test à blanc en cours...
                    </>
                  ) : (
                    <>
                      <Zap className="w-3.5 h-3.5" />
                      Lancer le test à blanc (Dry-Run)
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ================= STEP 4 : DRY RUN VERIFICATION & ACTIVATION ================= */}
          {step === 4 && analysis && dryRun && (
            <div className="space-y-5">
              {createdConnection ? (
                /* Success celebration card */
                <div className="p-6 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-300 flex items-center justify-center mx-auto text-xl">
                    ✓
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                      Liaison Autopilot activée avec succès !
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                      <strong>{selectedAgent?.name}</strong> est maintenant connecté à votre site « {analysis.stack.pageTitle} ». Il a été notifié dans son Bureau et a préparé ses premières missions.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    {(createdConnection.provider === 'woocommerce' ||
                      createdConnection.provider === 'wordpress' ||
                      analysis.stack.detectedCms === 'woocommerce') && (
                      <button
                        type="button"
                        disabled={wooSyncing}
                        onClick={async () => {
                          setWooSyncing(true);
                          try {
                            const r = await apiFetch<{ message: string }>(
                              `/api/agents/site-autopilot/connections/${createdConnection.id}/woocommerce/sync-stock`,
                              {
                                method: 'POST',
                                skipConfirm: true,
                                body: JSON.stringify({ organizationId }),
                              },
                            );
                            setWooSyncSummary(r.message);
                          } catch (err: any) {
                            setWooSyncSummary(err?.message || 'Échec sync WooCommerce.');
                          } finally {
                            setWooSyncing(false);
                          }
                        }}
                        className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 flex items-center gap-2 disabled:opacity-50"
                      >
                        <Package className="w-4 h-4" />
                        {wooSyncing ? 'Sync stocks...' : 'Synchroniser Stocks WooCommerce'}
                      </button>
                    )}
                    {onOpenAgentDesk && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAgentDesk(selectedAgentId);
                        }}
                        className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-2 shadow-xs transition-colors"
                      >
                        <Bot className="w-4 h-4" />
                        Ouvrir le Bureau & Chat de l'agent
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2.5 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300"
                    >
                      Terminer
                    </button>
                  </div>
                  {wooSyncSummary && (
                    <p className="text-xs text-slate-700 dark:text-slate-300 pt-1">{wooSyncSummary}</p>
                  )}

                  {onOpenGenuisSeo &&
                    ['wordpress', 'shopify', 'webflow', 'ghost', 'woocommerce', 'prestashop', 'custom_app_hosting', 'custom_rest'].includes(
                      createdConnection.provider,
                    ) && (
                      <div className="mt-4 p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-white/90 dark:bg-slate-900/90 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            Votre site est prêt dans Genuis SEO
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            Suivez tout votre trafic <strong>gratuitement</strong> (Genuis Analytics &amp; Search Console) et débloquez vos premiers audits pro.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const conn = createdConnection;
                              onClose();
                              onOpenGenuisSeo(conn);
                            }}
                            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold whitespace-nowrap shadow-xs transition-colors"
                          >
                            Activer mon suivi gratuit
                          </button>
                          <button
                            type="button"
                            onClick={onClose}
                            className="px-2.5 py-2 rounded-lg text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 whitespace-nowrap"
                          >
                            Plus tard
                          </button>
                        </div>
                      </div>
                    )}
                </div>
              ) : (
                /* Dry-run validation summary */
                <div className="space-y-4">
                  <div
                    className={`p-4 rounded-xl border text-xs flex items-start gap-2.5 ${
                      dryRun.success
                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300'
                        : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {dryRun.success ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    )}
                    <div>
                      <span className="font-semibold">
                        {dryRun.success
                          ? 'Test à blanc (Dry-Run) validé !'
                          : 'Test à blanc : attention requise sur le jeton'}
                      </span>
                      <p className="mt-0.5 text-[11px] opacity-90">{dryRun.reportSummary}</p>
                      {dryRun.warningMessage && dryRun.success && (
                        <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                          {dryRun.warningMessage}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Capabilities verified */}
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      Capacités validées en simulation :
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {dryRun.verifiedCapabilities.map((cap, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300"
                        >
                          <span className="text-emerald-600 font-bold">✓</span>
                          <span>{cap}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Planned next missions */}
                  <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-sky-950/20 space-y-2 text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-sky-600" />
                      Tâches que l'agent exécutera immédiatement :
                    </div>
                    <div className="space-y-1.5">
                      {dryRun.nextActions.map((act, i) => (
                        <div
                          key={i}
                          className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-300"
                        >
                          <span className="font-mono text-sky-600 font-bold">{i + 1}.</span>
                          <span>{act}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="px-4 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                    >
                      Ajuster les permissions
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmActivation}
                      disabled={isConnecting}
                      className="px-6 py-2.5 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50"
                    >
                      {isConnecting ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          Activation et liaison...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          Confirmer & Activer la liaison au Bureau
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
