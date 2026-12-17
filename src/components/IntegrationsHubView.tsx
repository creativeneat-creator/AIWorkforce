import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HelpCircle,
  KeyRound,
  Link2,
  Loader2,
  PlugZap,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Webhook,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  ConnectedOrgIntegration,
  IntegrationAuthProtocol,
  IntegrationCatalogItem,
  IntegrationExecutionLog,
  IntegrationRecipe,
  NavSectionId,
  UiMode,
} from '../shared/types';
import { apiFetch } from '../lib/supabaseClient';
import { emitGlobalToast } from '../lib/actionConfirmBus';

interface IntegrationsHubViewProps {
  uiMode: UiMode;
  organizationId: string;
  organizationName: string;
  onNavigate?: (section: NavSectionId) => void;
}

function resolveIntegrationFieldGuides(item: IntegrationCatalogItem) {
  const custom = item.fieldGuides || {};
  const slug = item.slug.toLowerCase();

  let originUrl = '';
  if (item.baseUrl) {
    try {
      originUrl = new URL(item.baseUrl).origin;
    } catch {
      originUrl = '';
    }
  }

  let defaultPortalUrl = originUrl || `https://www.google.com/search?q=${encodeURIComponent(`${item.name} API key documentation`)}`;
  let defaultKeyUrl = originUrl || `https://www.google.com/search?q=${encodeURIComponent(`${item.name} developer token api keys`)}`;

  if (slug.includes('whatsads')) {
    defaultPortalUrl =
      'https://whatsads.onrender.com/?utm_source=geniis&utm_medium=bridge_agent&geniis_agent=integrations_hub';
    defaultKeyUrl =
      'https://whatsads.onrender.com/advertiser/campaigns?utm_source=geniis&utm_medium=bridge_agent&geniis_agent=integrations_hub';
  } else if (slug.includes('whatsapp')) {
    defaultPortalUrl = 'https://developers.facebook.com/apps/';
    defaultKeyUrl = 'https://developers.facebook.com/apps/';
  } else if (slug.includes('google') || slug.includes('gmail')) {
    defaultPortalUrl = 'https://console.cloud.google.com/apis/dashboard';
    defaultKeyUrl = 'https://console.cloud.google.com/apis/credentials';
  } else if (slug.includes('notion')) {
    defaultPortalUrl = 'https://www.notion.so/my-integrations';
    defaultKeyUrl = 'https://www.notion.so/my-integrations';
  } else if (slug.includes('stripe')) {
    defaultPortalUrl = 'https://dashboard.stripe.com';
    defaultKeyUrl = 'https://dashboard.stripe.com/apikeys';
  } else if (slug.includes('feexpay')) {
    defaultPortalUrl = 'https://feexpay.me';
    defaultKeyUrl = 'https://app.feexpay.me';
  } else if (slug.includes('wave')) {
    defaultPortalUrl = 'https://developer.wave.com';
    defaultKeyUrl = 'https://business.wave.com';
  } else if (slug.includes('paystack')) {
    defaultPortalUrl = 'https://dashboard.paystack.com';
    defaultKeyUrl = 'https://dashboard.paystack.com/#/settings/developers';
  } else if (slug.includes('flutterwave')) {
    defaultPortalUrl = 'https://app.flutterwave.com';
    defaultKeyUrl = 'https://app.flutterwave.com/dashboard/settings/apis';
  } else if (slug.includes('cinetpay')) {
    defaultPortalUrl = 'https://client.cinetpay.com';
    defaultKeyUrl = 'https://client.cinetpay.com';
  } else if (slug.includes('twilio')) {
    defaultPortalUrl = 'https://console.twilio.com';
    defaultKeyUrl = 'https://console.twilio.com';
  } else if (slug.includes('render')) {
    defaultPortalUrl = 'https://dashboard.render.com';
    defaultKeyUrl = 'https://dashboard.render.com/u/settings#api-keys';
  } else if (slug.includes('slack')) {
    defaultPortalUrl = 'https://api.slack.com/apps';
    defaultKeyUrl = 'https://api.slack.com/apps';
  } else if (slug.includes('shopify')) {
    defaultPortalUrl = 'https://admin.shopify.com';
    defaultKeyUrl = 'https://admin.shopify.com/store';
  } else if (slug.includes('hubspot')) {
    defaultPortalUrl = 'https://app.hubspot.com';
    defaultKeyUrl = 'https://app.hubspot.com/private-apps';
  } else if (slug.includes('sage-business-cloud') || slug.includes('sage-100-webapi')) {
    defaultPortalUrl = 'https://developer.sage.com/accounting/';
    defaultKeyUrl = 'https://developer.sage.com/accounting/guides/getting-started/';
  } else if (slug.includes('quickbooks')) {
    defaultPortalUrl = 'https://developer.intuit.com/app/developer/qbo/docs/get-started';
    defaultKeyUrl = 'https://developer.intuit.com/app/developer/myapps';
  } else if (slug.includes('odoo')) {
    defaultPortalUrl = 'https://www.odoo.com/documentation/17.0/developer/reference/external_api.html';
    defaultKeyUrl = 'https://www.odoo.com/my/databases';
  } else if (slug.includes('perfecto') || slug.includes('saari') || slug.includes('sage-100')) {
    defaultPortalUrl = 'https://www.sage.com/fr-fr/produits/sage-100/';
    defaultKeyUrl = 'https://www.impots.gouv.fr/professionnel/le-fichier-des-ecritures-comptables-fec';
  } else if (slug.includes('ebp') || slug.includes('ciel')) {
    defaultPortalUrl = 'https://www.ebp.com/';
    defaultKeyUrl = 'https://www.ebp.com/';
  }

  return {
    baseUrlHelp:
      custom.baseUrlHelp ||
      (item.baseUrl
        ? `Adresse déjà pré-remplie automatiquement pour ${item.name}. Laissez-la telle quelle, sauf si vous hébergez un serveur privé.`
        : `Collez l’adresse web (HTTPS) du service ${item.name}. Laissez vide si vous utilisez uniquement un Webhook entrant.`),
    baseUrlLink: custom.baseUrlLink || defaultPortalUrl,
    baseUrlLinkLabel: custom.baseUrlLinkLabel || `Ouvrir ${item.name} pour vérifier l’adresse`,

    secretHelp:
      custom.secretHelp ||
      `Connectez-vous sur ${item.name}, ouvrez Paramètres > API / Développeur, créez une clé secrète et collez-la ici (chiffrée AES-256-GCM).`,
    secretLink: custom.secretLink || defaultKeyUrl,
    secretLinkLabel: custom.secretLinkLabel || `Ouvrir la page Clé API / Jeton sur ${item.name}`,

    webhookHelp:
      custom.webhookHelp ||
      `Optionnel : à remplir uniquement si vous voulez aussi envoyer les alertes vers votre propre automatisation (Make, n8n ou Zapier). Laissez vide sinon.`,
    webhookLink: custom.webhookLink || 'https://www.make.com/en/integrations/webhooks',
    webhookLinkLabel: custom.webhookLinkLabel || 'Créer / trouver une URL Webhook (optionnel)',
  };
}

const PROTOCOL_LABELS: Record<IntegrationAuthProtocol | 'all', string> = {
  all: 'Tous protocoles',
  oauth2: 'OAuth 2.0 (1 clic)',
  api_key: 'Clé API',
  webhook: 'Webhook Temps Réel',
  mcp_rest: 'MCP / REST',
};

export const IntegrationsHubView: React.FC<IntegrationsHubViewProps> = ({
  uiMode,
  organizationId,
  organizationName,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedProtocol, setSelectedProtocol] = useState<IntegrationAuthProtocol | 'all'>('all');
  const [popularOnly, setPopularOnly] = useState(false);

  const [catalogItems, setCatalogItems] = useState<IntegrationCatalogItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [totalCatalogCount, setTotalCatalogCount] = useState(3120);
  const [filteredCount, setFilteredCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [connected, setConnected] = useState<ConnectedOrgIntegration[]>([]);
  const [recipes, setRecipes] = useState<IntegrationRecipe[]>([]);
  const [logs, setLogs] = useState<IntegrationExecutionLog[]>([]);
  const [activeTab, setActiveTab] = useState<'directory' | 'connected' | 'logs'>('directory');

  // Connect Modal
  const [connectTarget, setConnectTarget] = useState<IntegrationCatalogItem | null>(null);
  const [formBaseUrl, setFormBaseUrl] = useState('');
  const [formSecret, setFormSecret] = useState('');
  const [formWebhookOutbound, setFormWebhookOutbound] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [freshInboundSecret, setFreshInboundSecret] = useState<{
    name: string;
    url: string;
    secret: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadCatalog = useCallback(
    async (nextOffset = 0, append = false) => {
      setLoadingCatalog(true);
      try {
        const params = new URLSearchParams({
          q: query,
          category: selectedCategory,
          protocol: selectedProtocol,
          popular: popularOnly ? 'true' : 'false',
          limit: '48',
          offset: String(nextOffset),
        });
        const data = await apiFetch<{
          items: IntegrationCatalogItem[];
          totalCatalogCount: number;
          filteredCount: number;
          categories: string[];
        }>(`/api/integrations/catalog?${params.toString()}`);

        setCatalogItems((prev) => (append ? [...prev, ...data.items] : data.items));
        setTotalCatalogCount(data.totalCatalogCount || 3120);
        setFilteredCount(data.filteredCount || 0);
        setOffset(nextOffset);
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
      } catch (err: any) {
        emitGlobalToast({
          type: 'error',
          title: 'Catalogue Intégrations',
          message: err?.message || 'Impossible de charger le catalogue d’intégrations.',
        });
      } finally {
        setLoadingCatalog(false);
      }
    },
    [query, selectedCategory, selectedProtocol, popularOnly],
  );

  const loadOrgState = useCallback(async () => {
    if (!organizationId) return;
    try {
      const [connRes, recRes, logRes] = await Promise.all([
        apiFetch<{ items: ConnectedOrgIntegration[] }>(
          `/api/integrations/connected?organizationId=${encodeURIComponent(organizationId)}`,
        ),
        apiFetch<{ recipes: IntegrationRecipe[] }>('/api/integrations/recipes'),
        apiFetch<{ logs: IntegrationExecutionLog[] }>(
          `/api/integrations/logs?organizationId=${encodeURIComponent(organizationId)}`,
        ),
      ]);
      setConnected(connRes.items || []);
      setRecipes(recRes.recipes || []);
      setLogs(logRes.logs || []);
    } catch {
      // non-blocking
    }
  }, [organizationId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCatalog(0, false);
    }, 180);
    return () => clearTimeout(timer);
  }, [loadCatalog]);

  useEffect(() => {
    void loadOrgState();
  }, [loadOrgState]);

  const connectedBySlug = useMemo(() => {
    const map = new Map<string, ConnectedOrgIntegration>();
    for (const c of connected) map.set(c.slug, c);
    return map;
  }, [connected]);

  const openConnectModal = (item: IntegrationCatalogItem) => {
    setConnectTarget(item);
    setFormBaseUrl(item.baseUrl || '');
    setFormSecret('');
    setFormWebhookOutbound('');
    setFreshInboundSecret(null);
  };

  const handleOpenRecipeApp = async (slug: string) => {
    try {
      const res = await apiFetch<{ items: IntegrationCatalogItem[] }>(
        `/api/integrations/catalog?q=${encodeURIComponent(slug)}&limit=10`,
      );
      const exact = res.items.find((i) => i.slug === slug) || res.items[0];
      if (exact) {
        openConnectModal(exact);
      }
    } catch {
      // ignore
    }
  };

  const handleSubmitConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectTarget) return;
    setConnecting(true);
    try {
      const res = await apiFetch<{
        integration: ConnectedOrgIntegration;
        inboundWebhookSecret: string;
        ping: { ok: boolean; message: string } | null;
      }>('/api/integrations/connect', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          catalogId: connectTarget.id,
          authProtocol: connectTarget.authProtocol,
          baseUrl: formBaseUrl.trim() || undefined,
          secretToken: formSecret.trim() || undefined,
          webhookOutboundUrl: formWebhookOutbound.trim() || undefined,
          autoTest: true,
        }),
      });

      setFreshInboundSecret({
        name: res.integration.name,
        url: res.integration.webhookInboundUrl,
        secret: res.inboundWebhookSecret,
      });
      await loadOrgState();
      emitGlobalToast({
        type: res.ping && !res.ping.ok ? 'info' : 'success',
        title: res.integration.name,
        message: res.ping?.message || `${res.integration.name} connecté avec succès.`,
      });
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Connexion échouée',
        message: err?.message || 'Erreur lors de la connexion.',
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleTestLive = async (item: ConnectedOrgIntegration) => {
    setBusyId(item.id);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        `/api/integrations/${encodeURIComponent(item.id)}/test`,
        {
          method: 'POST',
          body: JSON.stringify({ organizationId }),
        },
      );
      emitGlobalToast({
        type: res.ok ? 'success' : 'error',
        title: 'Test en direct',
        message: res.message,
      });
      await loadOrgState();
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Erreur test en direct',
        message: err?.message || 'Erreur test en direct.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleExecutePingAction = async (item: ConnectedOrgIntegration) => {
    setBusyId(item.id);
    try {
      const res = await apiFetch<{ ok: boolean; httpStatus: number | null; responsePreview: string }>(
        `/api/integrations/${encodeURIComponent(item.id)}/execute`,
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            method: item.webhookOutboundUrl ? 'POST' : 'GET',
            payload: item.webhookOutboundUrl
              ? { event: 'geniis.manual_trigger', organization: organizationName }
              : undefined,
          }),
        },
      );
      emitGlobalToast({
        type: res.ok ? 'success' : 'error',
        title: item.name,
        message: res.ok
          ? `Action exécutée sur ${item.name} (HTTP ${res.httpStatus}).`
          : `Réponse ${res.httpStatus ?? 'réseau'} : ${res.responsePreview.slice(0, 100)}`,
      });
      await loadOrgState();
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Échec action externe',
        message: err?.message || 'Échec action externe.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDisconnect = async (item: ConnectedOrgIntegration) => {
    setBusyId(item.id);
    try {
      await apiFetch(`/api/integrations/${encodeURIComponent(item.id)}?organizationId=${encodeURIComponent(organizationId)}`, {
        method: 'DELETE',
      });
      emitGlobalToast({
        type: 'info',
        title: 'Connecteur déconnecté',
        message: `${item.name} déconnecté.`,
      });
      await loadOrgState();
    } catch (err: any) {
      emitGlobalToast({
        type: 'error',
        title: 'Déconnexion impossible',
        message: err?.message || 'Impossible de déconnecter.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6 studio-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 text-xs font-semibold mb-2">
            <PlugZap className="w-3.5 h-3.5" />
            <span>{totalCatalogCount.toLocaleString('fr-FR')}+ Connecteurs Natifs · Connexion en 30 secondes</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Hub d’Intégrations Universel (3 000+ Apps)'
              : 'Hub d’Intégrations Natives, Webhooks Signés HMAC & Serveurs MCP'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Reliez WhatsApp, Mobile Money, CRM, Comptabilité (Sage, Perfecto, Odoo, QuickBooks), Écoles LMS, WordPress ou Shopify à {organizationName} sans aucune ligne de code.
          </p>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'directory'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Annuaire ({totalCatalogCount.toLocaleString('fr-FR')}+)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('connected')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'connected'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Connectées ({connected.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'logs'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Journaux ({logs.length})
          </button>
        </div>
      </div>

      {activeTab === 'directory' && (
        <>
          {/* 1-Click Recipes */}
          {recipes.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Recettes Prêtes en 1 Clic (Ultra-Simple)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {recipes.slice(0, 3).map((rec) => (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                          {rec.category}
                        </span>
                        <span className="text-[11px] font-mono-tabular text-slate-500">
                          ~{rec.estimatedSetupSeconds}s
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {rec.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {rec.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleOpenRecipeApp(rec.triggerAppSlug)}
                      className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Activer cette recette
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filter bar */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher parmi 3 120+ apps (WhatsApp, Stripe, Odoo, Wave, Shopify...)"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">Toutes catégories (24)</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={selectedProtocol}
                onChange={(e) => setSelectedProtocol(e.target.value as IntegrationAuthProtocol | 'all')}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {Object.entries(PROTOCOL_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setPopularOnly((v) => !v)}
                className={`w-full py-2 px-3 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  popularOnly
                    ? 'bg-sky-50 border-sky-300 text-sky-800 dark:bg-sky-950/60 dark:border-sky-700 dark:text-sky-200'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {popularOnly ? 'Populaires ★' : 'Tous les outils'}
              </button>
            </div>
          </div>

          {/* Results count */}
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              <strong className="font-mono-tabular text-slate-800 dark:text-slate-200">
                {filteredCount.toLocaleString('fr-FR')}
              </strong>{' '}
              connecteurs correspondants sur {totalCatalogCount.toLocaleString('fr-FR')} disponibles
            </span>
            {loadingCatalog && <Loader2 className="w-4 h-4 animate-spin text-sky-600" />}
          </div>

          {/* Catalog grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {catalogItems.map((item) => {
              const isConn = connectedBySlug.get(item.slug);
              return (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-3 hover:border-sky-300 dark:hover:border-sky-700 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {item.category}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                        {item.authProtocol === 'oauth2'
                          ? 'OAuth 2.0'
                          : item.authProtocol === 'webhook'
                            ? 'Webhook'
                            : item.authProtocol === 'mcp_rest'
                              ? 'MCP / REST'
                              : 'Clé API'}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {isConn ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Connecté
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">Configuration 30s</span>
                    )}
                    <button
                      type="button"
                      onClick={() => openConnectModal(item)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        isConn
                          ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          : 'bg-sky-700 hover:bg-sky-800 text-white'
                      }`}
                    >
                      {isConn ? 'Reconfigurer' : 'Connecter en 1 clic'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {catalogItems.length < filteredCount && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingCatalog}
                onClick={() => void loadCatalog(offset + 48, true)}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
              >
                {loadingCatalog && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Afficher plus de connecteurs ({catalogItems.length} / {filteredCount.toLocaleString('fr-FR')})
              </button>
            </div>
          )}
        </>
      )}

      {activeTab === 'connected' && (
        <div className="space-y-4">
          {connected.length === 0 ? (
            <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-3">
              <PlugZap className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Aucune application externe reliée pour le moment
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Parcourez l’annuaire des 3 120+ intégrations pour relier WhatsApp, FeexPay, Google Sheets ou votre CRM en 30 secondes.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('directory')}
                className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
              >
                Explorer l’annuaire
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {connected.map((conn) => (
                <div
                  key={conn.id}
                  className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                          {conn.name}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            conn.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {conn.status === 'active' ? 'Actif' : 'À vérifier'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {conn.category} · Protocole {conn.authProtocol.toUpperCase()} · {conn.triggersCount} exécution(s)
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === conn.id}
                      onClick={() => void handleDisconnect(conn)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      title="Déconnecter"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Inbound webhook */}
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        URL Webhook Entrant Geniis (HMAC SHA-256)
                      </div>
                      <div className="text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
                        {conn.webhookInboundUrl}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(conn.id, conn.webhookInboundUrl)}
                      className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1 shrink-0"
                    >
                      {copiedId === conn.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      Copier
                    </button>
                  </div>

                  {conn.lastTestMessage && (
                    <div className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                      {conn.lastTestStatus === 'ok' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <span>{conn.lastTestMessage}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyId === conn.id}
                      onClick={() => void handleTestLive(conn)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      {busyId === conn.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      Tester en direct
                    </button>
                    {(conn.baseUrl || conn.webhookOutboundUrl) && (
                      <button
                        type="button"
                        disabled={busyId === conn.id}
                        onClick={() => void handleExecutePingAction(conn)}
                        className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Déclencher action
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Aucun appel API ou événement Webhook enregistré pour le moment.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Application</th>
                    <th className="py-2.5 px-4 font-semibold">Flux</th>
                    <th className="py-2.5 px-4 font-semibold">Statut</th>
                    <th className="py-2.5 px-4 font-semibold">Latence</th>
                    <th className="py-2.5 px-4 font-semibold">Détail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                        {log.integrationName}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                        {log.direction}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`font-mono-tabular font-semibold ${
                            log.success ? 'text-emerald-600' : 'text-red-600'
                          }`}
                        >
                          {log.httpStatus ?? (log.success ? 'OK' : 'ERR')}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                        {log.durationMs} ms
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 max-w-md truncate">
                        {log.summary}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 30-Second Guided Connect Modal */}
      {connectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                  {connectTarget.category}
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Connecter {connectTarget.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConnectTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 3 ultra-simple steps */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Guide rapide (30 secondes · Coffre AES-256-GCM)
              </div>
              <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-400 space-y-1">
                {connectTarget.setupSteps.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ol>
            </div>

            {freshInboundSecret ? (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  {freshInboundSecret.name} est connecté et actif !
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      URL Webhook entrante (à coller dans {freshInboundSecret.name}) :
                    </div>
                    <div className="mt-1 p-2 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 font-mono text-[11px] break-all">
                      {freshInboundSecret.url}
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      Clé de signature HMAC (en-tête X-Geniis-Signature) :
                    </div>
                    <div className="mt-1 p-2 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 font-mono text-[11px] break-all">
                      {freshInboundSecret.secret}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setConnectTarget(null);
                    setActiveTab('connected');
                  }}
                  className="w-full py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                >
                  Terminer & Voir mes apps connectées
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitConnect} className="space-y-4">
                {(() => {
                  const guides = resolveIntegrationFieldGuides(connectTarget);
                  return (
                    <>
                      {connectTarget.slug === 'whatsads' && onNavigate && (
                        <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 space-y-2">
                          <div className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                            Méthode recommandée · Connexion en 1 clic sans copier de clé
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            Pour éviter toute saisie manuelle, reliez votre compte WhatsAds directement via OAuth depuis l’espace Chasseur Clients &amp; WhatsAds.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setConnectTarget(null);
                              onNavigate('revenue_hunter');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>Ouvrir la connexion WhatsAds 1 clic</span>
                          </button>
                        </div>
                      )}

                      {/sage-100|saari|perfecto|ebp|ciel/.test(connectTarget.slug.toLowerCase()) &&
                        !connectTarget.slug.toLowerCase().includes('business-cloud') && (
                          <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 space-y-2.5">
                            <div className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                              Logiciel installé sur PC Windows au bureau (sans adresse Internet publique)
                            </div>
                            <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                              Pour relier simplement et en toute sécurité {connectTarget.name} à Geniis, utilisez au choix :
                            </p>
                            <ol className="list-decimal list-inside text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                              <li>
                                <strong>Passerelle locale légère :</strong> installée sur le poste du comptable pour exposer les stocks, devis et écritures de façon sécurisée.
                              </li>
                              <li>
                                <strong>Échange automatisé de fichiers normalisés (CSV / Excel / FEC comptable) :</strong> déposés dans le Coffre Geniis ou Google Drive ; l’agent lit vos stocks/factures et prépare les écritures ou devis prêts à réimporter en 1 clic.
                              </li>
                            </ol>
                            {onNavigate && (
                              <div className="flex flex-wrap gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConnectTarget(null);
                                    onNavigate('runtime');
                                  }}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-700 dark:hover:bg-amber-600 text-white text-[11px] font-semibold"
                                >
                                  <Zap className="w-3.5 h-3.5" />
                                  <span>Passerelle locale (Extensions &amp; Appareils)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConnectTarget(null);
                                    onNavigate('storage');
                                  }}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-[11px] font-semibold text-amber-950 dark:text-amber-200 hover:bg-amber-100/60"
                                >
                                  <span>Coffre Geniis (CSV / Excel / FEC)</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <Link2 className="w-3.5 h-3.5 inline mr-1" />
                          1. URL du serveur / API HTTPS (généralement déjà remplie)
                        </label>
                        <input
                          type="url"
                          value={formBaseUrl}
                          onChange={(e) => setFormBaseUrl(e.target.value)}
                          placeholder={connectTarget.baseUrl || 'https://api.exemple.com/v1'}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1">
                          <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                          <span>{guides.baseUrlHelp}</span>
                        </p>
                        <a
                          href={guides.baseUrlLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                        >
                          <span>{guides.baseUrlLinkLabel}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <KeyRound className="w-3.5 h-3.5 inline mr-1" />
                          2. Clé API ou Jeton d’accès (chiffré dans votre coffre)
                        </label>
                        <input
                          type="password"
                          value={formSecret}
                          onChange={(e) => setFormSecret(e.target.value)}
                          placeholder="Collez ici la clé ou le jeton généré sur votre compte"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1">
                          <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                          <span>{guides.secretHelp}</span>
                        </p>
                        <a
                          href={guides.secretLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-sky-200 dark:border-sky-900 bg-sky-50/60 dark:bg-sky-950/30 text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-100/70 dark:hover:bg-sky-950/60"
                        >
                          <span>{guides.secretLinkLabel}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <Webhook className="w-3.5 h-3.5 inline mr-1" />
                          3. URL Webhook Sortant (Make, n8n, Zapier — optionnel)
                        </label>
                        <input
                          type="url"
                          value={formWebhookOutbound}
                          onChange={(e) => setFormWebhookOutbound(e.target.value)}
                          placeholder="Laissez vide si inutile (ex: https://hook.eu1.make.com/...)"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1">
                          <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                          <span>{guides.webhookHelp}</span>
                        </p>
                        <a
                          href={guides.webhookLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                        >
                          <span>{guides.webhookLinkLabel}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </>
                  );
                })()}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConnectTarget(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={connecting}
                    className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    {connecting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Activity className="w-3.5 h-3.5" />
                    )}
                    Tester & Activer maintenant
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
