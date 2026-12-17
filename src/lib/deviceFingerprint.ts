const STORAGE_ANCHOR_KEY = 'geniis_dev_anchor_v1';
const CACHE_NAME = 'geniis-device-sync-v1';
const CACHE_URL = '/__geniis_device_anchor';
const IDB_NAME = 'geniis_device_db_v1';
const IDB_STORE = 'anchors';

export interface CompactDeviceSignal {
  /** SHA-256 hash of hardware/browser attributes (GPU WebGL, Canvas, screen, timezone, platform). */
  gh: string;
  /** Persistent anchor token replicated across localStorage, IndexedDB, and Cache API. */
  at: string;
  /** Browser timezone identifier. */
  tz: string;
  /** Screen dimensions & DPR hint. */
  scr: string;
}

let cachedSignalPromise: Promise<CompactDeviceSignal> | null = null;
let lastEncodedHeader: string | null = null;

function generateAnchorToken(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32);
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fb-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function readLocalAnchor(): string | null {
  try {
    return window.localStorage?.getItem(STORAGE_ANCHOR_KEY) || null;
  } catch {
    return null;
  }
}

function writeLocalAnchor(token: string): void {
  try {
    window.localStorage?.setItem(STORAGE_ANCHOR_KEY, token);
  } catch {
    // ignore storage quota/privacy restrictions
  }
}

function readIdbAnchor(): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          if (!req.result.objectStoreNames.contains(IDB_STORE)) {
            req.result.createObjectStore(IDB_STORE);
          }
        } catch {
          // ignore
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readonly');
          const getReq = tx.objectStore(IDB_STORE).get('anchor');
          getReq.onsuccess = () => {
            db.close();
            resolve(typeof getReq.result === 'string' ? getReq.result : null);
          };
          getReq.onerror = () => {
            db.close();
            resolve(null);
          };
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function writeIdbAnchor(token: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve();
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          if (!req.result.objectStoreNames.contains(IDB_STORE)) {
            req.result.createObjectStore(IDB_STORE);
          }
        } catch {
          // ignore
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(token, 'anchor');
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            resolve();
          };
        } catch {
          resolve();
        }
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function readCacheAnchor(): Promise<string | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(CACHE_URL);
    if (!match) return null;
    const txt = await match.text();
    return txt.trim() || null;
  } catch {
    return null;
  }
}

async function writeCacheAnchor(token: string): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    const cache = await caches.open(CACHE_NAME);
    await cache.put(CACHE_URL, new Response(token, { headers: { 'Content-Type': 'text/plain' } }));
  } catch {
    // ignore
  }
}

async function resolvePersistentAnchor(): Promise<string> {
  const [fromLocal, fromIdb, fromCache] = await Promise.all([
    Promise.resolve(readLocalAnchor()),
    readIdbAnchor(),
    readCacheAnchor(),
  ]);
  const existing = fromIdb || fromCache || fromLocal;
  const anchor = existing || generateAnchorToken();
  if (fromLocal !== anchor) writeLocalAnchor(anchor);
  if (fromIdb !== anchor) void writeIdbAnchor(anchor);
  if (fromCache !== anchor) void writeCacheAnchor(anchor);
  return anchor;
}

function getWebGlSignature(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as
        | WebGLRenderingContext
        | null;
    if (!gl) return 'no-webgl';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    const renderer = dbg
      ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    return `${String(vendor || '')}::${String(renderer || '')}`;
  } catch {
    return 'webgl-err';
  }
}

function getCanvas2dSignature(): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 220;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no-2d';
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(4, 4, 180, 22);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('Geniis-HW-Probe-2026', 8, 8);
    ctx.strokeStyle = '#10b981';
    ctx.arc(195, 24, 12, 0, Math.PI * 1.5);
    ctx.stroke();
    return canvas.toDataURL().slice(-64);
  } catch {
    return '2d-err';
  }
}

export async function getCompactDeviceSignal(): Promise<CompactDeviceSignal> {
  if (typeof window === 'undefined') {
    return { gh: 'ssr', at: 'ssr', tz: 'UTC', scr: '0x0' };
  }
  if (!cachedSignalPromise) {
    cachedSignalPromise = (async () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const scr = `${window.screen?.width || 0}x${window.screen?.height || 0}x${window.screen?.colorDepth || 24}@${Number(window.devicePixelRatio || 1).toFixed(2)}`;
      const hwParts = [
        getWebGlSignature(),
        getCanvas2dSignature(),
        scr,
        tz,
        navigator.language || '',
        String(navigator.hardwareConcurrency || ''),
        String((navigator as any).deviceMemory || ''),
        navigator.platform || '',
      ].join('|');

      const [gh, at] = await Promise.all([sha256Hex(hwParts), resolvePersistentAnchor()]);
      return { gh, at, tz, scr };
    })();
  }
  return cachedSignalPromise;
}

export async function getEncodedDeviceSignalHeader(): Promise<string | null> {
  if (lastEncodedHeader) return lastEncodedHeader;
  try {
    const sig = await getCompactDeviceSignal();
    const json = JSON.stringify(sig);
    lastEncodedHeader = btoa(unescape(encodeURIComponent(json)));
    return lastEncodedHeader;
  } catch {
    return null;
  }
}
