import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import type { DevPatchProposal, SeoAuditReport, SeoCheckItem, SupportedLanguage } from '../../src/shared/types.ts';
import { assertSafeExternalHttpsUrl } from './cmsAndRuntime.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Le moteur d’audit et d’analyse technique est momentanément indisponible.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractTagContent(html: string, regex: RegExp): string {
  const m = html.match(regex);
  return m?.[1]?.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() || '';
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string {
  const r1 = new RegExp(
    `<meta[^>]*${attrName}=["']${attrValue}["'][^>]*content=["']([^"']*)["'][^>]*>`,
    'i',
  );
  const r2 = new RegExp(
    `<meta[^>]*content=["']([^"']*)["'][^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    'i',
  );
  return (html.match(r1)?.[1] || html.match(r2)?.[1] || '').trim();
}

export async function runRealSeoAudit(input: {
  organizationId: string;
  targetUrl: string;
  language: SupportedLanguage;
}): Promise<SeoAuditReport> {
  const parsedUrl = assertSafeExternalHttpsUrl(input.targetUrl);
  const startMs = Date.now();

  const res = await fetch(parsedUrl.toString(), {
    method: 'GET',
    headers: { 'User-Agent': 'UniversalAIWorkforce-SEOAuditor/1.0' },
    redirect: 'follow',
    signal: AbortSignal.timeout(12000),
  });
  const ttfbMs = Date.now() - startMs;
  const html = await res.text();
  const htmlBytes = Buffer.byteLength(html, 'utf8');

  // Probe robots.txt & sitemap.xml in parallel
  const [robotsOk, sitemapOk] = await Promise.all([
    fetch(`${parsedUrl.origin}/robots.txt`, { signal: AbortSignal.timeout(5000) })
      .then((r) => r.ok)
      .catch(() => false),
    fetch(`${parsedUrl.origin}/sitemap.xml`, { signal: AbortSignal.timeout(5000) })
      .then((r) => r.ok)
      .catch(() => false),
  ]);

  const title = extractTagContent(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaDesc = extractMetaContent(html, 'name', 'description');
  const viewport = extractMetaContent(html, 'name', 'viewport');
  const robotsMeta = extractMetaContent(html, 'name', 'robots');
  const ogTitle = extractMetaContent(html, 'property', 'og:title');
  const ogDesc = extractMetaContent(html, 'property', 'og:description');
  const ogImage = extractMetaContent(html, 'property', 'og:image');
  const twitterCard = extractMetaContent(html, 'name', 'twitter:card');

  const canonical =
    html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1] || '';
  const favicon =
    html.match(/<link[^>]*rel=["'][^"']*icon[^"']*["'][^>]*href=["']([^"']+)["']/i)?.[1] || '';
  const htmlLang = html.match(/<html[^>]*lang=["']([^"']+)["']/i)?.[1] || '';
  const hasCharset = /<meta[^>]*charset=/i.test(html);

  const h1Matches = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
    m[1].replace(/<[^>]+>/g, '').trim(),
  );
  const h2Count = (html.match(/<h2\b/gi) || []).length;
  const h3Count = (html.match(/<h3\b/gi) || []).length;

  const imgTags = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const imgsWithAlt = imgTags.filter((tag) => /alt=["'][^"']+["']/i.test(tag)).length;
  const imgsMissingAlt = imgTags.length - imgsWithAlt;

  const anchorTags = [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)].map((m) => m[1]);
  const internalLinks = anchorTags.filter(
    (href) => href.startsWith('/') || href.startsWith(parsedUrl.origin),
  ).length;
  const externalLinks = anchorTags.filter((href) => href.startsWith('http') && !href.startsWith(parsedUrl.origin)).length;

  const textOnly = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const wordCount = textOnly ? textOnly.split(' ').length : 0;

  const jsonLdCount = (html.match(/type=["']application\/ld\+json["']/gi) || []).length;
  const scriptCount = (html.match(/<script\b/gi) || []).length;
  const mixedContentCount = (html.match(/http:\/\/[^\s"'<>]+\.(js|css|png|jpg|jpeg|svg)/gi) || []).length;
  const hasMainLandmark = /<main\b/i.test(html);
  const hasHeaderLandmark = /<header\b/i.test(html);
  const hasFooterLandmark = /<footer\b/i.test(html);
  const hasHreflang = /rel=["']alternate["'][^>]*hreflang=/i.test(html);

  const hsts = res.headers.get('strict-transport-security');
  const csp = res.headers.get('content-security-policy');
  const xfo = res.headers.get('x-frame-options');
  const xcto = res.headers.get('x-content-type-options');
  const cacheControl = res.headers.get('cache-control');
  const contentEncoding = res.headers.get('content-encoding');

  // 32 real deterministic SEO & technical checks
  const checks: SeoCheckItem[] = [
    { id: 'http_status', category: 'technique', label: 'Code statut HTTP 2xx', status: res.status >= 200 && res.status < 300 ? 'pass' : 'fail', observedValue: `HTTP ${res.status}`, recommendation: 'Assurer un code 200 OK sans erreur serveur.' },
    { id: 'https', category: 'securite', label: 'Protocole HTTPS actif', status: parsedUrl.protocol === 'https:' ? 'pass' : 'fail', observedValue: parsedUrl.protocol, recommendation: 'Servir toutes les pages en HTTPS.' },
    { id: 'ttfb', category: 'technique', label: 'Latence réponse serveur (TTFB)', status: ttfbMs < 800 ? 'pass' : ttfbMs < 2000 ? 'warn' : 'fail', observedValue: `${ttfbMs} ms`, recommendation: 'Viser un TTFB < 800 ms via cache ou CDN.' },
    { id: 'html_size', category: 'technique', label: 'Poids HTML brut', status: htmlBytes < 250000 ? 'pass' : 'warn', observedValue: `${(htmlBytes / 1024).toFixed(1)} Ko`, recommendation: 'Limiter le HTML initial sous 250 Ko.' },
    { id: 'compression', category: 'technique', label: 'Compression HTTP (gzip/br)', status: contentEncoding ? 'pass' : 'warn', observedValue: contentEncoding || 'Non détectée', recommendation: 'Activer Brotli ou Gzip.' },
    { id: 'cache_control', category: 'technique', label: 'En-tête Cache-Control', status: cacheControl ? 'pass' : 'warn', observedValue: cacheControl || 'Absent', recommendation: 'Configurer une politique Cache-Control adaptée.' },
    { id: 'title_present', category: 'meta', label: 'Balise <title> présente', status: title ? 'pass' : 'fail', observedValue: title || 'Absente', recommendation: 'Définir un titre unique et descriptif.' },
    { id: 'title_length', category: 'meta', label: 'Longueur <title> (30–65 car.)', status: title.length >= 30 && title.length <= 65 ? 'pass' : title.length > 0 ? 'warn' : 'fail', observedValue: `${title.length} car.`, recommendation: 'Ajuster le titre entre 30 et 65 caractères.' },
    { id: 'meta_desc_present', category: 'meta', label: 'Meta description présente', status: metaDesc ? 'pass' : 'fail', observedValue: metaDesc ? `${metaDesc.slice(0, 60)}...` : 'Absente', recommendation: 'Ajouter une balise meta description.' },
    { id: 'meta_desc_len', category: 'meta', label: 'Longueur meta description (70–160 car.)', status: metaDesc.length >= 70 && metaDesc.length <= 160 ? 'pass' : metaDesc.length > 0 ? 'warn' : 'fail', observedValue: `${metaDesc.length} car.`, recommendation: 'Viser 70 à 160 caractères.' },
    { id: 'canonical', category: 'indexation', label: 'Lien rel="canonical"', status: canonical ? 'pass' : 'warn', observedValue: canonical || 'Absent', recommendation: 'Ajouter une URL canonique explicite.' },
    { id: 'robots_meta', category: 'indexation', label: 'Directive meta robots non bloquante', status: !/noindex/i.test(robotsMeta) ? 'pass' : 'fail', observedValue: robotsMeta || 'index, follow (défaut)', recommendation: 'Vérifier que noindex n’est pas laissé par erreur.' },
    { id: 'robots_txt', category: 'indexation', label: 'Fichier /robots.txt accessible', status: robotsOk ? 'pass' : 'warn', observedValue: robotsOk ? 'HTTP 200' : 'Absent/Inaccessible', recommendation: 'Publier un fichier /robots.txt valide.' },
    { id: 'sitemap_xml', category: 'indexation', label: 'Fichier /sitemap.xml accessible', status: sitemapOk ? 'pass' : 'warn', observedValue: sitemapOk ? 'HTTP 200' : 'Absent/Inaccessible', recommendation: 'Générer et soumettre un sitemap XML.' },
    { id: 'viewport', category: 'technique', label: 'Balise meta viewport mobile', status: viewport ? 'pass' : 'fail', observedValue: viewport || 'Absente', recommendation: 'Ajouter width=device-width, initial-scale=1.' },
    { id: 'charset', category: 'technique', label: 'Encodage UTF-8 déclaré', status: hasCharset ? 'pass' : 'warn', observedValue: hasCharset ? 'Déclaré' : 'Non détecté', recommendation: 'Déclarer <meta charset="UTF-8">.' },
    { id: 'html_lang', category: 'meta', label: 'Attribut <html lang="...">', status: htmlLang ? 'pass' : 'warn', observedValue: htmlLang || 'Absent', recommendation: 'Indiquer la langue principale sur <html>.' },
    { id: 'h1_single', category: 'contenu', label: 'Unicité de la balise <h1>', status: h1Matches.length === 1 ? 'pass' : h1Matches.length > 1 ? 'warn' : 'fail', observedValue: `${h1Matches.length} H1`, recommendation: 'Conserver exactement un <h1> principal par page.' },
    { id: 'h2_structure', category: 'contenu', label: 'Sous-titres <h2> présents', status: h2Count > 0 ? 'pass' : 'warn', observedValue: `${h2Count} H2 / ${h3Count} H3`, recommendation: 'Structurer le contenu avec des <h2> et <h3>.' },
    { id: 'word_count', category: 'contenu', label: 'Richesse textuelle (> 150 mots)', status: wordCount >= 150 ? 'pass' : 'warn', observedValue: `${wordCount} mots`, recommendation: 'Enrichir le contenu éditorial si la page vise le référencement.' },
    { id: 'img_alt', category: 'contenu', label: 'Attributs alt sur les images', status: imgsMissingAlt === 0 ? 'pass' : 'warn', observedValue: `${imgsWithAlt}/${imgTags.length} avec alt`, recommendation: 'Renseigner un texte alternatif sur chaque image.' },
    { id: 'internal_links', category: 'contenu', label: 'Maillage de liens internes', status: internalLinks >= 2 ? 'pass' : 'warn', observedValue: `${internalLinks} internes / ${externalLinks} externes`, recommendation: 'Ajouter des liens internes vers les pages clés.' },
    { id: 'og_title', category: 'social', label: 'OpenGraph og:title', status: ogTitle ? 'pass' : 'warn', observedValue: ogTitle || 'Absent', recommendation: 'Ajouter og:title pour le partage social.' },
    { id: 'og_desc', category: 'social', label: 'OpenGraph og:description', status: ogDesc ? 'pass' : 'warn', observedValue: ogDesc ? 'Présente' : 'Absente', recommendation: 'Ajouter og:description.' },
    { id: 'og_image', category: 'social', label: 'OpenGraph og:image', status: ogImage ? 'pass' : 'warn', observedValue: ogImage || 'Absente', recommendation: 'Ajouter une image de prévisualisation og:image.' },
    { id: 'twitter_card', category: 'social', label: 'Twitter / X Card', status: twitterCard ? 'pass' : 'warn', observedValue: twitterCard || 'Absente', recommendation: 'Déclarer meta twitter:card.' },
    { id: 'json_ld', category: 'indexation', label: 'Données structurées JSON-LD', status: jsonLdCount > 0 ? 'pass' : 'warn', observedValue: `${jsonLdCount} bloc(s)`, recommendation: 'Ajouter un schéma Schema.org JSON-LD.' },
    { id: 'favicon', category: 'technique', label: 'Favicon déclaré', status: favicon ? 'pass' : 'warn', observedValue: favicon || 'Absent', recommendation: 'Déclarer une icône <link rel="icon">.' },
    { id: 'landmarks', category: 'contenu', label: 'Balises sémantiques (<header>, <main>, <footer>)', status: hasMainLandmark && hasHeaderLandmark && hasFooterLandmark ? 'pass' : 'warn', observedValue: `main=${hasMainLandmark}, header=${hasHeaderLandmark}, footer=${hasFooterLandmark}`, recommendation: 'Utiliser les repères HTML5 sémantiques.' },
    { id: 'hreflang', category: 'indexation', label: 'Signaux multilingues hreflang', status: hasHreflang ? 'pass' : 'warn', observedValue: hasHreflang ? 'Présent' : 'Non détecté (mono-langue ou absent)', recommendation: 'Ajouter rel="alternate" hreflang si site multilingue.' },
    { id: 'security_headers', category: 'securite', label: 'En-têtes sécurité (HSTS / X-Content-Type-Options / XFO)', status: hsts && xcto ? 'pass' : 'warn', observedValue: `HSTS=${Boolean(hsts)}, XCTO=${Boolean(xcto)}, CSP=${Boolean(csp)}, XFO=${Boolean(xfo)}`, recommendation: 'Activer HSTS, X-Content-Type-Options et CSP.' },
    { id: 'mixed_content', category: 'securite', label: 'Absence de contenu mixte HTTP', status: mixedContentCount === 0 ? 'pass' : 'fail', observedValue: `${mixedContentCount} ressource(s) HTTP`, recommendation: `Remplacer les URL http:// par https:// (${scriptCount} scripts détectés).` },
  ];

  const passCount = checks.filter((c) => c.status === 'pass').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;
  const scorePercent = Math.round(((passCount + warnCount * 0.45) / checks.length) * 100);

  // Ask Gemini for concrete remediation & Schema.org JSON-LD without fabricating metrics
  let summary = `Audit technique terminé : ${passCount}/${checks.length} contrôles validés (${scorePercent}/100).`;
  let jsonLdSuggested = '';

  try {
    const ai = getAiClient();
    const failedOrWarn = checks
      .filter((c) => c.status !== 'pass')
      .map((c) => `- ${c.label}: ${c.status} (${c.observedValue})`)
      .join('\n');

    const aiRes = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `URL auditée : ${parsedUrl.toString()}\nLangue : ${input.language}\nTitle observé : ${title || '(vide)'}\nMeta description : ${metaDesc || '(vide)'}\nH1 observé : ${h1Matches[0] || '(vide)'}\nPoints non validés :\n${failedOrWarn}`,
      config: {
        systemInstruction:
          'Tu es l’expert SEO Technique du moteur UAIE. Rédige une synthèse concrète et priorisée basée EXCLUSIVEMENT sur les contrôles observés ci-dessus (ne fabrique AUCUN volume de recherche, trafic ou position Google), ainsi qu’un bloc JSON-LD Schema.org prêt à intégrer.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            jsonLdSuggested: { type: Type.STRING },
          },
          required: ['summary', 'jsonLdSuggested'],
        },
      },
    });
    const parsed = JSON.parse((aiRes.text || '{}').trim());
    if (parsed.summary) summary = parsed.summary;
    if (parsed.jsonLdSuggested) jsonLdSuggested = parsed.jsonLdSuggested;
  } catch {
    // Keep deterministic summary if Gemini unavailable
  }

  const report: SeoAuditReport = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    targetUrl: parsedUrl.toString(),
    httpStatus: res.status,
    scorePercent,
    checks,
    summary,
    jsonLdSuggested,
    createdAt: new Date().toISOString(),
  };

  const admin = getSupabaseAdmin();
  if (admin) {
    const { error } = await admin.from('seo_audits').insert({
      id: report.id,
      organization_id: report.organizationId,
      target_url: report.targetUrl,
      http_status: report.httpStatus,
      score_percent: report.scorePercent,
      checks: report.checks,
      summary: report.summary,
      json_ld_suggested: report.jsonLdSuggested,
    });
    if (error && isMissingSchemaTableError(error)) {
      previewSeoAudits.unshift(report);
    }
  } else {
    previewSeoAudits.unshift(report);
  }

  return report;
}

export const previewSeoAudits: SeoAuditReport[] = [];
export const previewDevPatches: DevPatchProposal[] = [];

export function computeUnifiedDiff(filePath: string, original: string, proposed: string): string {
  const origLines = original.split('\n');
  const propLines = proposed.split('\n');
  const out: string[] = [`--- a/${filePath}`, `+++ b/${filePath}`, `@@ -1,${origLines.length} +1,${propLines.length} @@`];
  const maxLen = Math.max(origLines.length, propLines.length);
  for (let i = 0; i < maxLen; i++) {
    const a = origLines[i];
    const b = propLines[i];
    if (a === b) {
      if (a !== undefined) out.push(` ${a}`);
    } else {
      if (a !== undefined) out.push(`-${a}`);
      if (b !== undefined) out.push(`+${b}`);
    }
  }
  return out.join('\n');
}

export async function generateDevPatchProposal(input: {
  organizationId: string;
  agentId?: string | null;
  filePath: string;
  originalContent: string;
  instruction: string;
  language: SupportedLanguage;
}): Promise<DevPatchProposal> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Fichier : ${input.filePath}\nLangue explications : ${input.language}\nInstruction : ${input.instruction}\n\nContenu actuel :\n${input.originalContent}`,
    config: {
      systemInstruction:
        'Tu es l’Ingénieur Logiciel du moteur UAIE. Propose une version améliorée complète du fichier (proposedContent), un titre court, une commande de test suggérée et le résultat d’analyse de risque 12 points (injections, secrets en dur, régressions). Ne triche jamais sur les tests : précise que les tests automatisés doivent être exécutés avant application.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          proposedContent: { type: Type.STRING },
          testCommand: { type: Type.STRING },
          riskReview: { type: Type.STRING },
        },
        required: ['title', 'proposedContent', 'testCommand', 'riskReview'],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{}').trim()) as {
    title?: string;
    proposedContent?: string;
    testCommand?: string;
    riskReview?: string;
  };

  const proposedContent = parsed.proposedContent || input.originalContent;
  const unifiedDiff = computeUnifiedDiff(input.filePath, input.originalContent, proposedContent);

  const patch: DevPatchProposal = {
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    agentId: input.agentId || null,
    title: parsed.title || `Correctif ${input.filePath}`,
    filePath: input.filePath,
    originalContent: input.originalContent,
    proposedContent,
    unifiedDiff,
    testCommand: parsed.testCommand || 'npm run lint && npm test',
    testResult: parsed.riskReview || 'En attente de validation et tests.',
    status: 'proposed',
    createdAt: new Date().toISOString(),
  };

  const admin = getSupabaseAdmin();
  if (admin) {
    const { error } = await admin.from('dev_patches').insert({
      id: patch.id,
      organization_id: patch.organizationId,
      agent_id: patch.agentId,
      title: patch.title,
      file_path: patch.filePath,
      original_content: patch.originalContent,
      proposed_content: patch.proposedContent,
      unified_diff: patch.unifiedDiff,
      test_command: patch.testCommand,
      test_result: patch.testResult,
      status: patch.status,
    });
    if (error && isMissingSchemaTableError(error)) {
      previewDevPatches.unshift(patch);
    }
  } else {
    previewDevPatches.unshift(patch);
  }

  return patch;
}
