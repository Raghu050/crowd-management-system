import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Radio, X } from 'lucide-react';
import { useSocket } from '../../context/SocketContext';
import { useSite } from '../../context/SiteContext';
import { formatAlertTimestamp } from '../../utils/dateUtils';

export function AlertsDrawer() {
  const { alerts, alertsDrawerOpen, closeAlertsDrawer, isConnected } = useSocket();
  const { selectedSite, selectedSiteId, t } = useSite();
  const [scope, setScope] = useState('all'); // 'all' | 'site'

  useEffect(() => {
    if (!alertsDrawerOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeAlertsDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [alertsDrawerOpen, closeAlertsDrawer]);

  const visibleAlerts = useMemo(() => {
    if (scope === 'site' && selectedSiteId) {
      return alerts.filter((a) => a.siteId === selectedSiteId);
    }
    return alerts;
  }, [alerts, scope, selectedSiteId]);

  if (!alertsDrawerOpen) return null;

  const siteTz = selectedSite?.timezone || 'UTC';

  return (
    <div
      className="ks-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAlertsDrawer();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t('alerts')}
    >
      <aside className="ks-alerts-drawer">
        <div className="ks-alerts-header">
          <div className="d-flex align-items-center gap-2">
            <h2>{t('alerts')}</h2>
            <span
              className="d-inline-flex align-items-center gap-1 px-2 py-0 rounded-pill"
              style={{
                fontSize: '0.68rem',
                fontWeight: 600,
                background: isConnected ? '#e6f6ef' : '#f3f4f6',
                color: isConnected ? '#15803d' : '#6b7280',
                height: 20,
              }}
              title={isConnected ? 'Socket.IO Connected' : 'Socket.IO Disconnected'}
            >
              <Radio size={11} />
              {isConnected ? 'Live' : 'Offline'}
            </span>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-light border-0 bg-transparent p-1 text-dark"
            onClick={closeAlertsDrawer}
            aria-label="Close alerts drawer"
          >
            <X size={19} />
          </button>
        </div>

        <div className="px-3 pb-2 d-flex gap-2">
          <button
            type="button"
            onClick={() => setScope('all')}
            className="btn btn-sm"
            style={{
              fontSize: '0.74rem',
              fontWeight: 500,
              borderRadius: 999,
              padding: '2px 10px',
              background: scope === 'all' ? '#4b9691' : '#f3f4f6',
              color: scope === 'all' ? '#ffffff' : '#4b5563',
              border: 'none',
            }}
          >
            {t('allSites')} ({alerts.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('site')}
            className="btn btn-sm"
            style={{
              fontSize: '0.74rem',
              fontWeight: 500,
              borderRadius: 999,
              padding: '2px 10px',
              background: scope === 'site' ? '#4b9691' : '#f3f4f6',
              color: scope === 'site' ? '#ffffff' : '#4b5563',
              border: 'none',
            }}
          >
            {t('currentSite')}
          </button>
        </div>

        <div className="ks-alerts-body">
          {visibleAlerts.length === 0 ? (
            <div className="text-center text-muted py-5 px-3" style={{ fontSize: '0.86rem' }}>
              <div className="mb-2 fw-medium text-secondary">{t('noAlertsYet')}</div>
              <div className="small text-muted">
                Real-time entry &amp; exit zone alerts stream here automatically via Socket.IO.
              </div>
            </div>
          ) : (
            visibleAlerts.map((item, idx) => {
              const { dateText, timeText } = formatAlertTimestamp(item.ts, siteTz);
              const isExit = item.direction.includes('exit');
              const actionWord = isExit ? t('exited') : t('entered');
              const sev = ['high', 'medium', 'low'].includes(item.severity)
                ? item.severity
                : 'low';

              return (
                <div
                  key={item.id}
                  className={`ks-alert-card ${idx === 0 ? 'is-latest' : ''}`}
                >
                  <div className="ks-alert-time">
                    {dateText} <strong>{timeText}</strong>
                  </div>
                  <div className="ks-alert-title">
                    {item.personName} {actionWord}
                  </div>
                  <div className="ks-alert-meta">
                    <span className="ks-alert-zone text-truncate">
                      <MapPin size={12} className="flex-shrink-0" />
                      <span className="text-truncate">{item.zoneName}</span>
                    </span>
                    <span className={`ks-severity-badge ks-severity-${sev}`}>{sev}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
