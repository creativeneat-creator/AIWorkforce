import express, { type Request, type Response } from 'express';
import { verifySupabaseAuth, type AuthenticatedRequest } from '../services/supabase.ts';
import { repository } from '../services/repository.ts';
import { getAppBaseUrl } from '../services/authSecurityStore.ts';
import { generateSitemapXml, parseUserAgentDetails, siteSeoStore } from '../services/siteSeoStore.ts';
import {
  applyKeywordAction,
  buildWarRoomDecisionsAndChecks,
  discoverKeywordsForCountryAndPeriod,
  importKeywordsFromCsv,
  inspectAndSpyCompetitor,
  pingIndexNow,
  runFullWarRoomAudit,
} from '../services/genuisSeoLab.ts';
import { detectBotName, injectSeoIntoHtml } from '../services/htmlSeoInjector.ts';
import type { SeoPeriodWindow } from '../../src/shared/types.ts';
import { adminPlatformStore } from '../services/adminPlatformStore.ts';

export const sitePublicRouter = express.Router();
export const siteAndSeoApiRouter = express.Router();

function getActorId(req: AuthenticatedRequest): string {
  return req.authUser?.id || 'preview-user';
}

async function requireAdmin(req: AuthenticatedRequest, orgId: string) {
  const userId = getActorId(req);
  const email = (req.authUser?.email || '').toLowerCase();
  if (email === 'demo.entreprise@workforce.demo' || email === 'demo.particulier@workforce.demo') {
    throw new Error('Espace réservé aux administrateurs de la plateforme.');
  }
  if (!req.isPreviewSession && req.authUser && orgId) {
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
    res.send(body);
  } catch {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send('User-agent: *\nAllow: /\n');
  }
});

sitePublicRouter.get('/sitemap.xml', async (req: Request, res: Response) => {
  try {
    const start = Date.now();
    const [settings, localPages] = await Promise.all([
      siteSeoStore.getPublicSettings(),
      siteSeoStore.listLocalPages(true),
    ]);
    const baseUrl = getBaseUrlFromReq(req);
    const xml = generateSitemapXml(baseUrl, settings, localPages);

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
    res.send(xml);
  } catch (err: any) {
    res.status(500).send(`<!-- Sitemap error: ${err?.message || 'unknown'} -->`);
  }
});

// ==================== PUBLIC SITE ENDPOINTS ====================

siteAndSeoApiRouter.get('/site/public-config', async (_req: Request, res: Response) => {
  try {
    const [settings, faqs, localPages, plans] = await Promise.all([
      siteSeoStore.getPublicSettings(),
      siteSeoStore.listFaqs(true),
      siteSeoStore.listLocalPages(true),
      adminPlatformStore.listPlans(false).catch(() => []),
    ]);
    res.json({ settings, faqs, localPages, plans });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erreur chargement configuration publique.' });
  }
});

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
    if (!senderEmail || typeof senderEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail.trim())) {
      res.status(400).json({ error: 'Adresse e-mail invalide.' });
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
    const saved = await siteSeoStore.saveAdminSettings(patch);
    const localPages = await siteSeoStore.listLocalPages(false);
    const sitemapPreviewXml = generateSitemapXml(getBaseUrlFromReq(req), saved, localPages);
    res.json({ settings: saved, sitemapPreviewXml });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erreur sauvegarde réglages site.' });
  }
});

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

siteAndSeoApiRouter.get('/admin/genuis-seo/overview', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const rawPeriod = String(req.query.period || '7d');
    const periodWindow: '24h' | '7d' | '30d' | 'all' =
      rawPeriod === '24h' || rawPeriod === '7d' || rawPeriod === '30d' || rawPeriod === 'all'
        ? rawPeriod
        : '7d';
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
    ] = await Promise.all([
      siteSeoStore.getAdminSettings(),
      siteSeoStore.listFaqs(false),
      siteSeoStore.listLocalPages(false),
      siteSeoStore.listKeywords(),
      siteSeoStore.listCompetitors(),
      siteSeoStore.listGa4Snapshots(),
      siteSeoStore.getBehaviorSummary(),
      siteSeoStore.getGenuisAnalyticsReport(periodWindow, countryFilter),
      siteSeoStore.getGenuisSearchConsoleReport(),
      siteSeoStore.getLatestAuditSnapshot(),
      siteSeoStore.checkMigrationReady(),
    ]);

    const liveWarRoom = buildWarRoomDecisionsAndChecks({
      settings,
      faqs,
      localPages,
      keywords,
      ga4Snapshots,
      behavior,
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
    });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Accès Genuis SEO War Room refusé.' });
  }
});

siteAndSeoApiRouter.get('/admin/genuis-seo/analytics', verifySupabaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = String(req.query.organizationId || 'preview-org-default');
    await requireAdmin(req, orgId);
    const rawPeriod = String(req.query.period || '7d');
    const periodWindow: '24h' | '7d' | '30d' | 'all' =
      rawPeriod === '24h' || rawPeriod === '7d' || rawPeriod === '30d' || rawPeriod === 'all'
        ? rawPeriod
        : '7d';
    const countryFilter = String(req.query.country || 'ALL').toUpperCase();
    const [analyticsReport, searchConsoleReport] = await Promise.all([
      siteSeoStore.getGenuisAnalyticsReport(periodWindow, countryFilter),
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
