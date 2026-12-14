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
  { id: 'erp_crm', name: 'Logiciels de Gestion (ERP/CRM)', category: 'Gestion & Finance', platforms: ['web', 'windows', 'macos'], preferredLayer: 'native_api', fallbackLayer: 'gui_automation', nativeProtocol: 'REST / OAuth2 Webhooks' },
  { id: 'audio_daw', name: 'Logiciels Audio (Audacity/Reaper/Logic)', category: 'Production Audio', platforms: ['windows', 'macos', 'linux'], preferredLayer: 'controlled_script', fallbackLayer: 'gui_automation', nativeProtocol: 'ReaScript / OSC / FFmpeg Audio' },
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
  return false;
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
    host.endsWith('.internal')
  ) {
    throw new Error('Les hôtes locaux ou privés sont bloqués par sécurité.');
  }
  const ipVer = net.isIP(host);
  if (ipVer === 4 && isPrivateIpv4(host)) {
    throw new Error('Les adresses IP privées sont bloquées par sécurité.');
  }
  if (ipVer === 6) {
    if (
      host === '::1' ||
      host === '::' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      host.startsWith('::ffff:')
    ) {
      throw new Error('Les adresses IPv6 locales sont bloquées par sécurité.');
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
  const safeUrl = assertSafeExternalHttpsUrl(input.siteUrl);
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
    'User-Agent': 'UniversalAIWorkforce-Connector/1.0',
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
  const safeUrl = assertSafeExternalHttpsUrl(input.siteUrl);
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

export async function inspectWebPageSnapshot(rawUrl: string): Promise<{
  url: string;
  httpStatus: number;
  title: string;
  headings: string[];
  linksCount: number;
  formsCount: number;
  excerpt: string;
}> {
  const parsed = assertSafeExternalHttpsUrl(rawUrl);
  const res = await fetch(parsed.toString(), {
    method: 'GET',
    headers: { 'User-Agent': 'UniversalAIWorkforce-SmartBrowser/1.0' },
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
