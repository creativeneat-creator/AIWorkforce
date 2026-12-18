// Real-Time Surgical Telemetry Client for Genuis Analytics & Genuis Search Console (Zero Fake Data)

interface ActivePageState {
  path: string;
  prevPath?: string;
  serviceName: string;
  countryCode: string;
  city?: string;
  enteredAt: number;
  maxScrollDepth: number;
  targetAudience?: string;
  ageRange?: string;
}

interface RumMetrics {
  lcpMs: number | null;
  clsScore: number | null;
  inpMs: number | null;
  ttfbMs: number | null;
}

let initialized = false;
let activePage: ActivePageState | null = null;
const rumMetrics: RumMetrics = {
  lcpMs: null,
  clsScore: null,
  inpMs: null,
  ttfbMs: null,
};

function isPublicSeoPath(p: string | undefined): boolean {
  const clean = (p || '/').trim() || '/';
  return !clean.startsWith('/app') && !clean.startsWith('/auth') && !clean.startsWith('/api');
}

function getPublicRumSnapshot(path: string | undefined): RumMetrics {
  if (!isPublicSeoPath(path)) {
    return { lcpMs: null, clsScore: null, inpMs: null, ttfbMs: null };
  }
  return { ...rumMetrics };
}

function scheduleNonBlocking(fn: () => void) {
  if (typeof window === 'undefined') {
    fn();
    return;
  }
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
    .requestIdleCallback;
  if (typeof ric === 'function') {
    ric(fn, { timeout: 250 });
  } else {
    window.setTimeout(fn, 0);
  }
}

function getVisitorId(): string {
  try {
    let vid = localStorage.getItem('geniis_vid');
    if (!vid) {
      vid = `v_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem('geniis_vid', vid);
    }
    return vid;
  } catch {
    return 'web-visitor';
  }
}

function getSessionId(): string {
  try {
    let sid = sessionStorage.getItem('uaw_sid');
    if (!sid) {
      sid = `s_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      sessionStorage.setItem('uaw_sid', sid);
    }
    return sid;
  } catch {
    return 'web-session';
  }
}

function readNetworkInfo(): {
  connectionType?: string;
  downlinkMbps?: number | null;
  rttMs?: number | null;
} {
  try {
    type NetworkConn = { effectiveType?: string; type?: string; downlink?: number; rtt?: number };
    const nav = navigator as Navigator & {
      connection?: NetworkConn;
      mozConnection?: NetworkConn;
      webkitConnection?: NetworkConn;
    };
    const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
    if (!conn) return {};
    const typeLabel = [conn.type, conn.effectiveType].filter(Boolean).join(' · ') || undefined;
    return {
      connectionType: typeLabel,
      downlinkMbps: typeof conn.downlink === 'number' && Number.isFinite(conn.downlink) ? conn.downlink : null,
      rttMs: typeof conn.rtt === 'number' && Number.isFinite(conn.rtt) ? Math.round(conn.rtt) : null,
    };
  } catch {
    return {};
  }
}

function readUtmAndTarget(): {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  targetAudience?: string;
  ageRange?: string;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = (k: string) => params.get(k)?.trim() || undefined;
    const savedTarget = sessionStorage.getItem('geniis_target') || undefined;
    const targetFromUrl = q('target') || q('cible') || q('segment');
    if (targetFromUrl) {
      sessionStorage.setItem('geniis_target', targetFromUrl);
    }
    const savedAge = sessionStorage.getItem('geniis_age_range') || undefined;
    const ageFromUrl = q('age_range') || q('age');
    if (ageFromUrl) {
      sessionStorage.setItem('geniis_age_range', ageFromUrl);
    }
    return {
      utmSource: q('utm_source'),
      utmMedium: q('utm_medium'),
      utmCampaign: q('utm_campaign'),
      utmTerm: q('utm_term') || q('q'),
      targetAudience: targetFromUrl || savedTarget,
      ageRange: ageFromUrl || savedAge,
    };
  } catch {
    return {};
  }
}

function readScreenAndLang(): { screenResolution?: string; language?: string; currency?: string; referrer?: string } {
  try {
    const res =
      typeof window !== 'undefined' && window.screen
        ? `${window.screen.width}x${window.screen.height}`
        : undefined;
    const lang = typeof navigator !== 'undefined' ? navigator.language : undefined;
    let currency: string | undefined;
    try {
      currency = localStorage.getItem('uaw_currency') || undefined;
    } catch {
      currency = undefined;
    }
    let ref = 'Direct';
    if (typeof document !== 'undefined' && document.referrer) {
      try {
        const u = new URL(document.referrer);
        if (u.host && u.host !== window.location.host) {
          ref = u.host;
        }
      } catch {
        ref = document.referrer.slice(0, 120);
      }
    }
    return { screenResolution: res, language: lang, currency, referrer: ref };
  } catch {
    return {};
  }
}

function computeScrollDepth(): number {
  try {
    const doc = document.documentElement;
    const body = document.body;
    const scrollTop = window.scrollY || doc.scrollTop || body.scrollTop || 0;
    const winH = window.innerHeight || doc.clientHeight || 0;
    const scrollH = Math.max(doc.scrollHeight, body.scrollHeight, winH);
    if (scrollH <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round(((scrollTop + winH) / scrollH) * 100)));
  } catch {
    return 0;
  }
}

function sendPayload(payload: Record<string, unknown>, useBeacon = false) {
  const json = JSON.stringify(payload);
  if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([json], { type: 'application/json' });
      if (navigator.sendBeacon('/api/site/track', blob)) return;
    } catch {
      // fallback to fetch keepalive
    }
  }
  void fetch('/api/site/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: json,
    keepalive: useBeacon,
  }).catch(() => undefined);
}

let clsSessionValue = 0;
let clsSessionStart = 0;
let clsPrevShiftTime = 0;
let clsMaxSessionValue = 0;
const interactionDurations = new Map<number, number>();

function resetPageRumWindows() {
  clsSessionValue = 0;
  clsSessionStart = 0;
  clsPrevShiftTime = 0;
  clsMaxSessionValue = 0;
  rumMetrics.clsScore = 0;
  interactionDurations.clear();
}

function computeP98Inp(): number | null {
  if (interactionDurations.size === 0) return rumMetrics.inpMs;
  const sorted = Array.from(interactionDurations.values()).sort((a, b) => b - a);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.02));
  return sorted[idx];
}

function ensureObserversInitialized() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // Navigation Timing TTFB
  try {
    const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (navEntries && navEntries.length > 0) {
      const nav = navEntries[0];
      const ttfb = Math.round(nav.responseStart - nav.requestStart);
      if (Number.isFinite(ttfb) && ttfb > 0) rumMetrics.ttfbMs = ttfb;
    }
  } catch {
    // unsupported
  }

  // Real RUM Core Web Vitals via PerformanceObserver (Google Web Vitals compliant)
  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const lcpObs = new PerformanceObserver((list) => {
        if (activePage && !isPublicSeoPath(activePage.path)) return;
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last && Number.isFinite(last.startTime)) {
          rumMetrics.lcpMs = Math.round(last.startTime);
        }
      });
      lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {
      // unsupported
    }

    try {
      // Official Google Session Window CLS: max 5s window, max 1s gap between shifts
      const clsObs = new PerformanceObserver((list) => {
        if (activePage && !isPublicSeoPath(activePage.path)) return;
        for (const entry of list.getEntries() as (PerformanceEntry & { hadRecentInput?: boolean; value?: number })[]) {
          if (!entry.hadRecentInput && typeof entry.value === 'number' && entry.value > 0) {
            const firstOrGap =
              clsPrevShiftTime === 0 ||
              entry.startTime - clsPrevShiftTime > 1000 ||
              entry.startTime - clsSessionStart > 5000;
            if (firstOrGap) {
              clsSessionValue = entry.value;
              clsSessionStart = entry.startTime;
            } else {
              clsSessionValue += entry.value;
            }
            clsPrevShiftTime = entry.startTime;
            if (clsSessionValue > clsMaxSessionValue) {
              clsMaxSessionValue = clsSessionValue;
              rumMetrics.clsScore = Number(clsMaxSessionValue.toFixed(3));
            }
          }
        }
      });
      clsObs.observe({ type: 'layout-shift', buffered: true });
    } catch {
      // unsupported
    }

    try {
      // Official Google INP: discrete user interactions only (interactionId > 0), p98 across interactionIds
      const inpObs = new PerformanceObserver((list) => {
        if (activePage && !isPublicSeoPath(activePage.path)) return;
        for (const entry of list.getEntries() as (PerformanceEntry & {
          duration?: number;
          interactionId?: number;
        })[]) {
          const interactionId = typeof entry.interactionId === 'number' ? entry.interactionId : 0;
          if (interactionId > 0 && typeof entry.duration === 'number') {
            const dur = Math.max(0, Math.round(entry.duration));
            const prev = interactionDurations.get(interactionId) || 0;
            if (dur > prev) {
              interactionDurations.set(interactionId, dur);
              if (interactionDurations.size > 200) {
                const oldestKey = interactionDurations.keys().next().value;
                if (typeof oldestKey === 'number') interactionDurations.delete(oldestKey);
              }
            }
            rumMetrics.inpMs = computeP98Inp();
          }
        }
      });
      inpObs.observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
    } catch {
      // unsupported
    }
  }

  // Track max scroll depth dynamically
  const onScroll = () => {
    if (!activePage) return;
    const depth = computeScrollDepth();
    if (depth > activePage.maxScrollDepth) {
      activePage.maxScrollDepth = depth;
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  // Flush exact page dwell time on tab hide or unload
  const flushDwell = (isExit = false) => {
    if (!activePage) return;
    const durSec = Math.max(0, Math.round((Date.now() - activePage.enteredAt) / 1000));
    if (durSec <= 0 && activePage.maxScrollDepth === 0) return;
    const depth = Math.max(activePage.maxScrollDepth, computeScrollDepth());
    const publicVitals = getPublicRumSnapshot(activePage.path);
    sendPayload(
      {
        sessionId: getSessionId(),
        visitorId: getVisitorId(),
        eventType: isExit ? 'page_exit' : 'page_dwell',
        path: activePage.path,
        serviceName: activePage.serviceName,
        countryCode: activePage.countryCode,
        city: activePage.city,
        durationSec: durSec,
        scrollDepth: depth,
        lcpMs: publicVitals.lcpMs,
        clsScore: publicVitals.clsScore,
        inpMs: publicVitals.inpMs,
        ttfbMs: publicVitals.ttfbMs,
      },
      true,
    );
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushDwell(false);
    }
  });
  window.addEventListener('pagehide', () => flushDwell(true));
}

export function setVisitorDemographicContext(ctx: { targetAudience?: string; ageRange?: string }) {
  try {
    if (ctx.targetAudience) sessionStorage.setItem('geniis_target', ctx.targetAudience);
    if (ctx.ageRange) sessionStorage.setItem('geniis_age_range', ctx.ageRange);
  } catch {
    // ignore
  }
  if (activePage) {
    if (ctx.targetAudience) activePage.targetAudience = ctx.targetAudience;
    if (ctx.ageRange) activePage.ageRange = ctx.ageRange;
  }
}

export function trackSitePageview(input: {
  path: string;
  serviceName: string;
  countryCode?: string;
  city?: string;
  targetAudience?: string;
  ageRange?: string;
}) {
  ensureObserversInitialized();

  // Flush exact duration of the previous page before switching
  if (activePage && activePage.path !== input.path) {
    const durSec = Math.max(1, Math.round((Date.now() - activePage.enteredAt) / 1000));
    const prevVitals = getPublicRumSnapshot(activePage.path);
    sendPayload(
      {
        sessionId: getSessionId(),
        visitorId: getVisitorId(),
        eventType: 'page_dwell',
        path: activePage.path,
        serviceName: activePage.serviceName,
        countryCode: activePage.countryCode,
        city: activePage.city,
        durationSec: durSec,
        scrollDepth: Math.max(activePage.maxScrollDepth, computeScrollDepth()),
        lcpMs: prevVitals.lcpMs,
        clsScore: prevVitals.clsScore,
        inpMs: prevVitals.inpMs,
        ttfbMs: prevVitals.ttfbMs,
      },
      true,
    );
    resetPageRumWindows();
  }

  const prevPath = activePage?.path && activePage.path !== input.path ? activePage.path : undefined;
  const net = readNetworkInfo();
  const utm = readUtmAndTarget();
  const client = readScreenAndLang();
  const cc = (input.countryCode || 'XX').toUpperCase();

  activePage = {
    path: input.path,
    prevPath,
    serviceName: input.serviceName,
    countryCode: cc,
    city: input.city,
    enteredAt: Date.now(),
    maxScrollDepth: computeScrollDepth(),
    targetAudience: input.targetAudience || utm.targetAudience,
    ageRange: input.ageRange || utm.ageRange,
  };

  const pageVitals = getPublicRumSnapshot(input.path);
  scheduleNonBlocking(() => {
    sendPayload({
      sessionId: getSessionId(),
      visitorId: getVisitorId(),
      eventType: 'pageview',
      path: input.path,
      pageTitle: typeof document !== 'undefined' ? document.title : undefined,
      prevPath,
      serviceName: input.serviceName,
      countryCode: cc,
      city: input.city,
      ...net,
      ...utm,
      targetAudience: input.targetAudience || utm.targetAudience,
      ageRange: input.ageRange || utm.ageRange,
      ...client,
      durationSec: 0,
      scrollDepth: activePage?.maxScrollDepth ?? 0,
      lcpMs: pageVitals.lcpMs,
      clsScore: pageVitals.clsScore,
      inpMs: pageVitals.inpMs,
      ttfbMs: pageVitals.ttfbMs,
    });
  });
}

export function trackSiteAction(input: {
  eventType: string;
  actionLabel: string;
  goalName?: string;
  path?: string;
  serviceName?: string;
  countryCode?: string;
  targetAudience?: string;
  ageRange?: string;
  utmTerm?: string;
}) {
  ensureObserversInitialized();
  const net = readNetworkInfo();
  const utm = readUtmAndTarget();
  const client = readScreenAndLang();
  const path = input.path || activePage?.path || (typeof window !== 'undefined' ? window.location.pathname : '/');
  const actionVitals = getPublicRumSnapshot(path);

  scheduleNonBlocking(() => {
    sendPayload({
      sessionId: getSessionId(),
      visitorId: getVisitorId(),
      eventType: input.eventType,
      actionLabel: input.actionLabel,
      goalName: input.goalName,
      path,
      serviceName: input.serviceName || activePage?.serviceName || 'action',
      countryCode: input.countryCode || activePage?.countryCode || 'XX',
      city: activePage?.city,
      ...net,
      ...utm,
      utmTerm: input.utmTerm || utm.utmTerm,
      targetAudience: input.targetAudience || activePage?.targetAudience || utm.targetAudience,
      ageRange: input.ageRange || activePage?.ageRange || utm.ageRange,
      ...client,
      durationSec: activePage ? Math.max(0, Math.round((Date.now() - activePage.enteredAt) / 1000)) : 0,
      scrollDepth: activePage ? Math.max(activePage.maxScrollDepth, computeScrollDepth()) : computeScrollDepth(),
      lcpMs: actionVitals.lcpMs,
      clsScore: actionVitals.clsScore,
      inpMs: actionVitals.inpMs,
      ttfbMs: actionVitals.ttfbMs,
    });
  });
}

const sessionSentImpressions = new Set<string>();

export function trackSiteImpression(input: {
  targetKey: string;
  actionLabel: string;
  path?: string;
  serviceName?: string;
  countryCode?: string;
}) {
  const dedupeKey = `${getSessionId()}:${input.targetKey}`;
  if (sessionSentImpressions.has(dedupeKey)) return;
  sessionSentImpressions.add(dedupeKey);

  ensureObserversInitialized();
  const net = readNetworkInfo();
  const utm = readUtmAndTarget();
  const client = readScreenAndLang();
  const path = input.path || activePage?.path || (typeof window !== 'undefined' ? window.location.pathname : '/');
  const impVitals = getPublicRumSnapshot(path);

  scheduleNonBlocking(() => {
    sendPayload({
      sessionId: getSessionId(),
      visitorId: getVisitorId(),
      eventType: 'impression',
      actionLabel: input.actionLabel,
      goalName: undefined,
      path,
      serviceName: input.serviceName || input.targetKey,
      countryCode: input.countryCode || activePage?.countryCode || 'XX',
      city: activePage?.city,
      ...net,
      ...utm,
      targetAudience: activePage?.targetAudience || utm.targetAudience,
      ageRange: activePage?.ageRange || utm.ageRange,
      ...client,
      durationSec: activePage ? Math.max(0, Math.round((Date.now() - activePage.enteredAt) / 1000)) : 0,
      scrollDepth: activePage ? Math.max(activePage.maxScrollDepth, computeScrollDepth()) : computeScrollDepth(),
      lcpMs: impVitals.lcpMs,
      clsScore: impVitals.clsScore,
      inpMs: impVitals.inpMs,
      ttfbMs: impVitals.ttfbMs,
    });
  });
}
