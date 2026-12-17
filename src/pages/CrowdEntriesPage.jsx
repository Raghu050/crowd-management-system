import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Spinner, Table } from 'react-bootstrap';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  ANALYTICS_STALE_MS,
  getCachedEntries,
  isFresh,
} from '../services/dataCache';
import { fetchEntryExitCached } from '../services/prefetch';
import { DateRangeSelector } from '../components/layout/DateRangeSelector';
import {
  formatDwellTable,
  formatTime12h,
  getEffectiveRangeKey,
} from '../utils/dateUtils';

const PAGE_SIZE = 10;

const AVATAR_PALETTE = [
  '#4b9691',
  '#3e6b68',
  '#5d737e',
  '#6c7a89',
  '#7d6b7d',
  '#8c7a5b',
  '#486581',
];

function getAvatarBadge(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (name.slice(0, 2) || 'V').toUpperCase();
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_PALETTE.length;
  }
  return {
    initials,
    bg: AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length],
  };
}

function formatSex(gender, t) {
  if (!gender) return '--';
  const lower = String(gender).toLowerCase();
  if (lower === 'male') return t('male');
  if (lower === 'female') return t('female');
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function buildPaginationItems(currentPage, totalPages) {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  if (currentPage <= 3) {
    return [1, 2, 3, 4, 'ellipsis-end', totalPages];
  }
  if (currentPage >= totalPages - 2) {
    return [
      1,
      'ellipsis-start',
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }
  return [
    1,
    'ellipsis-start',
    currentPage - 1,
    currentPage,
    currentPage + 1,
    'ellipsis-end',
    totalPages,
  ];
}

function readCachedPage(siteId, rangeKey, pageNumber) {
  if (!siteId) return null;
  return getCachedEntries(siteId, rangeKey, PAGE_SIZE, pageNumber);
}

export function CrowdEntriesPage() {
  const { selectedSite, selectedSiteId, dateRange, sitesError, t } = useSite();
  const timeZone = selectedSite?.timezone || 'UTC';
  const rangeKey = useMemo(
    () => getEffectiveRangeKey(dateRange, timeZone),
    [dateRange, timeZone]
  );

  const [pageNumber, setPageNumber] = useState(1);
  const [errorMsg, setErrorMsg] = useState('');
  const [isFetchingUncached, setIsFetchingUncached] = useState(false);

  const [tableState, setTableState] = useState(() => {
    const cached = readCachedPage(selectedSiteId, rangeKey, 1);
    return {
      key: `${selectedSiteId}:${rangeKey}:1`,
      data: cached || { records: [], totalRecords: 0, totalPages: 1 },
      hasData: Boolean(cached),
    };
  });

  // Reset to page 1 when site or date filter changes
  useEffect(() => {
    setPageNumber(1);
  }, [selectedSiteId, dateRange]);

  const currentViewPrefix = `${selectedSiteId}:${rangeKey}:`;
  const activeCached = readCachedPage(selectedSiteId, rangeKey, pageNumber);
  const sameSiteAndRangeFallback =
    tableState.hasData &&
    tableState.key.startsWith(currentViewPrefix) &&
    tableState.data.records.length > 0;

  // Immediately show cached page, or keep current site's rows while an uncached page loads
  const displayedTable =
    activeCached ||
    (sameSiteAndRangeFallback
      ? tableState.data
      : { records: [], totalRecords: 0, totalPages: 1 });
  const showInitialSpinner = !activeCached && !sameSiteAndRangeFallback;
  const showSubtleRefreshBar =
    !activeCached && isFetchingUncached && sameSiteAndRangeFallback;

  useEffect(() => {
    if (!selectedSiteId) return undefined;

    let active = true;
    const viewKey = `${selectedSiteId}:${rangeKey}:${pageNumber}`;
    const cached = readCachedPage(selectedSiteId, rangeKey, pageNumber);

    setErrorMsg('');
    if (cached) {
      setTableState({ key: viewKey, data: cached, hasData: true });
      setIsFetchingUncached(false);
    } else {
      setIsFetchingUncached(true);
    }

    async function loadEntries() {
      try {
        let latestData = cached;
        if (!cached || !isFresh(cached, ANALYTICS_STALE_MS)) {
          latestData = await fetchEntryExitCached({
            siteId: selectedSiteId,
            timeZone,
            dateRange,
            pageSize: PAGE_SIZE,
            pageNumber,
          });
          if (active && latestData) {
            setTableState({ key: viewKey, data: latestData, hasData: true });
          }
        }

        // Prefetch next page in background so pagination feels instant
        const totalPages = latestData?.totalPages || 1;
        const nextPage = pageNumber + 1;
        if (nextPage <= totalPages) {
          const nextCached = readCachedPage(selectedSiteId, rangeKey, nextPage);
          if (!isFresh(nextCached, ANALYTICS_STALE_MS)) {
            fetchEntryExitCached({
              siteId: selectedSiteId,
              timeZone,
              dateRange,
              pageSize: PAGE_SIZE,
              pageNumber: nextPage,
            }).catch(() => {});
          }
        }
      } catch (err) {
        if (active && !cached) {
          setErrorMsg(err?.message || 'Failed to load crowd entry-exit records.');
        }
      } finally {
        if (active) {
          setIsFetchingUncached(false);
        }
      }
    }

    loadEntries();
    return () => {
      active = false;
    };
  }, [selectedSiteId, timeZone, dateRange, rangeKey, pageNumber]);

  const paginationItems = useMemo(
    () => buildPaginationItems(pageNumber, displayedTable.totalPages),
    [pageNumber, displayedTable.totalPages]
  );

  return (
    <div>
      <div className="ks-page-header">
        <h1 className="ks-page-title">{t('crowdEntries')}</h1>
        <DateRangeSelector />
      </div>

      {(sitesError || errorMsg) && (
        <Alert variant="danger" className="py-2 px-3 mb-3" style={{ fontSize: '0.85rem' }}>
          {sitesError || errorMsg}
        </Alert>
      )}

      <div className={`ks-table-card position-relative ${showSubtleRefreshBar ? 'is-refreshing' : ''}`}>
        {showSubtleRefreshBar && <div className="ks-refresh-bar" aria-hidden="true" />}
        <Table responsive className="ks-entries-table">
          <thead>
            <tr>
              <th>{t('name')}</th>
              <th>{t('sex')}</th>
              <th>{t('entry')}</th>
              <th>{t('exit')}</th>
              <th>{t('dwellTime')}</th>
            </tr>
          </thead>
          <tbody>
            {showInitialSpinner ? (
              <tr>
                <td colSpan={5} className="text-center py-5">
                  <Spinner animation="border" size="sm" style={{ color: '#4b9691' }} />
                </td>
              </tr>
            ) : displayedTable.records.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center text-muted py-5">
                  {t('noRecords')}
                </td>
              </tr>
            ) : (
              displayedTable.records.map((rec, idx) => {
                const avatar = getAvatarBadge(rec.personName);
                const rowKey = `${rec.personId || idx}-${rec.entryUtc || idx}`;
                return (
                  <tr key={rowKey}>
                    <td>
                      <div className="ks-visitor-cell">
                        <span
                          className="ks-visitor-avatar"
                          style={{ backgroundColor: avatar.bg }}
                          aria-hidden="true"
                        >
                          {avatar.initials}
                        </span>
                        <span className="text-dark fw-medium">{rec.personName || 'Visitor'}</span>
                      </div>
                    </td>
                    <td>{formatSex(rec.gender, t)}</td>
                    <td title={rec.entryLocal || ''}>
                      {formatTime12h(rec.entryUtc, timeZone)}
                    </td>
                    <td title={rec.exitLocal || 'Visitor still inside venue'}>
                      {rec.exitUtc ? formatTime12h(rec.exitUtc, timeZone) : '--'}
                    </td>
                    <td
                      title={
                        rec.dwellMinutes !== null && rec.dwellMinutes !== undefined
                          ? `${rec.dwellMinutes} min`
                          : 'Active session'
                      }
                    >
                      {formatDwellTable(rec.dwellMinutes)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </Table>
      </div>

      {displayedTable.totalRecords > 0 && (
        <div className="d-flex flex-column align-items-center gap-2 mt-3">
          <nav className="ks-pagination-bar mt-0" aria-label="Crowd entries pagination">
            <button
              type="button"
              className="ks-page-btn"
              disabled={pageNumber <= 1}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft size={16} />
            </button>

            {paginationItems.map((item) => {
              if (typeof item === 'string') {
                return (
                  <span key={item} className="ks-page-ellipsis" aria-hidden="true">
                    ...
                  </span>
                );
              }
              return (
                <button
                  key={item}
                  type="button"
                  className={`ks-page-btn ${item === pageNumber ? 'active' : ''}`}
                  onClick={() => setPageNumber(item)}
                  aria-current={item === pageNumber ? 'page' : undefined}
                >
                  {item}
                </button>
              );
            })}

            <button
              type="button"
              className="ks-page-btn"
              disabled={pageNumber >= displayedTable.totalPages}
              onClick={() => setPageNumber((p) => Math.min(displayedTable.totalPages, p + 1))}
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </nav>

          <div className="text-muted" style={{ fontSize: '0.75rem' }}>
            Page {pageNumber} of {displayedTable.totalPages.toLocaleString()} &bull;{' '}
            {displayedTable.totalRecords.toLocaleString()} total records
          </div>
        </div>
      )}
    </div>
  );
}
