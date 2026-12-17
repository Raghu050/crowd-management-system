import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Col, Row } from 'react-bootstrap';
import { useSite } from '../context/SiteContext';
import { useSocket } from '../context/SocketContext';
import {
  ANALYTICS_STALE_MS,
  HISTORICAL_STALE_MS,
  getCachedEntries,
  getCachedOverview,
  isFresh,
} from '../services/dataCache';
import {
  fetchEntryExitCached,
  fetchOverviewBundle,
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

function isCompleteBundle(cached) {
  return Boolean(
    cached &&
      cached.footfall !== null &&
      cached.footfall !== undefined &&
      cached.avgDwellMinutes !== null &&
      cached.avgDwellMinutes !== undefined &&
      Array.isArray(cached.occupancyBuckets) &&
      Array.isArray(cached.demographicsBuckets)
  );
}

function resolveInitialState(siteId, timeZone, dateRange) {
  const bounds = getRangeBounds(dateRange.preset, timeZone, dateRange.customYmd);
  const isMultiDay = dateRange.preset === '7d';
  if (siteId) {
    const rangeKey = getEffectiveRangeKey(dateRange, timeZone);
    const cached = getCachedOverview(siteId, rangeKey);
    if (isCompleteBundle(cached)) {
      return {
        ready: true,
        data: {
          footfall: Number(cached.footfall ?? 0),
          prevFootfall: cached.prevFootfall ?? null,
          avgDwellMinutes: Number(cached.avgDwellMinutes ?? 0),
          prevAvgDwellMinutes: cached.prevAvgDwellMinutes ?? null,
          occupancyBuckets: cached.occupancyBuckets,
          prevOccupancyBuckets: Array.isArray(cached.prevOccupancyBuckets)
            ? cached.prevOccupancyBuckets
            : [],
          demographicsBuckets: cached.demographicsBuckets,
          isToday: bounds.isToday,
          isMultiDay,
        },
      };
    }
  }
  return {
    ready: false,
    data: {
      footfall: 0,
      prevFootfall: null,
      avgDwellMinutes: 0,
      prevAvgDwellMinutes: null,
      occupancyBuckets: [],
      prevOccupancyBuckets: [],
      demographicsBuckets: [],
      isToday: bounds.isToday,
      isMultiDay,
    },
  };
}

export function OverviewPage() {
  const { selectedSite, selectedSiteId, dateRange, sitesError, t } = useSite();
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
  const [viewState, setViewState] = useState(() => ({
    key: `${selectedSiteId}:${rangeKey}`,
    ...resolveInitialState(selectedSiteId, timeZone, dateRange),
  }));

  const currentViewKey = `${selectedSiteId}:${rangeKey}`;
  const activeState = useMemo(() => {
    if (viewState.key === currentViewKey) {
      return viewState;
    }
    return {
      key: currentViewKey,
      ...resolveInitialState(selectedSiteId, timeZone, dateRange),
    };
  }, [viewState, currentViewKey, selectedSiteId, timeZone, dateRange]);

  const metrics = activeState.data;
  const loading = !selectedSiteId || !activeState.ready;

  useEffect(() => {
    if (!selectedSiteId) return undefined;

    let active = true;
    let prefetchTimer = null;
    const viewKey = `${selectedSiteId}:${rangeKey}`;
    const cached = getCachedOverview(selectedSiteId, rangeKey);
    const initial = resolveInitialState(selectedSiteId, timeZone, dateRange);

    setErrorMsg('');
    setViewState({ key: viewKey, ...initial });

    const staleMs = initial.data.isToday ? ANALYTICS_STALE_MS : HISTORICAL_STALE_MS;

    const scheduleEntriesPrefetch = () => {
      prefetchTimer = setTimeout(() => {
        if (!active) return;
        const cachedEe = getCachedEntries(selectedSiteId, rangeKey, 10, 1);
        if (!isFresh(cachedEe, staleMs)) {
          fetchEntryExitCached({
            siteId: selectedSiteId,
            timeZone,
            dateRange,
            pageSize: 10,
            pageNumber: 1,
          }).catch(() => {});
        }
      }, 450);
    };

    async function loadAllAtOnce() {
      if (initial.ready && isFresh(cached, staleMs)) {
        scheduleEntriesPrefetch();
        return;
      }

      try {
        const bundle = await fetchOverviewBundle({
          siteId: selectedSiteId,
          timeZone,
          dateRange,
        });
        if (!active) return;

        resetSiteFootfallDelta(selectedSiteId);
        // Single atomic state commit: all KPIs, comparisons, and charts appear at once
        setViewState({
          key: viewKey,
          ready: true,
          data: {
            footfall: bundle.footfall,
            prevFootfall: bundle.prevFootfall,
            avgDwellMinutes: bundle.avgDwellMinutes,
            prevAvgDwellMinutes: bundle.prevAvgDwellMinutes,
            occupancyBuckets: bundle.occupancyBuckets,
            prevOccupancyBuckets: bundle.prevOccupancyBuckets,
            demographicsBuckets: bundle.demographicsBuckets,
            isToday: bundle.isToday,
            isMultiDay: bundle.isMultiDay,
          },
        });
        scheduleEntriesPrefetch();
      } catch (err) {
        if (active && !initial.ready) {
          setErrorMsg(err?.message || 'Failed to load dashboard analytics.');
        }
      }
    }

    loadAllAtOnce();
    return () => {
      active = false;
      if (prefetchTimer) clearTimeout(prefetchTimer);
    };
  }, [selectedSiteId, timeZone, dateRange, rangeKey, resetSiteFootfallDelta]);

  const liveSocketSite = selectedSiteId ? liveOccupancyBySite[selectedSiteId] : null;
  const liveFootfallIncrement =
    metrics.isToday && selectedSiteId ? liveFootfallDeltaBySite[selectedSiteId] || 0 : 0;

  const displayedFootfall = metrics.footfall + liveFootfallIncrement;

  const displayedOccupancy = useMemo(() => {
    if (metrics.isToday && liveSocketSite && typeof liveSocketSite.siteOccupancy === 'number') {
      return liveSocketSite.siteOccupancy;
    }
    const buckets = metrics.occupancyBuckets;
    if (buckets.length === 0) return 0;
    const latest = buckets[buckets.length - 1];
    return Math.round(Number(latest?.avg ?? 0));
  }, [metrics.isToday, metrics.occupancyBuckets, liveSocketSite]);

  const occupancyDelta = useMemo(() => {
    const prevBuckets = metrics.prevOccupancyBuckets;
    if (!prevBuckets.length) return null;
    const latestCurrent = metrics.occupancyBuckets[metrics.occupancyBuckets.length - 1];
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

  const footfallDelta = useMemo(
    () => computeDelta(displayedFootfall, metrics.prevFootfall),
    [displayedFootfall, metrics.prevFootfall]
  );

  const dwellDelta = useMemo(
    () => computeDelta(metrics.avgDwellMinutes, metrics.prevAvgDwellMinutes),
    [metrics.avgDwellMinutes, metrics.prevAvgDwellMinutes]
  );

  const occupancyChartData = useMemo(() => {
    const mapped = metrics.occupancyBuckets.map((bucket) => ({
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

  const demographicsChartData = useMemo(
    () =>
      metrics.demographicsBuckets.map((bucket) => ({
        label: formatBucketLabel(bucket, metrics.isMultiDay),
        male: Math.round(Number(bucket.male ?? 0) * 10) / 10,
        female: Math.round(Number(bucket.female ?? 0) * 10) / 10,
      })),
    [metrics.demographicsBuckets, metrics.isMultiDay]
  );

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
        loading={loading}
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
        loading={loading}
        showLiveMarker={metrics.isToday}
      />

      <h2 className="ks-section-title mt-4">{t('demographics')}</h2>

      <Row className="g-3">
        <Col lg={4}>
          <DemographicsPieCard
            maleTotal={maleTotal}
            femaleTotal={femaleTotal}
            loading={loading}
          />
        </Col>
        <Col lg={8}>
          <DemographicsTrendCard data={demographicsChartData} loading={loading} />
        </Col>
      </Row>
    </div>
  );
}
