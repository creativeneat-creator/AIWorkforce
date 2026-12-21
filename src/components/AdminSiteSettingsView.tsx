import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  CheckCircle2,
  Crop,
  Download,
  ExternalLink,
  FileText,
  Globe2,
  HelpCircle,
  ImagePlus,
  Inbox,
  KeyRound,
  Laptop,
  Link2,
  MessageSquare,
  Monitor,
  Moon,
  Phone,
  Plus,
  Radar,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  Smartphone,
  Sun,
  Terminal,
  Trash2,
  Upload,
  Database,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AppInstallerEntry,
  AppInstallerPlatform,
  SeoLocalPage,
  SiteAdminSettings,
  SiteContactMessage,
  SiteFaqItem,
} from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { autoTrimLogoFromDataUrl, autoTrimLogoImage } from '../lib/imageCompression';
import { SmartBrandLogo } from './SmartBrandLogo';

export type SiteSettingsTab = 'identity' | 'seo' | 'warroom_jump' | 'analytics' | 'apps' | 'faq' | 'rag' | 'legal';

interface AdminSiteSettingsViewProps {
  organizationId: string;
  initialTab?: SiteSettingsTab;
  onJumpToWarRoom: () => void;
  onSiteSettingsSaved?: () => void;
}

interface AdminSiteSettingsResponse {
  settings: SiteAdminSettings;
  faqs: SiteFaqItem[];
  localPages: SeoLocalPage[];
  contactMessages: SiteContactMessage[];
  sitemapPreviewXml: string;
  migrationStatus: { ready: boolean; missingTables: string[] };
}

export const AdminSiteSettingsView: React.FC<AdminSiteSettingsViewProps> = ({
  organizationId,
  initialTab = 'identity',
  onJumpToWarRoom,
  onSiteSettingsSaved,
}) => {
  const [activeTab, setActiveTab] = useState<Exclude<SiteSettingsTab, 'warroom_jump'>>(
    initialTab === 'warroom_jump' ? 'identity' : initialTab,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [settings, setSettings] = useState<SiteAdminSettings | null>(null);
  const [faqs, setFaqs] = useState<SiteFaqItem[]>([]);
  const [localPages, setLocalPages] = useState<SeoLocalPage[]>([]);
  const [contactMessages, setContactMessages] = useState<SiteContactMessage[]>([]);
  const [sitemapPreviewXml, setSitemapPreviewXml] = useState('');
  const [migrationReady, setMigrationReady] = useState(true);
  const [missingMigrationTables, setMissingMigrationTables] = useState<string[]>([]);

  const [serpapiKeyInput, setSerpapiKeyInput] = useState('');
  const [gscTokenInput, setGscTokenInput] = useState('');
  const [newKeywordInput, setNewKeywordInput] = useState('');
  const [extraPathInput, setExtraPathInput] = useState('');
  const [customAboutUrl, setCustomAboutUrl] = useState('');

  // New FAQ state
  const [newFaqQuestion, setNewFaqQuestion] = useState('');
  const [newFaqAnswer, setNewFaqAnswer] = useState('');
  const [newFaqCountry, setNewFaqCountry] = useState('ALL');
  const [newFaqCategory, setNewFaqCategory] = useState('Général');

  // Logo auto-trim & Apps installers upload state
  const [autoTrimLogoEnabled, setAutoTrimLogoEnabled] = useState(true);
  const [uploadingPlatform, setUploadingPlatform] = useState<AppInstallerPlatform | null>(null);

  useEffect(() => {
    if (initialTab && initialTab !== 'warroom_jump') {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminSiteSettingsResponse>(
        `/api/admin/site-settings?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setSettings(res.settings);
      setFaqs(res.faqs);
      setLocalPages(res.localPages);
      setContactMessages(res.contactMessages);
      setSitemapPreviewXml(res.sitemapPreviewXml);
      setMigrationReady(res.migrationStatus?.ready !== false);
      setMissingMigrationTables(res.migrationStatus?.missingTables || []);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de charger les réglages du site.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveAll = async () => {
    if (!settings) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ settings: SiteAdminSettings; sitemapPreviewXml: string }>(
        '/api/admin/site-settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            organizationId,
            ...settings,
            ...(serpapiKeyInput.trim() ? { serpapiKeyInput: serpapiKeyInput.trim() } : {}),
            ...(gscTokenInput.trim() ? { gscTokenInput: gscTokenInput.trim() } : {}),
          }),
        },
      );
      setSettings(res.settings);
      setSitemapPreviewXml(res.sitemapPreviewXml);
      setSerpapiKeyInput('');
      setGscTokenInput('');
      setNotice('Réglages du site enregistrés et synchronisés avec le moteur SEO.');
      onSiteSettingsSaved?.();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const dataUrlToFile = async (dataUrl: string, fallbackName: string): Promise<File> => {
    const resp = await fetch(dataUrl);
    const blob = await resp.blob();
    const ext = blob.type.includes('webp')
      ? 'webp'
      : blob.type.includes('jpeg') || blob.type.includes('jpg')
      ? 'jpg'
      : blob.type.includes('svg')
      ? 'svg'
      : 'png';
    return new File([blob], `${fallbackName}.${ext}`, { type: blob.type || 'image/png' });
  };

  const uploadBrandMediaFile = async (
    file: File,
    slot: 'logo-light' | 'logo-dark' | 'favicon' | 'about-hero',
  ): Promise<{ url: string; provider: string; savedPercent?: number; sizeBytes?: number }> => {
    const fd = new FormData();
    fd.append('organizationId', organizationId);
    fd.append('slot', slot);
    fd.append('file', file);
    const res = await apiFetch<{
      url: string;
      provider: string;
      savedPercent?: number;
      sizeBytes?: number;
      error?: string;
    }>('/api/admin/site-settings/brand-media-upload', {
      method: 'POST',
      body: fd,
    });
    if (!res?.url) {
      throw new Error(res?.error || 'Échec du téléversement vers le stockage externe (Backblaze B2 / Cloudflare R2).');
    }
    return {
      url: res.url,
      provider: res.provider,
      savedPercent: res.savedPercent,
      sizeBytes: res.sizeBytes,
    };
  };

  const persistPartialBrandSettings = async (patch: Partial<SiteAdminSettings>): Promise<SiteAdminSettings | null> => {
    try {
      const res = await apiFetch<{ settings: SiteAdminSettings; sitemapPreviewXml?: string }>(
        '/api/admin/site-settings',
        {
          method: 'PUT',
          skipConfirm: true,
          body: JSON.stringify({ organizationId, ...patch }),
        },
      );
      if (res?.settings) {
        setSettings(res.settings);
        if (res.sitemapPreviewXml) setSitemapPreviewXml(res.sitemapPreviewXml);
      }
      onSiteSettingsSaved?.();
      return res?.settings || null;
    } catch {
      return null;
    }
  };

  const handleFileUploadDataUrl = async (
    file: File | undefined,
    onLoaded: (uploadedUrl: string) => Partial<SiteAdminSettings> | void,
    slot: 'logo-light' | 'logo-dark' | 'favicon' | 'about-hero' = 'about-hero',
  ) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Image trop volumineuse (max 5 Mo).');
      return;
    }
    setError(null);
    setNotice('Compression sans perte et envoi vers le stockage externe...');
    try {
      const uploaded = await uploadBrandMediaFile(file, slot);
      const patch = onLoaded(uploaded.url);
      let persisted = false;
      if (patch && typeof patch === 'object') {
        const saved = await persistPartialBrandSettings(patch);
        persisted = Boolean(saved);
      }
      const label = uploaded.provider === 'backblaze_b2' ? 'Backblaze B2 (privé)' : 'Cloudflare R2 (privé)';
      const compInfo = uploaded.savedPercent && uploaded.savedPercent > 0 ? ` · compressé -${uploaded.savedPercent}%` : '';
      const subject = slot === 'favicon' ? 'Favicon' : 'Image';
      setNotice(
        persisted
          ? `${subject} stocké sur ${label}${compInfo} et appliqué sur tout le site.`
          : `${subject} stocké sur ${label}${compInfo}. Enregistrez pour appliquer.`,
      );
    } catch (err: any) {
      setNotice(null);
      setError(
        err?.message ||
          'Impossible d’envoyer l’image : vérifiez que Backblaze B2 ou Cloudflare R2 est activé dans Admin → Base de données.',
      );
    }
  };

  const handleLogoFileUpload = async (file: File | undefined, mode: 'light' | 'dark' = 'light') => {
    if (!file || !settings) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Logo trop volumineux (max 5 Mo).');
      return;
    }
    setError(null);
    const slot = mode === 'dark' ? 'logo-dark' : 'logo-light';
    const targetKey = mode === 'dark' ? 'logoUrlDark' : 'logoUrlLight';
    let fileToUpload: File = file;
    let trimInfo = '';

    if (autoTrimLogoEnabled) {
      try {
        const res = await autoTrimLogoImage(file);
        if (res.dataUrl) {
          fileToUpload = await dataUrlToFile(res.dataUrl, slot);
          if (res.trimmed) {
            trimInfo = ` recadré (${res.width}×${res.height} px)`;
          }
        }
      } catch {
        // upload original file if auto-trim isn't supported for this format (e.g. SVG)
      }
    }

    setNotice(`Compression sans perte et envoi du logo ${mode === 'dark' ? 'thème sombre' : 'thème clair'}...`);
    try {
      const uploaded = await uploadBrandMediaFile(fileToUpload, slot);
      const patch: Partial<SiteAdminSettings> = { [targetKey]: uploaded.url };
      if (mode === 'light' || !settings.logoUrl) {
        patch.logoUrl = uploaded.url;
      }
      setSettings({ ...settings, ...patch });
      const saved = await persistPartialBrandSettings(patch);
      const label = uploaded.provider === 'backblaze_b2' ? 'Backblaze B2 (privé)' : 'Cloudflare R2 (privé)';
      const compInfo = uploaded.savedPercent && uploaded.savedPercent > 0 ? ` · compressé -${uploaded.savedPercent}%` : '';
      setNotice(
        saved
          ? `Logo ${mode === 'dark' ? 'thème sombre' : 'thème clair'}${trimInfo} stocké sur ${label}${compInfo} et appliqué.`
          : `Logo ${mode === 'dark' ? 'thème sombre' : 'thème clair'}${trimInfo} stocké sur ${label}${compInfo}. Enregistrez pour appliquer.`,
      );
    } catch (err: any) {
      setNotice(null);
      setError(
        err?.message ||
          'Échec d’envoi du logo : vérifiez que Backblaze B2 ou Cloudflare R2 est activé dans Admin → Base de données.',
      );
    }
  };

  const handleTrimLogo = async (mode: 'light' | 'dark') => {
    const targetUrl = mode === 'dark' ? settings?.logoUrlDark : settings?.logoUrlLight || settings?.logoUrl;
    if (!targetUrl) return;
    setError(null);
    const slot = mode === 'dark' ? 'logo-dark' : 'logo-light';
    try {
      const res = await autoTrimLogoFromDataUrl(targetUrl);
      if (!res.trimmed) {
        setNotice('Aucune marge vide superflue à rogner sur ce logo.');
        return;
      }
      const trimmedFile = await dataUrlToFile(res.dataUrl, slot);
      const uploaded = await uploadBrandMediaFile(trimmedFile, slot);
      const targetKey = mode === 'dark' ? 'logoUrlDark' : 'logoUrlLight';
      const patch: Partial<SiteAdminSettings> = { [targetKey]: uploaded.url };
      if (mode === 'light' || !settings?.logoUrl) {
        patch.logoUrl = uploaded.url;
      }
      setSettings({ ...settings!, ...patch });
      const saved = await persistPartialBrandSettings(patch);
      const label = uploaded.provider === 'backblaze_b2' ? 'Backblaze B2 (privé)' : 'Cloudflare R2 (privé)';
      setNotice(
        saved
          ? `Logo ${mode === 'dark' ? 'sombre' : 'clair'} recadré (${res.width}×${res.height} px), stocké sur ${label} et appliqué.`
          : `Logo ${mode === 'dark' ? 'sombre' : 'clair'} recadré (${res.width}×${res.height} px) et stocké sur ${label}. Enregistrez pour appliquer.`,
      );
    } catch (err: any) {
      setError(err?.message || 'Impossible de recadrer ou d’envoyer cette image.');
    }
  };

  const updateAppInstallerEntry = (
    platform: AppInstallerPlatform,
    patch: Partial<AppInstallerEntry>,
  ) => {
    if (!settings) return;
    const prevAll = settings.appInstallers || {};
    const prevEntry: AppInstallerEntry = prevAll[platform] || {
      platform,
      mode: 'auto_fallback',
    };
    setSettings({
      ...settings,
      appInstallers: {
        ...prevAll,
        [platform]: {
          ...prevEntry,
          ...patch,
          platform,
          updatedAt: new Date().toISOString(),
        },
      },
    });
  };

  const handleUploadInstallerBinary = async (
    platform: AppInstallerPlatform,
    file: File | undefined,
  ) => {
    if (!file || !settings) return;
    if (file.size > 150 * 1024 * 1024) {
      setError('Installateur trop volumineux (max 150 Mo). Pour les gros binaires, utilisez un lien direct HTTPS.');
      return;
    }
    setUploadingPlatform(platform);
    setError(null);
    setNotice(null);
    try {
      const existing = settings.appInstallers?.[platform];
      const fd = new FormData();
      fd.append('organizationId', organizationId);
      fd.append('platform', platform);
      if (existing?.version) fd.append('version', existing.version);
      if (existing?.releaseNotes) fd.append('releaseNotes', existing.releaseNotes);
      fd.append('file', file);

      const res = await apiFetch<{ entry: AppInstallerEntry; settings: SiteAdminSettings }>(
        '/api/admin/site-settings/installer-upload',
        {
          method: 'POST',
          body: fd,
          confirmTitle: `Téléverser l’installateur ${platform}`,
          confirmDescription: `Publier « ${file.name} » comme téléchargement officiel ${platform}.`,
        },
      );
      setSettings(res.settings);
      setNotice(`Installateur ${platform} (« ${res.entry.fileName} ») téléversé et activé immédiatement sur le site.`);
      onSiteSettingsSaved?.();
    } catch (err: any) {
      if (!isActionCancelled(err)) {
        setError(err?.message || `Erreur téléversement installateur ${platform}.`);
      }
    } finally {
      setUploadingPlatform(null);
    }
  };

  const handleAddFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFaqQuestion.trim() || !newFaqAnswer.trim()) return;
    setError(null);
    try {
      const res = await apiFetch<{ faq: SiteFaqItem }>('/api/admin/faqs', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          question: newFaqQuestion.trim(),
          answer: newFaqAnswer.trim(),
          countryCode: newFaqCountry,
          category: newFaqCategory,
          published: true,
        }),
      });
      setFaqs((prev) => [res.faq, ...prev]);
      setNewFaqQuestion('');
      setNewFaqAnswer('');
      setNotice('Question FAQ publiée et injectée dans le JSON-LD.');
      onSiteSettingsSaved?.();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur ajout FAQ.');
    }
  };

  const handleToggleFaqPublish = async (faq: SiteFaqItem) => {
    try {
      const res = await apiFetch<{ faq: SiteFaqItem }>(`/api/admin/faqs/${faq.id}`, {
        method: 'PUT',
        body: JSON.stringify({ organizationId, published: !faq.published }),
      });
      setFaqs((prev) => prev.map((f) => (f.id === faq.id ? res.faq : f)));
      onSiteSettingsSaved?.();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur mise à jour FAQ.');
    }
  };

  const handleDeleteFaq = async (id: string) => {
    try {
      await apiFetch(`/api/admin/faqs/${id}?organizationId=${encodeURIComponent(organizationId)}`, {
        method: 'DELETE',
      });
      setFaqs((prev) => prev.filter((f) => f.id !== id));
      onSiteSettingsSaved?.();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur suppression FAQ.');
    }
  };

  const handleUpdateContactStatus = async (
    id: string,
    status: 'new' | 'in_progress' | 'resolved',
  ) => {
    try {
      const res = await apiFetch<{ message: SiteContactMessage }>(`/api/admin/contact-messages/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ organizationId, status }),
      });
      setContactMessages((prev) => prev.map((m) => (m.id === id ? res.message : m)));
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur mise à jour statut message.');
    }
  };

  // RAG & WhatsAds Live Memory State
  const [ragStats, setRagStats] = useState<{
    totalDocsCount: number;
    whatsadsStatus: {
      baseUrl: string;
      liveDomain: string;
      countriesCount: number;
      publishersCount: number;
      activeCampaignsCount: number;
      validatedEventsCount: number;
      dataPolicy: string;
      lastCheckedAt: string;
      status: string;
    };
    categories: Record<string, number>;
  } | null>(null);
  const [syncingWhatsAds, setSyncingWhatsAds] = useState(false);
  const [testRagQuery, setTestRagQuery] = useState('Comment activer le mode absence jusqu’à vendredi ?');
  const [testRagResult, setTestRagResult] = useState<any>(null);
  const [testingRag, setTestingRag] = useState(false);
  const [newCustomRagTitle, setNewCustomRagTitle] = useState('');
  const [newCustomRagExcerpt, setNewCustomRagExcerpt] = useState('');
  const [newCustomRagCategory, setNewCustomRagCategory] = useState('procedures_internes');
  const [addingCustomRag, setAddingCustomRag] = useState(false);

  const loadRagStats = useCallback(async () => {
    try {
      const res = await apiFetch<any>('/api/jarvis/admin-stats');
      if (res) setRagStats(res);
    } catch {
      // non blocking
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'rag') {
      void loadRagStats();
    }
  }, [activeTab, loadRagStats]);

  const handleSyncWhatsAds = async () => {
    setSyncingWhatsAds(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/jarvis/sync-whatsads', { method: 'POST' });
      setNotice(`WhatsAds analysé avec succès. Domaine actif : ${res?.whatsads?.liveDomain || 'whatsads.onrender.com'}`);
      await loadRagStats();
    } catch (err: any) {
      setError(err?.message || 'Erreur synchronisation WhatsAds.');
    } finally {
      setSyncingWhatsAds(false);
    }
  };

  const handleRunTestRag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testRagQuery.trim()) return;
    setTestingRag(true);
    try {
      const res = await apiFetch<any>('/api/jarvis/public-rag', {
        method: 'POST',
        body: JSON.stringify({ query: testRagQuery.trim(), targetLanguage: 'fr' }),
      });
      setTestRagResult(res);
    } catch (err: any) {
      setError(err?.message || 'Erreur test RAG.');
    } finally {
      setTestingRag(false);
    }
  };

  const handleAddCustomRagDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomRagTitle.trim() || !newCustomRagExcerpt.trim()) return;
    setAddingCustomRag(true);
    setError(null);
    try {
      await apiFetch<any>('/api/jarvis/admin-doc', {
        method: 'POST',
        body: JSON.stringify({
          title: newCustomRagTitle.trim(),
          excerpt: newCustomRagExcerpt.trim(),
          category: newCustomRagCategory,
        }),
      });
      setNewCustomRagTitle('');
      setNewCustomRagExcerpt('');
      setNotice('Fiche ajoutée avec succès dans la mémoire de Geniis.');
      await loadRagStats();
    } catch (err: any) {
      setError(err?.message || 'Erreur ajout fiche RAG.');
    } finally {
      setAddingCustomRag(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
        Chargement des réglages complets du site & SEO...
      </div>
    );
  }

  const titleLen = settings.seoConfig.metaTitle.trim().length;
  const descLen = settings.seoConfig.metaDescription.trim().length;

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Réglages Site & Identité Complète
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Configurez la marque, le logo, les coordonnées, GA4, Google Search Console, robots.txt, Sitemap XML, FAQ et mentions légales.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualiser
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Enregistrement...' : 'Enregistrer les réglages'}
          </button>
        </div>
      </div>

      {!migrationReady && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 space-y-1">
          {missingMigrationTables.includes('supabase_unconfigured') ? (
            <p>
              <strong>Mode mémoire actif :</strong> aucune variable Supabase (<span className="font-mono">SUPABASE_URL</span> / <span className="font-mono">SUPABASE_SERVICE_ROLE_KEY</span>) n’est encore configurée sur ce serveur. Configurez-les dans l’onglet Base de données ou votre environnement pour activer la persistance PostgreSQL.
            </p>
          ) : (
            <p>
              <strong>Mode mémoire actif :</strong> tables manquantes dans Postgres ({missingMigrationTables.join(', ')}). Exécutez <span className="font-mono font-semibold">supabase/migrations/007_site_settings_and_genuis_seo.sql</span> (script désormais idempotent et sans erreur de policy) dans votre éditeur SQL Supabase.
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        {[
          { id: 'identity' as const, label: 'Identité, Logo & Contact', icon: Building2 },
          { id: 'seo' as const, label: 'SEO Complet, Réseaux, robots & Sitemap', icon: Globe2 },
          { id: 'warroom_jump' as const, label: 'Genuis SEO War Room & Lab', icon: Radar },
          { id: 'analytics' as const, label: 'GA4, Search Console & Clés', icon: BarChart3 },
          { id: 'apps' as const, label: 'Apps & Installateurs (.exe/.dmg)', icon: Download },
          { id: 'faq' as const, label: `FAQ Dynamique (${faqs.length})`, icon: HelpCircle },
          { id: 'rag' as const, label: `Mémoire RAG & WhatsAds (${ragStats?.totalDocsCount || '26+'})`, icon: Sparkles },
          { id: 'legal' as const, label: 'Pages Légales & À propos', icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'warroom_jump') {
                  onJumpToWarRoom();
                } else {
                  setActiveTab(tab.id);
                }
              }}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-slate-900 dark:bg-sky-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: IDENTITY, LOGO, CONTACTS & INBOX ==================== */}
      {activeTab === 'identity' && (
        <div className="space-y-6">
          {/* Logo Block: Dual-Mode Light & Dark */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-6">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <span>Logos & Emblèmes du site (Thème Clair & Thème Sombre)</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800">
                    2 Modes Dédiés
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Téléversez un logo optimisé pour fond clair et un logo contrasté pour fond sombre. Le site bascule automatiquement selon le thème du visiteur.
                </p>
              </div>
              {(settings.logoUrl || settings.logoUrlLight || settings.logoUrlDark) && (
                <button
                  type="button"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      logoUrl: '',
                      logoUrlLight: '',
                      logoUrlDark: '',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Réinitialiser tous les logos
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* 1. Logo Thème Clair */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <Sun className="w-4 h-4 text-amber-500" />
                    <span>1. Logo Thème Clair (Fond Blanc / Lumineux)</span>
                  </div>
                  {(settings.logoUrlLight || settings.logoUrl) && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          logoUrlLight: '',
                          logoUrl: settings.logoUrlDark || '',
                        })
                      }
                      className="text-[11px] text-slate-500 hover:text-red-600 transition-colors"
                    >
                      Effacer
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-center p-3 rounded-lg border border-slate-200 bg-white h-28 overflow-hidden shadow-xs">
                  {settings.logoUrlLight || settings.logoUrl ? (
                    <SmartBrandLogo
                      src={settings.logoUrlLight || settings.logoUrl}
                      alt={`${settings.siteName} (clair)`}
                      className="max-h-20 max-w-full object-contain"
                    />
                  ) : (
                    <div className="flex items-center gap-2 text-slate-400 text-xs">
                      <div className="w-8 h-8 rounded-md bg-sky-700 text-white flex items-center justify-center font-bold text-xs">
                        G
                      </div>
                      <span>{settings.siteName} (aucun logo clair)</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      Téléverser le logo clair (PNG, SVG, JPG, WebP)
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleLogoFileUpload(e.target.files?.[0], 'light')}
                      className="mt-1 block w-full text-xs text-slate-600 dark:text-slate-400 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-sky-50 file:text-sky-700 dark:file:bg-sky-950 dark:file:text-sky-300"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      Ou URL directe du logo clair
                    </span>
                    <input
                      type="url"
                      value={settings.logoUrlLight ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSettings({
                          ...settings,
                          logoUrlLight: val,
                          logoUrl: val || settings.logoUrlDark || '',
                        });
                      }}
                      placeholder="https://.../logo-light.png"
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </label>
                  {(settings.logoUrlLight || settings.logoUrl) && (
                    <button
                      type="button"
                      onClick={() => void handleTrimLogo('light')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Crop className="w-3 h-3" />
                      Recadrer marges vides (clair)
                    </button>
                  )}
                </div>
              </div>

              {/* 2. Logo Thème Sombre */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <Moon className="w-4 h-4 text-sky-400" />
                    <span>2. Logo Thème Sombre (Fond Sombre / Slate-950)</span>
                  </div>
                  {settings.logoUrlDark && (
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, logoUrlDark: '' })}
                      className="text-[11px] text-slate-500 hover:text-red-600 transition-colors"
                    >
                      Effacer
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-center p-3 rounded-lg border border-slate-800 bg-slate-950 h-28 overflow-hidden shadow-xs">
                  {settings.logoUrlDark ? (
                    <SmartBrandLogo
                      src={settings.logoUrlDark}
                      alt={`${settings.siteName} (sombre)`}
                      className="max-h-20 max-w-full object-contain"
                    />
                  ) : settings.logoUrlLight || settings.logoUrl ? (
                    <div className="text-center space-y-1">
                      <SmartBrandLogo
                        src={settings.logoUrlLight || settings.logoUrl}
                        alt={`${settings.siteName} (fallback)`}
                        className="max-h-16 max-w-full object-contain opacity-75 mx-auto"
                      />
                      <div className="text-[10px] text-slate-400">
                        (Utilise le logo clair par défaut)
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-slate-400 text-xs">
                      <div className="w-8 h-8 rounded-md bg-sky-600 text-white flex items-center justify-center font-bold text-xs">
                        G
                      </div>
                      <span>{settings.siteName} (aucun logo sombre)</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      Téléverser le logo sombre (PNG, SVG, JPG, WebP)
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleLogoFileUpload(e.target.files?.[0], 'dark')}
                      className="mt-1 block w-full text-xs text-slate-600 dark:text-slate-400 file:mr-2.5 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-sky-50 file:text-sky-700 dark:file:bg-sky-950 dark:file:text-sky-300"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      Ou URL directe du logo sombre
                    </span>
                    <input
                      type="url"
                      value={settings.logoUrlDark || ''}
                      onChange={(e) => setSettings({ ...settings, logoUrlDark: e.target.value })}
                      placeholder="https://.../logo-dark.png"
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </label>
                  {settings.logoUrlDark && (
                    <button
                      type="button"
                      onClick={() => void handleTrimLogo('dark')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Crop className="w-3 h-3" />
                      Recadrer marges vides (sombre)
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoTrimLogoEnabled}
                  onChange={(e) => setAutoTrimLogoEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span>Recadrage automatique des marges vides/blanches au téléversement</span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                    {settings.faviconUrl ? (
                      <SmartBrandLogo
                        src={settings.faviconUrl}
                        alt="Favicon"
                        className="w-5 h-5 object-contain"
                      />
                    ) : (
                      <Globe2 className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      Favicon du navigateur (ICO, PNG, SVG, WebP)
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Stocké en privé sur Backblaze B2 / Cloudflare R2
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Téléverser favicon</span>
                    <input
                      type="file"
                      accept=".ico,.png,.svg,.webp,.jpg,.jpeg,image/x-icon,image/vnd.microsoft.icon,image/png,image/svg+xml,image/webp,image/jpeg"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleFileUploadDataUrl(
                          file,
                          (url) => {
                            const patch = { faviconUrl: url };
                            setSettings({ ...settings, ...patch });
                            return patch;
                          },
                          'favicon',
                        );
                      }}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="text"
                    value={settings.faviconUrl}
                    onChange={(e) => setSettings({ ...settings, faviconUrl: e.target.value })}
                    placeholder="Ou URL directe : https://.../favicon.ico"
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs w-56 sm:w-64"
                  />
                  {settings.faviconUrl && (
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, faviconUrl: '' })}
                      className="px-2 py-1 text-[11px] text-slate-500 hover:text-red-600 transition-colors"
                    >
                      Effacer
                    </button>
                  )}
                </div>
              </div>
            </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                  <div className="sm:col-span-8 space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                      Affichage Entête & Pied de page (bascule exclusive Logo ↔ Nom)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        {
                          id: 'logo_only' as const,
                          label: 'Logo seul (Nom masqué)',
                          hint: 'Recommandé si le logo contient le nom',
                        },
                        {
                          id: 'name_only' as const,
                          label: 'Nom seul (Logo masqué)',
                          hint: 'Affiche le texte sans image',
                        },
                        {
                          id: 'logo_and_name' as const,
                          label: 'Logo + Nom',
                          hint: 'Emblème + titre côte à côte',
                        },
                      ].map((opt) => {
                        const active = (settings.seoConfig.brandDisplayMode || 'logo_only') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setSettings({
                                ...settings,
                                seoConfig: { ...settings.seoConfig, brandDisplayMode: opt.id },
                              })
                            }
                            className={`p-2.5 rounded-lg border text-left transition ${
                              active
                                ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/40 ring-1 ring-sky-600'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {opt.label}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {opt.hint}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sm:col-span-4 space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                      Taille du logo (Entête & Footer)
                    </span>
                    <select
                      value={settings.seoConfig.brandLogoSize || 'standard'}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          seoConfig: {
                            ...settings.seoConfig,
                            brandLogoSize: e.target.value as 'compact' | 'standard' | 'large',
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                    >
                      <option value="compact">Compact (44 px)</option>
                      <option value="standard">Standard · Lisible (56 px)</option>
                      <option value="large">Grand format (68 px)</option>
                    </select>
                  </div>
                </div>
          </section>

          {/* Brand & Legal Identity */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Identité du site, crédits & thème par défaut
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Nom du site</span>
                <input
                  type="text"
                  value={settings.siteName}
                  onChange={(e) => setSettings({ ...settings, siteName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Raison sociale légale</span>
                <input
                  type="text"
                  value={settings.companyLegalName}
                  onChange={(e) => setSettings({ ...settings, companyLegalName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              <label className="block md:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Slogan principal</span>
                <input
                  type="text"
                  value={settings.slogan}
                  onChange={(e) => setSettings({ ...settings, slogan: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Développé par (Crédit)</span>
                <input
                  type="text"
                  value={settings.developerCreditName}
                  onChange={(e) => setSettings({ ...settings, developerCreditName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Thème d’affichage par défaut (visiteurs)
                </span>
                <select
                  value={settings.defaultTheme}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultTheme: e.target.value === 'dark' ? 'dark' : 'light' })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                >
                  <option value="light">Clair (recommandé)</option>
                  <option value="dark">Sombre</option>
                </select>
              </label>
              <label className="block md:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Modèle Copyright dynamique (variables : {'{year}'}, {'{siteName}'}, {'{companyLegalName}'}, {'{developerCreditName}'})
                </span>
                <input
                  type="text"
                  value={settings.copyrightTemplate}
                  onChange={(e) => setSettings({ ...settings, copyrightTemplate: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                  <span>
                    Rendu en direct :{' '}
                    {(settings.copyrightTemplate || '')
                      .replace(/\{year\}/gi, String(new Date().getFullYear()))
                      .replace(/\{siteName\}/gi, settings.siteName)
                      .replace(/\{companyLegalName\}/gi, settings.companyLegalName)
                      .replace(/\{developerCreditName\}/gi, settings.developerCreditName)}
                  </span>
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Appartenance officielle : Groupe Genuis Box
                  </span>
                </div>
              </label>
              <label className="block md:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Description complète du site (pied de page & À propos)
                </span>
                <textarea
                  rows={2}
                  value={settings.siteDescription}
                  onChange={(e) => setSettings({ ...settings, siteDescription: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
            </div>
          </section>

          {/* Public Contact & Bank Details */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Coordonnées publiques, SLA support & coordonnées bancaires
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Téléphone principal</span>
                <input
                  type="text"
                  value={settings.contactPhone1}
                  onChange={(e) => setSettings({ ...settings, contactPhone1: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Téléphone secondaire</span>
                <input
                  type="text"
                  value={settings.contactPhone2}
                  onChange={(e) => setSettings({ ...settings, contactPhone2: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Numéro WhatsApp support</span>
                <input
                  type="text"
                  value={settings.whatsappNumber}
                  onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Email Support</span>
                <input
                  type="email"
                  value={settings.supportEmail}
                  onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Email DPO (RGPD)</span>
                <input
                  type="email"
                  value={settings.dpoEmail}
                  onChange={(e) => setSettings({ ...settings, dpoEmail: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Email Juridique</span>
                <input
                  type="email"
                  value={settings.legalEmail}
                  onChange={(e) => setSettings({ ...settings, legalEmail: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block md:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Adresse physique / Siège</span>
                <input
                  type="text"
                  value={settings.physicalAddress}
                  onChange={(e) => setSettings({ ...settings, physicalAddress: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Horaires support</span>
                <input
                  type="text"
                  value={settings.supportHours}
                  onChange={(e) => setSettings({ ...settings, supportHours: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">SLA Réponse support</span>
                <input
                  type="text"
                  value={settings.supportSla}
                  onChange={(e) => setSettings({ ...settings, supportSla: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Disponibilité Hotline</span>
                <input
                  type="text"
                  value={settings.hotlineAvailability}
                  onChange={(e) => setSettings({ ...settings, hotlineAvailability: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Délai / Frais paiements</span>
                <input
                  type="text"
                  value={`${settings.withdrawalSla} · ${settings.withdrawalFee}`}
                  onChange={(e) => setSettings({ ...settings, withdrawalSla: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Bénéficiaire bancaire</span>
                <input
                  type="text"
                  value={settings.bankBeneficiary}
                  onChange={(e) => setSettings({ ...settings, bankBeneficiary: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Banque partenaire</span>
                <input
                  type="text"
                  value={settings.bankName}
                  onChange={(e) => setSettings({ ...settings, bankName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">IBAN</span>
                <input
                  type="text"
                  value={settings.bankIban}
                  onChange={(e) => setSettings({ ...settings, bankIban: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">BIC / SWIFT</span>
                <input
                  type="text"
                  value={settings.bankBic}
                  onChange={(e) => setSettings({ ...settings, bankBic: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>
            </div>

            {/* Live Emerald Contact Preview Card */}
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 text-xs text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold">Aperçu public Contact & Pied de page</div>
                <div className="mt-0.5 text-emerald-800/90 dark:text-emerald-300/90">
                  {settings.physicalAddress} · {settings.contactPhone1} · {settings.supportEmail} · {settings.supportHours}
                </div>
              </div>
              <span className="font-mono-tabular font-semibold">{settings.supportSla}</span>
            </div>
          </section>

          {/* About Page Hero Selector */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Image principale · Page À propos & Présentation
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {settings.aboutGallery.map((imgUrl) => {
                const selected = settings.aboutHeroUrl === imgUrl;
                return (
                  <button
                    key={imgUrl}
                    type="button"
                    onClick={() => setSettings({ ...settings, aboutHeroUrl: imgUrl })}
                    className={`relative rounded-xl overflow-hidden aspect-video border-2 transition-all ${
                      selected ? 'border-emerald-600 ring-2 ring-emerald-500/30' : 'border-slate-200 dark:border-slate-800 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img src={imgUrl} alt="Sélection À propos" className="w-full h-full object-cover" />
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Téléverser une image personnalisée
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleFileUploadDataUrl(e.target.files?.[0], (url) => {
                      const patch = {
                        aboutHeroUrl: url,
                        aboutGallery: [url, ...settings.aboutGallery].slice(0, 8),
                      };
                      setSettings({
                        ...settings,
                        ...patch,
                      });
                      return patch;
                    })
                  }
                  className="mt-1 block w-full text-xs text-slate-600 dark:text-slate-400"
                />
              </label>
              <div className="flex items-end gap-2">
                <label className="flex-1 block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ou URL d’image externe
                  </span>
                  <input
                    type="url"
                    value={customAboutUrl}
                    onChange={(e) => setCustomAboutUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (!customAboutUrl.trim()) return;
                    setSettings({
                      ...settings,
                      aboutHeroUrl: customAboutUrl.trim(),
                      aboutGallery: [customAboutUrl.trim(), ...settings.aboutGallery].slice(0, 8),
                    });
                    setCustomAboutUrl('');
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 text-white text-xs font-semibold"
                >
                  Appliquer
                </button>
              </div>
            </div>
          </section>

          {/* Contact Messages Inbox */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Inbox className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Messages reçus depuis la page Contact ({contactMessages.length})
                </h2>
              </div>
            </div>

            {contactMessages.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                Aucun message reçu depuis le formulaire public pour le moment.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {contactMessages.map((msg) => (
                  <div key={msg.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{msg.senderName}</span>
                        <span className="text-slate-500">{msg.senderEmail}</span>
                        <span className="text-slate-400">· {new Date(msg.createdAt).toLocaleString('fr-FR')}</span>
                      </div>
                      <div className="text-sm font-medium text-slate-800 dark:text-slate-200">{msg.subject}</div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap">{msg.message}</p>
                    </div>
                    <select
                      value={msg.status}
                      onChange={(e) =>
                        handleUpdateContactStatus(
                          msg.id,
                          e.target.value as 'new' | 'in_progress' | 'resolved',
                        )
                      }
                      className="shrink-0 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
                    >
                      <option value="new">Nouveau</option>
                      <option value="in_progress">En cours</option>
                      <option value="resolved">Traité</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 2: SEO COMPLET, SOCIAL, ROBOTS & SITEMAP ==================== */}
      {activeTab === 'seo' && (
        <div className="space-y-6">
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Métadonnées SEO, OpenGraph & Données structurées JSON-LD
            </h2>

            <div className="space-y-4">
              <label className="block">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-700 dark:text-slate-300">Meta Title principal (optimal : 30–75 car.)</span>
                  <span
                    className={`font-mono-tabular ${
                      titleLen >= 30 && titleLen <= 75 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'
                    }`}
                  >
                    {titleLen} car.
                  </span>
                </div>
                <input
                  type="text"
                  value={settings.seoConfig.metaTitle}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      seoConfig: { ...settings.seoConfig, metaTitle: e.target.value },
                    })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>

              <label className="block">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-700 dark:text-slate-300">
                    Meta Description principale (optimal : 110–160 car.)
                  </span>
                  <span
                    className={`font-mono-tabular ${
                      descLen >= 110 && descLen <= 165 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'
                    }`}
                  >
                    {descLen} car.
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={settings.seoConfig.metaDescription}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      seoConfig: { ...settings.seoConfig, metaDescription: e.target.value },
                    })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>

              <div>
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Mots-clés cibles injectés dans les balises & JSON-LD ({settings.seoConfig.targetKeywords.length})
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {settings.seoConfig.targetKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
                    >
                      {kw}
                      <button
                        type="button"
                        onClick={() =>
                          setSettings({
                            ...settings,
                            seoConfig: {
                              ...settings.seoConfig,
                              targetKeywords: settings.seoConfig.targetKeywords.filter((k) => k !== kw),
                            },
                          })
                        }
                        className="text-slate-400 hover:text-red-600"
                        aria-label={`Supprimer ${kw}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={newKeywordInput}
                    onChange={(e) => setNewKeywordInput(e.target.value)}
                    placeholder="Ajouter un mot-clé cible (ex: agent ia comptabilite pme)"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newKeywordInput.trim();
                      if (!clean) return;
                      if (!settings.seoConfig.targetKeywords.includes(clean)) {
                        setSettings({
                          ...settings,
                          seoConfig: {
                            ...settings.seoConfig,
                            targetKeywords: [...settings.seoConfig.targetKeywords, clean],
                          },
                        });
                      }
                      setNewKeywordInput('');
                    }}
                    className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 text-white text-xs font-semibold"
                  >
                    + Ajouter
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">OpenGraph Title</span>
                  <input
                    type="text"
                    value={settings.seoConfig.ogTitle}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        seoConfig: { ...settings.seoConfig, ogTitle: e.target.value },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Twitter / X Handle</span>
                  <input
                    type="text"
                    value={settings.seoConfig.twitterHandle}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        seoConfig: { ...settings.seoConfig, twitterHandle: e.target.value },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </label>
                <label className="block md:col-span-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">OpenGraph Image URL</span>
                  <input
                    type="text"
                    value={settings.seoConfig.ogImageUrl}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        seoConfig: { ...settings.seoConfig, ogImageUrl: e.target.value },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </label>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={settings.seoConfig.schemaJsonLdEnabled}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      seoConfig: { ...settings.seoConfig, schemaJsonLdEnabled: e.target.checked },
                    })
                  }
                  className="rounded border-slate-300"
                />
                Activer l’injection automatique Schema.org JSON-LD (Organization + SoftwareApplication + FAQPage)
              </label>
            </div>
          </section>

          {/* Social Networks (injected in footer + JSON-LD sameAs) */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Réseaux sociaux officiels (pied de page & Schema.org sameAs)
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { key: 'facebookUrl', label: 'Facebook' },
                { key: 'xUrl', label: 'X (Twitter)' },
                { key: 'linkedinUrl', label: 'LinkedIn' },
                { key: 'instagramUrl', label: 'Instagram' },
                { key: 'youtubeUrl', label: 'YouTube' },
                { key: 'tiktokUrl', label: 'TikTok' },
                { key: 'telegramUrl', label: 'Telegram' },
                { key: 'whatsappChannelUrl', label: 'Chaîne WhatsApp' },
              ].map((s) => (
                <label key={s.key} className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{s.label}</span>
                  <input
                    type="url"
                    value={(settings.socialLinks as unknown as Record<string, string>)[s.key] || ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        socialLinks: { ...settings.socialLinks, [s.key]: e.target.value },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* robots.txt & sitemap.xml */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Éditeur robots.txt en direct
                </h2>
                <a
                  href="/robots.txt"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
                >
                  Ouvrir /robots.txt <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <textarea
                rows={11}
                value={settings.seoConfig.robotsTxt}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    seoConfig: { ...settings.seoConfig, robotsTxt: e.target.value },
                  })
                }
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 text-emerald-300 font-mono text-xs leading-relaxed"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Servi dynamiquement sur <span className="font-mono">/robots.txt</span> avec journalisation des passages robots.
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Plan du site dynamique (/sitemap.xml) · {localPages.length} pages locales
                </h2>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
                >
                  Ouvrir /sitemap.xml <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={extraPathInput}
                  onChange={(e) => setExtraPathInput(e.target.value)}
                  placeholder="/tarifs-entreprises"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const p = extraPathInput.trim();
                    if (!p) return;
                    const normalized = p.startsWith('/') ? p : `/${p}`;
                    setSettings({
                      ...settings,
                      seoConfig: {
                        ...settings.seoConfig,
                        sitemapExtraPaths: [...new Set([...settings.seoConfig.sitemapExtraPaths, normalized])],
                      },
                    });
                    setExtraPathInput('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-700 text-white text-xs font-semibold"
                >
                  + Route
                </button>
              </div>

              <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-sky-200 font-mono text-[11px] overflow-auto max-h-56">
                {sitemapPreviewXml}
              </pre>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 4: GA4, SEARCH CONSOLE & ENCRYPTED KEYS ==================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Google Analytics 4 (GA4), Search Console & Genuis Analytics
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  ID de mesure Google Analytics 4 (GA4)
                </span>
                <input
                  type="text"
                  value={settings.seoConfig.ga4MeasurementId}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      seoConfig: { ...settings.seoConfig, ga4MeasurementId: e.target.value },
                    })
                  }
                  placeholder="G-XXXXXXXXXX"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
                <span className="text-[11px] text-slate-500">
                  Injecté automatiquement dans &lt;head&gt; sur toutes les pages publiques.
                </span>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Balise Google Search Console (token ou balise meta complète)
                </span>
                <input
                  type="text"
                  value={settings.seoConfig.gscVerificationTag}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      seoConfig: { ...settings.seoConfig, gscVerificationTag: e.target.value },
                    })
                  }
                  placeholder="google-site-verification token"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Propriété Search Console URL
                </span>
                <input
                  type="url"
                  value={settings.seoConfig.gscPropertyUrl}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      seoConfig: { ...settings.seoConfig, gscPropertyUrl: e.target.value },
                    })
                  }
                  placeholder="https://votre-domaine.com"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Clé IndexNow (Bing / Yandex)</span>
                <input
                  type="text"
                  value={settings.seoConfig.indexNowKey}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      seoConfig: { ...settings.seoConfig, indexNowKey: e.target.value },
                    })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.seoConfig.genuisAnalyticsEnabled}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    seoConfig: { ...settings.seoConfig, genuisAnalyticsEnabled: e.target.checked },
                  })
                }
                className="rounded border-slate-300"
              />
              Activer Genuis Analytics First-Party (villes, services, durée réelle & comparaison GA4 sans bloqueur)
            </label>
          </section>

          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Clés externes chiffrées (Coffre AES-256-GCM · Genuis SEO Lab)
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-700 dark:text-slate-300">Clé API SerpAPI (optionnelle)</span>
                  {settings.hasSerpapiKey && (
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      Configurée ({settings.serpapiKeyMasked})
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={serpapiKeyInput}
                  onChange={(e) => setSerpapiKeyInput(e.target.value)}
                  placeholder="Laisser vide pour conserver · Saisir pour remplacer"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>

              <label className="block">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-slate-700 dark:text-slate-300">Jeton API Google Search Console (optionnel)</span>
                  {settings.hasGscToken && (
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      Configuré ({settings.gscTokenMasked})
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={gscTokenInput}
                  onChange={(e) => setGscTokenInput(e.target.value)}
                  placeholder="Laisser vide pour conserver · Saisir pour remplacer"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </label>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 5: DYNAMIC FAQ ==================== */}
      {activeTab === 'faq' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddFaq}
            className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Ajouter une question FAQ publique (synchronisée JSON-LD FAQPage)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="block md:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Question</span>
                <input
                  type="text"
                  required
                  value={newFaqQuestion}
                  onChange={(e) => setNewFaqQuestion(e.target.value)}
                  placeholder="Ex: Comment créer une équipe d'agents IA pour mon entreprise au Bénin ?"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Pays</span>
                  <input
                    type="text"
                    value={newFaqCountry}
                    onChange={(e) => setNewFaqCountry(e.target.value.toUpperCase())}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Catégorie</span>
                  <input
                    type="text"
                    value={newFaqCategory}
                    onChange={(e) => setNewFaqCategory(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </label>
              </div>
            </div>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Réponse détaillée</span>
              <textarea
                required
                rows={2}
                value={newFaqAnswer}
                onChange={(e) => setNewFaqAnswer(e.target.value)}
                placeholder="Réponse claire visible sur le site et indexée par les moteurs..."
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Publier la question FAQ
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {faqs.map((f) => (
              <div key={f.id} className="p-4 flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {f.countryCode} · {f.category} {f.sourceKeyword ? `· Mot-clé : ${f.sourceKeyword}` : ''}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{f.question}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{f.answer}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleFaqPublish(f)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                      f.published
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {f.published ? 'Publiée' : 'Masquée'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteFaq(f.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    aria-label="Supprimer FAQ"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TAB 5B: APPS & INSTALLERS MANAGEMENT ==================== */}
      {activeTab === 'apps' && (
        <div className="space-y-5">
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Gestion des Applications Téléchargeables (.exe, .dmg, .apk, .AppImage & Liens Stores)
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Téléversez vos vrais paquets installables (jusqu’à 150 Mo) ou renseignez vos liens directs (GitHub Releases, Google Play, App Store, CDN). Dès qu’un installateur est configuré ici, il remplace automatiquement le lanceur rapide par défaut dans le header du site, la section Applications et la fenêtre de téléchargement.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(
              [
                {
                  id: 'windows' as const,
                  title: 'Windows 10 / 11',
                  accept: '.exe,.msi,.zip,.cmd',
                  hint: 'Formats recommandés : .exe, .msi ou archive .zip',
                  icon: Monitor,
                },
                {
                  id: 'macos' as const,
                  title: 'macOS (Apple Silicon & Intel)',
                  accept: '.dmg,.pkg,.zip,.command',
                  hint: 'Formats recommandés : .dmg, .pkg ou .zip',
                  icon: Laptop,
                },
                {
                  id: 'android' as const,
                  title: 'Android & Google Play',
                  accept: '.apk,.aab,.zip',
                  hint: 'Fichier .apk/.aab ou lien Google Play Store',
                  icon: Smartphone,
                },
                {
                  id: 'ios' as const,
                  title: 'iPhone / iPad (iOS)',
                  accept: '.ipa,.zip',
                  hint: 'Lien App Store recommandé ou paquet .ipa entreprise',
                  icon: Smartphone,
                },
                {
                  id: 'linux' as const,
                  title: 'Linux Desktop',
                  accept: '.AppImage,.deb,.rpm,.tar.gz,.sh',
                  hint: 'Formats recommandés : .AppImage, .deb, .rpm ou .tar.gz',
                  icon: Terminal,
                },
              ] as const
            ).map((plat) => {
              const Icon = plat.icon;
              const entry: AppInstallerEntry = settings.appInstallers?.[plat.id] || {
                platform: plat.id,
                mode: 'auto_fallback',
              };
              const isUploading = uploadingPlatform === plat.id;
              return (
                <div
                  key={plat.id}
                  className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          {plat.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{plat.hint}</p>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        entry.mode === 'uploaded_file'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : entry.mode === 'external_url'
                            ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {entry.mode === 'uploaded_file'
                        ? 'Binaire hébergé'
                        : entry.mode === 'external_url'
                          ? 'Lien externe'
                          : 'Lanceur auto'}
                    </span>
                  </div>

                  {/* Mode Selector */}
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px]">
                    {[
                      { id: 'auto_fallback' as const, label: 'Lanceur intégré' },
                      { id: 'uploaded_file' as const, label: 'Fichier binaire' },
                      { id: 'external_url' as const, label: 'Lien direct URL' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => updateAppInstallerEntry(plat.id, { mode: m.id })}
                        className={`py-1.5 px-2 rounded-lg font-semibold transition-colors ${
                          entry.mode === m.id
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {entry.mode === 'uploaded_file' && (
                    <div className="p-3.5 rounded-xl border border-dashed border-sky-300 dark:border-sky-800 bg-sky-50/40 dark:bg-sky-950/20 space-y-2.5 text-xs">
                      <label className="block">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5 text-sky-600" />
                          {isUploading
                            ? 'Téléversement en cours...'
                            : 'Téléverser le programme d’installation (max 150 Mo)'}
                        </span>
                        <input
                          type="file"
                          accept={plat.accept}
                          disabled={isUploading}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadInstallerBinary(plat.id, f);
                          }}
                          className="mt-1.5 block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-sky-600 file:text-white hover:file:bg-sky-700"
                        />
                      </label>
                      {entry.fileName && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                          <span className="font-mono truncate max-w-[240px]">
                            Actif : {entry.fileName}{' '}
                            {entry.fileSizeBytes
                              ? `(${(entry.fileSizeBytes / (1024 * 1024)).toFixed(1)} Mo)`
                              : ''}
                          </span>
                          <a
                            href={`/api/site/installers/${plat.id}/download`}
                            download={entry.fileName}
                            className="inline-flex items-center gap-1 font-semibold underline hover:text-emerald-900 dark:hover:text-emerald-200"
                          >
                            <Download className="w-3 h-3" />
                            Tester
                          </a>
                        </div>
                      )}
                    </div>
                  )}

                  {entry.mode === 'external_url' && (
                    <div className="space-y-2 text-xs">
                      <label className="block">
                        <span className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-sky-600" />
                          URL directe du fichier ou page Store (https://...)
                        </span>
                        <input
                          type="url"
                          value={entry.externalUrl || ''}
                          onChange={(e) =>
                            updateAppInstallerEntry(plat.id, { externalUrl: e.target.value })
                          }
                          placeholder="https://github.com/votre-org/releases/download/v1.0/Geniis-Setup.exe"
                          className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                      </label>
                      <label className="block">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Nom affiché du paquet (optionnel)
                        </span>
                        <input
                          type="text"
                          value={entry.fileName || ''}
                          onChange={(e) =>
                            updateAppInstallerEntry(plat.id, { fileName: e.target.value })
                          }
                          placeholder="Geniis-Setup-1.0.0.exe"
                          className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <label className="block">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Version
                      </span>
                      <input
                        type="text"
                        value={entry.version || ''}
                        onChange={(e) =>
                          updateAppInstallerEntry(plat.id, { version: e.target.value })
                        }
                        placeholder="1.0.0"
                        className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Notes de version (affichées aux utilisateurs)
                      </span>
                      <input
                        type="text"
                        value={entry.releaseNotes || ''}
                        onChange={(e) =>
                          updateAppInstallerEntry(plat.id, { releaseNotes: e.target.value })
                        }
                        placeholder="Compatible Compagnon natif & mode hors-ligne"
                        className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      />
                    </label>
                  </div>

                  {entry.mode !== 'auto_fallback' && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          updateAppInstallerEntry(plat.id, {
                            mode: 'auto_fallback',
                            fileName: undefined,
                            fileSizeBytes: undefined,
                            fileUrl: undefined,
                            externalUrl: undefined,
                            sha256: undefined,
                          })
                        }
                        className="text-[11px] font-medium text-slate-500 hover:text-red-600"
                      >
                        Revenir au lanceur automatique intégré
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 6: LEGAL PAGES & ABOUT ==================== */}
      {activeTab === 'legal' && (
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-sky-700 dark:text-sky-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Textes éditables · Mentions légales, Confidentialité, CGU & À propos
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block md:col-span-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Titre Page À propos</span>
              <input
                type="text"
                value={settings.legalTexts.aboutHeadline}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    legalTexts: { ...settings.legalTexts, aboutHeadline: e.target.value },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Notre Mission (À propos)</span>
              <textarea
                rows={3}
                value={settings.legalTexts.aboutMission}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    legalTexts: { ...settings.legalTexts, aboutMission: e.target.value },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Notre Vision (À propos)</span>
              <textarea
                rows={3}
                value={settings.legalTexts.aboutVision}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    legalTexts: { ...settings.legalTexts, aboutVision: e.target.value },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Mentions légales · Éditeur</span>
              <textarea
                rows={3}
                value={settings.legalTexts.legalNoticeIntro}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    legalTexts: { ...settings.legalTexts, legalNoticeIntro: e.target.value },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Mentions légales · Hébergement</span>
              <textarea
                rows={3}
                value={settings.legalTexts.legalHostingDetails}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    legalTexts: { ...settings.legalTexts, legalHostingDetails: e.target.value },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Politique de confidentialité</span>
              <textarea
                rows={3}
                value={settings.legalTexts.privacySummary}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    legalTexts: { ...settings.legalTexts, privacySummary: e.target.value },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Conditions d’utilisation (CGU)</span>
              <textarea
                rows={3}
                value={settings.legalTexts.termsSummary}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    legalTexts: { ...settings.legalTexts, termsSummary: e.target.value },
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </label>
          </div>
        </div>
      )}

      {/* ==================== TAB: MÉMOIRE RAG & WHATSADS ==================== */}
      {activeTab === 'rag' && (
        <div className="space-y-6">
          {/* WhatsAds Live Probe Card */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Globe2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>WhatsAds : Synchronisation en Direct & Détection Automatique du Domaine</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Geniis interroge et analyse la plateforme WhatsAds. Dès que WhatsAds basculera vers son propre nom de domaine personnalisé, Geniis mettra à jour automatiquement l’ensemble des fiches et des liens.
                </p>
              </div>

              <button
                type="button"
                onClick={handleSyncWhatsAds}
                disabled={syncingWhatsAds}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingWhatsAds ? 'animate-spin' : ''}`} />
                <span>{syncingWhatsAds ? 'Analyse en cours...' : 'Actualiser la mémoire WhatsAds'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">Domaine Actif</div>
                <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 truncate mt-1">
                  {ragStats?.whatsadsStatus?.liveDomain || 'whatsads.onrender.com'}
                </div>
                <div className="text-[10px] text-slate-400 mt-1">Bascule automatique active</div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">État de Connexion</div>
                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 mt-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="capitalize">{ragStats?.whatsadsStatus?.status || 'En ligne'}</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1">Dernière vérif. : en direct</div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">Pays Couverts</div>
                <div className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {ragStats?.whatsadsStatus?.countriesCount ?? 7} pays
                </div>
                <div className="text-[10px] text-slate-400 mt-1">Afrique de l'Ouest & International</div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">Politique de Preuve</div>
                <div className="font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                  Anti-Fraude Réelle
                </div>
                <div className="text-[10px] text-slate-400 mt-1">Captures horodatées vérifiées</div>
              </div>
            </div>
          </section>

          {/* RAG Knowledge Base Stats Card */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Database className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>Base de Connaissances RAG Déterministe (100% du Site Indexé)</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ragStats?.totalDocsCount ?? 26} fiches ultra-précises indexées. Zéro réponse générale. Zéro jeton IA consommé ($0). Latence &lt; 20 ms.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                Couverture Complète 100%
              </span>
            </div>

            {/* Categories Pills */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {ragStats?.categories &&
                Object.entries(ragStats.categories).map(([cat, count]) => (
                  <span
                    key={cat}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-700 dark:text-slate-200 font-medium"
                  >
                    {cat} : <strong className="font-semibold text-sky-700 dark:text-sky-400">{count}</strong>
                  </span>
                ))}
            </div>
          </section>

          {/* Live Query Simulator */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Search className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>Simulateur de Requête RAG en Direct (&lt; 20 ms)</span>
            </h2>
            <form onSubmit={handleRunTestRag} className="flex gap-2">
              <input
                type="text"
                value={testRagQuery}
                onChange={(e) => setTestRagQuery(e.target.value)}
                placeholder="Tapez une question à tester (ex. Comment passer en absence jusqu’à vendredi ?)"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <button
                type="submit"
                disabled={testingRag || !testRagQuery.trim()}
                className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition-colors disabled:opacity-60"
              >
                {testingRag ? 'Recherche...' : 'Tester'}
              </button>
            </form>

            {testRagResult && (
              <div className="p-4 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/20 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-sky-900 dark:text-sky-200">
                    Résultat ({testRagResult.results?.length || 0} fiches trouvées · Source : {testRagResult.source})
                  </span>
                  <span className="font-mono text-[11px]">URL WhatsAds : {testRagResult.activeWhatsAdsUrl}</span>
                </div>
                {testRagResult.results?.map((r: any) => (
                  <div key={r.id} className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-bold text-slate-900 dark:text-slate-100">{r.title}</div>
                    <div className="text-slate-600 dark:text-slate-300 leading-relaxed">{r.excerpt}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Add Custom RAG Doc Form */}
          <section className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Ajouter une Fiche de Connaissance Personnalisée à Geniis</span>
            </h2>
            <form onSubmit={handleAddCustomRagDoc} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Titre de la fiche</label>
                <input
                  type="text"
                  value={newCustomRagTitle}
                  onChange={(e) => setNewCustomRagTitle(e.target.value)}
                  placeholder="Ex. Procédure de clôture comptable mensuelle"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Contenu exact & précis (sans généralités)</label>
                <textarea
                  rows={3}
                  value={newCustomRagExcerpt}
                  onChange={(e) => setNewCustomRagExcerpt(e.target.value)}
                  placeholder="Décrivez les étapes précises, les boutons à cliquer et les règles de gestion."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <select
                  value={newCustomRagCategory}
                  onChange={(e) => setNewCustomRagCategory(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="procedures_internes">Procédures internes</option>
                  <option value="whatsads_custom">WhatsAds & Campagnes</option>
                  <option value="metiers_specifiques">Métiers spécifiques</option>
                  <option value="regles_absence">Règles d'absence</option>
                </select>

                <button
                  type="submit"
                  disabled={addingCustomRag || !newCustomRagTitle.trim() || !newCustomRagExcerpt.trim()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors disabled:opacity-60"
                >
                  {addingCustomRag ? 'Enregistrement...' : 'Enregistrer dans la mémoire RAG'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Persistent Footer Save Bar */}
      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={handleSaveAll}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Enregistrement en cours...' : 'Enregistrer tous les réglages du site'}
        </button>
      </div>
    </div>
  );
};
