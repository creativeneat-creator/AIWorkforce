import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type {
  AdminAntiAbuseRadarPayload,
  AntiAbuseClusterRecord,
  AntiAbuseGlobalConfig,
  AntiAbuseOrgAssessment,
  AntiAbuseRiskLevel,
  AntiAbuseSignalEvidence,
  AntiAbuseSignalSource,
} from '../../src/shared/types.ts';
import { readVaultSecret, storeVaultSecret } from './vault.ts';
import {
  getTwilioPublicConfig,
  requestTwilioPhoneOtp,
  verifyTwilioPhoneOtp,
} from './twilioPhoneOtp.ts';

const PLATFORM_VAULT_ORG = 'PLATFORM_ADMIN';
const ANTI_ABUSE_STATE_TARGET_ID = 'anti_abuse_radar_state_v1';

export interface RequestAntiAbuseContext {
  ipAddress: string;
  ipSubnet: string;
  asnType: 'residential_mobile' | 'vpn_datacenter' | 'shared_campus' | 'unknown';
  deviceHash: string;
  anchorToken: string;
  timezone: string;
  screenHint: string;
  userAgent: string;
}

const requestContextStorage = new AsyncLocalStorage<RequestAntiAbuseContext>();

interface InternalOrgState {
  organizationId: string;
  organizationName: string;
  userId: string;
  emailMasked: string;
  planTier: string;
  clusterId: string;
  deviceHashes: string[];
  anchorTokens: string[];
  ipSubnets: string[];
  lastIpMasked: string | null;
  lastAsnType: RequestAntiAbuseContext['asnType'];
  phoneVerified: boolean;
  phoneHash: string | null;
  phoneHashMasked: string | null;
  forcedPhoneStepUp: boolean;
  forcedSoftDegrade: boolean;
  pedagogicalCohortExemptions: number;
  dailyHits: Record<string, number>;
  signals: AntiAbuseSignalEvidence[];
  enterpriseDnaSimHash: string | null;
  enterpriseDnaTokens: string[];
  isPedagogicalOrg: boolean;
  recentChatTurnsCount: number;
  recentEntityTokens: string[];
  lastSaturatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface InternalClusterState {
  clusterId: string;
  isWhitelisted: boolean;
  whitelistNote?: string;
  softDegraded: boolean;
  phoneStepUpForced: boolean;
  watermarkRelayHits: number;
  dailyUsedByDay: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

interface RecentArtifactFingerprint {
  sha256: string;
  organizationId: string;
  isPedagogical: boolean;
  deviceHashes: string[];
  anchorTokens: string[];
  createdAtMs: number;
}

interface RecentChatFingerprint {
  organizationId: string;
  simHash: string;
  entities: string[];
  isPedagogical: boolean;
  isResumptionCue: boolean;
  deviceHashes: string[];
  anchorTokens: string[];
  createdAtMs: number;
}

interface PersistedAntiAbuseState {
  config: AntiAbuseGlobalConfig;
  orgs: Record<string, InternalOrgState>;
  clusters: Record<string, InternalClusterState>;
  orgShortCodeMap: Record<string, string>;
  statsCounters: {
    shadowThrottledRequestsByDay: Record<string, number>;
    pedagogicalExemptionsByDay: Record<string, number>;
    watermarkRelayDetections: number;
  };
}

const gAbuse = globalThis as typeof globalThis & {
  __geniisAntiAbuseRuntime?: {
    loaded: boolean;
    state: PersistedAntiAbuseState;
    recentFiles: RecentArtifactFingerprint[];
    recentChats: RecentChatFingerprint[];
    persistTimer: ReturnType<typeof setTimeout> | null;
  };
};

function defaultGlobalConfig(): AntiAbuseGlobalConfig {
  return {
    enabled: true,
    shadowThrottlingEnabled: true,
    watermarkingEnabled: true,
    semanticDnaEnabled: true,
    pedagogicalCohortExemptionEnabled: true,
    twilioStepUpEnabled: true,
    blockVoipNumbers: true,
    stepUpRiskThreshold: 55,
    shadowThrottleRiskThreshold: 65,
    maxAccountsPerVerifiedPhone: 1,
    maxSmsPerDevicePer24h: 2,
    updatedAt: new Date().toISOString(),
  };
}

function getRuntimeStore() {
  if (!gAbuse.__geniisAntiAbuseRuntime) {
    gAbuse.__geniisAntiAbuseRuntime = {
      loaded: false,
      state: {
        config: defaultGlobalConfig(),
        orgs: {},
        clusters: {},
        orgShortCodeMap: {},
        statsCounters: {
          shadowThrottledRequestsByDay: {},
          pedagogicalExemptionsByDay: {},
          watermarkRelayDetections: 0,
        },
      },
      recentFiles: [],
      recentChats: [],
      persistTimer: null,
    };
  }
  return gAbuse.__geniisAntiAbuseRuntime;
}

function getDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getServerWatermarkKey(): string {
  return process.env.COOKIE_SECRET || process.env.VAULT_ENCRYPTION_KEY || 'geniis-wm-integrity-v1';
}

function computeShortOrgTag(organizationId: string): string {
  return crypto
    .createHmac('sha256', getServerWatermarkKey())
    .update(`org:${organizationId}`)
    .digest('hex')
    .slice(0, 6);
}

async function ensureStateLoaded(): Promise<PersistedAntiAbuseState> {
  const rt = getRuntimeStore();
  if (rt.loaded) return rt.state;
  try {
    const raw = await readVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'platform_secret',
      targetId: ANTI_ABUSE_STATE_TARGET_ID,
    });
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedAntiAbuseState>;
      rt.state = {
        config: { ...defaultGlobalConfig(), ...(parsed.config || {}) },
        orgs: parsed.orgs || {},
        clusters: parsed.clusters || {},
        orgShortCodeMap: parsed.orgShortCodeMap || {},
        statsCounters: {
          shadowThrottledRequestsByDay:
            parsed.statsCounters?.shadowThrottledRequestsByDay || {},
          pedagogicalExemptionsByDay:
            parsed.statsCounters?.pedagogicalExemptionsByDay || {},
          watermarkRelayDetections: Number(parsed.statsCounters?.watermarkRelayDetections || 0),
        },
      };
    }
  } catch {
    // keep default in-memory state
  } finally {
    rt.loaded = true;
  }
  return rt.state;
}

function isAntiAbuseDbPersistEnabled(): boolean {
  return process.env.ENABLE_ANTI_ABUSE_DB_PERSIST === 'true';
}

function schedulePersist(): void {
  if (!isAntiAbuseDbPersistEnabled()) return;
  const rt = getRuntimeStore();
  if (rt.persistTimer) return;
  rt.persistTimer = setTimeout(() => {
    rt.persistTimer = null;
    void storeVaultSecret({
      organizationId: PLATFORM_VAULT_ORG,
      kind: 'platform_secret',
      targetId: ANTI_ABUSE_STATE_TARGET_ID,
      plaintext: JSON.stringify(rt.state),
    }).catch(() => undefined);
  }, 60_000);
  rt.persistTimer.unref();
}

async function persistNow(): Promise<void> {
  const rt = getRuntimeStore();
  if (rt.persistTimer) {
    clearTimeout(rt.persistTimer);
    rt.persistTimer = null;
  }
  if (!isAntiAbuseDbPersistEnabled()) return;
  await storeVaultSecret({
    organizationId: PLATFORM_VAULT_ORG,
    kind: 'platform_secret',
    targetId: ANTI_ABUSE_STATE_TARGET_ID,
    plaintext: JSON.stringify(rt.state),
  }).catch(() => undefined);
}

function maskEmail(email: string): string {
  const parts = String(email || '').split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  return `${local.slice(0, 2)}***@${parts[1]}`;
}

function maskIp(ip: string): string {
  if (!ip) return '***';
  if (ip.includes('.')) {
    const segs = ip.split('.');
    return segs.length === 4 ? `${segs[0]}.${segs[1]}.${segs[2]}.x` : ip;
  }
  return `${ip.slice(0, 12)}::x`;
}

function extractIpSubnet(ip: string): string {
  if (!ip) return 'unknown';
  if (ip.includes('.')) {
    const segs = ip.split('.');
    return segs.length === 4 ? `${segs[0]}.${segs[1]}.${segs[2]}.0/24` : ip;
  }
  return `${ip.split(':').slice(0, 3).join(':')}::/48`;
}

function classifyNetworkAsn(req: Request, ip: string): RequestAntiAbuseContext['asnType'] {
  const cleanIp = ip.toLowerCase();
  if (
    !cleanIp ||
    cleanIp === '::1' ||
    cleanIp === '127.0.0.1' ||
    cleanIp.startsWith('10.') ||
    cleanIp.startsWith('192.168.')
  ) {
    return 'unknown';
  }
  const via = String(req.headers['via'] || '').toLowerCase();
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').toLowerCase();
  const torHeader = String(req.headers['x-tor'] || req.headers['cf-ipcountry'] || '').toLowerCase();
  if (
    torHeader === 't1' ||
    via.includes('proxy') ||
    via.includes('squid') ||
    via.includes('privoxy') ||
    forwardedHost.includes('ngrok') ||
    Boolean(req.headers['x-proxyuser-ip'])
  ) {
    return 'vpn_datacenter';
  }
  return 'residential_mobile';
}

export function extractAntiAbuseRequestContext(req: Request): RequestAntiAbuseContext {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim();
  const ip = xff || req.ip || req.socket?.remoteAddress || '0.0.0.0';
  const ipSubnet = extractIpSubnet(ip);
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 200);
  const rawSignal = String(req.headers['x-geniis-device-signal'] || '').trim();

  let deviceHash = '';
  let anchorToken = '';
  let timezone = '';
  let screenHint = '';

  if (rawSignal && rawSignal.length <= 1200) {
    try {
      const decoded = Buffer.from(rawSignal, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded) as Partial<{
        gh: string;
        at: string;
        tz: string;
        scr: string;
      }>;
      deviceHash = String(parsed.gh || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      anchorToken = String(parsed.at || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      timezone = String(parsed.tz || '').slice(0, 64);
      screenHint = String(parsed.scr || '').slice(0, 32);
    } catch {
      // ignore malformed signal header
    }
  }

  if (!deviceHash) {
    const fallbackSeed = `${userAgent}|${req.headers['accept-language'] || ''}|${ipSubnet}`;
    deviceHash = `ua-${crypto.createHash('sha256').update(fallbackSeed).digest('hex').slice(0, 20)}`;
  }
  if (!anchorToken) {
    anchorToken = `anon-${deviceHash.slice(0, 16)}`;
  }

  return {
    ipAddress: ip,
    ipSubnet,
    asnType: classifyNetworkAsn(req, ip),
    deviceHash,
    anchorToken,
    timezone,
    screenHint,
    userAgent,
  };
}

export function antiAbuseRequestMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const ctx = extractAntiAbuseRequestContext(req);
  requestContextStorage.run(ctx, () => next());
}

export function getRequestAntiAbuseContext(): RequestAntiAbuseContext {
  return (
    requestContextStorage.getStore() || {
      ipAddress: '0.0.0.0',
      ipSubnet: 'unknown',
      asnType: 'unknown',
      deviceHash: 'server-internal',
      anchorToken: 'server-internal',
      timezone: 'UTC',
      screenHint: '0x0',
      userAgent: 'server',
    }
  );
}

// ==================== ZERO-WIDTH INVISIBLE WATERMARK ====================

const ZW_DIGITS = ['\u200B', '\u200C', '\u200D', '\uFEFF'] as const;
const ZW_START = '\uFEFF\u200D\u200B';
const ZW_END = '\u200B\u200D\uFEFF';
const ZW_MAP = new Map<string, number>([
  ['\u200B', 0],
  ['\u200C', 1],
  ['\u200D', 2],
  ['\uFEFF', 3],
]);

function encodeHexToZeroWidth(hex: string): string {
  let out = '';
  for (let i = 0; i < hex.length; i += 1) {
    const nibble = parseInt(hex[i], 16);
    if (Number.isNaN(nibble)) continue;
    const hi = (nibble >> 2) & 0x3;
    const lo = nibble & 0x3;
    out += ZW_DIGITS[hi] + ZW_DIGITS[lo];
  }
  return out;
}

function decodeZeroWidthToHex(zw: string): string {
  const chars = Array.from(zw);
  if (chars.length % 2 !== 0) return '';
  let hex = '';
  for (let i = 0; i < chars.length; i += 2) {
    const hi = ZW_MAP.get(chars[i]);
    const lo = ZW_MAP.get(chars[i + 1]);
    if (hi === undefined || lo === undefined) return '';
    const nibble = (hi << 2) | lo;
    hex += nibble.toString(16);
  }
  return hex;
}

export async function embedFreeTierWatermark(
  text: string,
  organizationId: string,
): Promise<string> {
  if (!text || text.length < 20 || !organizationId) return text;
  const state = await ensureStateLoaded();
  if (!state.config.enabled || !state.config.watermarkingEnabled) return text;
  // Avoid double-embedding
  if (text.includes(ZW_START)) return text;

  const shortTag = computeShortOrgTag(organizationId);
  state.orgShortCodeMap[shortTag] = organizationId;
  schedulePersist();

  const sig = crypto
    .createHmac('sha256', getServerWatermarkKey())
    .update(`wm:${shortTag}`)
    .digest('hex')
    .slice(0, 6);
  const payload = `${ZW_START}${encodeHexToZeroWidth(`${shortTag}${sig}`)}${ZW_END}`;

  // Insert gracefully after the first sentence punctuation or paragraph break
  const idx = text.search(/[.!?]\s+|\n/);
  if (idx > 8 && idx < text.length - 4) {
    const insertAt = idx + 1;
    return `${text.slice(0, insertAt)}${payload}${text.slice(insertAt)}`;
  }
  return `${text}${payload}`;
}

export async function detectWatermarkedTextSource(
  text: string,
  currentOrganizationId: string,
): Promise<{ detected: boolean; sourceOrgId: string | null }> {
  if (!text || !text.includes(ZW_START)) {
    return { detected: false, sourceOrgId: null };
  }
  const state = await ensureStateLoaded();
  if (!state.config.watermarkingEnabled) {
    return { detected: false, sourceOrgId: null };
  }

  let searchIdx = 0;
  while (searchIdx < text.length) {
    const start = text.indexOf(ZW_START, searchIdx);
    if (start === -1) break;
    const end = text.indexOf(ZW_END, start + ZW_START.length);
    if (end === -1) break;
    const body = text.slice(start + ZW_START.length, end);
    const decoded = decodeZeroWidthToHex(body);
    if (decoded.length === 12) {
      const shortTag = decoded.slice(0, 6);
      const sig = decoded.slice(6, 12);
      const expectedSig = crypto
        .createHmac('sha256', getServerWatermarkKey())
        .update(`wm:${shortTag}`)
        .digest('hex')
        .slice(0, 6);
      if (sig === expectedSig) {
        const sourceOrgId = state.orgShortCodeMap[shortTag] || null;
        if (sourceOrgId && sourceOrgId !== currentOrganizationId) {
          return { detected: true, sourceOrgId };
        }
      }
    }
    searchIdx = end + ZW_END.length;
  }

  return { detected: false, sourceOrgId: null };
}

// ==================== SEMANTIC DNA & SIMHASH HELPERS ====================

const STOP_WORDS = new Set([
  'pour',
  'avec',
  'dans',
  'cette',
  'sont',
  'mais',
  'donc',
  'vous',
  'nous',
  'elle',
  'elles',
  'il',
  'ils',
  'faire',
  'avoir',
  'etre',
  'plus',
  'tout',
  'tous',
  'bien',
  'comme',
  'tres',
  'sans',
  'sous',
  'sur',
  'par',
  'les',
  'des',
  'une',
  'aux',
  'mon',
  'ton',
  'son',
  'votre',
  'notre',
  'leurs',
  'this',
  'that',
  'with',
  'from',
  'have',
  'will',
  'your',
  'about',
  'bonjour',
  'merci',
  'salut',
]);

function normalizeTextForFingerprint(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^a-z0-9@._/:-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSignificantTokens(raw: string): string[] {
  const norm = normalizeTextForFingerprint(raw);
  const words = norm
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  return Array.from(new Set(words)).slice(0, 64);
}

function computeSimHashHex(tokens: string[]): string {
  if (tokens.length === 0) return '0000000000000000';
  const weights = new Array<number>(64).fill(0);
  for (const tok of tokens) {
    const h = crypto.createHash('md5').update(tok).digest();
    for (let bit = 0; bit < 64; bit += 1) {
      const byteVal = h[Math.floor(bit / 8)];
      const isSet = (byteVal & (1 << (bit % 8))) !== 0;
      weights[bit] += isSet ? 1 : -1;
    }
  }
  let outHex = '';
  for (let nibbleIdx = 0; nibbleIdx < 16; nibbleIdx += 1) {
    let nibble = 0;
    for (let b = 0; b < 4; b += 1) {
      const bitIdx = nibbleIdx * 4 + b;
      if (weights[bitIdx] > 0) nibble |= 1 << b;
    }
    outHex += nibble.toString(16);
  }
  return outHex;
}

function hammingDistanceHex(a: string, b: string): number {
  if (!a || !b || a.length !== b.length) return 64;
  let dist = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    dist +=
      (x & 1) + ((x >> 1) & 1) + ((x >> 2) & 1) + ((x >> 3) & 1);
  }
  return dist;
}

function jaccardOverlap(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  let inter = 0;
  for (const x of a) {
    if (setB.has(x)) inter += 1;
  }
  const union = new Set([...a, ...b]).size;
  return union > 0 ? inter / union : 0;
}

function isPedagogicalSignalContext(input: {
  interactionMode?: string | null;
  roleTitle?: string | null;
  sector?: string | null;
  text?: string | null;
}): boolean {
  if (
    input.interactionMode === 'tutor_pedagogical' ||
    input.interactionMode === 'teacher_assistant'
  ) {
    return true;
  }
  const combined = normalizeTextForFingerprint(
    `${input.roleTitle || ''} ${input.sector || ''} ${(input.text || '').slice(0, 300)}`,
  );
  return /(repetiteur|scolaire|eleve|etudiant|devoir|cahier|manuel|professeur|enseignant|tutor|homework|classe de |cm1|cm2|6eme|5eme|4eme|3eme|seconde|premiere|terminale|baccalaureat|exercice|cours de maths|cours de physique|francais)/i.test(
    combined,
  );
}

// ==================== CLUSTER & RISK MANAGEMENT ====================

function ensureCluster(state: PersistedAntiAbuseState, clusterId: string): InternalClusterState {
  if (!state.clusters[clusterId]) {
    const now = new Date().toISOString();
    state.clusters[clusterId] = {
      clusterId,
      isWhitelisted: false,
      softDegraded: false,
      phoneStepUpForced: false,
      watermarkRelayHits: 0,
      dailyUsedByDay: {},
      createdAt: now,
      updatedAt: now,
    };
  }
  return state.clusters[clusterId];
}

function ensureOrgState(
  state: PersistedAntiAbuseState,
  input: {
    organizationId: string;
    organizationName?: string;
    userId?: string;
    email?: string;
    planTier?: string;
  },
  ctx: RequestAntiAbuseContext,
): InternalOrgState {
  const existing = state.orgs[input.organizationId];
  const now = new Date().toISOString();
  if (existing) {
    if (input.organizationName) existing.organizationName = input.organizationName;
    if (input.userId) existing.userId = input.userId;
    if (input.email) existing.emailMasked = maskEmail(input.email);
    if (input.planTier) existing.planTier = input.planTier;
    if (ctx.deviceHash && !existing.deviceHashes.includes(ctx.deviceHash)) {
      existing.deviceHashes = [...existing.deviceHashes, ctx.deviceHash].slice(-12);
    }
    if (ctx.anchorToken && !existing.anchorTokens.includes(ctx.anchorToken)) {
      existing.anchorTokens = [...existing.anchorTokens, ctx.anchorToken].slice(-12);
    }
    if (ctx.ipSubnet && !existing.ipSubnets.includes(ctx.ipSubnet)) {
      existing.ipSubnets = [...existing.ipSubnets, ctx.ipSubnet].slice(-12);
    }
    if (ctx.ipAddress && ctx.ipAddress !== '0.0.0.0') {
      existing.lastIpMasked = maskIp(ctx.ipAddress);
    }
    if (ctx.asnType !== 'unknown') {
      existing.lastAsnType = ctx.asnType;
    }
    existing.updatedAt = now;
    ensureCluster(state, existing.clusterId);
    return existing;
  }

  const clusterId = `cl-${input.organizationId.slice(0, 8)}-${crypto.randomUUID().slice(0, 6)}`;
  ensureCluster(state, clusterId);

  const shortTag = computeShortOrgTag(input.organizationId);
  state.orgShortCodeMap[shortTag] = input.organizationId;

  const created: InternalOrgState = {
    organizationId: input.organizationId,
    organizationName: input.organizationName || 'Espace Découverte',
    userId: input.userId || 'unknown',
    emailMasked: input.email ? maskEmail(input.email) : '***',
    planTier: input.planTier || 'free',
    clusterId,
    deviceHashes: ctx.deviceHash ? [ctx.deviceHash] : [],
    anchorTokens: ctx.anchorToken ? [ctx.anchorToken] : [],
    ipSubnets: ctx.ipSubnet ? [ctx.ipSubnet] : [],
    lastIpMasked: ctx.ipAddress ? maskIp(ctx.ipAddress) : null,
    lastAsnType: ctx.asnType,
    phoneVerified: false,
    phoneHash: null,
    phoneHashMasked: null,
    forcedPhoneStepUp: false,
    forcedSoftDegrade: false,
    pedagogicalCohortExemptions: 0,
    dailyHits: {},
    signals: [],
    enterpriseDnaSimHash: null,
    enterpriseDnaTokens: [],
    isPedagogicalOrg: false,
    recentChatTurnsCount: 0,
    recentEntityTokens: [],
    lastSaturatedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  state.orgs[input.organizationId] = created;
  schedulePersist();
  return created;
}

function sharesHardwareIdentity(a: InternalOrgState, b: InternalOrgState): boolean {
  const hashOverlap = a.deviceHashes.some((h) => h && !h.startsWith('ua-') && b.deviceHashes.includes(h));
  const anchorOverlap = a.anchorTokens.some((t) => t && !t.startsWith('anon-') && b.anchorTokens.includes(t));
  return hashOverlap || anchorOverlap;
}

function mergeClusters(
  state: PersistedAntiAbuseState,
  sourceOrgId: string,
  targetOrgId: string,
): string {
  const orgA = state.orgs[sourceOrgId];
  const orgB = state.orgs[targetOrgId];
  if (!orgA || !orgB) return orgB?.clusterId || orgA?.clusterId || '';
  if (orgA.clusterId === orgB.clusterId) return orgA.clusterId;

  const targetClusterId = orgA.clusterId;
  const oldClusterId = orgB.clusterId;
  const targetCl = ensureCluster(state, targetClusterId);
  const oldCl = state.clusters[oldClusterId];

  for (const org of Object.values(state.orgs)) {
    if (org.clusterId === oldClusterId) {
      org.clusterId = targetClusterId;
    }
  }

  if (oldCl) {
    targetCl.isWhitelisted = targetCl.isWhitelisted || oldCl.isWhitelisted;
    targetCl.softDegraded = targetCl.softDegraded || oldCl.softDegraded;
    targetCl.phoneStepUpForced = targetCl.phoneStepUpForced || oldCl.phoneStepUpForced;
    targetCl.watermarkRelayHits += oldCl.watermarkRelayHits;
    for (const [dKey, count] of Object.entries(oldCl.dailyUsedByDay)) {
      targetCl.dailyUsedByDay[dKey] = (targetCl.dailyUsedByDay[dKey] || 0) + count;
    }
    delete state.clusters[oldClusterId];
  }
  targetCl.updatedAt = new Date().toISOString();
  schedulePersist();
  return targetClusterId;
}

function addSignalToOrg(
  org: InternalOrgState,
  signal: Omit<AntiAbuseSignalEvidence, 'detectedAt'>,
): void {
  const existingIdx = org.signals.findIndex(
    (s) => s.source === signal.source && s.relatedOrgId === signal.relatedOrgId,
  );
  const entry: AntiAbuseSignalEvidence = {
    ...signal,
    detectedAt: new Date().toISOString(),
  };
  if (existingIdx >= 0) {
    org.signals[existingIdx] = entry;
  } else {
    org.signals = [entry, ...org.signals].slice(0, 20);
  }
  org.updatedAt = entry.detectedAt;
}

function computeRiskScoreForOrg(
  state: PersistedAntiAbuseState,
  org: InternalOrgState,
): { riskScore: number; trustScore: number; riskLevel: AntiAbuseRiskLevel } {
  const cluster = ensureCluster(state, org.clusterId);
  if (cluster.isWhitelisted || org.planTier !== 'free') {
    return { riskScore: 0, trustScore: 100, riskLevel: 'low' };
  }

  let raw = org.signals.reduce((sum, s) => sum + Number(s.weight || 0), 0);
  if (org.lastAsnType === 'vpn_datacenter' && !org.signals.some((s) => s.source === 'ip_asn_vpn')) {
    raw += 22;
  }

  // Phone verification with Twilio grants strong trust relief unless severe abuse flags exist
  if (org.phoneVerified) {
    raw = Math.max(0, raw - 45);
  }
  if (org.forcedPhoneStepUp && !org.phoneVerified) {
    raw = Math.max(raw, state.config.stepUpRiskThreshold);
  }

  const riskScore = Math.max(0, Math.min(100, Math.round(raw)));
  const trustScore = Math.max(0, 100 - riskScore);
  const riskLevel: AntiAbuseRiskLevel =
    riskScore >= 75 ? 'critical' : riskScore >= 55 ? 'high' : riskScore >= 30 ? 'medium' : 'low';
  return { riskScore, trustScore, riskLevel };
}

function evaluateDeviceAndSubnetLinks(
  state: PersistedAntiAbuseState,
  currentOrg: InternalOrgState,
  ctx: RequestAntiAbuseContext,
): void {
  const isWeakDeviceHash = ctx.deviceHash.startsWith('ua-');
  const isWeakAnchor = ctx.anchorToken.startsWith('anon-');

  let sameSubnetOtherFreeOrgs = 0;

  for (const other of Object.values(state.orgs)) {
    if (other.organizationId === currentOrg.organizationId) continue;
    if (other.planTier !== 'free') continue;
    const otherCluster = ensureCluster(state, other.clusterId);
    if (otherCluster.isWhitelisted) continue;

    if (!isWeakAnchor && other.anchorTokens.includes(ctx.anchorToken)) {
      mergeClusters(state, other.organizationId, currentOrg.organizationId);
      addSignalToOrg(currentOrg, {
        source: 'storage_anchor',
        label: 'Jeton persistant navigateur partagé',
        weight: 45,
        detail: `Même ancre de stockage (IndexedDB/Cache/LocalStorage) détectée avec l’espace « ${other.organizationName} ».`,
        relatedOrgId: other.organizationId,
      });
    } else if (!isWeakDeviceHash && other.deviceHashes.includes(ctx.deviceHash)) {
      mergeClusters(state, other.organizationId, currentOrg.organizationId);
      addSignalToOrg(currentOrg, {
        source: 'device_hash',
        label: 'Empreinte matérielle identique (GPU/Canvas)',
        weight: 38,
        detail: `Même signature matérielle GPU/écran détectée avec « ${other.organizationName} ».`,
        relatedOrgId: other.organizationId,
      });
    }

    if (ctx.ipSubnet !== 'unknown' && other.ipSubnets.includes(ctx.ipSubnet)) {
      sameSubnetOtherFreeOrgs += 1;
    }
  }

  if (ctx.asnType === 'vpn_datacenter') {
    addSignalToOrg(currentOrg, {
      source: 'ip_asn_vpn',
      label: 'Réseau VPN / Proxy / Datacenter',
      weight: 25,
      detail: `Connexion via proxy/datacenter détectée (${maskIp(ctx.ipAddress)}).`,
    });
  }

  // Subnet velocity only triggers when >= 4 free orgs come from the same /24 subnet (protects normal families/2 parents)
  if (sameSubnetOtherFreeOrgs >= 4) {
    addSignalToOrg(currentOrg, {
      source: 'subnet_velocity',
      label: 'Affluence élevée sur sous-réseau',
      weight: 20,
      detail: `${sameSubnetOtherFreeOrgs + 1} espaces gratuits actifs sur le même sous-réseau ${ctx.ipSubnet}.`,
    });
  }
}

// ==================== PUBLIC HOOKS FOR GENIIS SERVICES ====================

export async function recordOrganizationOrRoleDna(input: {
  organizationId: string;
  organizationName?: string;
  userId?: string;
  email?: string;
  planTier?: string;
  sector?: string;
  country?: string;
  roleTitle?: string;
  interactionMode?: string;
  userInstructions?: string;
  specificContextText?: string;
}): Promise<void> {
  const state = await ensureStateLoaded();
  if (!state.config.enabled) return;

  const ctx = getRequestAntiAbuseContext();
  const org = ensureOrgState(state, input, ctx);
  evaluateDeviceAndSubnetLinks(state, org, ctx);

  if (input.roleTitle || input.sector || input.userInstructions || input.specificContextText) {
    const isPed = isPedagogicalSignalContext({
      interactionMode: input.interactionMode,
      roleTitle: input.roleTitle,
      sector: input.sector,
      text: `${input.userInstructions || ''} ${input.specificContextText || ''}`,
    });
    if (isPed) org.isPedagogicalOrg = true;

    const dnaRaw = `${input.organizationName || org.organizationName} ${input.sector || ''} ${input.country || ''} ${input.roleTitle || ''} ${input.userInstructions || ''} ${input.specificContextText || ''}`;
    const tokens = extractSignificantTokens(dnaRaw);
    if (tokens.length >= 3 && state.config.semanticDnaEnabled) {
      const simHash = computeSimHashHex(tokens);
      org.enterpriseDnaSimHash = simHash;
      org.enterpriseDnaTokens = tokens;

      // Compare against recent non-whitelisted free orgs
      for (const other of Object.values(state.orgs)) {
        if (other.organizationId === org.organizationId || other.planTier !== 'free') continue;
        if (!other.enterpriseDnaSimHash) continue;
        const otherCl = ensureCluster(state, other.clusterId);
        if (otherCl.isWhitelisted) continue;

        const sameDevice = sharesHardwareIdentity(org, other);
        const bothPedagogical =
          state.config.pedagogicalCohortExemptionEnabled &&
          (isPed || other.isPedagogicalOrg);

        // ZERO-FALSE-POSITIVE PARENTS/SCHOOL GATE:
        // Two parents from the same school/class on distinct devices MUST NOT be linked!
        if (bothPedagogical && !sameDevice) {
          org.pedagogicalCohortExemptions += 1;
          const dKey = getDayKey();
          state.statsCounters.pedagogicalExemptionsByDay[dKey] =
            (state.statsCounters.pedagogicalExemptionsByDay[dKey] || 0) + 1;
          continue;
        }

        const dist = hammingDistanceHex(simHash, other.enterpriseDnaSimHash);
        const overlap = jaccardOverlap(tokens, other.enterpriseDnaTokens);
        if ((dist <= 10 || overlap >= 0.58) && (sameDevice || !bothPedagogical)) {
          mergeClusters(state, other.organizationId, org.organizationId);
          addSignalToOrg(org, {
            source: 'enterprise_dna',
            label: 'ADN Entreprise / Poste quasi identique',
            weight: sameDevice ? 30 : 25,
            detail: `Configuration métier/instructions très proche de « ${other.organizationName} » (distance ${dist}, recouvrement ${Math.round(overlap * 100)}%).`,
            relatedOrgId: other.organizationId,
          });
        }
      }
    }
  }

  schedulePersist();
}

export async function inspectDeskTurnAntiAbuse(input: {
  organizationId: string;
  organizationName?: string;
  userId?: string;
  email?: string;
  planTier?: string;
  interactionMode?: string;
  agentRole?: string;
  messageText: string;
  attachmentChecksums?: Array<{ filename: string; sha256: string; mimeType?: string }>;
}): Promise<{
  watermarkSourceOrgId: string | null;
  pedagogicalCohortExempted: boolean;
}> {
  const state = await ensureStateLoaded();
  if (!state.config.enabled) {
    return { watermarkSourceOrgId: null, pedagogicalCohortExempted: false };
  }

  const ctx = getRequestAntiAbuseContext();
  const org = ensureOrgState(
    state,
    {
      organizationId: input.organizationId,
      organizationName: input.organizationName,
      userId: input.userId,
      email: input.email,
      planTier: input.planTier || 'free',
    },
    ctx,
  );
  evaluateDeviceAndSubnetLinks(state, org, ctx);

  let watermarkSourceOrgId: string | null = null;
  let pedagogicalCohortExempted = false;
  const isPedagogical = isPedagogicalSignalContext({
    interactionMode: input.interactionMode,
    roleTitle: input.agentRole,
    text: input.messageText,
  });
  if (isPedagogical) org.isPedagogicalOrg = true;

  // 1) Zero-Width Invisible Watermark Relay Check (Unconditional Proof of Cross-Account Relay)
  const wmCheck = await detectWatermarkedTextSource(input.messageText, input.organizationId);
  if (wmCheck.detected && wmCheck.sourceOrgId) {
    watermarkSourceOrgId = wmCheck.sourceOrgId;
    const sourceOrg = state.orgs[wmCheck.sourceOrgId];
    mergeClusters(state, wmCheck.sourceOrgId, input.organizationId);
    const cl = ensureCluster(state, org.clusterId);
    cl.watermarkRelayHits += 1;
    state.statsCounters.watermarkRelayDetections += 1;
    addSignalToOrg(org, {
      source: 'watermark_relay',
      label: 'Relais de texte filigrané détecté',
      weight: 58,
      detail: `Texte généré sur l’espace « ${sourceOrg?.organizationName || wmCheck.sourceOrgId} » recollé ici pour poursuivre le travail.`,
      relatedOrgId: wmCheck.sourceOrgId,
    });
  }

  const rt = getRuntimeStore();
  const nowMs = Date.now();
  const window72hMs = 72 * 3600_000;
  rt.recentFiles = rt.recentFiles.filter((f) => nowMs - f.createdAtMs <= window72hMs);
  rt.recentChats = rt.recentChats.filter((c) => nowMs - c.createdAtMs <= window72hMs);

  // 2) Attachment SHA-256 Check with Parents/School Zero-False-Positive Protection
  for (const att of input.attachmentChecksums || []) {
    if (!att.sha256) continue;
    const matched = rt.recentFiles.find(
      (f) => f.sha256 === att.sha256 && f.organizationId !== input.organizationId,
    );
    if (matched) {
      const otherOrg = state.orgs[matched.organizationId];
      const sameHardware =
        matched.deviceHashes.includes(ctx.deviceHash) ||
        matched.anchorTokens.includes(ctx.anchorToken) ||
        (otherOrg ? sharesHardwareIdentity(org, otherOrg) : false);
      const bothPedagogical =
        state.config.pedagogicalCohortExemptionEnabled && (isPedagogical || matched.isPedagogical);

      if (bothPedagogical && !sameHardware && ctx.asnType !== 'vpn_datacenter') {
        // 2 parents from the same class / school on different phones -> EXEMPTED!
        pedagogicalCohortExempted = true;
        org.pedagogicalCohortExemptions += 1;
        const dKey = getDayKey();
        state.statsCounters.pedagogicalExemptionsByDay[dKey] =
          (state.statsCounters.pedagogicalExemptionsByDay[dKey] || 0) + 1;
      } else if (sameHardware || ctx.asnType === 'vpn_datacenter' || !bothPedagogical) {
        mergeClusters(state, matched.organizationId, input.organizationId);
        addSignalToOrg(org, {
          source: 'file_sha256',
          label: 'Pièce jointe strictement identique (SHA-256)',
          weight: sameHardware ? 35 : 28,
          detail: `Fichier « ${att.filename} » (SHA-256 identique) déjà soumis sur « ${otherOrg?.organizationName || matched.organizationId} ».`,
          relatedOrgId: matched.organizationId,
        });
      }
    }

    rt.recentFiles.push({
      sha256: att.sha256,
      organizationId: input.organizationId,
      isPedagogical,
      deviceHashes: org.deviceHashes,
      anchorTokens: org.anchorTokens,
      createdAtMs: nowMs,
    });
  }

  // 3) Chat Continuity Detection on first 3 turns of a free conversation
  org.recentChatTurnsCount += 1;
  if (state.config.semanticDnaEnabled && org.recentChatTurnsCount <= 4 && input.messageText.trim().length >= 16) {
    const tokens = extractSignificantTokens(input.messageText);
    const simHash = computeSimHashHex(tokens);
    const isResumptionCue =
      /(suite de|on continue|reprendre|comme convenu|voici le contexte|corrige ce|suite du travail|precedent|continuons)/i.test(
        normalizeTextForFingerprint(input.messageText),
      );

    for (const prevChat of rt.recentChats) {
      if (prevChat.organizationId === input.organizationId) continue;
      const otherOrg = state.orgs[prevChat.organizationId];
      if (!otherOrg || otherOrg.planTier !== 'free') continue;
      const otherCl = ensureCluster(state, otherOrg.clusterId);
      if (otherCl.isWhitelisted) continue;

      const sameHardware =
        prevChat.deviceHashes.includes(ctx.deviceHash) ||
        prevChat.anchorTokens.includes(ctx.anchorToken) ||
        sharesHardwareIdentity(org, otherOrg);
      const bothPedagogical =
        state.config.pedagogicalCohortExemptionEnabled && (isPedagogical || prevChat.isPedagogical);

      if (bothPedagogical && !sameHardware) {
        pedagogicalCohortExempted = true;
        org.pedagogicalCohortExemptions += 1;
        const dKey = getDayKey();
        state.statsCounters.pedagogicalExemptionsByDay[dKey] =
          (state.statsCounters.pedagogicalExemptionsByDay[dKey] || 0) + 1;
        continue;
      }

      const dist = hammingDistanceHex(simHash, prevChat.simHash);
      const overlap = jaccardOverlap(tokens, prevChat.entities);
      if ((dist <= 11 || overlap >= 0.5) && (sameHardware || isResumptionCue || overlap >= 0.65)) {
        mergeClusters(state, prevChat.organizationId, input.organizationId);
        addSignalToOrg(org, {
          source: 'chat_continuity',
          label: 'Continuité logique de conversation détectée',
          weight: isResumptionCue ? 34 : 26,
          detail: `Reprise des mêmes entités/sujets que sur l’espace « ${otherOrg.organizationName} » (similarité ${Math.round(overlap * 100)}%).`,
          relatedOrgId: prevChat.organizationId,
        });
        break;
      }
    }

    rt.recentChats.push({
      organizationId: input.organizationId,
      simHash,
      entities: tokens,
      isPedagogical,
      isResumptionCue,
      deviceHashes: org.deviceHashes,
      anchorTokens: org.anchorTokens,
      createdAtMs: nowMs,
    });
  }

  schedulePersist();
  return { watermarkSourceOrgId, pedagogicalCohortExempted };
}

export async function getOrgAntiAbuseSnapshot(input: {
  organizationId: string;
  userDailyUsed: number;
  userDailyCap: number;
  planTier?: string;
}): Promise<{
  riskScore: number;
  trustScore: number;
  riskLevel: AntiAbuseRiskLevel;
  clusterId: string;
  phoneVerified: boolean;
  phoneStepUpRequired: boolean;
  phoneStepUpReason: string | null;
  softDegraded: boolean;
  shadowThrottled: boolean;
  clusterEffectiveUsed: number;
  clusterEffectiveCap: number;
}> {
  const state = await ensureStateLoaded();
  const ctx = getRequestAntiAbuseContext();
  const org = ensureOrgState(
    state,
    { organizationId: input.organizationId, planTier: input.planTier || 'free' },
    ctx,
  );
  const cluster = ensureCluster(state, org.clusterId);
  const dayKey = getDayKey();

  const { riskScore, trustScore, riskLevel } = computeRiskScoreForOrg(state, org);

  const phoneStepUpRequired = Boolean(
    state.config.enabled &&
      state.config.twilioStepUpEnabled &&
      !cluster.isWhitelisted &&
      org.planTier === 'free' &&
      !org.phoneVerified &&
      (riskScore >= state.config.stepUpRiskThreshold || org.forcedPhoneStepUp || cluster.phoneStepUpForced),
  );

  const phoneStepUpReason = phoneStepUpRequired
    ? 'Activité inhabituelle ou multi-sessions détectée sur votre environnement gratuit : confirmez votre numéro mobile par SMS (Twilio) pour sécuriser votre accès Découverte.'
    : null;

  const softDegraded = Boolean(
    state.config.enabled &&
      !cluster.isWhitelisted &&
      org.planTier === 'free' &&
      !org.phoneVerified &&
      (riskScore >= state.config.shadowThrottleRiskThreshold ||
        org.forcedSoftDegrade ||
        cluster.softDegraded),
  );

  const linkedOrgs = Object.values(state.orgs).filter((o) => o.clusterId === org.clusterId);
  const isSharedCluster = !cluster.isWhitelisted && state.config.shadowThrottlingEnabled && linkedOrgs.length > 1;
  const clusterDailyUsed = isSharedCluster
    ? Math.max(input.userDailyUsed, Number(cluster.dailyUsedByDay[dayKey] || 0))
    : input.userDailyUsed;
  const clusterEffectiveCap = input.userDailyCap;

  return {
    riskScore,
    trustScore,
    riskLevel,
    clusterId: org.clusterId,
    phoneVerified: org.phoneVerified,
    phoneStepUpRequired,
    phoneStepUpReason,
    softDegraded,
    shadowThrottled: isSharedCluster && clusterDailyUsed > input.userDailyUsed,
    clusterEffectiveUsed: clusterDailyUsed,
    clusterEffectiveCap,
  };
}

export async function enforceAndConsumeFreePoolAntiAbuseGate(input: {
  organizationId: string;
  userId?: string;
  prompt: string;
  agentRole?: string | null;
  dailyCap: number;
  orgDailyUsedBefore: number;
}): Promise<{
  softDegraded: boolean;
  preferLightweight: boolean;
  clusterUsed: number;
  clusterCap: number;
}> {
  const state = await ensureStateLoaded();
  if (!state.config.enabled) {
    return {
      softDegraded: false,
      preferLightweight: false,
      clusterUsed: input.orgDailyUsedBefore + 1,
      clusterCap: input.dailyCap,
    };
  }

  const ctx = getRequestAntiAbuseContext();
  const org = ensureOrgState(
    state,
    { organizationId: input.organizationId, userId: input.userId, planTier: 'free' },
    ctx,
  );
  evaluateDeviceAndSubnetLinks(state, org, ctx);

  // Also check watermark directly inside raw prompt if called outside agentDesk (e.g. missions/expansion)
  const wmCheck = await detectWatermarkedTextSource(input.prompt, input.organizationId);
  if (wmCheck.detected && wmCheck.sourceOrgId) {
    const srcOrg = state.orgs[wmCheck.sourceOrgId];
    mergeClusters(state, wmCheck.sourceOrgId, input.organizationId);
    const cl = ensureCluster(state, org.clusterId);
    cl.watermarkRelayHits += 1;
    state.statsCounters.watermarkRelayDetections += 1;
    addSignalToOrg(org, {
      source: 'watermark_relay',
      label: 'Relais de texte filigrané détecté',
      weight: 58,
      detail: `Copie-coller issu de « ${srcOrg?.organizationName || wmCheck.sourceOrgId} » intercepté avant exécution.`,
      relatedOrgId: wmCheck.sourceOrgId,
    });
  }

  const cluster = ensureCluster(state, org.clusterId);
  const dayKey = getDayKey();
  const snap = await getOrgAntiAbuseSnapshot({
    organizationId: input.organizationId,
    userDailyUsed: input.orgDailyUsedBefore,
    userDailyCap: input.dailyCap,
    planTier: 'free',
  });

  // 1) Step-Up Twilio Phone OTP Gate (triggered ONLY when Risk >= threshold)
  if (snap.phoneStepUpRequired) {
    const err = new Error(
      'PHONE_STEPUP_REQUIRED: Pour préserver la gratuité du moteur Découverte, vérifiez votre numéro mobile par SMS (code unique Twilio) ou passez au Pass Journée 24h.',
    ) as Error & { code?: string };
    err.code = 'PHONE_STEPUP_REQUIRED';
    throw err;
  }

  // 2) Shadow Throttling: Invisible Shared Quota Pool across Cluster
  const linkedOrgsCount = Object.values(state.orgs).filter((o) => o.clusterId === org.clusterId).length;
  if (
    state.config.shadowThrottlingEnabled &&
    !cluster.isWhitelisted &&
    input.dailyCap > 0 &&
    linkedOrgsCount > 1
  ) {
    const prevClusterUsed = Math.max(
      input.orgDailyUsedBefore,
      Number(cluster.dailyUsedByDay[dayKey] || 0),
    );
    if (prevClusterUsed + 1 > input.dailyCap) {
      state.statsCounters.shadowThrottledRequestsByDay[dayKey] =
        (state.statsCounters.shadowThrottledRequestsByDay[dayKey] || 0) + 1;
      schedulePersist();
      throw new Error(
        `Capacité gratuite journalière atteinte sur votre environnement (${input.dailyCap} requêtes/jour). Revenez demain, activez un Pass Journée 24h ou achetez des crédits pour un modèle précis.`,
      );
    }
    cluster.dailyUsedByDay[dayKey] = prevClusterUsed + 1;
  } else {
    cluster.dailyUsedByDay[dayKey] = Math.max(
      Number(cluster.dailyUsedByDay[dayKey] || 0) + 1,
      input.orgDailyUsedBefore + 1,
    );
  }

  if (org.lastSaturatedAt === null && input.dailyCap > 0 && cluster.dailyUsedByDay[dayKey] >= input.dailyCap) {
    org.lastSaturatedAt = new Date().toISOString();
  }
  org.dailyHits[dayKey] = (org.dailyHits[dayKey] || 0) + 1;
  schedulePersist();

  return {
    softDegraded: snap.softDegraded,
    preferLightweight: snap.softDegraded,
    clusterUsed: cluster.dailyUsedByDay[dayKey] || 1,
    clusterCap: input.dailyCap,
  };
}

// ==================== TWILIO PHONE OTP STEP-UP ====================

export async function triggerFreeTierPhoneOtpRequest(input: {
  organizationId: string;
  userId: string;
  phoneNumber: string;
}) {
  const state = await ensureStateLoaded();
  const ctx = getRequestAntiAbuseContext();
  ensureOrgState(state, { organizationId: input.organizationId, userId: input.userId }, ctx);

  return requestTwilioPhoneOtp({
    organizationId: input.organizationId,
    userId: input.userId,
    rawPhoneNumber: input.phoneNumber,
    deviceHash: ctx.deviceHash,
    ipAddress: ctx.ipAddress,
    blockVoipNumbers: state.config.blockVoipNumbers,
    maxSmsPerDevicePer24h: state.config.maxSmsPerDevicePer24h,
  });
}

export async function verifyFreeTierPhoneOtpChallenge(input: {
  organizationId: string;
  challengeId: string;
  code: string;
  phoneNumber?: string;
}): Promise<{
  verified: boolean;
  maskedPhone: string;
  phoneSharedDetected: boolean;
  message: string;
}> {
  const state = await ensureStateLoaded();
  const ctx = getRequestAntiAbuseContext();
  const org = ensureOrgState(state, { organizationId: input.organizationId }, ctx);

  const res = await verifyTwilioPhoneOtp({
    organizationId: input.organizationId,
    challengeId: input.challengeId,
    code: input.code,
    rawPhoneNumber: input.phoneNumber,
  });

  // Check if another active Free org already claimed this exact phoneHash
  const otherOrgsWithPhone = Object.values(state.orgs).filter(
    (o) =>
      o.organizationId !== input.organizationId &&
      o.planTier === 'free' &&
      o.phoneVerified &&
      o.phoneHash === res.phoneHash,
  );

  const maxPerPhone = Math.max(1, Number(state.config.maxAccountsPerVerifiedPhone || 1));
  if (otherOrgsWithPhone.length >= maxPerPhone) {
    const primary = otherOrgsWithPhone[0];
    mergeClusters(state, primary.organizationId, input.organizationId);
    addSignalToOrg(org, {
      source: 'phone_otp_shared',
      label: 'Numéro mobile déjà utilisé sur un autre compte gratuit',
      weight: 45,
      detail: `Le numéro ${res.maskedPhone} est déjà associé à l’espace « ${primary.organizationName} ».`,
      relatedOrgId: primary.organizationId,
    });
    const cl = ensureCluster(state, org.clusterId);
    cl.softDegraded = true;
    await persistNow();
    throw new Error(
      `Ce numéro mobile (${res.maskedPhone}) est déjà lié à un autre espace Découverte actif. Utilisez votre espace existant ou activez un Pass Journée 24h.`,
    );
  }

  org.phoneVerified = true;
  org.phoneHash = res.phoneHash;
  org.phoneHashMasked = res.maskedPhone;
  org.forcedPhoneStepUp = false;
  org.forcedSoftDegrade = false;

  const cl = ensureCluster(state, org.clusterId);
  cl.phoneStepUpForced = false;
  cl.softDegraded = false;
  await persistNow();

  return {
    verified: true,
    maskedPhone: res.maskedPhone,
    phoneSharedDetected: false,
    message: `Numéro ${res.maskedPhone} vérifié par SMS Twilio. Votre accès Découverte est débloqué.`,
  };
}

// ==================== SUPER-ADMIN RADAR & ACTIONS ====================

export async function getAdminAntiAbuseRadarPayload(
  defaultDailyCap = 15,
): Promise<AdminAntiAbuseRadarPayload> {
  const [state, twilio] = await Promise.all([ensureStateLoaded(), getTwilioPublicConfig()]);
  const dayKey = getDayKey();

  const assessments: AntiAbuseOrgAssessment[] = [];
  const clusterGroups = new Map<string, InternalOrgState[]>();

  for (const org of Object.values(state.orgs)) {
    const clList = clusterGroups.get(org.clusterId) || [];
    clList.push(org);
    clusterGroups.set(org.clusterId, clList);

    const { riskScore, trustScore, riskLevel } = computeRiskScoreForOrg(state, org);
    const cl = ensureCluster(state, org.clusterId);
    const stepUpRequired = Boolean(
      state.config.enabled &&
        state.config.twilioStepUpEnabled &&
        !cl.isWhitelisted &&
        org.planTier === 'free' &&
        !org.phoneVerified &&
        (riskScore >= state.config.stepUpRiskThreshold || org.forcedPhoneStepUp || cl.phoneStepUpForced),
    );
    const softDegraded = Boolean(
      state.config.enabled &&
        !cl.isWhitelisted &&
        org.planTier === 'free' &&
        !org.phoneVerified &&
        (riskScore >= state.config.shadowThrottleRiskThreshold || org.forcedSoftDegrade || cl.softDegraded),
    );

    assessments.push({
      organizationId: org.organizationId,
      organizationName: org.organizationName,
      userId: org.userId,
      emailMasked: org.emailMasked,
      planTier: org.planTier,
      trustScore,
      riskScore,
      riskLevel,
      clusterId: org.clusterId,
      phoneVerified: org.phoneVerified,
      phoneHashMasked: org.phoneHashMasked,
      stepUpRequired,
      stepUpReason: stepUpRequired ? 'Seuil de risque dépassé -> SMS Twilio requis' : null,
      shadowThrottled: clList.length > 1 && !cl.isWhitelisted,
      softDegraded,
      pedagogicalCohortExemptions: org.pedagogicalCohortExemptions,
      signals: org.signals,
      deviceHashesCount: org.deviceHashes.length,
      lastIpMasked: org.lastIpMasked,
      lastAsnType: org.lastAsnType,
      updatedAt: org.updatedAt,
    });
  }

  const clusters: AntiAbuseClusterRecord[] = [];
  for (const [clusterId, members] of clusterGroups.entries()) {
    const cl = ensureCluster(state, clusterId);
    const memberAssessments = assessments.filter((a) => a.clusterId === clusterId);
    const maxRisk = memberAssessments.reduce((m, a) => Math.max(m, a.riskScore), 0);
    const riskLevel: AntiAbuseRiskLevel =
      maxRisk >= 75 ? 'critical' : maxRisk >= 55 ? 'high' : maxRisk >= 30 ? 'medium' : 'low';
    const allSources = Array.from(
      new Set(members.flatMap((m) => m.signals.map((s) => s.source))),
    ) as AntiAbuseSignalSource[];
    const topSignal = members.flatMap((m) => m.signals).sort((a, b) => b.weight - a.weight)[0];

    clusters.push({
      clusterId,
      riskScore: cl.isWhitelisted ? 0 : maxRisk,
      riskLevel: cl.isWhitelisted ? 'low' : riskLevel,
      clusterDailyUsed: Number(cl.dailyUsedByDay[dayKey] || 0),
      clusterDailyCap: defaultDailyCap,
      linkedOrgIds: members.map((m) => m.organizationId),
      linkedOrgNames: members.map((m) => m.organizationName),
      linkedEmailsMasked: members.map((m) => m.emailMasked),
      signalSources: allSources,
      topReason: cl.isWhitelisted
        ? cl.whitelistNote || 'Liste blanche École / Entreprise'
        : topSignal?.label || (members.length > 1 ? 'Appareil / Contexte corrélés' : 'Activité normale'),
      isWhitelisted: cl.isWhitelisted,
      whitelistNote: cl.whitelistNote,
      softDegraded: cl.softDegraded || memberAssessments.some((a) => a.softDegraded),
      phoneStepUpForced: cl.phoneStepUpForced,
      phoneVerifiedCount: members.filter((m) => m.phoneVerified).length,
      watermarkRelayHits: cl.watermarkRelayHits,
      pedagogicalCohortExemptions: members.reduce((s, m) => s + m.pedagogicalCohortExemptions, 0),
      createdAt: cl.createdAt,
      updatedAt: cl.updatedAt,
    });
  }

  clusters.sort((a, b) => {
    if (b.linkedOrgIds.length !== a.linkedOrgIds.length) {
      return b.linkedOrgIds.length - a.linkedOrgIds.length;
    }
    return b.riskScore - a.riskScore;
  });
  assessments.sort((a, b) => b.riskScore - a.riskScore);

  return {
    config: state.config,
    twilio,
    stats: {
      monitoredOrgsCount: assessments.length,
      activeClustersCount: clusters.length,
      multiAccountClustersCount: clusters.filter((c) => c.linkedOrgIds.length > 1 && !c.isWhitelisted).length,
      stepUpPendingCount: assessments.filter((a) => a.stepUpRequired).length,
      phoneVerifiedOrgsCount: assessments.filter((a) => a.phoneVerified).length,
      watermarkRelayDetections: state.statsCounters.watermarkRelayDetections,
      shadowThrottledRequestsToday: Number(
        state.statsCounters.shadowThrottledRequestsByDay[dayKey] || 0,
      ),
      pedagogicalCohortExemptionsToday: Number(
        state.statsCounters.pedagogicalExemptionsByDay[dayKey] || 0,
      ),
      whitelistedClustersCount: clusters.filter((c) => c.isWhitelisted).length,
    },
    clusters: clusters.slice(0, 80),
    assessments: assessments.slice(0, 100),
  };
}

export async function updateAntiAbuseGlobalConfig(
  patch: Partial<AntiAbuseGlobalConfig>,
): Promise<AntiAbuseGlobalConfig> {
  const state = await ensureStateLoaded();
  state.config = {
    ...state.config,
    ...(patch.enabled !== undefined ? { enabled: Boolean(patch.enabled) } : {}),
    ...(patch.shadowThrottlingEnabled !== undefined
      ? { shadowThrottlingEnabled: Boolean(patch.shadowThrottlingEnabled) }
      : {}),
    ...(patch.watermarkingEnabled !== undefined
      ? { watermarkingEnabled: Boolean(patch.watermarkingEnabled) }
      : {}),
    ...(patch.semanticDnaEnabled !== undefined
      ? { semanticDnaEnabled: Boolean(patch.semanticDnaEnabled) }
      : {}),
    ...(patch.pedagogicalCohortExemptionEnabled !== undefined
      ? { pedagogicalCohortExemptionEnabled: Boolean(patch.pedagogicalCohortExemptionEnabled) }
      : {}),
    ...(patch.twilioStepUpEnabled !== undefined
      ? { twilioStepUpEnabled: Boolean(patch.twilioStepUpEnabled) }
      : {}),
    ...(patch.blockVoipNumbers !== undefined
      ? { blockVoipNumbers: Boolean(patch.blockVoipNumbers) }
      : {}),
    ...(patch.stepUpRiskThreshold !== undefined
      ? { stepUpRiskThreshold: Math.max(10, Math.min(95, Number(patch.stepUpRiskThreshold))) }
      : {}),
    ...(patch.shadowThrottleRiskThreshold !== undefined
      ? {
          shadowThrottleRiskThreshold: Math.max(
            15,
            Math.min(100, Number(patch.shadowThrottleRiskThreshold)),
          ),
        }
      : {}),
    ...(patch.maxAccountsPerVerifiedPhone !== undefined
      ? { maxAccountsPerVerifiedPhone: Math.max(1, Math.min(10, Number(patch.maxAccountsPerVerifiedPhone))) }
      : {}),
    ...(patch.maxSmsPerDevicePer24h !== undefined
      ? { maxSmsPerDevicePer24h: Math.max(1, Math.min(10, Number(patch.maxSmsPerDevicePer24h))) }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  await persistNow();
  return state.config;
}

export async function applyAdminClusterAction(
  clusterId: string,
  action:
    | 'whitelist'
    | 'unwhitelist'
    | 'require_phone_otp'
    | 'soft_degrade'
    | 'clear_degrade'
    | 'reset_cluster_quota',
  note?: string,
): Promise<AdminAntiAbuseRadarPayload> {
  const state = await ensureStateLoaded();
  const cl = ensureCluster(state, clusterId);
  const members = Object.values(state.orgs).filter((o) => o.clusterId === clusterId);
  const dayKey = getDayKey();

  if (action === 'whitelist') {
    cl.isWhitelisted = true;
    cl.softDegraded = false;
    cl.phoneStepUpForced = false;
    cl.whitelistNote = (note || 'Liste blanche École / Entreprise validée par Admin').trim();
    for (const m of members) {
      m.forcedPhoneStepUp = false;
      m.forcedSoftDegrade = false;
    }
  } else if (action === 'unwhitelist') {
    cl.isWhitelisted = false;
    cl.whitelistNote = '';
  } else if (action === 'require_phone_otp') {
    cl.isWhitelisted = false;
    cl.phoneStepUpForced = true;
    for (const m of members) {
      if (!m.phoneVerified) m.forcedPhoneStepUp = true;
    }
  } else if (action === 'soft_degrade') {
    cl.isWhitelisted = false;
    cl.softDegraded = true;
    for (const m of members) m.forcedSoftDegrade = true;
  } else if (action === 'clear_degrade') {
    cl.softDegraded = false;
    cl.phoneStepUpForced = false;
    for (const m of members) {
      m.forcedSoftDegrade = false;
      m.forcedPhoneStepUp = false;
      m.signals = [];
    }
  } else if (action === 'reset_cluster_quota') {
    cl.dailyUsedByDay[dayKey] = 0;
  }

  cl.updatedAt = new Date().toISOString();
  await persistNow();
  return getAdminAntiAbuseRadarPayload();
}
