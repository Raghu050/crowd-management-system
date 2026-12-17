import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Spinner } from 'react-bootstrap';
import { useSite } from '../../context/SiteContext';

function CustomDemographicsTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div
      className="bg-white border rounded-2 px-3 py-2 shadow-sm"
      style={{ fontSize: '0.78rem' }}
    >
      <div className="fw-semibold text-dark mb-1">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="d-flex align-items-center gap-2 text-secondary">
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: entry.stroke,
              display: 'inline-block',
            }}
          />
          <span>
            {entry.name}: <strong className="text-dark">{Math.round(Number(entry.value))}</strong>
          </span>
        </div>
      ))}
    </div>
  );
}

export function DemographicsTrendCard({ data, loading }) {
  const { t } = useSite();

  return (
    <div className="ks-card ks-chart-card h-100">
      <div className="ks-chart-header">
        <h3 className="ks-chart-title">{t('demographicsAnalysis')}</h3>
        <div className="ks-legend-inline">
          <span className="ks-legend-item">
            <span className="ks-legend-dot" style={{ backgroundColor: '#5d9b97' }} />
            <span>{t('male')}</span>
          </span>
          <span className="ks-legend-item">
            <span className="ks-legend-dot" style={{ backgroundColor: '#b3d6d4' }} />
            <span>{t('female')}</span>
          </span>
        </div>
      </div>

      {loading ? (
        <div className="d-flex align-items-center justify-content-center" style={{ height: 265 }}>
          <Spinner animation="border" size="sm" style={{ color: '#4b9691' }} />
        </div>
      ) : data.length === 0 ? (
        <div
          className="d-flex align-items-center justify-content-center text-muted"
          style={{ height: 265, fontSize: '0.86rem' }}
        >
          No demographic trend data available for this period.
        </div>
      ) : (
        <div style={{ width: '100%', height: 265 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 12, right: 18, left: 6, bottom: 18 }}>
              <defs>
                <linearGradient id="maleAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#5d9b97" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#5d9b97" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="femaleAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#9ccbc8" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#9ccbc8" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#eef1f4" />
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
              <Tooltip content={<CustomDemographicsTooltip />} />
              <Area
                type="monotone"
                dataKey="male"
                name={t('male')}
                stroke="#5d9b97"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#maleAreaGradient)"
                isAnimationActive={false}
                activeDot={{ r: 4, fill: '#5d9b97', stroke: '#ffffff', strokeWidth: 2 }}
              />
              <Area
                type="monotone"
                dataKey="female"
                name={t('female')}
                stroke="#9ccbc8"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#femaleAreaGradient)"
                isAnimationActive={false}
                activeDot={{ r: 4, fill: '#9ccbc8', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
