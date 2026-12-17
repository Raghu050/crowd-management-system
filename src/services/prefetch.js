import { analyticsApi, getStoredToken, sitesApi } from './api';
import {
  ANALYTICS_STALE_MS,
  SITES_STALE_MS,
  dedupeRequest,
  getCachedEntries,
  getCachedOverview,
  getCachedSites,
  isFresh,
  setCachedEntries,
  setCachedOverview,
  setCachedSites,
} from './dataCache';
import { getEffectiveRangeKey, getRangeBounds } from '../utils/dateUtils';

const SELECTED_SITE_KEY = 'kloudspot_selected_site_id';

export function getPreferredSiteId(sites = []) {
  try {
    const saved = sessionStorage.getItem(SELECTED_SITE_KEY);
    if (saved && sites.some((s) => s.siteId === saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return sites[0]?.siteId || '';
}

export async function loadSitesCached({ force = false } = {}) {
  const cached = getCachedSites();
  if (!force && isFresh(cached, SITES_STALE_MS)) {
    return cached.sites;
  }
  return dedupeRequest('sites:all', async () => {
    const list = await sitesApi.getAll();
    const normalized = Array.isArray(list) ? list : list?.sites || [];
    setCachedSites(normalized);
    return normalized;
  });
}

/**
 * Fetch primary overview endpoints (footfall, dwell, occupancy, demographics) with deduplication.
 * Calls `onPartial(partialObj)` as each endpoint finishes so UI widgets hydrate progressively.
 */
export async function fetchOverviewPrimary(
  { siteId, timeZone = 'UTC', dateRange = { preset: 'today', customYmd: null } },
  onPartial
) {
  const rangeKey = getEffectiveRangeKey(dateRange, timeZone);
  const bounds = getRangeBounds(dateRange.preset, timeZone, dateRange.customYmd);
  const isMultiDay = dateRange.preset === '7d';

  const existing = getCachedOverview(siteId, rangeKey) || {};
  const acc = {
    footfall: existing.footfall ?? null,
    prevFootfall: existing.prevFootfall ?? null,
    avgDwellMinutes: existing.avgDwellMinutes ?? null,
    prevAvgDwellMinutes: existing.prevAvgDwellMinutes ?? null,
    occupancyBuckets: existing.occupancyBuckets ?? null,
    prevOccupancyBuckets: existing.prevOccupancyBuckets ?? null,
    demographicsBuckets: existing.demographicsBuckets ?? null,
    isToday: bounds.isToday,
    isMultiDay,
  };

  const persistUpdate = (patch) => {
    Object.assign(acc, patch);
    setCachedOverview(siteId, rangeKey, acc);
    if (typeof onPartial === 'function') {
      onPartial(patch, acc);
    }
  };

  const payload = { siteId, fromUtc: bounds.fromUtc, toUtc: bounds.toUtc };

  const tasks = [
    dedupeRequest(`dwell:${siteId}:${rangeKey}`, () =>
      analyticsApi.getDwell(payload)
    ).then((res) => {
      persistUpdate({ avgDwellMinutes: Number(res?.avgDwellMinutes ?? 0) });
    }),

    dedupeRequest(`demo:${siteId}:${rangeKey}`, () =>
      analyticsApi.getDemographics(payload)
    ).then((res) => {
      persistUpdate({
        demographicsBuckets: Array.isArray(res?.buckets) ? res.buckets : [],
      });
    }),

    dedupeRequest(`occ:${siteId}:${rangeKey}`, () =>
      analyticsApi.getOccupancy(payload)
    ).then((res) => {
      persistUpdate({
        occupancyBuckets: Array.isArray(res?.buckets) ? res.buckets : [],
      });
    }),

    dedupeRequest(`footfall:${siteId}:${rangeKey}`, () =>
      analyticsApi.getFootfall(payload)
    ).then((res) => {
      persistUpdate({ footfall: Number(res?.footfall ?? 0) });
    }),
  ];

  await Promise.all(tasks);
  return { acc, bounds, rangeKey };
}

/**
 * Fetch yesterday comparison baselines separately so they never block primary KPIs/charts.
 */
export async function fetchOverviewBaselines(
  { siteId, timeZone = 'UTC', dateRange = { preset: 'today', customYmd: null } },
  onPartial
) {
  const rangeKey = getEffectiveRangeKey(dateRange, timeZone);
  const bounds = getRangeBounds(dateRange.preset, timeZone, dateRange.customYmd);
  if (bounds.prevFromUtc === undefined) {
    return null;
  }

  const existing = getCachedOverview(siteId, rangeKey) || {};
  const acc = { ...existing, isToday: bounds.isToday };

  const persistUpdate = (patch) => {
    Object.assign(acc, patch);
    setCachedOverview(siteId, rangeKey, acc);
    if (typeof onPartial === 'function') {
      onPartial(patch, acc);
    }
  };

  await Promise.allSettled([
    dedupeRequest(`prevDwell:${siteId}:${rangeKey}`, () =>
      analyticsApi.getDwell({
        siteId,
        fromUtc: bounds.prevFromUtc,
        toUtc: bounds.prevToUtc,
      })
    ).then((res) => {
      persistUpdate({ prevAvgDwellMinutes: Number(res?.avgDwellMinutes ?? 0) });
    }),

    dedupeRequest(`prevOcc:${siteId}:${rangeKey}`, () =>
      analyticsApi.getOccupancy({
        siteId,
        fromUtc: bounds.prevFromUtc,
        toUtc: bounds.prevFullToUtc,
      })
    ).then((res) => {
      persistUpdate({
        prevOccupancyBuckets: Array.isArray(res?.buckets) ? res.buckets : [],
      });
    }),

    dedupeRequest(`prevFootfall:${siteId}:${rangeKey}`, () =>
      analyticsApi.getFootfall({
        siteId,
        fromUtc: bounds.prevFromUtc,
        toUtc: bounds.prevToUtc,
      })
    ).then((res) => {
      persistUpdate({ prevFootfall: Number(res?.footfall ?? 0) });
    }),
  ]);

  return acc;
}

export async function fetchEntryExitCached({
  siteId,
  timeZone = 'UTC',
  dateRange = { preset: 'today', customYmd: null },
  pageSize = 10,
  pageNumber = 1,
}) {
  const rangeKey = getEffectiveRangeKey(dateRange, timeZone);
  const bounds = getRangeBounds(dateRange.preset, timeZone, dateRange.customYmd);

  return dedupeRequest(
    `entries:${siteId}:${rangeKey}:${pageSize}:${pageNumber}`,
    async () => {
      const res = await analyticsApi.getEntryExit({
        siteId,
        fromUtc: bounds.fromUtc,
        toUtc: bounds.toUtc,
        pageSize,
        pageNumber,
      });
      return setCachedEntries(siteId, rangeKey, pageSize, pageNumber, res);
    }
  );
}

/**
 * Kick off right after login so data is already loading while React transitions routes.
 */
export function prefetchInitialSession() {
  if (!getStoredToken()) return;

  loadSitesCached()
    .then((sites) => {
      if (!sites || sites.length === 0 || !getStoredToken()) return;
      const targetId = getPreferredSiteId(sites);
      const site = sites.find((s) => s.siteId === targetId) || sites[0];
      if (!site) return;

      const dateRange = { preset: 'today', customYmd: null };
      const rangeKey = getEffectiveRangeKey(dateRange, site.timezone || 'UTC');
      const cachedOv = getCachedOverview(site.siteId, rangeKey);

      if (!isFresh(cachedOv, ANALYTICS_STALE_MS)) {
        fetchOverviewPrimary({
          siteId: site.siteId,
          timeZone: site.timezone || 'UTC',
          dateRange,
        }).catch(() => {});
      }

      const cachedEe = getCachedEntries(site.siteId, rangeKey, 10, 1);
      if (!isFresh(cachedEe, ANALYTICS_STALE_MS)) {
        fetchEntryExitCached({
          siteId: site.siteId,
          timeZone: site.timezone || 'UTC',
          dateRange,
          pageSize: 10,
          pageNumber: 1,
        }).catch(() => {});
      }
    })
    .catch(() => {});
}

let warmSitesInFlight = false;

/**
 * Gently warm other sites sequentially during idle time so switching sites is instant.
 */
export function warmOtherSitesInBackground(sites, activeSiteId, dateRange) {
  if (warmSitesInFlight || !Array.isArray(sites) || sites.length <= 1) return;
  if (!getStoredToken()) return;

  const others = sites.filter((s) => s.siteId !== activeSiteId);
  if (others.length === 0) return;

  warmSitesInFlight = true;
  (async () => {
    try {
      for (const site of others) {
        if (!getStoredToken()) break;
        const tz = site.timezone || 'UTC';
        const rangeKey = getEffectiveRangeKey(dateRange, tz);
        const cached = getCachedOverview(site.siteId, rangeKey);
        if (!isFresh(cached, 60 * 1000)) {
          try {
            await fetchOverviewPrimary({
              siteId: site.siteId,
              timeZone: tz,
              dateRange,
            });
          } catch {
            // ignore background prefetch errors
          }
          await new Promise((r) => setTimeout(r, 250));
        }
        const cachedEe = getCachedEntries(site.siteId, rangeKey, 10, 1);
        if (!isFresh(cachedEe, 60 * 1000)) {
          try {
            await fetchEntryExitCached({
              siteId: site.siteId,
              timeZone: tz,
              dateRange,
              pageSize: 10,
              pageNumber: 1,
            });
          } catch {
            // ignore background prefetch errors
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    } finally {
      warmSitesInFlight = false;
    }
  })();
}
