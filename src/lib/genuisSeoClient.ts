import type { GenuisSeoSiteLinkRecord } from '../shared/genuisSeoBridgeTypes';

export function getSeoScoreBadgeClasses(score: number | null | undefined): string {
  if (score === null || score === undefined || Number.isNaN(score)) {
    return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
  if (score >= 85) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70';
  }
  if (score >= 55) {
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70';
  }
  return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70';
}

export function getSeoSiteCtaLabel(link: GenuisSeoSiteLinkRecord | null | undefined): string {
  if (!link || link.trackingStatus !== 'tracking_active') {
    return 'Suivre mon trafic gratuitement';
  }
  if (typeof link.globalScore === 'number' && link.globalScore >= 80) {
    return 'Propulser ma visibilité';
  }
  return 'Booster mon référencement';
}

export function getTrackingStatusText(link: GenuisSeoSiteLinkRecord | null | undefined): {
  label: string;
  dotClass: string;
} {
  if (!link) {
    return {
      label: 'Suivi gratuit prêt à activer',
      dotClass: 'bg-sky-500',
    };
  }
  if (link.trackingStatus === 'tracking_active') {
    return {
      label: 'Suivi en direct',
      dotClass: 'bg-emerald-500',
    };
  }
  if (link.trackingStatus === 'unreachable') {
    return {
      label: 'Vérification requise',
      dotClass: 'bg-rose-500',
    };
  }
  if (link.syncStatus === 'feature_disabled') {
    return {
      label: 'Relié dès ouverture',
      dotClass: 'bg-indigo-500',
    };
  }
  return {
    label: 'Suivi à activer',
    dotClass: 'bg-amber-500',
  };
}

export function isSafeExternalHref(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatDeltaPct(delta: number | null | undefined): string | null {
  if (delta === null || delta === undefined || Number.isNaN(delta)) return null;
  const rounded = Math.round(delta);
  return `${rounded >= 0 ? '+' : ''}${rounded} %`;
}
