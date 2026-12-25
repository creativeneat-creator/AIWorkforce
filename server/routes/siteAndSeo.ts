import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { authSecurityStore, getAppBaseUrl } from '../services/authSecurityStore.ts';
import { validateEmailWithShield } from '../services/emailShield.ts';
import {
  generateSitemapXml,
  parseUserAgentDetails,
  siteSeoStore,
  type InstallerStorageMeta,
} from '../services/siteSeoStore.ts';
import {
  applyKeywordAction,
  buildWarRoomDecisionsAndChecks,
  createContentFromTrend,
  discoverKeywordsForCountryAndPeriod,
  fetchGoogleTrendsSignals,
  importKeywordsFromCsv,
  inspectAndSpyCompetitor,
  pingIndexNow,
  runAutoAuditAndSelfHeal,
  runFullWarRoomAudit,
} from '../services/genuisSeoLab.ts';
import { detectBotName, injectSeoIntoHtml } from '../services/htmlSeoInjector.ts';
import {
  SUPPORTED_LANGUAGES,
  type AnalyticsPeriodWindow,
  type AppInstallerEntry,
  type AppInstallerPlatform,
  type SeoPeriodWindow,
  type SupportedLanguage,
} from '../../src/shared/types.ts';
import { adminPlatformStore } from '../services/adminPlatformStore.ts';
import {
  createSignedReadUrlR2,
  isR2Configured,
  readBrandMediaFromStorage,
  sanitizeObjectFilename,
  uploadBrandMediaToStorage,
  uploadBufferToR2,
} from '../services/r2.ts';
import { hydrateStorageConfigFromVault } from '../services/cloudflareStore.ts';
import { buildDesktopInstallerPayload } from './deviceAutopilot.ts';
import { getUiTranslationCacheStats, translateUiBatch } from '../services/uiTranslatorService.ts';
import {
  addCustomAdminRagDoc,
  getPrivateJarvisContinuity,
  getRagKnowledgeStats,
  savePrivateJarvisContinuity,
  searchPublicJarvisRag,
  syncWhatsAdsKnowledge,
} from '../services/jarvisDeterministicService.ts';

export const sitePublicRouter = express.Router();
export const siteAndSeoApiRouter = express.Router();

const INSTALLERS_DISK_DIR = path.resolve(process.cwd(), 'server/.data/installers');
const ALLOWED_INSTALLER_PLATFORMS = new Set<AppInstallerPlatform>([
  'windows',
  'macos',
  'android',
  'ios',
  'linux',
]);
const ALLOWED_INSTALLER_EXTS = [
  '.exe',
  '.msi',
  '.dmg',
  '.pkg',
  '.apk',
  '.aab',
  '.ipa',
  '.deb',
  '.rpm',
  '.appimage',
  '.zip',
  '.tar.gz',
  '.cmd',
  '.command',
  '.sh',
];

const installerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 150 * 1024 * 1024 },
});

const brandMediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const brandMediaMemoryCache = new Map<
  string,
  { buffer: Buffer; contentType: string; contentEncoding?: string; etag: string }
>();

function isSafeHttpUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || 'preview-user';
}

async function requireAdmin(req: AuthenticatedRequest, orgId: string) {
  const userId = getActorId(req);
  const email = (req.authUser?.email || '').toLowerCase();
  if (email === 'demo.entreprise@workforce.demo' || email === 'demo.particulier@workforce.demo') {
    throw new Error('Espace réservé aux administrateurs de la plateforme.');
  }
  if (!req.isPreviewSession && req.authUser && orgId && orgId !== 'preview-org-default') {
    await repository.assertOrganizationAccess(req.authUser.id, orgId);
  }
  await repository.assertAdminAuthority(userId, orgId || 'preview-org-default');
}

function getBaseUrlFromReq(req: Request): string {
  if (process.env.APP_URL?.trim()) return getAppBaseUrl();
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  return host ? `${proto}://${host}` : getAppBaseUrl();
}

function extractClientIp(req: Request): string | undefined {
  const cfIp = req.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim().slice(0, 64);
  const xff = req.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.get('x-real-ip');
  if (realIp) return realIp.trim().slice(0, 64);
  if (req.ip) return req.ip.replace(/^::ffff:/, '').slice(0, 64);
  return undefined;
}

function extractGeoHeaders(req: Request): {
  countryCode?: string;
  region?: string;
  city?: string;
  district?: string;
  isp?: string;
} {
  const rawCountry =
    req.get('cf-ipcountry') ||
    req.get('x-vercel-ip-country') ||
    req.get('x-appengine-country') ||
    req.get('x-country-code');
  const countryCode =
    rawCountry && /^[a-z]{2}$/i.test(rawCountry.trim()) && rawCountry.trim().toUpperCase() !== 'XX'
      ? rawCountry.trim().toUpperCase()
      : undefined;
  const region = (req.get('cf-region') || req.get('x-vercel-ip-country-region') || req.get('x-region') || '').trim() || undefined;
  const city = (req.get('cf-ipcity') || req.get('x-vercel-ip-city') || req.get('x-city') || '').trim() || undefined;
  const district = (req.get('x-geo-district') || req.get('x-district') || '').trim() || undefined;
  const isp = (req.get('cf-isp') || req.get('x-isp') || '').trim() || undefined;
  return { countryCode, region, city, district, isp };
}

// ==================== ROBOTS.TXT & SITEMAP.XML ====================

sitePublicRouter.get('/robots.txt', async (req: Request, res: Response) => {
  try {
    const start = Date.now();
    const settings = await siteSeoStore.getPublicSettings();
    const baseUrl = getBaseUrlFromReq(req);
    let body = settings.seoConfig.robotsTxt || 'User-agent: *\nAllow: /\nSitemap: /sitemap.xml';
    // Ensure Sitemap points cleanly to full URL if relative
    body = body.replace(/^Sitemap:\s*\/sitemap\.xml\s*$/im, `Sitemap: ${baseUrl}/sitemap.xml`);

    const bot = detectBotName(req.headers['user-agent']);
    if (bot) {
      void siteSeoStore.recordAnalyticsEvent({
        sessionId: `bot-${bot}`,
        path: '/robots.txt',
        isBot: true,
        botName: bot,
        ipAddress: extractClientIp(req),
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 220) : undefined,
        httpStatus: 200,
        responseMs: Date.now() - start,
      });
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    res.send(body);
  } catch {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send('User-agent: *\nAllow: /\n');
  }
});

sitePublicRouter.get('/sitemap.xml', async (req: Request, res: Response) => {
  try {
    const start = Date.now();
    const { listPublicSlugsForSitemap } = await import('../services/businessNetworkService.ts');
    const [settings, localPages, proSlugs] = await Promise.all([
      siteSeoStore.getPublicSettings(),
      siteSeoStore.listLocalPages(true),
      listPublicSlugsForSitemap().catch(() => []),
    ]);
    const baseUrl = getBaseUrlFromReq(req);
    const xml = generateSitemapXml(baseUrl, settings, localPages, proSlugs);

    const bot = detectBotName(req.headers['user-agent']);
    if (bot) {
      void siteSeoStore.recordAnalyticsEvent({
        sessionId: `bot-${bot}`,
        path: '/sitemap.xml',
        isBot: true,
        botName: bot,
        ipAddress: extractClientIp(req),
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 220) : undefined,
        httpStatus: 200,
        responseMs: Date.now() - start,
      });
    }

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    res.send(xml);
  } catch (err: any) {
    res.status(500).send(`<!-- Sitemap error: ${err?.message || 'unknown'} -->`);
  }
});

sitePublicRouter.get('/llms.txt', async (req: Request, res: Response) => {
  try {
    const [settings, faqs, localPages] = await Promise.all([
      siteSeoStore.getPublicSettings(),
      siteSeoStore.listFaqs(true),
      siteSeoStore.listLocalPages(true),
    ]);
    const baseUrl = getBaseUrlFromReq(req).replace(/\/+$/, '');
    const lines = [
      `# ${settings.siteName} (${settings.companyLegalName})`,
      '',
      `> ${settings.seoConfig.metaDescription || settings.siteDescription}`,
      '',
      '## Plateforme & Pages principales',
      `- [Accueil](${baseUrl}/): Équipes IA multi-métiers souveraines, catalogue de 199+ métiers et gouvernance humaine.`,
      `- [À propos](${baseUrl}/a-propos): ${settings.legalTexts.aboutHeadline}`,
      `- [Mentions légales](${baseUrl}/mentions-legales)`,
      `- [Confidentialité](${baseUrl}/confidentialite)`,
      `- [Conditions générales](${baseUrl}/cgu)`,
      '',
      '## Déploiements locaux & sectoriels',
      ...localPages.map(
        (lp) =>
          `- [${lp.countryCode} · ${lp.serviceFocus}](${baseUrl}/secteur/${lp.countryCode.toLowerCase()}/${lp.slug}): ${lp.title}`,
      ),
      '',
      '## Questions fréquentes (FAQ)',
      ...faqs.slice(0, 12).map((f) => `- **${f.question}**: ${f.answer}`),
      '',
    ];
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    res.send(lines.join('\n'));
  } catch {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send('# Geniis · Équipes IA Multi-Métiers Souveraines\n');
  }
});

// ==================== PUBLIC SITE ENDPOINTS ====================

siteAndSeoApiRouter.get('/site/media/:slot', async (req: Request, res: Response) => {
  try {
    const settings = await siteSeoStore.getPublicSettings();
    const slot = String(req.params.slot || 'logo').toLowerCase();
    const raw =
      slot === 'logo-light'
        ? settings.logoUrlLight || settings.logoUrl
        : slot === 'logo-dark'
          ? settings.logoUrlDark || settings.logoUrl
          : slot === 'favicon'
            ? settings.faviconUrl || settings.logoUrl
            : slot === 'og'
              ? settings.seoConfig.ogImageUrl && !settings.seoConfig.ogImageUrl.includes('hero_ai_workforce_1797195324115.jpg')
                ? settings.seoConfig.ogImageUrl
                : '/images/hero_ai_workforce.webp'
              : settings.logoUrl;

    if (!raw || typeof raw !== 'string') {
      res.status(404).end();
      return;
    }
    const trimmed = raw.trim();
    const dataMatch = trimmed.match(/^data:(image\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,([a-z0-9+/=\s]+)$/i);
    if (dataMatch) {
      const mime = dataMatch[1];
      const buf = Buffer.from(dataMatch[2].replace(/\s+/g, ''), 'base64');
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.send(buf);
      return;
    }
    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
      res.redirect(302, trimmed);
      return;
    }
    res.status(404).end();
  } catch {
    res.status(404).end();
  }
});

siteAndSeoApiRouter.get('/site/public-config', async (_req: Request, res: Response) => {
  try {
    const [settings, faqs, localPages, plans, economyConfig] = await Promise.all([
      siteSeoStore.getPublicSettings(),
      siteSeoStore.listFaqs(true),
      siteSeoStore.listLocalPages(true),
      adminPlatformStore.listPlans(false).catch(() => []),
      adminPlatformStore.getEconomyConfig().catch(() => null),
    ]);
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.json({ settings, faqs, localPages, plans, economyConfig });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement configuration publique.' });
  }
});

siteAndSeoApiRouter.post('/site/translate-batch', async (req: Request, res: Response) => {
  try {
    const targetLanguage = String(req.body?.targetLanguage || 'fr').trim();
    const texts = Array.isArray(req.body?.texts) ? req.body.texts : [];
    const result = await translateUiBatch(targetLanguage, texts);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur traduction dynamique.' });
  }
});

siteAndSeoApiRouter.get('/site/translate-status', (_req: Request, res: Response) => {
  res.json({ active: true, cachedCounts: getUiTranslationCacheStats() });
});

siteAndSeoApiRouter.get('/site/installers/:platform/download', async (req: Request, res: Response) => {
  try {
    const rawPlatform = String(req.params.platform || '').toLowerCase() as AppInstallerPlatform;
    if (!ALLOWED_INSTALLER_PLATFORMS.has(rawPlatform)) {
      res.status(400).json({ error: 'Plateforme d’installation invalide.' });
      return;
    }

    const settings = await siteSeoStore.getPublicSettings();
    const entry = settings.appInstallers?.[rawPlatform];

    if (entry?.mode === 'external_url' && entry.externalUrl && isSafeHttpUrl(entry.externalUrl)) {
      res.redirect(302, entry.externalUrl.trim());
      return;
    }

    if (entry?.mode === 'uploaded_file') {
      await hydrateStorageConfigFromVault();
      const meta = await siteSeoStore.getInstallerStorageMeta(rawPlatform);
      if (meta?.r2ObjectKey && isR2Configured()) {
        const signed = await createSignedReadUrlR2(
          meta.r2ObjectKey,
          600,
          meta.originalFileName || entry.fileName,
        );
        res.redirect(302, signed);
        return;
      }
      if (meta?.localFilename) {
        const fullPath = path.join(INSTALLERS_DISK_DIR, path.basename(meta.localFilename));
        const exists = await fs
          .access(fullPath)
          .then(() => true)
          .catch(() => false);
        if (exists) {
          const dlName = sanitizeObjectFilename(meta.originalFileName || entry.fileName || `${rawPlatform}-installer`);
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Content-Disposition', `attachment; filename="${dlName}"`);
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.sendFile(fullPath);
          return;
        }
      }
    }

    // Fallback to built-in launcher/config generator when no custom binary or link is active
    const fallbackOs =
      rawPlatform === 'android' || rawPlatform === 'ios' ? 'capacitor-config' : rawPlatform;
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined;
    const payload = buildDesktopInstallerPayload(fallbackOs, getBaseUrlFromReq(req), orgId);
    res.setHeader('Content-Type', payload.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${payload.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(payload.body);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur lors du téléchargement de l’installateur.' });
  }
});

siteAndSeoApiRouter.get('/public/brand-media/:filename', async (req: Request, res: Response) => {
  try {
    const filename = String(req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9._-]{3,160}$/.test(filename) || filename.includes('..')) {
      res.status(400).json({ error: 'Nom de fichier invalide.' });
      return;
    }

    let entry = brandMediaMemoryCache.get(filename);
    if (!entry) {
      await hydrateStorageConfigFromVault();
      const fetched = await readBrandMediaFromStorage(filename);
      const etag = `"${crypto.createHash('sha1').update(fetched.buffer).digest('hex')}"`;
      entry = {
        buffer: fetched.buffer,
        contentType: fetched.contentType,
        contentEncoding: fetched.contentEncoding,
        etag,
      };
      if (brandMediaMemoryCache.size >= 16) {
        const oldestKey = brandMediaMemoryCache.keys().next().value;
        if (oldestKey) brandMediaMemoryCache.delete(oldestKey);
      }
      brandMediaMemoryCache.set(filename, entry);
    }

    if (req.headers['if-none-match'] === entry.etag) {
      res.status(304).end();
      return;
    }

    res.setHeader('Content-Type', entry.contentType || 'application/octet-stream');
    if (entry.contentEncoding) {
      res.setHeader('Content-Encoding', entry.contentEncoding);
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', entry.etag);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (String(entry.contentType).toLowerCase().includes('svg')) {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    }
    res.send(entry.buffer);
  } catch {
    res.status(404).json({ error: 'Média de marque introuvable.' });
  }
});

siteAndSeoApiRouter.post(
  '/admin/site-settings/brand-media-upload',
  verifySupabaseAuth,
  brandMediaUpload.single('file'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const orgId = String(req.body?.organizationId || 'preview-org-default');
      await requireAdmin(req, orgId);

      const file = req.file;
      if (!file || !file.buffer || file.buffer.byteLength === 0) {
        res.status(400).json({ error: 'Aucun fichier image reçu.' });
        return;
      }

      const slot = typeof req.body?.slot === 'string' ? req.body.slot.trim() : 'brand';
      await hydrateStorageConfigFromVault();
      const uploaded = await uploadBrandMediaToStorage({
        slot,
        filename: file.originalname || `${slot}.png`,
        mimeType: file.mimetype || 'image/png',
        buffer: file.buffer,
      });

      const etag = `"${crypto.createHash('sha1').update(uploaded.buffer).digest('hex')}"`;
      if (brandMediaMemoryCache.size >= 16) {
        const oldestKey = brandMediaMemoryCache.keys().next().value;
        if (oldestKey) brandMediaMemoryCache.delete(oldestKey);
      }
      brandMediaMemoryCache.set(uploaded.filename, {
        buffer: uploaded.buffer,
        contentType: uploaded.mimeType,
        contentEncoding: uploaded.contentEncoding,
        etag,
      });

      res.status(201).json({
        url: uploaded.publicPath,
        filename: uploaded.filename,
        mimeType: uploaded.mimeType,
        provider: uploaded.provider,
        bucket: uploaded.bucket,
        sizeBytes: uploaded.sizeBytes,
        originalBytes: uploaded.originalBytes,
        savedBytes: uploaded.savedBytes,
        savedPercent: uploaded.savedPercent,
        strategy: uploaded.strategy,
        slot,
      });
    } catch (err: any) {
      res.status(400).json({
        error: err?.message || 'Erreur lors de l’envoi du logo vers le stockage externe (Backblaze B2 / Cloudflare R2).',
      });
    }
  },
);

siteAndSeoApiRouter.get('/site/local-pages/:country/:slug', async (req: Request, res: Response) => {
  try {
    const page = await siteSeoStore.getLocalPage(req.params.country, req.params.slug);
    if (!page || !page.published) {
      res.status(404).json({ error: 'Page locale introuvable.' });
      return;
    }
    const faqs = await siteSeoStore.listFaqs(true);
    const relatedFaqs = faqs.filter(
      (f) => f.countryCode === page.countryCode || f.countryCode === 'ALL',
    );
    res.json({ page, faqs: relatedFaqs.slice(0, 8) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur page locale.' });
  }
});

siteAndSeoApiRouter.post('/site/contact', async (req: Request, res: Response) => {
  try {
    const { senderName, senderEmail, subject, message, sourceChannel } = req.body || {};
    if (!senderName || typeof senderName !== 'string' || senderName.trim().length < 2) {
      res.status(400).json({ error: 'Veuillez renseigner votre nom.' });
      return;
    }
    if (!senderEmail || typeof senderEmail !== 'string') {
      res.status(400).json({ error: 'Adresse e-mail invalide.' });
      return;
    }
    const settings = await authSecurityStore.getSecuritySettings();
    const customRules = await authSecurityStore.listCustomDomainRules();
    const emailCheck = await validateEmailWithShield(senderEmail, {
      blockDisposableEmails: settings.blockDisposableEmails,
      blockFakeAndTestEmails: settings.blockFakeAndTestEmails,
      blockDuplicateCanonicalEmails: false,
      verifyMxRecords: false,
      customBlockedDomains: new Set(customRules.filter((r) => r.action === 'block').map((r) => r.domain)),
      customAllowedDomains: new Set(customRules.filter((r) => r.action === 'allow').map((r) => r.domain)),
      skipMxCheck: true,
    });
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.message, reasonCode: emailCheck.reasonCode });
      return;
    }
    if (!message || typeof message !== 'string' || message.trim().length < 8) {
      res.status(400).json({ error: 'Votre message doit contenir au moins 8 caractères.' });
      return;
    }
    const created = await siteSeoStore.createContactMessage({
      senderName,
      senderEmail,
      subject,
      message,
      sourceChannel: typeof sourceChannel === 'string' ? sourceChannel : 'contact_form',
    });
    res.status(201).json({ message: created });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Impossible d’enregistrer le message.' });
  }
});

siteAndSeoApiRouter.post('/site/track', async (req: Request, res: Response) => {
  try {
    const settings = await siteSeoStore.getPublicSettings();
    if (!settings.seoConfig.genuisAnalyticsEnabled) {
      res.json({ recorded: false });
      return;
    }
    const body = req.body || {};
    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    const botName = detectBotName(ua);
    const parsedUa = parseUserAgentDetails(ua);
    const geoHeaders = extractGeoHeaders(req);
    const clientIp = extractClientIp(req);

    const safeStr = (val: unknown, maxLen: number): string | undefined => {
      if (typeof val !== 'string') return undefined;
      const trimmed = val.trim();
      return trimmed ? trimmed.slice(0, maxLen) : undefined;
    };
    const safeNum = (val: unknown): number | null => {
      if (val === null || val === undefined || val === '') return null;
      const n = Number(val);
      return Number.isFinite(n) ? n : null;
    };

    const recorded = await siteSeoStore.recordAnalyticsEvent({
      sessionId: safeStr(body.sessionId, 64) || 'web-visitor',
      visitorId: safeStr(body.visitorId, 64) || safeStr(body.sessionId, 64) || 'web-visitor',
      eventType: safeStr(body.eventType, 48) || 'pageview',
      actionLabel: safeStr(body.actionLabel, 140),
      path: safeStr(body.path, 200) || '/',
      pageTitle: safeStr(body.pageTitle, 160),
      countryCode: geoHeaders.countryCode || safeStr(body.countryCode, 4) || 'XX',
      countryName: safeStr(body.countryName, 64),
      region: geoHeaders.region || safeStr(body.region, 80),
      city: geoHeaders.city || safeStr(body.city, 80) || 'Non localisé',
      district: geoHeaders.district || safeStr(body.district, 80),
      ipAddress: clientIp,
      isp: geoHeaders.isp || safeStr(body.isp, 90),
      connectionType: safeStr(body.connectionType, 32),
      downlinkMbps: safeNum(body.downlinkMbps),
      rttMs: safeNum(body.rttMs),
      browser: safeStr(body.browser, 48) || parsedUa.browser,
      os: safeStr(body.os, 48) || parsedUa.os,
      deviceType: safeStr(body.deviceType, 24) || parsedUa.deviceType,
      screenResolution: safeStr(body.screenResolution, 24),
      language: safeStr(body.language, 16),
      currency: safeStr(body.currency, 8),
      referrer: safeStr(body.referrer, 200),
      utmSource: safeStr(body.utmSource, 64),
      utmMedium: safeStr(body.utmMedium, 64),
      utmCampaign: safeStr(body.utmCampaign, 80),
      utmTerm: safeStr(body.utmTerm, 120),
      targetAudience: safeStr(body.targetAudience, 80),
      goalName: safeStr(body.goalName, 64),
      ageRange: safeStr(body.ageRange, 32),
      serviceName: safeStr(body.serviceName, 64) || 'landing',
      prevPath: safeStr(body.prevPath, 200),
      durationSec: Number(body.durationSec || 0),
      scrollDepth: Number(body.scrollDepth || 0),
      lcpMs: safeNum(body.lcpMs),
      clsScore: safeNum(body.clsScore),
      inpMs: safeNum(body.inpMs),
      ttfbMs: safeNum(body.ttfbMs),
      isBot: Boolean(botName),
      botName: botName || undefined,
      userAgent: botName ? ua.slice(0, 220) : undefined,
      httpStatus: Number(body.httpStatus || 200),
      responseMs: Number(body.responseMs || 12),
    });
    res.json({ recorded: true, eventId: recorded.id });
  } catch {
    res.json({ recorded: false });
  }
});

// ==================== ADMIN SITE SETTINGS ROUTES ====================

siteAndSeoApiRouter.get('/admin/site-settings', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const [settings, faqs, localPages, contactMessages, migrationStatus] = await Promise.all([
      siteSeoStore.getAdminSettings(),
      siteSeoStore.listFaqs(false),
      siteSeoStore.listLocalPages(false),
      siteSeoStore.listContactMessages(),
      siteSeoStore.checkMigrationReady(),
    ]);
    const baseUrl = getBaseUrlFromReq(req);
    const sitemapPreviewXml = generateSitemapXml(baseUrl, settings, localPages);
    res.json({
      settings,
      faqs,
      localPages,
      contactMessages,
      sitemapPreviewXml,
      migrationStatus,
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès administrateur requis.' });
  }
});

siteAndSeoApiRouter.put('/admin/site-settings', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const orgId = String(body.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const { organizationId: _o, ...patch } = body;
    if (patch.appInstallers && typeof patch.appInstallers === 'object') {
      const sanitized: Partial<Record<AppInstallerPlatform, AppInstallerEntry>> = {};
      for (const [k, v] of Object.entries(patch.appInstallers)) {
        const plat = k as AppInstallerPlatform;
        if (!ALLOWED_INSTALLER_PLATFORMS.has(plat) || !v || typeof v !== 'object') continue;
        const rawEntry = v as AppInstallerEntry;
        if (rawEntry.mode === 'external_url' && rawEntry.externalUrl && !isSafeHttpUrl(rawEntry.externalUrl)) {
          res.status(400).json({ error: `URL externe invalide pour ${plat} (http:// ou https:// requis).` });
          return;
        }
        sanitized[plat] = {
          ...rawEntry,
          platform: plat,
          externalUrl: rawEntry.externalUrl ? String(rawEntry.externalUrl).trim() : undefined,
          version: rawEntry.version ? String(rawEntry.version).trim().slice(0, 40) : undefined,
          releaseNotes: rawEntry.releaseNotes ? String(rawEntry.releaseNotes).trim().slice(0, 400) : undefined,
          updatedAt: rawEntry.updatedAt || new Date().toISOString(),
        };
      }
      patch.appInstallers = sanitized;
    }
    const saved = await siteSeoStore.saveAdminSettings(patch);
    const localPages = await siteSeoStore.listLocalPages(false);
    const sitemapPreviewXml = generateSitemapXml(getBaseUrlFromReq(req), saved, localPages);
    res.json({ settings: saved, sitemapPreviewXml });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde réglages site.' });
  }
});

siteAndSeoApiRouter.post(
  '/admin/site-settings/installer-upload',
  verifySupabaseAuth,
  installerUpload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = String(req.body?.organizationId || 'preview-org-default');
      await requireAdmin(req, orgId);

      const rawPlatform = String(req.body?.platform || '').toLowerCase() as AppInstallerPlatform;
      if (!ALLOWED_INSTALLER_PLATFORMS.has(rawPlatform)) {
        res.status(400).json({ error: 'Plateforme invalide (windows, macos, android, ios, linux).' });
        return;
      }

      const file = req.file;
      if (!file || !file.buffer || file.buffer.byteLength === 0) {
        res.status(400).json({ error: 'Aucun fichier installateur reçu.' });
        return;
      }

      const lowerName = file.originalname.toLowerCase();
      const validExt = ALLOWED_INSTALLER_EXTS.some((ext) => lowerName.endsWith(ext));
      if (!validExt) {
        res.status(400).json({
          error: `Extension non autorisée. Formats acceptés : ${ALLOWED_INSTALLER_EXTS.join(', ')}`,
        });
        return;
      }

      const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const safeOriginal = sanitizeObjectFilename(file.originalname);
      const diskFilename = `${rawPlatform}-${sha256.slice(0, 12)}-${safeOriginal}`;

      await hydrateStorageConfigFromVault();
      let r2ObjectKey: string | undefined;
      if (isR2Configured()) {
        const uploaded = await uploadBufferToR2({
          organizationId: 'platform-installers',
          category: 'deliverable',
          filename: diskFilename,
          mimeType: 'application/octet-stream',
          buffer: file.buffer,
          maxBytes: 150 * 1024 * 1024,
        });
        r2ObjectKey = uploaded.r2ObjectKey;
      } else {
        await fs.mkdir(INSTALLERS_DISK_DIR, { recursive: true });
        await fs.writeFile(path.join(INSTALLERS_DISK_DIR, diskFilename), file.buffer);
      }

      const now = new Date().toISOString();
      const version = typeof req.body?.version === 'string' ? req.body.version.trim().slice(0, 40) : undefined;
      const releaseNotes =
        typeof req.body?.releaseNotes === 'string' ? req.body.releaseNotes.trim().slice(0, 400) : undefined;

      const meta: InstallerStorageMeta = {
        storageType: r2ObjectKey ? 'r2' : 'local',
        localFilename: r2ObjectKey ? undefined : diskFilename,
        r2ObjectKey,
        originalFileName: safeOriginal,
        mimeType: file.mimetype || 'application/octet-stream',
        sizeBytes: file.buffer.byteLength,
        sha256,
      };

      const entry: AppInstallerEntry = {
        platform: rawPlatform,
        mode: 'uploaded_file',
        fileName: safeOriginal,
        fileSizeBytes: file.buffer.byteLength,
        fileUrl: `/api/site/installers/${rawPlatform}/download`,
        version: version || '1.0.0',
        sha256,
        releaseNotes: releaseNotes || undefined,
        updatedAt: now,
      };

      const settings = await siteSeoStore.saveInstallerBinaryMeta(rawPlatform, meta, entry);
      res.status(201).json({ entry, settings });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Erreur téléversement installateur.' });
    }
  },
);

siteAndSeoApiRouter.patch('/admin/contact-messages/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId = 'preview-org-default', status, adminNotes } = req.body || {};
    await requireAdmin(req, String(organizationId));
    const updated = await siteSeoStore.updateContactMessage(req.params.id, { status, adminNotes });
    res.json({ message: updated });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour message.' });
  }
});

// FAQ CRUD
siteAndSeoApiRouter.post('/admin/faqs', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId = 'preview-org-default', question, answer, countryCode, category, published } =
      req.body || {};
    await requireAdmin(req, String(organizationId));
    if (!question || !answer) {
      res.status(400).json({ error: 'Question et réponse requises.' });
      return;
    }
    const created = await siteSeoStore.createFaq({ question, answer, countryCode, category, published });
    res.status(201).json({ faq: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur création FAQ.' });
  }
});

siteAndSeoApiRouter.put('/admin/faqs/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId = 'preview-org-default', ...patch } = req.body || {};
    await requireAdmin(req, String(organizationId));
    const updated = await siteSeoStore.updateFaq(req.params.id, patch);
    res.json({ faq: updated });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur mise à jour FAQ.' });
  }
});

siteAndSeoApiRouter.delete('/admin/faqs/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    await siteSeoStore.deleteFaq(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur suppression FAQ.' });
  }
});

// ==================== GENUIS SEO WAR ROOM & EXPERT LAB ROUTES ====================

const ALLOWED_ANALYTICS_PERIODS = new Set<AnalyticsPeriodWindow>([
  '1h',
  '01d',
  '24h',
  '7d',
  '30d',
  '90d',
  '1y',
  'all',
  'custom',
]);

function parseAnalyticsPeriod(raw: unknown): AnalyticsPeriodWindow {
  const s = String(raw || '7d') as AnalyticsPeriodWindow;
  return ALLOWED_ANALYTICS_PERIODS.has(s) ? s : '7d';
}

siteAndSeoApiRouter.get('/admin/genuis-seo/overview', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const periodWindow = parseAnalyticsPeriod(req.query.period);
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.slice(0, 10) : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.slice(0, 10) : undefined;
    const countryFilter = String(req.query.country || 'ALL').toUpperCase();

    const [
      settings,
      faqs,
      localPages,
      keywords,
      competitors,
      ga4Snapshots,
      behavior,
      analyticsReport,
      searchConsoleReport,
      latestAudit,
      migrationStatus,
      autoHealLogs,
      cachedTrends,
    ] = await Promise.all([
      siteSeoStore.getAdminSettings(),
      siteSeoStore.listFaqs(false),
      siteSeoStore.listLocalPages(false),
      siteSeoStore.listKeywords(),
      siteSeoStore.listCompetitors(),
      siteSeoStore.listGa4Snapshots(),
      siteSeoStore.getBehaviorSummary(),
      siteSeoStore.getGenuisAnalyticsReport(periodWindow, countryFilter, startDate, endDate),
      siteSeoStore.getGenuisSearchConsoleReport(),
      siteSeoStore.getLatestAuditSnapshot(),
      siteSeoStore.checkMigrationReady(),
      siteSeoStore.listAutoHealEvents(),
      siteSeoStore.getLatestTrendsReport(),
    ]);

    const liveWarRoom = buildWarRoomDecisionsAndChecks({
      settings,
      faqs,
      localPages,
      keywords,
      ga4Snapshots,
      behavior,
      rum: searchConsoleReport.rum,
    });

    res.json({
      settings,
      faqs,
      localPages,
      keywords,
      competitors,
      ga4Snapshots,
      behavior,
      analyticsReport,
      searchConsoleReport,
      latestAudit,
      liveWarRoom,
      migrationStatus,
      autoHealLogs,
      trendsReport: cachedTrends,
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès Genuis SEO War Room refusé.' });
  }
});

siteAndSeoApiRouter.get('/admin/genuis-seo/analytics', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const periodWindow = parseAnalyticsPeriod(req.query.period);
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.slice(0, 10) : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.slice(0, 10) : undefined;
    const countryFilter = String(req.query.country || 'ALL').toUpperCase();
    const [analyticsReport, searchConsoleReport] = await Promise.all([
      siteSeoStore.getGenuisAnalyticsReport(periodWindow, countryFilter, startDate, endDate),
      siteSeoStore.getGenuisSearchConsoleReport(),
    ]);
    res.json({ analyticsReport, searchConsoleReport });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès Genuis Analytics refusé.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/gsc-snapshot', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId = 'preview-org-default',
      periodDays = 7,
      clicks = 0,
      impressions = 0,
      ctrPercent = 0,
      avgPosition = 0,
      indexedPages = 0,
      topQuery = '',
    } = req.body || {};
    await requireAdmin(req, String(organizationId));
    const snapshot = await siteSeoStore.recordGscSnapshot({
      periodDays: Number(periodDays || 7),
      clicks: Number(clicks || 0),
      impressions: Number(impressions || 0),
      ctrPercent: Number(ctrPercent || 0),
      avgPosition: Number(avgPosition || 0),
      indexedPages: Number(indexedPages || 0),
      topQuery: typeof topQuery === 'string' ? topQuery : undefined,
    });
    res.status(201).json({ snapshot });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur import Google Search Console.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/audit', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const audit = await runFullWarRoomAudit(getBaseUrlFromReq(req));
    res.json({ audit });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur audit complet.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/auto-heal', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const result = await runAutoAuditAndSelfHeal(getBaseUrlFromReq(req), {
      autoHeal: true,
      trigger: 'manual',
    });
    const autoHealLogs = await siteSeoStore.listAutoHealEvents();
    res.json({ ...result, autoHealLogs });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur auto-réparation SEO.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/reset-rum', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const cleared = await siteSeoStore.resetRumTelemetry();
    const audit = await runFullWarRoomAudit(getBaseUrlFromReq(req));
    res.json({ ...cleared, audit });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur réinitialisation capteurs CWV.' });
  }
});

siteAndSeoApiRouter.get('/admin/genuis-seo/trends', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const countryCode = String(req.query.countryCode || 'FR').toUpperCase();
    const serviceCategory = String(req.query.serviceCategory || 'Équipes IA & Direction');
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const trendsReport = await fetchGoogleTrendsSignals({ countryCode, serviceCategory, forceRefresh });
    res.json({ trendsReport });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur récupération Google Trends.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/trends/promote', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId = 'preview-org-default',
      title,
      countryCode = 'FR',
      serviceCategory = 'Équipes IA & Direction',
      mode = 'local_page',
    } = req.body || {};
    await requireAdmin(req, String(organizationId));
    if (!title || typeof title !== 'string') {
      res.status(400).json({ error: 'Sujet tendance requis.' });
      return;
    }
    const validMode = ['local_page', 'faq_seo', 'meta_seo'].includes(mode) ? mode : 'local_page';
    const promoted = await createContentFromTrend({
      title: String(title),
      countryCode: String(countryCode),
      serviceCategory: String(serviceCategory),
      mode: validMode,
    });
    const indexNowResult = await pingIndexNow(getBaseUrlFromReq(req)).catch(() => null);
    const [faqs, localPages, settings] = await Promise.all([
      siteSeoStore.listFaqs(false),
      siteSeoStore.listLocalPages(false),
      siteSeoStore.getAdminSettings(),
    ]);
    res.json({ ...promoted, indexNowResult, faqs, localPages, settings });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur transformation tendance.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/ga4-snapshot', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId = 'preview-org-default',
      periodDays = 7,
      sessions = 0,
      users = 0,
      pageviews = 0,
      conversions = 0,
      bounceRate = 0,
      avgDurationSec,
      topCountry,
    } = req.body || {};
    await requireAdmin(req, String(organizationId));
    const snapshot = await siteSeoStore.recordGa4Snapshot({
      periodDays: Number(periodDays || 7),
      sessions: Number(sessions || 0),
      users: Number(users || 0),
      pageviews: Number(pageviews || 0),
      conversions: Number(conversions || 0),
      bounceRate: Number(bounceRate || 0),
      avgDurationSec: avgDurationSec ? Number(avgDurationSec) : undefined,
      topCountry: typeof topCountry === 'string' ? topCountry : undefined,
    });
    res.status(201).json({ snapshot });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur import GA4.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/ping-indexnow', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const result = await pingIndexNow(getBaseUrlFromReq(req));
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur ping IndexNow.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/keywords/discover', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId = 'preview-org-default',
      countryCode = 'BJ',
      serviceCategory = 'Équipes IA & Direction',
      periodWindow = '30d',
      seed = '',
    } = req.body || {};
    await requireAdmin(req, String(organizationId));
    const validWindow: SeoPeriodWindow = ['7d', '30d', '90d_seasonal', 'forecast_30d'].includes(periodWindow)
      ? periodWindow
      : '30d';
    const result = await discoverKeywordsForCountryAndPeriod({
      countryCode: String(countryCode),
      serviceCategory: String(serviceCategory),
      periodWindow: validWindow,
      seed: String(seed || ''),
    });
    const keywords = await siteSeoStore.listKeywords();
    res.json({ ...result, keywords });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur Radar mots-clés.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/keywords/import-csv', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationId = 'preview-org-default',
      csvText,
      countryCode = 'FR',
      serviceCategory = 'Import Ads/GSC',
    } = req.body || {};
    await requireAdmin(req, String(organizationId));
    if (!csvText || typeof csvText !== 'string') {
      res.status(400).json({ error: 'Contenu CSV requis.' });
      return;
    }
    const inserted = await importKeywordsFromCsv({
      csvText,
      countryCode: String(countryCode),
      serviceCategory: String(serviceCategory),
    });
    const keywords = await siteSeoStore.listKeywords();
    res.json({ insertedCount: inserted.length, keywords });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur import CSV.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/keywords/:id/action', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId = 'preview-org-default', action } = req.body || {};
    await requireAdmin(req, String(organizationId));
    if (!['local_page', 'meta_seo', 'faq_seo', 'ignore'].includes(action)) {
      res.status(400).json({ error: 'Action mot-clé invalide.' });
      return;
    }
    const result = await applyKeywordAction(req.params.id, action);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur application mot-clé.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/keywords/auto-inject', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId = 'preview-org-default', minScore = 85 } = req.body || {};
    await requireAdmin(req, String(organizationId));
    const all = await siteSeoStore.listKeywords();
    const candidates = all
      .filter((k) => k.status === 'pending' && k.opportunityScore >= Number(minScore || 85))
      .slice(0, 5);

    const processed: string[] = [];
    for (let i = 0; i < candidates.length; i++) {
      const target = candidates[i];
      await applyKeywordAction(target.id, i % 2 === 0 ? 'faq_seo' : 'local_page');
      processed.push(target.keyword);
    }
    const [keywords, faqs, localPages] = await Promise.all([
      siteSeoStore.listKeywords(),
      siteSeoStore.listFaqs(false),
      siteSeoStore.listLocalPages(false),
    ]);
    res.json({ processedCount: processed.length, processed, keywords, faqs, localPages });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur auto-injection SEO.' });
  }
});

// Competitors Spy
siteAndSeoApiRouter.post('/admin/genuis-seo/competitors', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId = 'preview-org-default', url, name, countryCode = 'FR' } = req.body || {};
    await requireAdmin(req, String(organizationId));
    if (!url || typeof url !== 'string') {
      res.status(400).json({ error: 'URL HTTPS du concurrent requise.' });
      return;
    }
    const competitor = await inspectAndSpyCompetitor({
      url: url.trim(),
      name: String(name || ''),
      countryCode: String(countryCode),
    });
    res.status(201).json({ competitor });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur analyse concurrent.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/competitors/:id/refresh', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.body?.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const list = await siteSeoStore.listCompetitors();
    const existing = list.find((c) => c.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Concurrent introuvable.' });
      return;
    }
    const competitor = await inspectAndSpyCompetitor({
      id: existing.id,
      url: existing.url,
      name: existing.name,
      countryCode: existing.countryCode,
    });
    res.json({ competitor });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur ré-analyse concurrent.' });
  }
});

siteAndSeoApiRouter.delete('/admin/genuis-seo/competitors/:id', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    await siteSeoStore.deleteCompetitor(req.params.id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur suppression concurrent.' });
  }
});

siteAndSeoApiRouter.post('/admin/genuis-seo/ssr-preview', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId = 'preview-org-default', path = '/' } = req.body || {};
    await requireAdmin(req, String(organizationId));
    const sampleTemplate = `<!doctype html><html><head><title>Placeholder</title><meta name="description" content="Placeholder" /><meta property="og:title" content="Placeholder" /><meta property="og:description" content="Placeholder" /></head><body></body></html>`;
    const baseUrl = getBaseUrlFromReq(req);
    const result = await injectSeoIntoHtml(sampleTemplate, String(path || '/'), baseUrl);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur test SSR.' });
  }
});

// ==================== DETERMINISTIC JARVIS COPILOT (0% LLM, ZERO-LEAK ISOLATION) ====================

siteAndSeoApiRouter.post('/jarvis/public-rag', async (req: Request, res: Response) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 320) : '';
    const rawLang = String(req.body?.targetLanguage || 'fr').trim() as SupportedLanguage;
    const targetLanguage: SupportedLanguage = SUPPORTED_LANGUAGES.includes(rawLang) ? rawLang : 'fr';
    if (!query) {
      res.json({ results: [], source: 'public_inverted_index' });
      return;
    }
    const result = await searchPublicJarvisRag(query, targetLanguage);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur RAG public Jarvis.' });
  }
});

siteAndSeoApiRouter.get('/jarvis/continuity', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actorUserId = getActorId(req);
    const organizationId = String(req.query.organizationId || 'preview-org-default').trim();
    if (!req.isPreviewSession && req.authUser && organizationId && organizationId !== 'preview-org-default') {
      await repository.assertOrganizationAccess(req.authUser.id, organizationId);
    }
    const continuity = await getPrivateJarvisContinuity(actorUserId, organizationId);
    res.json({ continuity });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès continuité Jarvis refusé.' });
  }
});

siteAndSeoApiRouter.post('/jarvis/continuity', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const actorUserId = getActorId(req);
    const body = req.body || {};
    const organizationId = String(body.organizationId || 'preview-org-default').trim();
    if (!req.isPreviewSession && req.authUser && organizationId && organizationId !== 'preview-org-default') {
      await repository.assertOrganizationAccess(req.authUser.id, organizationId);
    }
    const continuity = await savePrivateJarvisContinuity(actorUserId, organizationId, {
      lastSection: typeof body.lastSection === 'string' ? body.lastSection.slice(0, 64) : undefined,
      lastStepLabel: typeof body.lastStepLabel === 'string' ? body.lastStepLabel.slice(0, 120) : undefined,
      draftAgentRole: typeof body.draftAgentRole === 'string' ? body.draftAgentRole.slice(0, 90) : undefined,
      fluencyScore: typeof body.fluencyScore === 'number' ? body.fluencyScore : undefined,
      preferredVoiceEnabled:
        typeof body.preferredVoiceEnabled === 'boolean' ? body.preferredVoiceEnabled : undefined,
      customMacros: Array.isArray(body.customMacros) ? body.customMacros : undefined,
    });
    res.json({ continuity });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Sauvegarde continuité Jarvis refusée.' });
  }
});

siteAndSeoApiRouter.post('/jarvis/sync-whatsads', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orgId = String(req.body?.organizationId || req.query.organizationId || 'preview-org-default').trim();
    await requireAdmin(req, orgId);
    const updated = await syncWhatsAdsKnowledge();
    res.json({ success: true, whatsads: updated });
  } catch (err: any) {
    const msg = err?.message || 'Erreur synchronisation WhatsAds.';
    const isAuthErr = /administrateur|accès|refus|organisation|requis|authent/i.test(msg);
    res.status(isAuthErr ? 403 : 500).json({ error: msg });
  }
});

siteAndSeoApiRouter.get('/jarvis/admin-stats', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const orgId = String(req.query.organizationId || 'preview-org-default').trim();
    await requireAdmin(req, orgId);
    const stats = await getRagKnowledgeStats();
    res.json(stats);
  } catch (err: any) {
    const msg = err?.message || 'Erreur statistiques RAG Geniis.';
    const isAuthErr = /administrateur|accès|refus|organisation|requis|authent/i.test(msg);
    res.status(isAuthErr ? 403 : 500).json({ error: msg });
  }
});

siteAndSeoApiRouter.post('/jarvis/admin-doc', verifySupabaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body || {};
    const orgId = String(body.organizationId || 'preview-org-default').trim();
    await requireAdmin(req, orgId);
    const title = String(body.title || '').trim();
    const excerpt = String(body.excerpt || '').trim();
    if (!title || !excerpt) {
      res.status(400).json({ error: 'Le titre et l’extrait sont obligatoires.' });
      return;
    }
    const doc = await addCustomAdminRagDoc({
      title,
      excerpt,
      category: typeof body.category === 'string' ? body.category.trim() : 'admin_custom',
      nodeId: typeof body.nodeId === 'string' ? body.nodeId.trim() : 'site_settings',
    });
    res.json({ success: true, doc });
  } catch (err: any) {
    const msg = err?.message || 'Erreur ajout document RAG.';
    const isAuthErr = /administrateur|accès|refus|organisation|requis|authent/i.test(msg);
    res.status(isAuthErr ? 403 : 500).json({ error: msg });
  }
});


