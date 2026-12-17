import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Col, Row } from 'react-bootstrap';
import { analyticsApi } from '../services/api';
import { useSite } from '../context/SiteContext';
import { useSocket } from '../context/SocketContext';
import {
  computeDelta,
  formatBucketLabel,
  getRangeBounds,
} from '../utils/dateUtils';
import { DateRangeSelector } from '../components/layout/DateRangeSelector';
import { KpiCards } from '../components/dashboard/KpiCards';
import { OccupancyChart } from '../components/dashboard/OccupancyChart';
import { DemographicsPieCard } from '../components/dashboard/DemographicsPieCard';
import { DemographicsTrendCard } from '../components/dashboard/DemographicsTrendCard';

export function OverviewPage() {
  const { selectedSite, selectedSiteId, dateRange, sitesError, t } = useSite();
  const {
    liveOccupancyBySite,
    liveFootfallDeltaBySite,
    resetSiteFootfallDelta,
  } = useSocket();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [metrics, setMetrics] = useState({
    footfall: 0,
    prevFootfall: null,
    avgDwellMinutes: 0,
    prevAvgDwellMinutes: null,
    occupancyBuckets: [],
    prevOccupancyBuckets: [],
    demographicsBuckets: [],
    isToday: true,
    isMultiDay: false,
  });

  const timeZone = selectedSite?.timezone || 'UTC';

  useEffect(() => {
    if (!selectedSiteId) return undefined;

    const controller = new AbortController();
    const bounds = getRangeBounds(dateRange.preset, timeZone, dateRange.customYmd);
    const isMultiDay = dateRange.preset === '7d';

    setLoading(true);
    setErrorMsg('');

    async function loadOverview() {
      try {
        const currentPromises = [
          analyticsApi.getFootfall(
            { siteId: selectedSiteId, fromUtc: bounds.fromUtc, toUtc: bounds.toUtc },
            controller.signal
          ),
          analyticsApi.getDwell(
            { siteId: selectedSiteId, fromUtc: bounds.fromUtc, toUtc: bounds.toUtc },
            controller.signal
          ),
          analyticsApi.getOccupancy(
            { siteId: selectedSiteId, fromUtc: bounds.fromUtc, toUtc: bounds.toUtc },
            controller.signal
          ),
          analyticsApi.getDemographics(
            { siteId: selectedSiteId, fromUtc: bounds.fromUtc, toUtc: bounds.toUtc },
            controller.signal
          ),
        ];

        const prevPromises =
          bounds.prevFromUtc !== undefined
            ? [
                analyticsApi.getFootfall(
                  {
                    siteId: selectedSiteId,
                    fromUtc: bounds.prevFromUtc,
                    toUtc: bounds.prevToUtc,
                  },
                  controller.signal
                ),
                analyticsApi.getDwell(
                  {
                    siteId: selectedSiteId,
                    fromUtc: bounds.prevFromUtc,
                    toUtc: bounds.prevToUtc,
                  },
                  controller.signal
                ),
                analyticsApi.getOccupancy(
                  {
                    siteId: selectedSiteId,
                    fromUtc: bounds.prevFromUtc,
                    toUtc: bounds.prevFullToUtc,
                  },
                  controller.signal
                ),
              ]
            : [];

        const [footfallRes, dwellRes, occRes, demoRes] = await Promise.all(currentPromises);
        const prevSettled = prevPromises.length
          ? await Promise.allSettled(prevPromises)
          : [];

        const prevFootfall =
          prevSettled[0]?.status === 'fulfilled'
            ? Number(prevSettled[0].value?.footfall ?? 0)
            : null;
        const prevAvgDwellMinutes =
          prevSettled[1]?.status === 'fulfilled'
            ? Number(prevSettled[1].value?.avgDwellMinutes ?? 0)
            : null;
        const prevOccupancyBuckets =
          prevSettled[2]?.status === 'fulfilled' &&
          Array.isArray(prevSettled[2].value?.buckets)
            ? prevSettled[2].value.buckets
            : [];

        resetSiteFootfallDelta(selectedSiteId);

        setMetrics({
          footfall: Number(footfallRes?.footfall ?? 0),
          prevFootfall,
          avgDwellMinutes: Number(dwellRes?.avgDwellMinutes ?? 0),
          prevAvgDwellMinutes,
          occupancyBuckets: Array.isArray(occRes?.buckets) ? occRes.buckets : [],
          prevOccupancyBuckets,
          demographicsBuckets: Array.isArray(demoRes?.buckets) ? demoRes.buckets : [],
          isToday: bounds.isToday,
          isMultiDay,
        });
      } catch (err) {
        if (err.name !== 'AbortError') {
          setErrorMsg(err?.message || 'Failed to load dashboard analytics.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadOverview();
    return () => controller.abort();
  }, [selectedSiteId, timeZone, dateRange, resetSiteFootfallDelta]);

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
