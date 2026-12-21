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
  const [settings, faqs, localPages] = await Promise.all([
    siteSeoStore.getPublicSettings(),
    siteSeoStore.listFaqs(true),
    siteSeoStore.listLocalPages(true),
  ]);

  let title = settings.seoConfig.metaTitle || settings.siteName;
  let description = settings.seoConfig.metaDescription || settings.siteDescription;
  let ogTitle = settings.seoConfig.ogTitle || title;
  let ogDesc = settings.seoConfig.ogDescription || description;
  let canonicalPath = '/';
  let matchedLocalPage: Awaited<ReturnType<typeof siteSeoStore.getLocalPage>> = null;
  let ssrH1 = `${settings.siteName} · ${settings.slogan || 'Équipes IA Multi-Métiers Souveraines'}`;
  let ssrLead = description;
  let ssrHighlights: string[] = [];

  const sectorMatch = requestPath.match(/^\/secteur\/([a-zA-Z]{2})\/([a-zA-Z0-9-]+)\/?$/);
  if (sectorMatch) {
    const localPage = await siteSeoStore.getLocalPage(sectorMatch[1], sectorMatch[2]);
    if (localPage && localPage.published) {
      matchedLocalPage = localPage;
      title = localPage.title;
      description = localPage.metaDescription;
      ogTitle = localPage.title;
      ogDesc = localPage.metaDescription;
      canonicalPath = `/secteur/${localPage.countryCode.toLowerCase()}/${localPage.slug}`;
      ssrH1 = localPage.h1 || localPage.title;
      ssrLead = localPage.heroSummary || localPage.metaDescription;
      ssrHighlights = Array.isArray(localPage.highlights) ? localPage.highlights : [];
    }
  } else if (requestPath === '/a-propos') {
    title = `À propos · ${settings.siteName}`;
    description = settings.legalTexts.aboutMission || description;
    canonicalPath = '/a-propos';
    ssrH1 = settings.legalTexts.aboutHeadline || title;
    ssrLead = description;
  } else if (requestPath === '/explorer' || requestPath === '/explorer/') {
    title = `Explorer les pros & demandes · ${settings.siteName}`;
    description =
      'Trouvez une entreprise vérifiée ou confiez votre besoin à notre réseau d’agents IA qui comparent et préparent des devis en quelques secondes.';
    ogTitle = title;
    ogDesc = description;
    canonicalPath = '/explorer';
    ssrH1 = 'Réseau Pro & Matching Agent-à-Agent';
    ssrLead = description;
  } else {
    const proMatch = requestPath.match(/^\/pro\/([a-z0-9-]+)\/?$/i);
    if (proMatch) {
      try {
        const { getPublicBusinessBySlug } = await import('./businessNetworkService.ts');
        const biz = await getPublicBusinessBySlug(proMatch[1]);
        if (biz) {
          title = `${biz.displayName}${biz.city ? ` (${biz.city})` : ''} · ${settings.siteName}`;
          description = biz.headline || biz.description.slice(0, 155) || description;
          ogTitle = title;
          ogDesc = description;
          canonicalPath = `/pro/${biz.slug}`;
          ssrH1 = biz.displayName;
          ssrLead = biz.headline || biz.description;
          ssrHighlights = (biz.professions || []).slice(0, 6);
        }
      } catch {
        // leave defaults on failure
      }
    }
  }

  const cleanBase = baseUrl.replace(/\/+$/, '');
  const canonicalUrl = `${cleanBase}${canonicalPath}`;
  const keywordsStr = (settings.seoConfig.targetKeywords || []).join(', ');
  const isDataUri = (v?: string) => Boolean(v && v.trim().startsWith('data:') && v.trim().length > 512);
  const resolveMediaUrl = (raw: string | undefined, slot: string, absolute = false): string => {
    if (!raw || !raw.trim()) return '';
    if (isDataUri(raw)) {
      return absolute ? `${cleanBase}/api/site/media/${slot}` : `/api/site/media/${slot}`;
    }
    if (/^https?:\/\//i.test(raw)) return raw;
    const rel = raw.startsWith('/') ? raw : `/${raw}`;
    return absolute ? `${cleanBase}${rel}` : rel;
  };

  const rawOgImage =
    !settings.seoConfig.ogImageUrl || settings.seoConfig.ogImageUrl.includes('hero_ai_workforce_1797195324115.jpg')
      ? '/images/hero_ai_workforce.webp'
      : settings.seoConfig.ogImageUrl;
  const ogImageUrl = resolveMediaUrl(rawOgImage, 'og', true);
  const iconHref = settings.faviconUrl
    ? resolveMediaUrl(settings.faviconUrl, 'favicon', false)
    : settings.logoUrl
      ? resolveMediaUrl(settings.logoUrl, 'logo', false)
      : '';

  const headInjections: string[] = [
    `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<link rel="alternate" hreflang="fr" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<link rel="alternate" hreflang="en" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(settings.siteName)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(ogTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(ogDesc)}" />`,
  ];

  if (canonicalPath === '/') {
    headInjections.push(
      `<link rel="preload" as="image" href="/images/hero_ai_workforce.webp" imagesrcset="/images/hero_ai_workforce-640.webp 640w, /images/hero_ai_workforce.webp 1280w" imagesizes="(max-width: 1024px) 100vw, 50vw" fetchpriority="high" />`,
    );
  }
  if (settings.seoConfig.twitterHandle) {
    headInjections.push(`<meta name="twitter:site" content="${escapeHtmlAttr(settings.seoConfig.twitterHandle)}" />`);
  }
  if (keywordsStr) {
    headInjections.push(`<meta name="keywords" content="${escapeHtmlAttr(keywordsStr)}" />`);
  }
  if (ogImageUrl) {
    headInjections.push(`<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`);
    headInjections.push(`<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`);
  }
  if (iconHref) {
    headInjections.push(`<link rel="icon" href="${escapeHtmlAttr(iconHref)}" />`);
  }

  const gscRaw = (settings.seoConfig.gscVerificationTag || '').trim();
  const hasGsc = Boolean(gscRaw);
  if (gscRaw) {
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
    const blocks = buildSiteJsonLd(settings, cleanBase, faqs, matchedLocalPage);
    const safeJson = JSON.stringify(blocks).replace(/</g, '\\u003c');
    headInjections.push(`<script type="application/ld+json">${safeJson}</script>`);
    hasJsonLd = true;
  }

  // Zero-CLS lightweight synchronous bootstrap JSON (strip base64 blobs via /api/site/media/:slot)
  const rawSeoObj = settings.seoConfig as unknown as Record<string, unknown>;
  const cleanSeoObj = Object.fromEntries(
    Object.entries(rawSeoObj).map(([k, v]) => {
      if (typeof v === 'string' && isDataUri(v)) {
        const slot = k === 'ogImageUrl' ? 'og' : k.toLowerCase().includes('dark') ? 'logo-dark' : 'logo-light';
        return [k, `/api/site/media/${slot}`];
      }
      return [k, v];
    }),
  );
  const lightweightSettings = {
    ...settings,
    logoUrl: resolveMediaUrl(settings.logoUrl, 'logo', false),
    logoUrlLight: resolveMediaUrl(settings.logoUrlLight, 'logo-light', false),
    logoUrlDark: resolveMediaUrl(settings.logoUrlDark, 'logo-dark', false),
    faviconUrl: resolveMediaUrl(settings.faviconUrl, 'favicon', false),
    seoConfig: cleanSeoObj,
  };
  const bootstrapPayload = JSON.stringify({
    settings: lightweightSettings,
    faqs: faqs.slice(0, 16),
    localPages: localPages.slice(0, 16),
  }).replace(/</g, '\\u003c');
  headInjections.push(`<script>window.__GENIIS_INITIAL_SITE__=${bootstrapPayload};</script>`);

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

  // Semantic SSR fallback inside #root for search crawlers & zero-JS environments
  const ssrNavLinks = [
    `<a href="${escapeHtmlAttr(cleanBase)}/">Accueil</a>`,
    `<a href="${escapeHtmlAttr(cleanBase)}/a-propos">À propos</a>`,
    ...localPages
      .slice(0, 8)
      .map(
        (lp) =>
          `<a href="${escapeHtmlAttr(`${cleanBase}/secteur/${lp.countryCode.toLowerCase()}/${lp.slug}`)}">${escapeHtmlText(lp.countryCode)} · ${escapeHtmlText(lp.serviceFocus)}</a>`,
      ),
  ].join(' · ');
  const ssrFaqItems = faqs
    .slice(0, 6)
    .map(
      (f) =>
        `<article><h3>${escapeHtmlText(f.question)}</h3><p>${escapeHtmlText(f.answer)}</p></article>`,
    )
    .join('');
  const ssrHighlightsHtml =
    ssrHighlights.length > 0
      ? `<ul>${ssrHighlights.map((h) => `<li>${escapeHtmlText(h)}</li>`).join('')}</ul>`
      : '';
  const ssrFallbackHtml = `<main style="max-width:980px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;line-height:1.5"><h1>${escapeHtmlText(ssrH1)}</h1><p>${escapeHtmlText(ssrLead)}</p>${ssrHighlightsHtml}<nav aria-label="Navigation SEO">${ssrNavLinks}</nav>${ssrFaqItems ? `<section><h2>Questions fréquentes</h2>${ssrFaqItems}</section>` : ''}</main>`;
  out = out.replace(/<div\s+id=["']root["']\s*><\/div>/i, `<div id="root">${ssrFallbackHtml}</div>`);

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
