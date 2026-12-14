import { buildSiteJsonLd, siteSeoStore } from './siteSeoStore.ts';

export function escapeHtmlAttr(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlText(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function detectBotName(userAgent: string | undefined): string | null {
  if (!userAgent) return null;
  const bots = [
    'Googlebot',
    'Bingbot',
    'GPTBot',
    'OAI-SearchBot',
    'ClaudeBot',
    'PerplexityBot',
    'Applebot',
    'DuckDuckBot',
    'YandexBot',
    'facebookexternalhit',
    'Twitterbot',
    'LinkedInBot',
  ];
  for (const bot of bots) {
    if (userAgent.toLowerCase().includes(bot.toLowerCase())) {
      return bot;
    }
  }
  if (/bot|crawler|spider/i.test(userAgent)) {
    return 'GenericBot';
  }
  return null;
}

function isValidGa4Id(id: string): boolean {
  return /^(G|UA|GT|AW)-[A-Z0-9-]{4,24}$/i.test(id.trim());
}

export async function injectSeoIntoHtml(
  htmlTemplate: string,
  requestPath: string,
  baseUrl: string,
): Promise<{
  html: string;
  metaSummary: {
    title: string;
    description: string;
    canonical: string;
    hasJsonLd: boolean;
    hasGa4: boolean;
    hasGsc: boolean;
  };
}> {
  const [settings, faqs] = await Promise.all([
    siteSeoStore.getPublicSettings(),
    siteSeoStore.listFaqs(true),
  ]);

  let title = settings.seoConfig.metaTitle || settings.siteName;
  let description = settings.seoConfig.metaDescription || settings.siteDescription;
  let ogTitle = settings.seoConfig.ogTitle || title;
  let ogDesc = settings.seoConfig.ogDescription || description;
  let canonicalPath = '/';

  const sectorMatch = requestPath.match(/^\/secteur\/([a-zA-Z]{2})\/([a-zA-Z0-9-]+)\/?$/);
  if (sectorMatch) {
    const localPage = await siteSeoStore.getLocalPage(sectorMatch[1], sectorMatch[2]);
    if (localPage && localPage.published) {
      title = localPage.title;
      description = localPage.metaDescription;
      ogTitle = localPage.title;
      ogDesc = localPage.metaDescription;
      canonicalPath = `/secteur/${localPage.countryCode.toLowerCase()}/${localPage.slug}`;
    }
  } else if (requestPath === '/a-propos') {
    title = `À propos · ${settings.siteName}`;
    description = settings.legalTexts.aboutMission || description;
    canonicalPath = '/a-propos';
  }

  const cleanBase = baseUrl.replace(/\/+$/, '');
  const canonicalUrl = `${cleanBase}${canonicalPath}`;
  const keywordsStr = (settings.seoConfig.targetKeywords || []).join(', ');
  const ogImage = settings.seoConfig.ogImageUrl || '/src/assets/images/hero_ai_workforce_1797195324115.jpg';

  const headInjections: string[] = [
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
  ];

  if (keywordsStr) {
    headInjections.push(`<meta name="keywords" content="${escapeHtmlAttr(keywordsStr)}" />`);
  }
  if (ogImage) {
    headInjections.push(`<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />`);
    headInjections.push(`<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`);
  }
  if (settings.faviconUrl) {
    headInjections.push(`<link rel="icon" href="${escapeHtmlAttr(settings.faviconUrl)}" />`);
  } else if (settings.logoUrl) {
    headInjections.push(`<link rel="icon" href="${escapeHtmlAttr(settings.logoUrl)}" />`);
  }

  const gscRaw = (settings.seoConfig.gscVerificationTag || '').trim();
  const hasGsc = Boolean(gscRaw);
  if (gscRaw) {
    // Allow either full token or extract content="..."
    const tokenMatch = gscRaw.match(/content=["']([^"']+)["']/i);
    const token = tokenMatch ? tokenMatch[1] : gscRaw;
    headInjections.push(`<meta name="google-site-verification" content="${escapeHtmlAttr(token)}" />`);
  }

  const ga4Id = (settings.seoConfig.ga4MeasurementId || '').trim();
  const hasGa4 = isValidGa4Id(ga4Id);
  if (hasGa4) {
    const safeId = escapeHtmlAttr(ga4Id);
    headInjections.push(
      `<script async src="https://www.googletagmanager.com/gtag/js?id=${safeId}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${safeId}');</script>`,
    );
  }

  let hasJsonLd = false;
  if (settings.seoConfig.schemaJsonLdEnabled) {
    const blocks = buildSiteJsonLd(settings, cleanBase, faqs);
    const safeJson = JSON.stringify(blocks).replace(/</g, '\\u003c');
    headInjections.push(`<script type="application/ld+json">${safeJson}</script>`);
    hasJsonLd = true;
  }

  let out = htmlTemplate;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(title)}</title>`);
  out = out.replace(
    /<meta\s+name="description"[^>]*>/i,
    `<meta name="description" content="${escapeHtmlAttr(description)}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:title"[^>]*>/i,
    `<meta property="og:title" content="${escapeHtmlAttr(ogTitle)}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:description"[^>]*>/i,
    `<meta property="og:description" content="${escapeHtmlAttr(ogDesc)}" />`,
  );

  if (out.includes('</head>')) {
    out = out.replace('</head>', `    ${headInjections.join('\n    ')}\n  </head>`);
  }

  return {
    html: out,
    metaSummary: {
      title,
      description,
      canonical: canonicalUrl,
      hasJsonLd,
      hasGa4,
      hasGsc,
    },
  };
}
