import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Spinner } from 'react-bootstrap';
import { useSite } from '../../context/SiteContext';

function LiveMarkerLabel({ viewBox }) {
  if (!viewBox) return null;
  const x = viewBox.x;
  const y = viewBox.y;
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x={-10} y={-4} width={20} height={34} rx={4} fill="#9f1b1b" />
      <text
        x={0}
        y={13}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#ffffff"
        fontSize={9}
        fontWeight={700}
        letterSpacing={0.6}
        transform="rotate(-90 0 13)"
      >
        LIVE
      </text>
    </g>
  );
}

function CustomOccupancyTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const val = payload[0]?.value ?? 0;
  return (
    <div
      className="bg-white border rounded-2 px-3 py-2 shadow-sm"
      style={{ fontSize: '0.78rem' }}
    >
      <div className="fw-semibold text-dark mb-1">{label}</div>
      <div className="d-flex align-items-center gap-2 text-secondary">
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: '#4b9691',
            display: 'inline-block',
          }}
        />
        <span>
          Occupancy: <strong className="text-dark">{Math.round(Number(val))}</strong>
        </span>
      </div>
    </div>
  );
}

export function OccupancyChart({ data, loading, showLiveMarker }) {
  const { t } = useSite();
  const latestLabel = data.length > 0 ? data[data.length - 1].label : null;

  return (
    <div className="ks-card ks-chart-card mb-3">
      <div className="ks-chart-header">
        <h3 className="ks-chart-title">{t('overallOccupancy')}</h3>
        <div className="ks-legend-inline">
          <span className="ks-legend-item">
            <span className="ks-legend-dot" style={{ backgroundColor: '#4b9691' }} />
            <span>{t('occupancy')}</span>
          </span>
        </div>
      </div>

      {loading ? (
        <div className="d-flex align-items-center justify-content-center" style={{ height: 245 }}>
          <Spinner animation="border" size="sm" style={{ color: '#4b9691' }} />
        </div>
      ) : data.length === 0 ? (
        <div
          className="d-flex align-items-center justify-content-center text-muted"
          style={{ height: 245, fontSize: '0.86rem' }}
        >
          No occupancy timeline data available for this period.
        </div>
      ) : (
        <div style={{ width: '100%', height: 245 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 18, right: 20, left: 6, bottom: 18 }}>
              <defs>
                <linearGradient id="occupancyAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4b9691" stopOpacity={0.26} />
                  <stop offset="95%" stopColor="#4b9691" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#eef1f4" strokeDasharray="0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#6b7280' }}
                axisLine={{ stroke: '#e5e7eb' }}
                tickLine={false}
                minTickGap={22}
                label={{
                  value: t('time'),
                  position: 'insideBottom',
                  offset: -12,
                  style: { fontSize: 11, fill: '#4b5563', fontWeight: 500 },
                }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#6b7280' }}
                axisLine={{ stroke: '#e5e7eb' }}
                tickLine={false}
                width={44}
                label={{
                  value: t('count'),
                  angle: -90,
                  position: 'insideLeft',
                  offset: 6,
                  style: { fontSize: 11, fill: '#4b5563', fontWeight: 500, textAnchor: 'middle' },
                }}
              />
              <Tooltip content={<CustomOccupancyTooltip />} />
              <Area
                type="monotone"
                dataKey="occupancy"
                stroke="#4b9691"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#occupancyAreaGradient)"
                isAnimationActive={false}
                activeDot={{ r: 4, fill: '#4b9691', stroke: '#ffffff', strokeWidth: 2 }}
              />
              {showLiveMarker && latestLabel && (
                <ReferenceLine
                  x={latestLabel}
                  stroke="#9f1b1b"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={<LiveMarkerLabel />}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
