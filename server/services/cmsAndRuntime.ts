import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { CmsProvider, IntegrationLayer, RuntimePlatform } from '../../src/shared/types.ts';

export interface SoftwareAdapterSpec {
  id: string;
  name: string;
  category: string;
  platforms: RuntimePlatform[];
  preferredLayer: IntegrationLayer;
  fallbackLayer: IntegrationLayer;
  nativeProtocol: string;
}

export const EXTENSIBLE_SOFTWARE_CATALOG: SoftwareAdapterSpec[] = [
  { id: 'photoshop', name: 'Adobe Photoshop', category: 'Graphisme & Retouche', platforms: ['windows', 'macos'], preferredLayer: 'extension', fallbackLayer: 'gui_automation', nativeProtocol: 'UXP Plugin / ExtendScript' },
  { id: 'illustrator', name: 'Adobe Illustrator', category: 'Illustration Vectorielle', platforms: ['windows', 'macos'], preferredLayer: 'extension', fallbackLayer: 'gui_automation', nativeProtocol: 'UXP / SVG Bridge' },
  { id: 'figma', name: 'Figma', category: 'Design UI/UX', platforms: ['windows', 'macos', 'linux', 'web'], preferredLayer: 'native_api', fallbackLayer: 'extension', nativeProtocol: 'Figma REST & Plugin API' },
  { id: 'canva', name: 'Canva', category: 'Contenus Visuels', platforms: ['windows', 'macos', 'web', 'android', 'ios', 'tablet'], preferredLayer: 'native_api', fallbackLayer: 'extension', nativeProtocol: 'Canva Connect API' },
  { id: 'premiere', name: 'Adobe Premiere Pro', category: 'Montage Vidéo', platforms: ['windows', 'macos'], preferredLayer: 'extension', fallbackLayer: 'gui_automation', nativeProtocol: 'CEP / EDL & XML Timeline' },
  { id: 'davinci', name: 'DaVinci Resolve', category: 'Montage & Étalonnage', platforms: ['windows', 'macos', 'linux'], preferredLayer: 'native_api', fallbackLayer: 'controlled_script', nativeProtocol: 'DaVinci Python Scripting API' },
  { id: 'capcut', name: 'CapCut', category: 'Montage Rapide', platforms: ['windows', 'macos', 'android', 'ios'], preferredLayer: 'gui_automation', fallbackLayer: 'extension', nativeProtocol: 'Draft JSON & Export Bridge' },
  { id: 'blender', name: 'Blender', category: '3D & Animation', platforms: ['windows', 'macos', 'linux'], preferredLayer: 'native_api', fallbackLayer: 'controlled_script', nativeProtocol: 'Blender bpy Headless CLI' },
  { id: 'word', name: 'Microsoft Word', category: 'Bureautique', platforms: ['windows', 'macos', 'web', 'tablet'], preferredLayer: 'native_api', fallbackLayer: 'extension', nativeProtocol: 'Office Add-in / OOXML' },
  { id: 'excel', name: 'Microsoft Excel', category: 'Tableur', platforms: ['windows', 'macos', 'web', 'tablet'], preferredLayer: 'native_api', fallbackLayer: 'extension', nativeProtocol: 'Office JS / XLSX Engine' },
  { id: 'powerpoint', name: 'Microsoft PowerPoint', category: 'Présentations', platforms: ['windows', 'macos', 'web'], preferredLayer: 'native_api', fallbackLayer: 'extension', nativeProtocol: 'PPTX / Office JS' },
  { id: 'libreoffice', name: 'LibreOffice', category: 'Bureautique Libre', platforms: ['windows', 'macos', 'linux'], preferredLayer: 'native_api', fallbackLayer: 'controlled_script', nativeProtocol: 'UNO / soffice headless' },
  { id: 'vscode', name: 'VS Code', category: 'Développement', platforms: ['windows', 'macos', 'linux'], preferredLayer: 'extension', fallbackLayer: 'controlled_script', nativeProtocol: 'VS Code Companion Extension' },
  { id: 'jetbrains', name: 'JetBrains IDEs', category: 'Développement', platforms: ['windows', 'macos', 'linux'], preferredLayer: 'extension', fallbackLayer: 'native_api', nativeProtocol: 'JetBrains Toolbox / MCP Plugin' },
  { id: 'android_studio', name: 'Android Studio', category: 'Mobile Dev', platforms: ['windows', 'macos', 'linux'], preferredLayer: 'extension', fallbackLayer: 'controlled_script', nativeProtocol: 'Gradle & ADB Controlled Bridge' },
  { id: 'browsers', name: 'Navigateurs (Chrome/Edge/Firefox)', category: 'Web & Automatisation', platforms: ['windows', 'macos', 'linux'], preferredLayer: 'extension', fallbackLayer: 'gui_automation', nativeProtocol: 'WebExtensions / CDP Controlled' },
  { id: 'cms_wp', name: 'WordPress & CMS', category: 'CMS Web', platforms: ['web', 'windows', 'macos', 'linux'], preferredLayer: 'native_api', fallbackLayer: 'extension', nativeProtocol: 'WP REST API v2 / GraphQL' },
  { id: 'erp_crm', name: 'Logiciels de Gestion Cloud (Odoo / QuickBooks / Sage WebAPI)', category: 'Gestion & Finance', platforms: ['web', 'windows', 'macos'], preferredLayer: 'native_api', fallbackLayer: 'gui_automation', nativeProtocol: 'REST / OAuth2 Webhooks' },
  { id: 'sage_saari_local', name: 'Sage 100 / Saari Local (Compta, Paie & Stock)', category: 'Comptabilité & Facturation Locale', platforms: ['windows'], preferredLayer: 'extension', fallbackLayer: 'gui_automation', nativeProtocol: 'Passerelle Locale & Export CSV / Excel / FEC' },
  { id: 'perfecto_local', name: 'Perfecto (Compta SYSCOHADA, Devis & Stock)', category: 'Comptabilité & Facturation Locale', platforms: ['windows'], preferredLayer: 'extension', fallbackLayer: 'gui_automation', nativeProtocol: 'Passerelle Locale & Export CSV / Excel / FEC' },
  { id: 'ebp_ciel_local', name: 'EBP / Ciel Compta & Devis-Facturation', category: 'Comptabilité & Facturation Locale', platforms: ['windows', 'web'], preferredLayer: 'extension', fallbackLayer: 'native_api', nativeProtocol: 'Passerelle Locale & Format FEC / CSV' },
  { id: 'audio_daw', name: 'Logiciels Audio (Audacity/Reaper/Logic)', category: 'Production Audio', platforms: ['windows', 'macos', 'linux'], preferredLayer: 'controlled_script', fallbackLayer: 'gui_automation', nativeProtocol: 'ReaScript / OSC / FFmpeg Audio' },
  { id: 'powerbi_tableau', name: 'Power BI / Metabase / Looker BI', category: 'Analyse DATA & BI', platforms: ['web', 'windows', 'macos'], preferredLayer: 'native_api', fallbackLayer: 'extension', nativeProtocol: 'REST API / SQL / DAX Datasets' },
  { id: 'python_sql_data', name: 'JupyterLab / Python Pandas / SQL Warehouses', category: 'Analyse DATA & Science', platforms: ['web', 'windows', 'macos', 'linux'], preferredLayer: 'native_api', fallbackLayer: 'controlled_script', nativeProtocol: 'BigQuery / PostgreSQL / Jupyter API' },
  { id: 'wazuh_siem_sec', name: 'Wazuh SIEM / Sentinel / Cloudflare Security', category: 'Cybersécurité & SOC', platforms: ['web', 'windows', 'macos', 'linux'], preferredLayer: 'native_api', fallbackLayer: 'controlled_script', nativeProtocol: 'SIEM REST API / Syslog / Webhooks' },
  { id: 'owasp_pentest', name: 'OWASP ZAP / Nmap / Audit SSL & Vulnérabilités', category: 'Cybersécurité & Audit', platforms: ['windows', 'macos', 'linux', 'web'], preferredLayer: 'controlled_script', fallbackLayer: 'native_api', nativeProtocol: 'OWASP API / Passive Scanner' },
  { id: 'traccar_wialon_gps', name: 'Traccar / Wialon / Samsara GPS Fleet', category: 'Tracking & GPS Flotte', platforms: ['web', 'windows', 'macos', 'android', 'ios'], preferredLayer: 'native_api', fallbackLayer: 'extension', nativeProtocol: 'Traccar REST / WebSocket / MQTT GPS' },
  { id: 'geofence_telematics', name: 'Télématique OBD-II, Balises IoT & Geofencing', category: 'Tracking & GPS', platforms: ['web', 'windows', 'macos', 'linux'], preferredLayer: 'native_api', fallbackLayer: 'controlled_script', nativeProtocol: 'MQTT / JSON Telemetry Stream' },
];

export const PLATFORM_RUNTIME_POLICIES: Record<
  RuntimePlatform,
  { bridgeMode: 'local_companion' | 'mobile_official_api' | 'cloud_relay'; summary: string; capabilities: string[] }
> = {
  windows: {
    bridgeMode: 'local_companion',
    summary: 'Agent compagnon desktop complet : détection logiciels/versions, API natives, UI Automation et scripts contrôlés.',
    capabilities: ['software_discovery', 'native_api', 'gui_automation', 'controlled_scripts', 'file_handoff'],
  },
  macos: {
    bridgeMode: 'local_companion',
    summary: 'Agent compagnon macOS avec permissions Accessibilité & AppleScript/Shortcuts encadrées.',
    capabilities: ['software_discovery', 'native_api', 'applescript_guarded', 'gui_automation', 'file_handoff'],
  },
  linux: {
    bridgeMode: 'local_companion',
    summary: 'Agent compagnon Linux : CLI/containers isolés, D-Bus/X11/Wayland contrôlés et SDK natifs.',
    capabilities: ['software_discovery', 'native_api', 'sandboxed_cli', 'file_handoff'],
  },
  android: {
    bridgeMode: 'mobile_official_api',
    summary: 'Intégrations Android officielles uniquement (Intents, Storage Access Framework, notifications & Accessibility avec consentement explicite). Pas de shell root.',
    capabilities: ['android_intents', 'share_sheet', 'saf_documents', 'push_approvals'],
  },
  ios: {
    bridgeMode: 'mobile_official_api',
    summary: 'Respect strict du bac à sable iOS : App Intents, Shortcuts, Share Extension et validations mobiles (aucun contrôle système arbitraire).',
    capabilities: ['ios_app_intents', 'shortcuts_bridge', 'share_extension', 'push_approvals'],
  },
  tablet: {
    bridgeMode: 'mobile_official_api',
    summary: 'Mode tablette hybride : validation tactile, annotation PDF, déclenchement missions et continuité Cloud.',
    capabilities: ['share_extension', 'document_review', 'cloud_relay', 'push_approvals'],
  },
  web: {
    bridgeMode: 'cloud_relay',
    summary: 'Runtime navigateur Cloud : orchestration intelligente, connecteurs web et reprise instantanée multi-appareils.',
    capabilities: ['cloud_orchestration', 'cms_rest_connectors', 'r2_storage', 'mission_handoff'],
  },
};

export function evaluateCommandSafety(
  platform: RuntimePlatform,
  layer: IntegrationLayer,
  proposedCommand: string,
): { allowedToQueue: boolean; requiresApproval: boolean; reason: string } {
  if ((platform === 'ios' || platform === 'android') && layer === 'controlled_script') {
    return {
      allowedToQueue: false,
      requiresApproval: true,
      reason: `Exécution de script arbitraire interdite sur ${platform} : utilisez les API officielles ou l'agent compagnon desktop.`,
    };
  }

  const dangerousPatterns = [
    /rm\s+-rf/i,
    /del\s+\/[sqf]/i,
    /format\s+[a-z]:/i,
    /mkfs/i,
    /dd\s+if=/i,
    /curl\s+.*\|\s*(sh|bash)/i,
    /wget\s+.*\|\s*(sh|bash)/i,
    /powershell\s+.*-enc/i,
    /chmod\s+777/i,
    /(`|\$\(|;\s*rm|&&\s*rm)/i,
  ];

  for (const pat of dangerousPatterns) {
    if (pat.test(proposedCommand)) {
      return {
        allowedToQueue: false,
        requiresApproval: true,
        reason: 'Commande bloquée automatiquement par la politique anti-destruction et anti-injection de UAIE.',
      };
    }
  }

  return {
    allowedToQueue: true,
    requiresApproval: true,
    reason: 'Action vérifiée en liste blanche ; validation humaine requise avant exécution sur l’appareil.',
  };
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpAddress(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const ver = net.isIP(clean);
  if (ver === 4) return isPrivateIpv4(clean);
  if (ver === 6) {
    if (
      clean === '::1' ||
      clean === '::' ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe80') ||
      clean.startsWith('ff')
    ) {
      return true;
    }
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) return isPrivateIpv4(mapped);
      return true;
    }
    return false;
  }
  return true;
}

export function assertSafeExternalHttpsUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL de site invalide.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Seules les URL HTTPS publiques sont autorisées pour les connecteurs CMS.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Les identifiants intégrés dans l’URL ne sont pas autorisés.');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Les hôtes locaux ou privés sont bloqués par sécurité.');
  }
  const ipVer = net.isIP(host);
  if (ipVer !== 0 && isPrivateIpAddress(host)) {
    throw new Error('Les adresses IP privées ou locales sont bloquées par sécurité.');
  }
  return parsed;
}

export async function resolveAndValidateSafeHttpsUrl(rawUrl: string): Promise<URL> {
  const parsed = assertSafeExternalHttpsUrl(rawUrl);
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(host) === 0) {
    let records: { address: string }[];
    try {
      records = await dns.lookup(host, { all: true });
    } catch {
      throw new Error(`Impossible de résoudre le nom de domaine externe « ${host} ».`);
    }
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error(`Aucune adresse IP publique trouvée pour « ${host} ».`);
    }
    for (const rec of records) {
      if (isPrivateIpAddress(rec.address)) {
        throw new Error('Résolution DNS vers une adresse IP privée ou locale bloquée par sécurité.');
      }
    }
  }
  return parsed;
}

export async function testCmsEndpointLive(input: {
  provider: CmsProvider;
  siteUrl: string;
  username?: string;
  secretToken?: string;
}): Promise<{ ok: boolean; details: string }> {
  const safeUrl = await resolveAndValidateSafeHttpsUrl(input.siteUrl);
  let endpoint = safeUrl.toString();
  if (input.provider === 'wordpress') {
    endpoint = new URL('/wp-json/wp/v2/posts?per_page=1', safeUrl.origin).toString();
  } else if (input.provider === 'woocommerce') {
    endpoint = new URL('/wp-json/wc/v3/products?per_page=1', safeUrl.origin).toString();
  } else if (input.provider === 'shopify') {
    endpoint = new URL('/admin/api/2024-01/shop.json', safeUrl.origin).toString();
  } else if (input.provider === 'ghost') {
    endpoint = new URL('/ghost/api/content/posts/?limit=1', safeUrl.origin).toString();
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Geniis-Connector/1.0',
  };
  if (input.secretToken) {
    if (input.username && (input.provider === 'wordpress' || input.provider === 'woocommerce')) {
      headers.Authorization = `Basic ${Buffer.from(`${input.username}:${input.secretToken}`).toString('base64')}`;
    } else if (input.provider === 'shopify') {
      headers['X-Shopify-Access-Token'] = input.secretToken;
    } else if (input.provider === 'ghost') {
      headers.Authorization = `Ghost ${input.secretToken}`;
    } else if (input.provider === 'notion') {
      headers.Authorization = `Bearer ${input.secretToken}`;
      headers['Notion-Version'] = '2022-06-28';
    } else if (input.provider === 'github_repo') {
      headers.Authorization = `Bearer ${input.secretToken}`;
      headers.Accept = 'application/vnd.github+json';
    } else if (input.provider === 'email_smtp') {
      headers['api-key'] = input.secretToken;
      headers.Authorization = `Bearer ${input.secretToken}`;
    } else {
      headers.Authorization = `Bearer ${input.secretToken}`;
    }
  }

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { ok: false, details: `Réponse HTTP ${res.status} depuis ${safeUrl.origin}` };
    }
    return {
      ok: true,
      details: `Connexion réelle vérifiée (${res.status}) sur ${safeUrl.origin}`,
    };
  } catch (err: any) {
    return { ok: false, details: err?.message || 'Hôte injoignable ou délai dépassé.' };
  }
}

export async function createWordPressDraftOrPost(input: {
  siteUrl: string;
  username?: string;
  secretToken: string;
  title: string;
  contentHtml: string;
  status: 'draft' | 'publish';
}): Promise<{ ok: boolean; postId?: number; link?: string; error?: string }> {
  const safeUrl = await resolveAndValidateSafeHttpsUrl(input.siteUrl);
  const endpoint = new URL('/wp-json/wp/v2/posts', safeUrl.origin).toString();
  const authHeader = input.username
    ? `Basic ${Buffer.from(`${input.username}:${input.secretToken}`).toString('base64')}`
    : `Bearer ${input.secretToken}`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        title: input.title,
        content: input.contentHtml,
        status: input.status,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: json?.message || `Erreur WordPress HTTP ${res.status}` };
    }
    return { ok: true, postId: json?.id, link: json?.link };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Échec communication WordPress.' };
  }
}

export interface WooStockProductItem {
  id: number;
  name: string;
  sku: string;
  stockQuantity: number | null;
  stockStatus: 'instock' | 'outofstock' | 'onbackorder' | string;
  manageStock: boolean;
  price: string;
  lowStockAlert: boolean;
}

export async function syncWooCommerceStock(input: {
  siteUrl: string;
  username?: string | null;
  secretToken?: string | null;
}): Promise<{
  ok: boolean;
  liveSynced: boolean;
  productsCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  products: WooStockProductItem[];
  syncedAt: string;
  message: string;
}> {
  const safeUrl = await resolveAndValidateSafeHttpsUrl(input.siteUrl);
  const endpoint = new URL('/wp-json/wc/v3/products?per_page=50', safeUrl.origin).toString();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Geniis-WooSync/1.0',
  };
  const secret = (input.secretToken || '').trim();
  const user = (input.username || '').trim();
  if (secret) {
    if (user) {
      headers.Authorization = `Basic ${Buffer.from(`${user}:${secret}`).toString('base64')}`;
    } else {
      headers.Authorization = `Bearer ${secret}`;
    }
  }

  const syncedAt = new Date().toISOString();
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return {
        ok: false,
        liveSynced: false,
        productsCount: 0,
        lowStockCount: 0,
        outOfStockCount: 0,
        products: [],
        syncedAt,
        message:
          res.status === 401 || res.status === 403
            ? `Authentification WooCommerce REST API requise (HTTP ${res.status}). Vérifiez vos clés ck_/cs_ dans la fiche connexion.`
            : `Réponse WooCommerce HTTP ${res.status} sur ${safeUrl.origin}.`,
      };
    }
    const rawList: any = await res.json().catch(() => []);
    const arr = Array.isArray(rawList) ? rawList : [];
    const products: WooStockProductItem[] = arr.map((p: any) => {
      const qty = typeof p.stock_quantity === 'number' ? p.stock_quantity : null;
      const status = String(p.stock_status || 'instock');
      const low = status === 'outofstock' || (qty !== null && qty <= 5);
      return {
        id: Number(p.id || 0),
        name: String(p.name || 'Produit sans nom'),
        sku: String(p.sku || `WC-${p.id || 0}`),
        stockQuantity: qty,
        stockStatus: status,
        manageStock: Boolean(p.manage_stock),
        price: String(p.price || p.regular_price || '0'),
        lowStockAlert: low,
      };
    });
    const lowStockCount = products.filter((p) => p.lowStockAlert).length;
    const outOfStockCount = products.filter((p) => p.stockStatus === 'outofstock' || p.stockQuantity === 0).length;
    return {
      ok: true,
      liveSynced: true,
      productsCount: products.length,
      lowStockCount,
      outOfStockCount,
      products,
      syncedAt,
      message: `Synchronisation WooCommerce réussie : ${products.length} produits lus (${lowStockCount} alerte(s) de stock).`,
    };
  } catch (err: any) {
    return {
      ok: false,
      liveSynced: false,
      productsCount: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      products: [],
      syncedAt,
      message: err?.message || `Impossible de joindre l'API WooCommerce de ${safeUrl.origin}.`,
    };
  }
}

export async function inspectWebPageSnapshot(rawUrl: string): Promise<{
  url: string;
  httpStatus: number;
  title: string;
  headings: string[];
  linksCount: number;
  formsCount: number;
  excerpt: string;
}> {
  const parsed = await resolveAndValidateSafeHttpsUrl(rawUrl);
  const res = await fetch(parsed.toString(), {
    method: 'GET',
    headers: { 'User-Agent': 'Geniis-SmartBrowser/1.0' },
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  const html = await res.text();
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || parsed.hostname;
  const headings = [...html.matchAll(/<h[1-2][^>]*>([\s\S]*?)<\/h[1-2]>/gi)]
    .map((m) => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 12);
  const linksCount = (html.match(/<a\b/gi) || []).length;
  const formsCount = (html.match(/<form\b/gi) || []).length;
  const excerpt = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);

  return {
    url: parsed.toString(),
    httpStatus: res.status,
    title,
    headings,
    linksCount,
    formsCount,
    excerpt,
  };
}

export async function executeCmsAction(input: {
  provider: CmsProvider;
  siteUrl: string;
  username?: string | null;
  secretToken?: string;
  actionType: 'publish_post' | 'create_draft' | 'update_catalog' | 'sync_webhook' | 'github_commit';
  title: string;
  contentHtml: string;
  publishMode: 'draft' | 'publish';
}): Promise<{ ok: boolean; remoteResourceId?: string; remoteUrl?: string; error?: string }> {
  const secretToken = (input.secretToken || '').trim();
  if (!secretToken) {
    return { ok: false, error: 'Aucun jeton d’authentification configuré pour ce site.' };
  }

  let safeUrl: URL;
  try {
    safeUrl = await resolveAndValidateSafeHttpsUrl(input.siteUrl);
  } catch (err: any) {
    return { ok: false, error: err?.message || 'URL de site invalide.' };
  }

  const effectiveStatus: 'draft' | 'publish' =
    input.actionType === 'create_draft' ? 'draft' : input.publishMode;

  try {
    if (input.provider === 'wordpress' || input.provider === 'woocommerce') {
      const wpRes = await createWordPressDraftOrPost({
        siteUrl: safeUrl.origin,
        username: input.username || undefined,
        secretToken,
        title: input.title,
        contentHtml: input.contentHtml,
        status: effectiveStatus,
      });
      return {
        ok: wpRes.ok,
        remoteResourceId: wpRes.postId ? String(wpRes.postId) : undefined,
        remoteUrl: wpRes.link,
        error: wpRes.error,
      };
    }

    if (input.provider === 'shopify') {
      const blogsRes = await fetch(new URL('/admin/api/2024-01/blogs.json', safeUrl.origin).toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Shopify-Access-Token': secretToken,
        },
        signal: AbortSignal.timeout(8000),
      });
      const blogsJson: any = await blogsRes.json().catch(() => ({}));
      if (!blogsRes.ok || !Array.isArray(blogsJson?.blogs) || blogsJson.blogs.length === 0) {
        return {
          ok: false,
          error: `Impossible de récupérer un blog Shopify (HTTP ${blogsRes.status}). Vérifiez le scope write_content.`,
        };
      }
      const blogId = blogsJson.blogs[0].id;
      const artRes = await fetch(
        new URL(`/admin/api/2024-01/blogs/${blogId}/articles.json`, safeUrl.origin).toString(),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Shopify-Access-Token': secretToken,
          },
          body: JSON.stringify({
            article: {
              title: input.title,
              body_html: input.contentHtml,
              published: effectiveStatus === 'publish',
            },
          }),
          signal: AbortSignal.timeout(10000),
        },
      );
      const artJson: any = await artRes.json().catch(() => ({}));
      if (!artRes.ok || !artJson?.article?.id) {
        return {
          ok: false,
          error: artJson?.errors ? JSON.stringify(artJson.errors) : `Erreur Shopify HTTP ${artRes.status}`,
        };
      }
      return {
        ok: true,
        remoteResourceId: `${blogId}:${artJson.article.id}`,
        remoteUrl: `${safeUrl.origin}/blogs/${blogsJson.blogs[0].handle || 'news'}/${artJson.article.handle || artJson.article.id}`,
      };
    }

    if (input.provider === 'ghost') {
      const ghostRes = await fetch(new URL('/ghost/api/admin/posts/', safeUrl.origin).toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Ghost ${secretToken}`,
        },
        body: JSON.stringify({
          posts: [
            {
              title: input.title,
              html: input.contentHtml,
              status: effectiveStatus === 'publish' ? 'published' : 'draft',
            },
          ],
        }),
        signal: AbortSignal.timeout(10000),
      });
      const ghostJson: any = await ghostRes.json().catch(() => ({}));
      const post = Array.isArray(ghostJson?.posts) ? ghostJson.posts[0] : null;
      if (!ghostRes.ok || !post?.id) {
        return {
          ok: false,
          error: ghostJson?.errors?.[0]?.message || `Erreur Ghost HTTP ${ghostRes.status}`,
        };
      }
      return {
        ok: true,
        remoteResourceId: String(post.id),
        remoteUrl: post.url || safeUrl.origin,
      };
    }

    // Generic signed Webhook / REST / NextJS / Custom bridge
    const payload = JSON.stringify({
      event: 'aiworkforce.site_action',
      provider: input.provider,
      actionType: input.actionType,
      publishMode: effectiveStatus,
      title: input.title,
      contentHtml: input.contentHtml,
      timestamp: new Date().toISOString(),
    });
    const hmacSig = crypto.createHmac('sha256', secretToken).update(payload).digest('hex');

    const res = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secretToken}`,
        'X-Geniis-Signature': `sha256=${hmacSig}`,
        'User-Agent': 'Geniis-Executor/1.0',
      },
      body: payload,
      signal: AbortSignal.timeout(10000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: json?.error || json?.message || `Réponse HTTP ${res.status}` };
    }
    return {
      ok: true,
      remoteResourceId: String(json?.id || json?.resourceId || `wh-${Date.now()}`),
      remoteUrl: typeof json?.url === 'string' ? json.url : safeUrl.toString(),
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erreur communication avec le site.' };
  }
}

export async function rollbackCmsAction(input: {
  provider: CmsProvider;
  siteUrl: string;
  username?: string | null;
  secretToken?: string;
  remoteResourceId?: string | null;
  title: string;
}): Promise<{ ok: boolean; details: string; error?: string }> {
  const secretToken = (input.secretToken || '').trim();
  if (!secretToken) {
    return { ok: false, details: '', error: 'Jeton manquant pour annuler l’action sur le site.' };
  }
  let safeUrl: URL;
  try {
    safeUrl = await resolveAndValidateSafeHttpsUrl(input.siteUrl);
  } catch (err: any) {
    return { ok: false, details: '', error: err?.message || 'URL invalide.' };
  }

  try {
    if (input.provider === 'wordpress' || input.provider === 'woocommerce') {
      if (!input.remoteResourceId) {
        return { ok: false, details: '', error: 'Identifiant distant WordPress introuvable.' };
      }
      const authHeader = input.username
        ? `Basic ${Buffer.from(`${input.username}:${secretToken}`).toString('base64')}`
        : `Bearer ${secretToken}`;
      const res = await fetch(
        new URL(`/wp-json/wp/v2/posts/${encodeURIComponent(input.remoteResourceId)}`, safeUrl.origin).toString(),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader,
          },
          body: JSON.stringify({ status: 'draft' }),
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!res.ok) {
        return { ok: false, details: '', error: `Échec rollback WordPress HTTP ${res.status}` };
      }
      return {
        ok: true,
        details: `Article WordPress #${input.remoteResourceId} dépublié et remis en brouillon.`,
      };
    }

    if (input.provider === 'shopify' && input.remoteResourceId?.includes(':')) {
      const [blogId, articleId] = input.remoteResourceId.split(':');
      const res = await fetch(
        new URL(`/admin/api/2024-01/blogs/${encodeURIComponent(blogId)}/articles/${encodeURIComponent(articleId)}.json`, safeUrl.origin).toString(),
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Shopify-Access-Token': secretToken,
          },
          body: JSON.stringify({ article: { id: Number(articleId), published: false } }),
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!res.ok) {
        return { ok: false, details: '', error: `Échec rollback Shopify HTTP ${res.status}` };
      }
      return { ok: true, details: `Article Shopify #${articleId} dépublié avec succès.` };
    }

    if (input.provider === 'ghost' && input.remoteResourceId) {
      const res = await fetch(
        new URL(`/ghost/api/admin/posts/${encodeURIComponent(input.remoteResourceId)}/`, safeUrl.origin).toString(),
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Ghost ${secretToken}`,
          },
          body: JSON.stringify({ posts: [{ status: 'draft' }] }),
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!res.ok) {
        return { ok: false, details: '', error: `Échec rollback Ghost HTTP ${res.status}` };
      }
      return { ok: true, details: `Publication Ghost #${input.remoteResourceId} remise en brouillon.` };
    }

    // Custom webhook signed rollback notification
    const payload = JSON.stringify({
      event: 'aiworkforce.site_action_rollback',
      provider: input.provider,
      remoteResourceId: input.remoteResourceId || null,
      title: input.title,
      timestamp: new Date().toISOString(),
    });
    const hmacSig = crypto.createHmac('sha256', secretToken).update(payload).digest('hex');
    const res = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secretToken}`,
        'X-Geniis-Signature': `sha256=${hmacSig}`,
      },
      body: payload,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { ok: false, details: '', error: `Le webhook a répondu HTTP ${res.status} lors du rollback.` };
    }
    return {
      ok: true,
      details: `Signal de retour arrière (HMAC SHA-256) exécuté avec succès sur ${safeUrl.origin}.`,
    };
  } catch (err: any) {
    return { ok: false, details: '', error: err?.message || 'Erreur lors du rollback.' };
  }
}

export async function commitDevPatchToGithubRepo(input: {
  siteUrl: string;
  secretToken: string;
  patchId: string;
  title: string;
  filePath: string;
  proposedContent: string;
}): Promise<{ ok: boolean; branchName?: string; prUrl?: string; commitUrl?: string; details: string }> {
  try {
    const parsed = assertSafeExternalHttpsUrl(input.siteUrl);
    if (!parsed.hostname.includes('github.com')) {
      return { ok: false, details: 'URL du connecteur GitHub attendue (https://github.com/owner/repo).' };
    }
    const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '').split('/');
    if (parts.length < 2) {
      return { ok: false, details: 'Format attendu : https://github.com/proprietaire/depot.' };
    }
    const [owner, repo] = parts;
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${input.secretToken.trim()}`,
      'User-Agent': 'Geniis-DevPatch/1.0',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    // 1. Get default branch
    const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    const repoJson: any = await repoRes.json().catch(() => ({}));
    if (!repoRes.ok || !repoJson?.default_branch) {
      return {
        ok: false,
        details: `Accès dépôt GitHub refusé (HTTP ${repoRes.status}) : ${repoJson?.message || 'vérifiez le jeton'}.`,
      };
    }
    const baseBranch = String(repoJson.default_branch);

    // 2. Get base branch SHA
    const refRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(baseBranch)}`,
      { headers, signal: AbortSignal.timeout(8000) },
    );
    const refJson: any = await refRes.json().catch(() => ({}));
    const baseSha = refJson?.object?.sha;
    if (!refRes.ok || !baseSha) {
      return { ok: false, details: `Impossible de lire la branche ${baseBranch} (HTTP ${refRes.status}).` };
    }

    // 3. Create new patch branch
    const branchName = `aiworkforce/patch-${input.patchId.slice(0, 8)}-${Date.now().toString(36)}`;
    const createBranchRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/refs`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: `refs/heads/${branchName}`, sha: baseSha }),
      signal: AbortSignal.timeout(8000),
    });
    if (!createBranchRes.ok) {
      const bErr: any = await createBranchRes.json().catch(() => ({}));
      return { ok: false, details: `Échec création branche GitHub : ${bErr?.message || createBranchRes.status}` };
    }

    // 4. Read existing file SHA if present
    const cleanPath = input.filePath.replace(/^\/+/, '');
    const existingRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${cleanPath.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branchName)}`,
      { headers, signal: AbortSignal.timeout(8000) },
    );
    const existingJson: any = existingRes.ok ? await existingRes.json().catch(() => null) : null;

    // 5. Commit updated file
    const commitRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${cleanPath.split('/').map(encodeURIComponent).join('/')}`,
      {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `fix: ${input.title} (Geniis patch)`,
          content: Buffer.from(input.proposedContent, 'utf8').toString('base64'),
          branch: branchName,
          ...(existingJson?.sha ? { sha: existingJson.sha } : {}),
        }),
        signal: AbortSignal.timeout(10000),
      },
    );
    const commitJson: any = await commitRes.json().catch(() => ({}));
    if (!commitRes.ok) {
      return { ok: false, details: `Échec commit GitHub : ${commitJson?.message || commitRes.status}` };
    }

    // 6. Open Pull Request
    const prRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `[Geniis] ${input.title}`,
        head: branchName,
        base: baseBranch,
        body: `Correctif généré et appliqué depuis l’Atelier Technique pour \`${cleanPath}\`.`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const prJson: any = await prRes.json().catch(() => ({}));

    return {
      ok: true,
      branchName,
      commitUrl: commitJson?.commit?.html_url,
      prUrl: prJson?.html_url,
      details: prJson?.html_url
        ? `Pull Request ouverte sur GitHub (${branchName}) : ${prJson.html_url}`
        : `Commit appliqué sur la branche ${branchName}.`,
    };
  } catch (err: any) {
    return { ok: false, details: err?.message || 'Erreur communication GitHub API.' };
  }
}
