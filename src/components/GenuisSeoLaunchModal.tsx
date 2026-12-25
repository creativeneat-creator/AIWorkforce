import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Radar,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  GenuisSeoLaunchResponse,
  GenuisSeoLaunchTarget,
  GenuisSeoTrackingSnippetPayload,
} from '../shared/genuisSeoBridgeTypes';
import { apiFetch } from '../lib/supabaseClient';
import { isSafeExternalHref } from '../lib/genuisSeoClient';

export interface GenuisSeoLaunchRequest {
  cmsConnectionId: string;
  siteLabel: string;
  siteUrl: string;
  target: GenuisSeoLaunchTarget;
  initialTab?: 'launch' | 'snippet';
}

interface GenuisSeoLaunchModalProps {
  organizationId: string;
  request: GenuisSeoLaunchRequest | null;
  onClose: () => void;
  onOpenLocalSeoStudio?: () => void;
}

const TARGET_META: Record<
  GenuisSeoLaunchTarget,
  { title: string; subtitle: string; ctaLabel: string }
> = {
  analytics: {
    title: 'Genuis Analytics — Votre trafic en direct',
    subtitle: 'Visiteurs en temps réel, provenance géographique, pages phares et conversion — sans ralentir votre site.',
    ctaLabel: 'Ouvrir Genuis Analytics',
  },
  search_console: {
    title: 'Genuis Search Console & Radar IA',
    subtitle: 'Suivez votre visibilité sur Google, Bing et les nouveaux moteurs de recherche IA en un coup d’œil.',
    ctaLabel: 'Ouvrir Genuis Search Console',
  },
  audit: {
    title: 'Audit SEO Pro',
    subtitle: 'Obtenez un diagnostic complet de vitesse, structure et indexation avec des actions classées par impact.',
    ctaLabel: 'Voir mon audit pro',
  },
  war_room: {
    title: 'Centre de Pilotage SEO',
    subtitle: 'Détectez les freins bloquants, suivez les correctifs et protégez la croissance organique de votre site.',
    ctaLabel: 'Ouvrir le pilotage SEO',
  },
  setup: {
    title: 'Activer votre suivi gratuit en 2 minutes',
    subtitle: 'Placez un court code sur votre site pour débloquer instantanément vos statistiques détaillées.',
    ctaLabel: 'Ouvrir Genuis SEO',
  },
};

export const GenuisSeoLaunchModal: React.FC<GenuisSeoLaunchModalProps> = ({
  organizationId,
  request,
  onClose,
  onOpenLocalSeoStudio,
}) => {
  const [activeTab, setActiveTab] = useState<'launch' | 'snippet'>('launch');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launchInfo, setLaunchInfo] = useState<GenuisSeoLaunchResponse | null>(null);
  const [snippetInfo, setSnippetInfo] = useState<GenuisSeoTrackingSnippetPayload | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!request) return;
    setActiveTab(request.initialTab || (request.target === 'setup' ? 'snippet' : 'launch'));
    setError(null);
    setCopied(false);
    setLaunchInfo(null);
    setSnippetInfo(null);

    let cancelled = false;
    setLoading(true);
    Promise.all([
      apiFetch<GenuisSeoLaunchResponse>(
        `/api/genuis-seo-bridge/sites/${encodeURIComponent(request.cmsConnectionId)}/launch`,
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({ organizationId, target: request.target }),
        },
      ),
      apiFetch<{ ok: boolean; snippet: GenuisSeoTrackingSnippetPayload }>(
        `/api/genuis-seo-bridge/sites/${encodeURIComponent(request.cmsConnectionId)}/snippet?organizationId=${encodeURIComponent(organizationId)}`,
      ),
    ])
      .then(([launchRes, snipRes]) => {
        if (cancelled) return;
        setLaunchInfo(launchRes);
        setSnippetInfo(snipRes?.snippet || null);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setError(err?.message || 'Impossible de préparer l’accès à Genuis SEO pour le moment.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [request, organizationId]);

  if (!request) return null;

  const meta = TARGET_META[request.target] || TARGET_META.analytics;
  const safeLaunchHref =
    launchInfo?.ready && isSafeExternalHref(launchInfo.launchUrl) ? launchInfo.launchUrl : null;

  async function handleCopySnippet() {
    if (!snippetInfo?.snippetHtml) return;
    try {
      await navigator.clipboard.writeText(snippetInfo.snippetHtml);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard indisponible
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-sky-50/80 via-white to-indigo-50/60 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/30 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 shrink-0">
              {request.target === 'search_console' ? (
                <Radar className="w-5 h-5" />
              ) : (
                <BarChart3 className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {meta.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {snippetInfo?.cmsLabel || request.siteLabel}
                {(snippetInfo?.siteUrl || request.siteUrl)
                  ? ` · ${snippetInfo?.siteUrl || request.siteUrl}`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Subtabs */}
        <div className="px-5 pt-3 flex items-center gap-1 border-b border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('launch')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'launch'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Accès direct
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('snippet')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'snippet'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Installer le suivi (2 min)
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
              <span>Préparation de votre espace Genuis SEO...</span>
            </div>
          ) : error ? (
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          ) : activeTab === 'launch' ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {meta.subtitle}
              </p>

              {safeLaunchHref ? (
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/20 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4" />
                    Votre accès sécurisé est prêt (valable {launchInfo?.expiresInSec || 60} secondes).
                  </div>
                  <a
                    href={safeLaunchHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    {meta.ctaLabel}
                  </a>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/25 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Votre site est déjà préparé pour Genuis SEO
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {launchInfo?.message ||
                          'Dès la mise en ligne de Genuis SEO, votre site sera relié automatiquement pour suivre tout votre trafic gratuitement et profiter des audits pro.'}
                      </p>
                    </div>
                  </div>
                  {onOpenLocalSeoStudio && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenLocalSeoStudio();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                    >
                      Lancer déjà l’audit SEO express intégré
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {snippetInfo?.message && (
                <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25 text-xs text-amber-800 dark:text-amber-300">
                  {snippetInfo.message}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Code léger à placer sur {snippetInfo?.cmsLabel || 'votre site'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                      snippetInfo?.trackingStatus === 'tracking_active'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        snippetInfo?.trackingStatus === 'tracking_active' ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                    />
                    {snippetInfo?.trackingStatus === 'tracking_active' ? 'Suivi actif' : 'En attente de signal'}
                  </span>
                </div>

                <div className="relative rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-950 text-slate-100 p-3 pr-20 font-mono text-[11px] break-all">
                  {snippetInfo?.snippetHtml}
                  <button
                    type="button"
                    onClick={handleCopySnippet}
                    disabled={!snippetInfo?.ready}
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-sans font-medium disabled:opacity-40"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copié' : 'Copier'}
                  </button>
                </div>
              </div>

              <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {(snippetInfo?.guideSteps || []).map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
