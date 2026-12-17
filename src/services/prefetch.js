import { analyticsApi, getStoredToken, sitesApi } from './api';
import {
  ANALYTICS_STALE_MS,
  HISTORICAL_STALE_MS,
  SITES_STALE_MS,
  dedupeRequest,
  getCachedBaseline,
  getCachedOverview,
  getCachedSites,
  isFresh,
  setCachedBaseline,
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

function getPreviousYmd(ymd) {
  if (!ymd) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Fetch the entire Overview payload (KPIs + charts + yesterday baselines) without
 * exceeding the browser's 6-connection-per-origin HTTP/1.1 limit, then return one
 * unified bundle so all Overview widgets display at the exact same moment.
 */
export async function fetchOverviewBundle({
  siteId,
  timeZone = 'UTC',
  dateRange = { preset: 'today', customYmd: null },
}) {
  const rangeKey = getEffectiveRangeKey(dateRange, timeZone);
  const bounds = getRangeBounds(dateRange.preset, timeZone, dateRange.customYmd);
  const isMultiDay = dateRange.preset === '7d';
  const prevYmd = bounds.ymd ? getPreviousYmd(bounds.ymd) : null;

  return dedupeRequest(`overviewBundle:${siteId}:${rangeKey}`, async () => {
    const payload = { siteId, fromUtc: bounds.fromUtc, toUtc: bounds.toUtc };

    const cachedBase = prevYmd ? getCachedBaseline(siteId, prevYmd) : null;
    const needBaseline =
      bounds.prevFromUtc !== undefined && !isFresh(cachedBase, HISTORICAL_STALE_MS);

    // Run only the 4 primary endpoints first so they finish fast without server/socket contention
    const [footfallRes, dwellRes, occRes, demoRes] = await Promise.all([
      analyticsApi.getFootfall(payload),
      analyticsApi.getDwell(payload),
      analyticsApi.getOccupancy(payload),
      analyticsApi.getDemographics(payload),
    ]);

    let prevFootfall = cachedBase?.prevFootfall ?? null;
    let prevAvgDwellMinutes = cachedBase?.prevAvgDwellMinutes ?? null;
    let prevOccupancyBuckets = cachedBase?.prevOccupancyBuckets ?? [];

    if (needBaseline) {
      const baselineJob = Promise.allSettled([
        analyticsApi.getFootfall({
          siteId,
          fromUtc: bounds.prevFromUtc,
          toUtc: bounds.prevToUtc,
        }),
        analyticsApi.getDwell({
          siteId,
          fromUtc: bounds.prevFromUtc,
          toUtc: bounds.prevToUtc,
        }),
        analyticsApi.getOccupancy({
          siteId,
          fromUtc: bounds.prevFromUtc,
          toUtc: bounds.prevFullToUtc,
        }),
      ]).then((settled) => {
        const nextBase = {
          prevFootfall:
            settled[0]?.status === 'fulfilled'
              ? Number(settled[0].value?.footfall ?? 0)
              : prevFootfall,
          prevAvgDwellMinutes:
            settled[1]?.status === 'fulfilled'
              ? Number(settled[1].value?.avgDwellMinutes ?? 0)
              : prevAvgDwellMinutes,
          prevOccupancyBuckets:
            settled[2]?.status === 'fulfilled' &&
            Array.isArray(settled[2].value?.buckets)
              ? settled[2].value.buckets
              : prevOccupancyBuckets,
        };
        if (prevYmd) {
          setCachedBaseline(siteId, prevYmd, nextBase);
        }
        const existingOv = getCachedOverview(siteId, rangeKey);
        if (existingOv && existingOv.prevFootfall === null) {
          setCachedOverview(siteId, rangeKey, {
            ...existingOv,
            ...nextBase,
          });
        }
        return nextBase;
      });

      // Wait up to 1.8s for yesterday comparisons so all data renders together quickly;
      // if slower, baselineJob still completes & caches for future renders.
      const fastBase = await Promise.race([
        baselineJob,
        new Promise((resolve) => setTimeout(() => resolve(null), 1800)),
      ]);

      if (fastBase) {
        prevFootfall = fastBase.prevFootfall;
        prevAvgDwellMinutes = fastBase.prevAvgDwellMinutes;
        prevOccupancyBuckets = fastBase.prevOccupancyBuckets;
      }
    }

    const bundle = {
      footfall: Number(footfallRes?.footfall ?? 0),
      prevFootfall,
      avgDwellMinutes: Number(dwellRes?.avgDwellMinutes ?? 0),
      prevAvgDwellMinutes,
      occupancyBuckets: Array.isArray(occRes?.buckets) ? occRes.buckets : [],
      prevOccupancyBuckets: Array.isArray(prevOccupancyBuckets)
        ? prevOccupancyBuckets
        : [],
      demographicsBuckets: Array.isArray(demoRes?.buckets) ? demoRes.buckets : [],
      isToday: bounds.isToday,
      isMultiDay,
    };

    return setCachedOverview(siteId, rangeKey, bundle);
  });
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
 * Kick off right after login so Overview data is already loading while React routes to /overview.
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
        fetchOverviewBundle({
          siteId: site.siteId,
          timeZone: site.timezone || 'UTC',
          dateRange,
        }).catch(() => {});
      }
    })
    .catch(() => {});
}
