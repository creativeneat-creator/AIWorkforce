import type { CmsProvider } from './types.ts';

export const ELIGIBLE_SEO_WEBSITE_PROVIDERS: ReadonlyArray<CmsProvider> = [
  'wordpress',
  'shopify',
  'webflow',
  'ghost',
  'woocommerce',
  'prestashop',
  'custom_app_hosting',
  'custom_rest',
];

export function isEligibleSeoWebsiteProvider(provider?: string | null): boolean {
  if (!provider) return false;
  return (ELIGIBLE_SEO_WEBSITE_PROVIDERS as ReadonlyArray<string>).includes(provider);
}

export function isLikelyPublicWebsiteUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      !host.includes('.')
    ) {
      return false;
    }
    if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export type GenuisSeoTrackingStatus =
  | 'pending_verification'
  | 'tracking_active'
  | 'paused'
  | 'unreachable';

export type GenuisSeoSyncStatus = 'pending' | 'synced' | 'failed' | 'disconnected' | 'feature_disabled';

export type GenuisSeoLaunchTarget =
  | 'analytics'
  | 'search_console'
  | 'audit'
  | 'war_room'
  | 'setup';

export interface GenuisSeoDeepLinks {
  analytics?: string;
  searchConsole?: string;
  audit?: string;
  setup?: string;
}

export interface GenuisSeoSiteLinkRecord {
  id: string;
  organizationId: string;
  cmsConnectionId: string;
  genuisSeoSiteId: string | null;
  siteUrl: string;
  provider: string;
  label: string;
  trackingKey: string | null;
  trackingStatus: GenuisSeoTrackingStatus;
  trackingSnippetInstalled: boolean;
  globalScore: number | null;
  techScore: number | null;
  speedScore: number | null;
  indexabilityScore: number | null;
  geoAiScore: number | null;
  lastLcpMs: number | null;
  lastInpMs: number | null;
  lastClsScore: number | null;
  lastTtfbMs: number | null;
  visits7d: number | null;
  visitsDeltaPct: number | null;
  openCriticalIssues: number;
  syncStatus: GenuisSeoSyncStatus;
  lastSyncedAt: string | null;
  lastAuditAt: string | null;
  lastError: string | null;
  deepLinks: GenuisSeoDeepLinks;
  updatedAt: string;
}

export interface GenuisSeoBridgePublicStatus {
  enabled: boolean;
  configured: boolean;
  webhookReady: boolean;
  mode: 'disabled' | 'standby' | 'connected';
}

export interface GenuisSeoTrackingSnippetPayload {
  cmsConnectionId: string;
  siteUrl: string;
  provider: string;
  trackingKey: string | null;
  trackingStatus: GenuisSeoTrackingStatus;
  snippetHtml: string;
  guideSteps: string[];
  cmsLabel: string;
  ready: boolean;
  message?: string;
}

export interface GenuisSeoLaunchResponse {
  ok: boolean;
  ready: boolean;
  mode: 'live' | 'standby';
  target: GenuisSeoLaunchTarget;
  launchUrl?: string;
  expiresInSec?: number;
  message?: string;
}

export type UserNotificationCategory = 'seo' | 'site_sync' | 'system';
export type UserNotificationSeverity = 'info' | 'success' | 'warning' | 'critical';

export interface UserNotificationCtaAction {
  type: 'launch_genuis_seo' | 'open_seo_snippet' | 'navigate_section';
  cmsConnectionId?: string;
  target?: GenuisSeoLaunchTarget;
  section?: string;
}

export interface UserNotificationRecord {
  id: string;
  organizationId: string;
  userId?: string | null;
  category: UserNotificationCategory;
  severity: UserNotificationSeverity;
  title: string;
  body: string;
  ctaLabel?: string | null;
  ctaAction?: UserNotificationCtaAction | null;
  readAt?: string | null;
  dismissedAt?: string | null;
  createdAt: string;
}

export interface GenuisSeoSiteWithCmsSummary {
  cmsConnectionId: string;
  label: string;
  siteUrl: string;
  provider: CmsProvider;
  cmsStatus: 'configured' | 'connected' | 'error';
  link: GenuisSeoSiteLinkRecord | null;
}

export interface GenuisSeoWebhookEventPayload {
  eventId?: string;
  type:
    | 'tracking.verified'
    | 'audit.completed'
    | 'alert.score_drop'
    | 'alert.crawl_errors'
    | 'alert.downtime'
    | 'weekly.digest';
  externalOrgId: string;
  externalSiteId: string;
  genuisSeoSiteId?: string;
  siteLabel?: string;
  siteUrl?: string;
  scores?: {
    globalScore?: number | null;
    techScore?: number | null;
    speedScore?: number | null;
    indexabilityScore?: number | null;
    geoAiScore?: number | null;
  };
  previousGlobalScore?: number | null;
  vitals?: {
    lcpMs?: number | null;
    inpMs?: number | null;
    clsScore?: number | null;
    ttfbMs?: number | null;
  };
  visits7d?: number | null;
  visitsDeltaPct?: number | null;
  openCriticalIssues?: number;
  errorCount?: number;
  topActionHint?: string;
}
