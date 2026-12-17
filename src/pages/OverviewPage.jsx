import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Col, Row } from 'react-bootstrap';
import { useSite } from '../context/SiteContext';
import { useSocket } from '../context/SocketContext';
import {
  ANALYTICS_STALE_MS,
  getCachedEntries,
  getCachedOverview,
  isFresh,
} from '../services/dataCache';
import {
  fetchEntryExitCached,
  fetchOverviewBaselines,
  fetchOverviewPrimary,
  warmOtherSitesInBackground,
} from '../services/prefetch';
import {
  computeDelta,
  formatBucketLabel,
  getEffectiveRangeKey,
  getRangeBounds,
} from '../utils/dateUtils';
import { DateRangeSelector } from '../components/layout/DateRangeSelector';
import { KpiCards } from '../components/dashboard/KpiCards';
import { OccupancyChart } from '../components/dashboard/OccupancyChart';
import { DemographicsPieCard } from '../components/dashboard/DemographicsPieCard';
import { DemographicsTrendCard } from '../components/dashboard/DemographicsTrendCard';

function buildInitialMetrics(siteId, timeZone, dateRange) {
  const bounds = getRangeBounds(dateRange.preset, timeZone, dateRange.customYmd);
  const isMultiDay = dateRange.preset === '7d';
  if (siteId) {
    const rangeKey = getEffectiveRangeKey(dateRange, timeZone);
    const cached = getCachedOverview(siteId, rangeKey);
    if (cached) {
      return {
        footfall: cached.footfall ?? null,
        prevFootfall: cached.prevFootfall ?? null,
        avgDwellMinutes: cached.avgDwellMinutes ?? null,
        prevAvgDwellMinutes: cached.prevAvgDwellMinutes ?? null,
        occupancyBuckets: Array.isArray(cached.occupancyBuckets) ? cached.occupancyBuckets : null,
        prevOccupancyBuckets: Array.isArray(cached.prevOccupancyBuckets)
          ? cached.prevOccupancyBuckets
          : [],
        demographicsBuckets: Array.isArray(cached.demographicsBuckets)
          ? cached.demographicsBuckets
          : null,
        isToday: bounds.isToday,
        isMultiDay,
      };
    }
  }
  return {
    footfall: null,
    prevFootfall: null,
    avgDwellMinutes: null,
    prevAvgDwellMinutes: null,
    occupancyBuckets: null,
    prevOccupancyBuckets: [],
    demographicsBuckets: null,
    isToday: bounds.isToday,
    isMultiDay,
  };
}

export function OverviewPage() {
  const { sites, selectedSite, selectedSiteId, dateRange, sitesError, t } = useSite();
  const {
    liveOccupancyBySite,
    liveFootfallDeltaBySite,
    resetSiteFootfallDelta,
  } = useSocket();

  const timeZone = selectedSite?.timezone || 'UTC';
  const rangeKey = useMemo(
    () => getEffectiveRangeKey(dateRange, timeZone),
    [dateRange, timeZone]
  );

  const [errorMsg, setErrorMsg] = useState('');
  const [baselineLoading, setBaselineLoading] = useState(false);
  const [metricsState, setMetricsState] = useState(() => ({
    key: `${selectedSiteId}:${rangeKey}`,
    data: buildInitialMetrics(selectedSiteId, timeZone, dateRange),
  }));

  // Synchronously resolve active view's metrics from cache on site/date switch (0ms lag)
  const currentViewKey = `${selectedSiteId}:${rangeKey}`;
  const metrics = useMemo(() => {
    if (metricsState.key === currentViewKey) {
      return metricsState.data;
    }
    return buildInitialMetrics(selectedSiteId, timeZone, dateRange);
  }, [metricsState, currentViewKey, selectedSiteId, timeZone, dateRange]);

  useEffect(() => {
    if (!selectedSiteId) return undefined;

    let active = true;
    const viewKey = `${selectedSiteId}:${rangeKey}`;
    const cached = getCachedOverview(selectedSiteId, rangeKey);
    const synced = buildInitialMetrics(selectedSiteId, timeZone, dateRange);

    setErrorMsg('');
    setMetricsState({ key: viewKey, data: synced });

    async function syncOverview() {
      const hasCompletePrimary = Boolean(
        cached &&
          cached.footfall !== null &&
          cached.avgDwellMinutes !== null &&
          Array.isArray(cached.occupancyBuckets) &&
          Array.isArray(cached.demographicsBuckets)
      );

      try {
        if (!hasCompletePrimary || !isFresh(cached, ANALYTICS_STALE_MS)) {
          await fetchOverviewPrimary(
            { siteId: selectedSiteId, timeZone, dateRange },
            (patch) => {
              if (!active) return;
              setMetricsState((prev) => {
                const base =
                  prev.key === viewKey
                    ? prev.data
                    : buildInitialMetrics(selectedSiteId, timeZone, dateRange);
                return {
                  key: viewKey,
                  data: { ...base, ...patch },
                };
              });
            }
          );
          if (active) {
            resetSiteFootfallDelta(selectedSiteId);
          }
        }

        // Load yesterday comparison baselines in background without blocking KPIs/charts
        const updatedCache = getCachedOverview(selectedSiteId, rangeKey);
        const hasBaselines = Boolean(
          updatedCache &&
            updatedCache.prevFootfall !== null &&
            updatedCache.prevAvgDwellMinutes !== null &&
            Array.isArray(updatedCache.prevOccupancyBuckets)
        );

        if (!hasBaselines || !isFresh(updatedCache, 60 * 1000)) {
          if (active && !hasBaselines) setBaselineLoading(true);
          fetchOverviewBaselines(
            { siteId: selectedSiteId, timeZone, dateRange },
            (patch) => {
              if (!active) return;
              setMetricsState((prev) => {
                const base =
                  prev.key === viewKey
                    ? prev.data
                    : buildInitialMetrics(selectedSiteId, timeZone, dateRange);
                return {
                  key: viewKey,
                  data: { ...base, ...patch },
                };
              });
            }
          ).finally(() => {
            if (active) setBaselineLoading(false);
          });
        }

        // Prefetch Crowd Entries Page 1 so switching tabs is instant
        const cachedEntries = getCachedEntries(selectedSiteId, rangeKey, 10, 1);
        if (!isFresh(cachedEntries, ANALYTICS_STALE_MS)) {
          fetchEntryExitCached({
            siteId: selectedSiteId,
            timeZone,
            dateRange,
            pageSize: 10,
            pageNumber: 1,
          }).catch(() => {});
        }

        // Gently warm remaining sites for instant dropdown switching
        if (sites.length > 1) {
          warmOtherSitesInBackground(sites, selectedSiteId, dateRange);
        }
      } catch (err) {
        if (active && !hasCompletePrimary) {
          setErrorMsg(err?.message || 'Failed to load dashboard analytics.');
        }
      }
    }

    syncOverview();
    return () => {
      active = false;
    };
  }, [selectedSiteId, timeZone, dateRange, rangeKey, resetSiteFootfallDelta, sites]);

  const liveSocketSite = selectedSiteId ? liveOccupancyBySite[selectedSiteId] : null;
  const liveFootfallIncrement =
    metrics.isToday && selectedSiteId ? liveFootfallDeltaBySite[selectedSiteId] || 0 : 0;

  const displayedFootfall = (metrics.footfall ?? 0) + liveFootfallIncrement;

  const displayedOccupancy = useMemo(() => {
    if (metrics.isToday && liveSocketSite && typeof liveSocketSite.siteOccupancy === 'number') {
      return liveSocketSite.siteOccupancy;
    }
    const buckets = metrics.occupancyBuckets || [];
    if (buckets.length === 0) return 0;
    const latest = buckets[buckets.length - 1];
    return Math.round(Number(latest?.avg ?? 0));
  }, [metrics.isToday, metrics.occupancyBuckets, liveSocketSite]);

  const occupancyLoading =
    !selectedSiteId ||
    (metrics.occupancyBuckets === null &&
      !(metrics.isToday && liveSocketSite && typeof liveSocketSite.siteOccupancy === 'number'));
  const footfallLoading = !selectedSiteId || metrics.footfall === null;
  const dwellLoading = !selectedSiteId || metrics.avgDwellMinutes === null;
  const occChartLoading = !selectedSiteId || metrics.occupancyBuckets === null;
  const demoLoading = !selectedSiteId || metrics.demographicsBuckets === null;

  const occupancyDelta = useMemo(() => {
    const prevBuckets = metrics.prevOccupancyBuckets || [];
    const currentBuckets = metrics.occupancyBuckets || [];
    if (!prevBuckets.length) return null;
    const latestCurrent = currentBuckets[currentBuckets.length - 1];
    let baseline = null;

    if (latestCurrent?.local) {
      const currentHour = latestCurrent.local.split(' ')[1]?.slice(0, 2);
      const matchedPrev = prevBuckets.find(
        (b) => b.local && b.local.split(' ')[1]?.slice(0, 2) === currentHour
      );
      if (matchedPrev && Number(matchedPrev.avg) > 0) {
        baseline = Number(matchedPrev.avg);
      }
    }
    if (baseline === null) {
      const nonZero = prevBuckets.map((b) => Number(b.avg || 0)).filter((v) => v > 0);
      if (nonZero.length > 0) {
        baseline = nonZero.reduce((a, b) => a + b, 0) / nonZero.length;
      }
    }
    return computeDelta(displayedOccupancy, baseline);
  }, [displayedOccupancy, metrics.occupancyBuckets, metrics.prevOccupancyBuckets]);

  const footfallDelta = useMemo(() => {
    if (metrics.footfall === null) return null;
    return computeDelta(displayedFootfall, metrics.prevFootfall);
  }, [displayedFootfall, metrics.footfall, metrics.prevFootfall]);

  const dwellDelta = useMemo(() => {
    if (metrics.avgDwellMinutes === null) return null;
    return computeDelta(metrics.avgDwellMinutes, metrics.prevAvgDwellMinutes);
  }, [metrics.avgDwellMinutes, metrics.prevAvgDwellMinutes]);

  const occupancyChartData = useMemo(() => {
    const buckets = metrics.occupancyBuckets || [];
    const mapped = buckets.map((bucket) => ({
      label: formatBucketLabel(bucket, metrics.isMultiDay),
      occupancy: Math.round(Number(bucket.avg ?? 0) * 10) / 10,
    }));
    if (
      metrics.isToday &&
      mapped.length > 0 &&
      liveSocketSite &&
      typeof liveSocketSite.siteOccupancy === 'number'
    ) {
      mapped[mapped.length - 1] = {
        ...mapped[mapped.length - 1],
        occupancy: liveSocketSite.siteOccupancy,
      };
    }
    return mapped;
  }, [metrics.occupancyBuckets, metrics.isMultiDay, metrics.isToday, liveSocketSite]);

  const demographicsChartData = useMemo(() => {
    const buckets = metrics.demographicsBuckets || [];
    return buckets.map((bucket) => ({
      label: formatBucketLabel(bucket, metrics.isMultiDay),
      male: Math.round(Number(bucket.male ?? 0) * 10) / 10,
      female: Math.round(Number(bucket.female ?? 0) * 10) / 10,
    }));
  }, [metrics.demographicsBuckets, metrics.isMultiDay]);

  const { maleTotal, femaleTotal } = useMemo(() => {
    const sumMale = demographicsChartData.reduce((acc, row) => acc + row.male, 0);
    const sumFemale = demographicsChartData.reduce((acc, row) => acc + row.female, 0);
    if (sumMale + sumFemale > 0) {
      return { maleTotal: sumMale, femaleTotal: sumFemale };
    }
    if (metrics.isToday && liveSocketSite?.genderCount) {
      return {
        maleTotal: Number(liveSocketSite.genderCount.male ?? 0),
        femaleTotal: Number(liveSocketSite.genderCount.female ?? 0),
      };
    }
    return { maleTotal: 0, femaleTotal: 0 };
  }, [demographicsChartData, metrics.isToday, liveSocketSite]);

  return (
    <div>
      <div className="ks-page-header">
        <h1 className="ks-page-title">{t('overview')}</h1>
        <DateRangeSelector />
      </div>

      {(sitesError || errorMsg) && (
        <Alert variant="danger" className="py-2 px-3 mb-3" style={{ fontSize: '0.85rem' }}>
          {sitesError || errorMsg}
        </Alert>
      )}

      <h2 className="ks-section-title">{t('occupancy')}</h2>

      <KpiCards
        occupancyLoading={occupancyLoading}
        footfallLoading={footfallLoading}
        dwellLoading={dwellLoading}
        baselineLoading={baselineLoading}
        liveOccupancy={displayedOccupancy}
        occupancyDelta={occupancyDelta}
        footfall={displayedFootfall}
        footfallDelta={footfallDelta}
        avgDwellMinutes={metrics.avgDwellMinutes}
        dwellDelta={dwellDelta}
        isToday={metrics.isToday}
        isLiveStreaming={Boolean(liveSocketSite)}
      />

      <OccupancyChart
        data={occupancyChartData}
        loading={occChartLoading}
        showLiveMarker={metrics.isToday}
      />

      <h2 className="ks-section-title mt-4">{t('demographics')}</h2>

      <Row className="g-3">
        <Col lg={4}>
          <DemographicsPieCard
            maleTotal={maleTotal}
            femaleTotal={femaleTotal}
            loading={demoLoading}
          />
        </Col>
        <Col lg={8}>
          <DemographicsTrendCard data={demographicsChartData} loading={demoLoading} />
        </Col>
      </Row>
    </div>
  );
}
