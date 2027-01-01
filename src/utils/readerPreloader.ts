import type { ReaderPageItem } from '../lib/backendApi';

const MAX_CACHED_IMAGES = 9;

interface CacheEntry {
  url: string;
  img: HTMLImageElement;
  decoded: boolean;
  lastUsedAt: number;
}

const decodedCache = new Map<string, CacheEntry>();
const inFlightLoads = new Map<string, Promise<boolean>>();

function makeKey(scopeKey: string, url: string): string {
  return `${scopeKey}::${url}`;
}

function evictIfNeeded(): void {
  if (decodedCache.size <= MAX_CACHED_IMAGES) return;
  const entries = Array.from(decodedCache.entries()).sort(
    (a, b) => a[1].lastUsedAt - b[1].lastUsedAt,
  );
  const removeCount = decodedCache.size - MAX_CACHED_IMAGES;
  for (let i = 0; i < removeCount; i += 1) {
    decodedCache.delete(entries[i][0]);
  }
}

export function clearReaderImageCache(): void {
  decodedCache.clear();
  inFlightLoads.clear();
}

export function isReaderImageDecoded(scopeKey: string, url: string | undefined): boolean {
  if (!url) return false;
  const entry = decodedCache.get(makeKey(scopeKey, url));
  if (!entry) return false;
  entry.lastUsedAt = Date.now();
  return entry.decoded || (entry.img.complete && entry.img.naturalWidth > 0);
}

export function preloadAndDecodeImage(
  scopeKey: string,
  url: string | undefined,
  priority: 'high' | 'low' = 'low',
): Promise<boolean> {
  if (!url || typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(false);
  }
  const key = makeKey(scopeKey, url);
  const existing = decodedCache.get(key);
  if (existing && (existing.decoded || (existing.img.complete && existing.img.naturalWidth > 0))) {
    existing.lastUsedAt = Date.now();
    existing.decoded = true;
    return Promise.resolve(true);
  }

  const inflight = inFlightLoads.get(key);
  if (inflight) return inflight;

  const task = new Promise<boolean>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    if ('fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = priority;
    }

    const finalize = (ok: boolean) => {
      inFlightLoads.delete(key);
      if (ok) {
        decodedCache.set(key, {
          url,
          img,
          decoded: true,
          lastUsedAt: Date.now(),
        });
        evictIfNeeded();
      }
      resolve(ok);
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => finalize(true))
          .catch(() => finalize(img.naturalWidth > 0));
      } else {
        finalize(img.naturalWidth > 0);
      }
    };
    img.onerror = () => finalize(false);
    img.src = url;
  });

  inFlightLoads.set(key, task);
  return task;
}

function getPreferredImageUrl(page: ReaderPageItem | undefined, isMobile: boolean): string | undefined {
  if (!page) return undefined;
  return isMobile && page.mobileImage ? page.mobileImage : page.image;
}

/**
 * Smart adjacent preloading around `currentPage`:
 *  - Priority 0: currentPage
 *  - Priority 1: immediate next/prev depending on travel direction
 *  - Priority 2: +2 and -1/-2 kept warm in bounded 9-entry cache
 */
export function scheduleAdjacentPreload(opts: {
  scopeKey: string;
  pages: ReaderPageItem[];
  currentPage: number;
  direction: 'next' | 'prev' | 'open';
  isMobile: boolean;
}): () => void {
  const { scopeKey, pages, currentPage, direction, isMobile } = opts;
  if (pages.length === 0) return () => {};

  const byNum = new Map<number, ReaderPageItem>();
  for (const p of pages) byNum.set(p.pageNumber, p);

  const curUrl = getPreferredImageUrl(byNum.get(currentPage), isMobile);
  if (curUrl) {
    void preloadAndDecodeImage(scopeKey, curUrl, 'high');
  }

  const order =
    direction === 'prev'
      ? [currentPage - 1, currentPage - 2, currentPage + 1, currentPage + 2]
      : [currentPage + 1, currentPage + 2, currentPage - 1, currentPage - 2];

  const immediateTarget = order[0];
  const immediateUrl = getPreferredImageUrl(byNum.get(immediateTarget), isMobile);
  if (immediateUrl) {
    void preloadAndDecodeImage(scopeKey, immediateUrl, 'high');
  }

  let cancelled = false;
  const runSecondary = () => {
    if (cancelled) return;
    for (let i = 1; i < order.length; i += 1) {
      const url = getPreferredImageUrl(byNum.get(order[i]), isMobile);
      if (url) {
        void preloadAndDecodeImage(scopeKey, url, 'low');
      }
    }
  };

  let timerId: ReturnType<typeof setTimeout> | null = null;
  const win = typeof window !== 'undefined' ? window : null;
  if (win && 'requestIdleCallback' in win) {
    const idleId = (win as Window & {
      requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback: (id: number) => void;
    }).requestIdleCallback(runSecondary, { timeout: 220 });
    return () => {
      cancelled = true;
      (win as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
    };
  }

  if (!win) return () => { cancelled = true; };
  timerId = globalThis.setTimeout(runSecondary, 60);
  return () => {
    cancelled = true;
    if (timerId !== null) globalThis.clearTimeout(timerId);
  };
}
