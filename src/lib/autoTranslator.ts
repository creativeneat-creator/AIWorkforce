import { useEffect } from 'react';
import type { SupportedLanguage } from '../shared/types';

const CACHE_KEY_PREFIX = 'geniis_ui_tr_v2_';
const MAX_LOCAL_CACHE_ENTRIES = 2500;
const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'CODE',
  'PRE',
  'SVG',
  'TEXTAREA',
  'INPUT',
  'KBD',
  'SAMP',
]);
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

const memoryDicts = new Map<SupportedLanguage, Map<string, string>>();
const origTextMap = new WeakMap<Text, string>();
const appliedTextMap = new WeakMap<Text, string>();
const trackedTextNodes = new Set<Text>();

const origAttrMap = new WeakMap<Element, Record<string, string>>();
const appliedAttrMap = new WeakMap<Element, Record<string, string>>();
const trackedAttrElements = new Set<Element>();

const inFlightTexts = new Map<SupportedLanguage, Set<string>>();

function getDict(lang: SupportedLanguage): Map<string, string> {
  let dict = memoryDicts.get(lang);
  if (!dict) {
    dict = new Map<string, string>();
    try {
      const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}${lang}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'string' && v.trim()) dict.set(k, v);
          }
        }
      }
    } catch {
      // ignore storage read error
    }
    memoryDicts.set(lang, dict);
  }
  return dict;
}

function persistDict(lang: SupportedLanguage): void {
  const dict = memoryDicts.get(lang);
  if (!dict) return;
  try {
    const entries = Array.from(dict.entries()).slice(-MAX_LOCAL_CACHE_ENTRIES);
    localStorage.setItem(`${CACHE_KEY_PREFIX}${lang}`, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota errors
  }
}

function shouldSkipText(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 420) return true;
  if (/^[\d\s.,:/+\-–—%€$£¥₩₹₺₫₦₲₵₭₮₱₿()[\]{}|•·°]+$/.test(trimmed)) return true;
  if (/^(https?:\/\/|mailto:|tel:|\/assets\/|#|@)/i.test(trimmed)) return true;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
  if (/^(HALT-[A-Z0-9]+|#[0-9]+|[A-Z0-9_-]{8,})$/.test(trimmed)) return true;
  if (/^(Geniis|Genuis Box|WhatsAds|FCFA|XOF|XAF|EUR|USD|GBP)$/i.test(trimmed)) return true;
  // Must contain at least two letters in any script
  const letters = trimmed.match(/\p{L}/gu);
  return !letters || letters.length < 2;
}

function isElementExcluded(el: Element | null): boolean {
  let curr: Element | null = el;
  while (curr) {
    if (SKIP_TAGS.has(curr.tagName)) return true;
    if (curr.getAttribute('data-no-translate') === 'true') return true;
    if (curr.getAttribute('translate') === 'no') return true;
    if (curr.getAttribute('contenteditable') === 'true') return true;
    curr = curr.parentElement;
  }
  return false;
}

function preserveWhitespace(original: string, translatedCore: string): string {
  const lead = original.match(/^\s*/)?.[0] || '';
  const trail = original.match(/\s*$/)?.[0] || '';
  return `${lead}${translatedCore}${trail}`;
}

export function useDynamicPageTranslator(language: SupportedLanguage): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let isDisposed = false;
    let isApplying = false;
    let flushTimer: number | null = null;
    const pendingStrings = new Set<string>();

    const restoreAllToFrench = () => {
      isApplying = true;
      try {
        for (const node of Array.from(trackedTextNodes)) {
          if (!node.isConnected) {
            trackedTextNodes.delete(node);
            continue;
          }
          const orig = origTextMap.get(node);
          const applied = appliedTextMap.get(node);
          if (orig !== undefined && node.nodeValue === applied) {
            node.nodeValue = orig;
          }
          appliedTextMap.delete(node);
        }
        for (const el of Array.from(trackedAttrElements)) {
          if (!el.isConnected) {
            trackedAttrElements.delete(el);
            continue;
          }
          const origAttrs = origAttrMap.get(el);
          const appliedAttrs = appliedAttrMap.get(el);
          if (origAttrs && appliedAttrs) {
            for (const attr of TRANSLATABLE_ATTRS) {
              if (origAttrs[attr] !== undefined && el.getAttribute(attr) === appliedAttrs[attr]) {
                el.setAttribute(attr, origAttrs[attr]);
              }
            }
          }
          appliedAttrMap.delete(el);
        }
      } finally {
        isApplying = false;
      }
    };

    if (language === 'fr') {
      restoreAllToFrench();
      return;
    }

    const dict = getDict(language);
    let inflightSet = inFlightTexts.get(language);
    if (!inflightSet) {
      inflightSet = new Set<string>();
      inFlightTexts.set(language, inflightSet);
    }

    const applyDictToTracked = () => {
      if (isDisposed) return;
      isApplying = true;
      try {
        for (const node of Array.from(trackedTextNodes)) {
          if (!node.isConnected) {
            trackedTextNodes.delete(node);
            continue;
          }
          const orig = origTextMap.get(node);
          if (!orig) continue;
          const core = orig.trim();
          const tr = dict.get(core);
          if (tr && tr !== core) {
            const nextVal = preserveWhitespace(orig, tr);
            if (node.nodeValue !== nextVal) {
              appliedTextMap.set(node, nextVal);
              node.nodeValue = nextVal;
            }
          }
        }
        for (const el of Array.from(trackedAttrElements)) {
          if (!el.isConnected) {
            trackedAttrElements.delete(el);
            continue;
          }
          const origAttrs = origAttrMap.get(el);
          if (!origAttrs) continue;
          const appliedAttrs = appliedAttrMap.get(el) || {};
          for (const attr of TRANSLATABLE_ATTRS) {
            const orig = origAttrs[attr];
            if (!orig) continue;
            const tr = dict.get(orig.trim());
            if (tr && el.getAttribute(attr) !== tr) {
              appliedAttrs[attr] = tr;
              el.setAttribute(attr, tr);
            }
          }
          appliedAttrMap.set(el, appliedAttrs);
        }
      } finally {
        isApplying = false;
      }
    };

    const flushBatch = async () => {
      if (isDisposed || pendingStrings.size === 0) return;
      const batch: string[] = [];
      for (const s of pendingStrings) {
        if (!dict.has(s) && !inflightSet!.has(s)) {
          batch.push(s);
          inflightSet!.add(s);
        }
        pendingStrings.delete(s);
        if (batch.length >= 45) break;
      }
      if (pendingStrings.size > 0) {
        flushTimer = window.setTimeout(() => void flushBatch(), 90);
      }
      if (batch.length === 0) return;

      try {
        const res = await fetch('/api/site/translate-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetLanguage: language, texts: batch }),
        });
        if (res.ok) {
          const json = (await res.json()) as { translations?: Record<string, string> };
          if (json?.translations && typeof json.translations === 'object') {
            for (const [src, dst] of Object.entries(json.translations)) {
              if (typeof dst === 'string' && dst.trim()) {
                dict.set(src, dst.trim());
              }
            }
            persistDict(language);
            applyDictToTracked();
          }
        }
      } catch {
        // fail-soft without breaking UI
      } finally {
        for (const s of batch) inflightSet!.delete(s);
      }
    };

    const scheduleFlush = () => {
      if (flushTimer !== null) return;
      flushTimer = window.setTimeout(() => {
        flushTimer = null;
        void flushBatch();
      }, 65);
    };

    const processTextNode = (node: Text) => {
      if (isElementExcluded(node.parentElement)) return;
      const curr = node.nodeValue || '';
      const lastApplied = appliedTextMap.get(node);
      if (lastApplied !== undefined && curr === lastApplied) {
        return; // already translated to current value
      }

      // Check if curr is already the known translation of our original
      let orig = origTextMap.get(node);
      if (orig !== undefined) {
        const knownTr = dict.get(orig.trim());
        if (knownTr && curr === preserveWhitespace(orig, knownTr)) {
          appliedTextMap.set(node, curr);
          trackedTextNodes.add(node);
          return;
        }
      }

      // React updated this node or first encounter -> treat curr as fresh source text
      orig = curr;
      origTextMap.set(node, orig);
      appliedTextMap.delete(node);
      trackedTextNodes.add(node);

      if (shouldSkipText(orig)) return;
      const core = orig.trim();
      const cached = dict.get(core);
      if (cached) {
        if (cached !== core) {
          const nextVal = preserveWhitespace(orig, cached);
          isApplying = true;
          try {
            appliedTextMap.set(node, nextVal);
            node.nodeValue = nextVal;
          } finally {
            isApplying = false;
          }
        }
      } else if (!inflightSet!.has(core)) {
        pendingStrings.add(core);
      }
    };

    const processElementAttrs = (el: Element) => {
      if (isElementExcluded(el)) return;
      const origAttrs = origAttrMap.get(el) || {};
      const appliedAttrs = appliedAttrMap.get(el) || {};
      let hasAny = false;

      for (const attr of TRANSLATABLE_ATTRS) {
        const val = el.getAttribute(attr);
        if (!val) continue;
        if (appliedAttrs[attr] !== undefined && val === appliedAttrs[attr]) {
          hasAny = true;
          continue;
        }
        if (shouldSkipText(val)) continue;
        origAttrs[attr] = val;
        hasAny = true;
        const core = val.trim();
        const cached = dict.get(core);
        if (cached) {
          if (cached !== core) {
            isApplying = true;
            try {
              appliedAttrs[attr] = cached;
              el.setAttribute(attr, cached);
            } finally {
              isApplying = false;
            }
          }
        } else if (!inflightSet!.has(core)) {
          pendingStrings.add(core);
        }
      }

      if (hasAny) {
        origAttrMap.set(el, origAttrs);
        appliedAttrMap.set(el, appliedAttrs);
        trackedAttrElements.add(el);
      }
    };

    const scanSubtree = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) {
        processTextNode(root as Text);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      const el = root as Element;
      if (isElementExcluded(el)) return;

      processElementAttrs(el);
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let current: Node | null = walker.currentNode;
      while (current) {
        if (current.nodeType === Node.TEXT_NODE) {
          processTextNode(current as Text);
        } else if (current.nodeType === Node.ELEMENT_NODE) {
          processElementAttrs(current as Element);
        }
        current = walker.nextNode();
      }
    };

    let scanHandle: number | null = null;
    const queuedMutations: MutationRecord[] = [];
    const scheduleIdleScan = (cb: () => void): number => {
      const ric = (window as Window & { requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number })
        .requestIdleCallback;
      if (typeof ric === 'function') {
        return ric(cb, { timeout: 120 });
      }
      return window.setTimeout(cb, 16);
    };
    const cancelIdleScan = (id: number) => {
      const cic = (window as Window & { cancelIdleCallback?: (handle: number) => void }).cancelIdleCallback;
      if (typeof cic === 'function') cic(id);
      else window.clearTimeout(id);
    };

    const processQueuedMutations = () => {
      scanHandle = null;
      if (isApplying || isDisposed || queuedMutations.length === 0) return;
      const batch = queuedMutations.splice(0, 30);
      for (const m of batch) {
        if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
          processTextNode(m.target as Text);
        } else if (m.type === 'childList') {
          m.addedNodes.forEach((n) => scanSubtree(n));
        } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
          processElementAttrs(m.target as Element);
        }
      }
      if (queuedMutations.length > 0 && scanHandle === null) {
        scanHandle = scheduleIdleScan(processQueuedMutations);
      }
      if (pendingStrings.size > 0) scheduleFlush();
    };

    // Initial full scan scheduled after first paint & LCP so initial load stays ultra-fast
    const initTimer = window.setTimeout(() => {
      if (isDisposed) return;
      scanHandle = scheduleIdleScan(() => {
        scanHandle = null;
        if (isDisposed) return;
        scanSubtree(document.body);
        if (pendingStrings.size > 0) scheduleFlush();
      });
    }, 60);

    const observer = new MutationObserver((mutations) => {
      if (isApplying || isDisposed) return;
      for (const m of mutations) queuedMutations.push(m);
      if (scanHandle === null) {
        scanHandle = scheduleIdleScan(processQueuedMutations);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRS],
    });

    return () => {
      isDisposed = true;
      observer.disconnect();
      window.clearTimeout(initTimer);
      if (scanHandle !== null) cancelIdleScan(scanHandle);
      if (flushTimer !== null) window.clearTimeout(flushTimer);
    };
  }, [language]);
}
