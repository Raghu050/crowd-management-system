import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Spinner } from 'react-bootstrap';
import { useSite } from '../../context/SiteContext';

function PersonIcon({ color }) {
  return (
    <svg width="16" height="20" viewBox="0 0 16 20" fill="none" aria-hidden="true">
      <circle cx="8" cy="4" r="2.4" fill={color} />
      <path
        d="M4.2 9.2C4.2 8.1 5.1 7.2 6.2 7.2H9.8C10.9 7.2 11.8 8.1 11.8 9.2V13.4H10.1V18.5H5.9V13.4H4.2V9.2Z"
        fill={color}
      />
    </svg>
  );
}

export function DemographicsPieCard({ maleTotal, femaleTotal, loading }) {
  const { t } = useSite();
  const total = maleTotal + femaleTotal;
  const malePct = total > 0 ? Math.round((maleTotal / total) * 100) : 0;
  const femalePct = total > 0 ? 100 - malePct : 0;

  const pieData =
    total > 0
      ? [
          { name: t('male'), value: maleTotal, color: '#6ea4a0' },
          { name: t('female'), value: femaleTotal, color: '#b7dad8' },
        ]
      : [{ name: 'No Data', value: 1, color: '#e5e7eb' }];

  return (
    <div className="ks-card ks-chart-card h-100 d-flex flex-column justify-content-between">
      <h3 className="ks-chart-title">{t('chartOfDemographics')}</h3>

      {loading ? (
        <div className="d-flex align-items-center justify-content-center" style={{ height: 240 }}>
          <Spinner animation="border" size="sm" style={{ color: '#4b9691' }} />
        </div>
      ) : (
        <>
          <div className="ks-donut-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={82}
                  paddingAngle={total > 0 ? 4 : 0}
                  cornerRadius={8}
                  startAngle={90}
                  endAngle={-270}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {pieData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                {total > 0 && (
                  <Tooltip
                    formatter={(val, name) => [
                      `${Math.round(Number(val)).toLocaleString()} (${Math.round(
                        (Number(val) / total) * 100
                      )}%)`,
                      name,
                    ]}
                    contentStyle={{
                      fontSize: '0.78rem',
                      borderRadius: 8,
                      border: '1px solid #e5e7eb',
                    }}
                  />
                )}
              </PieChart>
            </ResponsiveContainer>

            <div className="ks-donut-center">
              <span className="ks-donut-center-label">{t('totalCrowd')}</span>
              <span className="ks-donut-center-value">{total > 0 ? '100%' : '0%'}</span>
            </div>
          </div>

          <div className="ks-gender-breakdown">
            <div className="ks-gender-row">
              <PersonIcon color="#6ea4a0" />
              <span>
                <strong>{malePct}%</strong> {t('males')}
              </span>
            </div>
            <div className="ks-gender-row">
              <PersonIcon color="#a2ccc9" />
              <span>
                <strong>{femalePct}%</strong> {t('females')}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
