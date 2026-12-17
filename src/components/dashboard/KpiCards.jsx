import React from 'react';
import { Col, Placeholder, Row } from 'react-bootstrap';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatDwellKpi } from '../../utils/dateUtils';
import { useSite } from '../../context/SiteContext';

function TrendComparison({ delta, baselineLoading, t }) {
  if (!delta && baselineLoading) {
    return (
      <div className="ks-kpi-trend">
        <Placeholder animation="glow">
          <Placeholder xs={6} size="xs" />
        </Placeholder>
      </div>
    );
  }

  if (!delta) {
    return (
      <div className="ks-kpi-trend">
        <span className="text-muted">{t('noPriorBaseline')}</span>
      </div>
    );
  }

  const isUp = delta.direction === 'up';
  const Icon = isUp ? TrendingUp : TrendingDown;
  const label =
    delta.pct === 0
      ? t('sameAsYesterday')
      : `${delta.pct}% ${isUp ? t('moreThanYesterday') : t('lessThanYesterday')}`;

  return (
    <div className="ks-kpi-trend">
      <Icon
        size={15}
        strokeWidth={2.2}
        className={isUp ? 'ks-trend-icon-up' : 'ks-trend-icon-down'}
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}

export function KpiCards({
  loading,
  occupancyLoading,
  footfallLoading,
  dwellLoading,
  baselineLoading = false,
  liveOccupancy,
  occupancyDelta,
  footfall,
  footfallDelta,
  avgDwellMinutes,
  dwellDelta,
  isToday,
  isLiveStreaming,
}) {
  const { t } = useSite();
  const isOccLoading = occupancyLoading ?? loading;
  const isFootfallLoading = footfallLoading ?? loading;
  const isDwellLoading = dwellLoading ?? loading;

  return (
    <Row className="g-3 mb-3">
      <Col lg={8}>
        <div className="ks-card h-100">
          <div className="ks-kpi-combined">
            <div className="ks-kpi-cell">
              <div className="d-flex align-items-center justify-content-between">
                <div className="ks-kpi-label">{t('liveOccupancy')}</div>
                {isLiveStreaming && isToday && (
                  <span
                    className="d-inline-flex align-items-center gap-1"
                    style={{ fontSize: '0.68rem', color: '#16a34a', fontWeight: 600 }}
                    title="Receiving real-time Socket.IO updates"
                  >
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        backgroundColor: '#16a34a',
                      }}
                    />
                    LIVE
                  </span>
                )}
              </div>

              {isOccLoading ? (
                <Placeholder animation="glow">
                  <Placeholder xs={5} size="lg" className="mb-2" />
                  <Placeholder xs={7} size="sm" />
                </Placeholder>
              ) : (
                <>
                  <div className="ks-kpi-value">
                    {Number(liveOccupancy || 0).toLocaleString()}
                  </div>
                  <TrendComparison
                    delta={occupancyDelta}
                    baselineLoading={baselineLoading}
                    t={t}
                  />
                </>
              )}
            </div>

            <div className="ks-kpi-cell">
              <div className="ks-kpi-label">
                {isToday ? t('todaysFootfall') : t('periodFootfall')}
              </div>

              {isFootfallLoading ? (
                <Placeholder animation="glow">
                  <Placeholder xs={5} size="lg" className="mb-2" />
                  <Placeholder xs={7} size="sm" />
                </Placeholder>
              ) : (
                <>
                  <div className="ks-kpi-value">
                    {Number(footfall || 0).toLocaleString()}
                  </div>
                  <TrendComparison
                    delta={footfallDelta}
                    baselineLoading={baselineLoading}
                    t={t}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      </Col>

      <Col lg={4}>
        <div className="ks-card h-100">
          <div className="ks-kpi-cell h-100">
            <div className="ks-kpi-label">{t('avgDwellTime')}</div>

            {isDwellLoading ? (
              <Placeholder animation="glow">
                <Placeholder xs={7} size="lg" className="mb-2" />
                <Placeholder xs={7} size="sm" />
              </Placeholder>
            ) : (
              <>
                <div className="ks-kpi-value">{formatDwellKpi(avgDwellMinutes)}</div>
                <TrendComparison
                  delta={dwellDelta}
                  baselineLoading={baselineLoading}
                  t={t}
                />
              </>
            )}
          </div>
        </div>
      </Col>
    </Row>
  );
}
