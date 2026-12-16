import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Globe2 } from 'lucide-react';
import type { SeoLocalPage, SiteFaqItem, SitePublicSettings, ThemeMode } from '../shared/types';
import { SmartBrandLogo } from './SmartBrandLogo';

interface LocalSeoPageViewProps {
  countryCode: string;
  slug: string;
  siteSettings?: SitePublicSettings | null;
  theme?: ThemeMode;
  onBack: () => void;
  onOpenAuth: (mode: 'signup' | 'signin') => void;
}

export const LocalSeoPageView: React.FC<LocalSeoPageViewProps> = ({
  countryCode,
  slug,
  siteSettings,
  theme = 'light',
  onBack,
  onOpenAuth,
}) => {
  const [page, setPage] = useState<SeoLocalPage | null>(null);
  const [faqs, setFaqs] = useState<SiteFaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    fetch(`/api/site/local-pages/${encodeURIComponent(countryCode)}/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('404'))))
      .then((res: { page: SeoLocalPage; faqs: SiteFaqItem[] }) => {
        if (cancelled) return;
        setPage(res.page);
        setFaqs(res.faqs || []);
        document.title = res.page.title;
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [countryCode, slug]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1040px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-sky-700 dark:hover:text-sky-400 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Retour à {siteSettings?.siteName || 'Geniis'}
            </button>
            {(siteSettings?.logoUrl || siteSettings?.logoUrlLight || siteSettings?.logoUrlDark) &&
            (siteSettings?.seoConfig?.brandDisplayMode || 'logo_only') !== 'name_only' && (
              <SmartBrandLogo
                src={siteSettings?.logoUrl}
                logoUrlLight={siteSettings?.logoUrlLight || siteSettings?.logoUrl}
                logoUrlDark={siteSettings?.logoUrlDark || siteSettings?.logoUrl}
                theme={theme}
                alt={siteSettings?.siteName || 'Geniis'}
                className="h-8 w-auto max-w-[150px] object-contain hidden sm:block"
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenAuth('signup')}
            className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
          >
            Démarrer gratuitement
          </button>
        </div>
      </header>

      <main className="max-w-[1040px] mx-auto px-6 py-12 space-y-10">
        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500">Chargement de la page locale...</div>
        ) : notFound || !page ? (
          <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-4">
            <h1 className="font-display text-xl font-bold">Page locale introuvable</h1>
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
            >
              Revenir à l’accueil
            </button>
          </div>
        ) : (
          <>
            <section className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400">
                <Globe2 className="w-4 h-4" />
                {page.countryCode} · {page.serviceFocus}
              </div>
              <h1 className="font-display text-3xl font-bold tracking-tight">{page.h1}</h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                {page.heroSummary}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3">
                {page.highlights.map((h) => (
                  <div
                    key={h}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </div>
                ))}
              </div>

              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold"
                >
                  Déployer votre espace ({page.countryCode})
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>

            {faqs.length > 0 && (
              <section className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                <h2 className="font-display text-xl font-bold">Questions fréquentes · {page.countryCode}</h2>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {faqs.map((f) => (
                    <div key={f.id} className="py-4 space-y-1.5">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{f.question}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{f.answer}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[1040px] mx-auto px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            {(() => {
              const copy =
                siteSettings?.renderedCopyright ||
                `© ${new Date().getFullYear()} ${siteSettings?.siteName || 'Geniis'}`;
              return /genuis box/i.test(copy)
                ? copy
                : `${copy} · Propriété du groupe Genuis Box · Développé par ${siteSettings?.developerCreditName || 'Genuis Box'}`;
            })()}
          </span>
        </div>
      </footer>
    </div>
  );
};
