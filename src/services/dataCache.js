/**
 * Persistent Stale-While-Revalidate (SWR) cache + in-flight request deduplication.
 * Backed by an in-memory Map for 0ms intra-session reads and localStorage for instant
 * startup across page reloads without waiting for slow NDJSON analytics scans.
 */

const PREFIX = 'kloudspot_swr_v1_';
const SITES_KEY = `${PREFIX}sites`;
const OVERVIEW_INDEX_KEY = `${PREFIX}overview_idx`;
const ENTRIES_INDEX_KEY = `${PREFIX}entries_idx`;
const BASELINE_INDEX_KEY = `${PREFIX}baseline_idx`;

const MAX_OVERVIEW_ITEMS = 16;
const MAX_ENTRIES_ITEMS = 24;
const MAX_BASELINE_ITEMS = 16;

// Socket.IO handles live occupancy & alert updates in real time, so cached Overview
// stays fresh for 2 minutes; immutable historical days stay cached longer.
export const ANALYTICS_STALE_MS = 2 * 60 * 1000;
export const HISTORICAL_STALE_MS = 60 * 60 * 1000;
export const SITES_STALE_MS = 10 * 60 * 1000;

const memoryStore = new Map();
const inFlightRequests = new Map();

function safeReadStorage(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeWriteStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

function safeRemoveStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function trackLruKey(indexKey, entryKey, maxCount) {
  const list = safeReadStorage(indexKey);
  const next = Array.isArray(list) ? list.filter((k) => k !== entryKey) : [];
  next.unshift(entryKey);
  while (next.length > maxCount) {
    const evicted = next.pop();
    memoryStore.delete(evicted);
    safeRemoveStorage(evicted);
  }
  safeWriteStorage(indexKey, next);
}

export function getCachedSites() {
  if (memoryStore.has(SITES_KEY)) {
    return memoryStore.get(SITES_KEY);
  }
  const stored = safeReadStorage(SITES_KEY);
  if (stored && Array.isArray(stored.sites)) {
    memoryStore.set(SITES_KEY, stored);
    return stored;
  }
  return null;
}

export function setCachedSites(sites) {
  const entry = { sites, updatedAt: Date.now() };
  memoryStore.set(SITES_KEY, entry);
  safeWriteStorage(SITES_KEY, entry);
  return entry;
}

export function makeOverviewKey(siteId, rangeKey) {
  return `${PREFIX}ov_${siteId}_${rangeKey}`;
}

export function getCachedOverview(siteId, rangeKey) {
  if (!siteId || !rangeKey) return null;
  const key = makeOverviewKey(siteId, rangeKey);
  if (memoryStore.has(key)) {
    return memoryStore.get(key);
  }
  const stored = safeReadStorage(key);
  if (stored && typeof stored === 'object') {
    memoryStore.set(key, stored);
    return stored;
  }
  return null;
}

export function setCachedOverview(siteId, rangeKey, data) {
  if (!siteId || !rangeKey) return null;
  const key = makeOverviewKey(siteId, rangeKey);
  const entry = {
    ...data,
    updatedAt: Date.now(),
  };
  memoryStore.set(key, entry);
  safeWriteStorage(key, entry);
  trackLruKey(OVERVIEW_INDEX_KEY, key, MAX_OVERVIEW_ITEMS);
  return entry;
}

export function getCachedBaseline(siteId, prevYmd) {
  if (!siteId || !prevYmd) return null;
  const key = `${PREFIX}base_${siteId}_${prevYmd}`;
  if (memoryStore.has(key)) {
    return memoryStore.get(key);
  }
  const stored = safeReadStorage(key);
  if (stored && typeof stored === 'object') {
    memoryStore.set(key, stored);
    return stored;
  }
  return null;
}

export function setCachedBaseline(siteId, prevYmd, data) {
  if (!siteId || !prevYmd) return null;
  const key = `${PREFIX}base_${siteId}_${prevYmd}`;
  const entry = {
    ...data,
    updatedAt: Date.now(),
  };
  memoryStore.set(key, entry);
  safeWriteStorage(key, entry);
  trackLruKey(BASELINE_INDEX_KEY, key, MAX_BASELINE_ITEMS);
  return entry;
}

export function makeEntriesKey(siteId, rangeKey, pageSize, pageNumber) {
  return `${PREFIX}ee_${siteId}_${rangeKey}_${pageSize}_${pageNumber}`;
}

export function getCachedEntries(siteId, rangeKey, pageSize, pageNumber) {
  if (!siteId || !rangeKey) return null;
  const key = makeEntriesKey(siteId, rangeKey, pageSize, pageNumber);
  if (memoryStore.has(key)) {
    return memoryStore.get(key);
  }
  const stored = safeReadStorage(key);
  if (stored && Array.isArray(stored.records)) {
    memoryStore.set(key, stored);
    return stored;
  }
  return null;
}

export function setCachedEntries(siteId, rangeKey, pageSize, pageNumber, data) {
  if (!siteId || !rangeKey) return null;
  const key = makeEntriesKey(siteId, rangeKey, pageSize, pageNumber);
  const entry = {
    records: data.records || [],
    totalRecords: Number(data.totalRecords ?? 0),
    totalPages: Math.max(1, Number(data.totalPages ?? 1)),
    updatedAt: Date.now(),
  };
  memoryStore.set(key, entry);
  safeWriteStorage(key, entry);
  trackLruKey(ENTRIES_INDEX_KEY, key, MAX_ENTRIES_ITEMS);
  return entry;
}

export function isFresh(entry, staleMs = ANALYTICS_STALE_MS) {
  return Boolean(entry && entry.updatedAt && Date.now() - entry.updatedAt < staleMs);
}

/**
 * Deduplicate identical concurrent network requests (e.g., login prefetch + active view).
 */
export function dedupeRequest(dedupeKey, factory) {
  if (inFlightRequests.has(dedupeKey)) {
    return inFlightRequests.get(dedupeKey);
  }
  const promise = Promise.resolve()
    .then(factory)
    .finally(() => {
      inFlightRequests.delete(dedupeKey);
    });
  inFlightRequests.set(dedupeKey, promise);
  return promise;
}

/**
 * Clear visitor-level session records on explicit logout while preserving aggregate caches.
 */
export function clearPrivateSessionCaches() {
  const entriesIdx = safeReadStorage(ENTRIES_INDEX_KEY);
  if (Array.isArray(entriesIdx)) {
    for (const key of entriesIdx) {
      memoryStore.delete(key);
      safeRemoveStorage(key);
    }
  }
  safeRemoveStorage(ENTRIES_INDEX_KEY);
}
