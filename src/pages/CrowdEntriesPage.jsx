import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Spinner, Table } from 'react-bootstrap';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { analyticsApi } from '../services/api';
import { useSite } from '../context/SiteContext';
import { DateRangeSelector } from '../components/layout/DateRangeSelector';
import { formatDwellTable, formatTime12h, getRangeBounds } from '../utils/dateUtils';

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

export function CrowdEntriesPage() {
  const { selectedSite, selectedSiteId, dateRange, sitesError, t } = useSite();
  const timeZone = selectedSite?.timezone || 'UTC';

  const [pageNumber, setPageNumber] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [tableData, setTableData] = useState({
    records: [],
    totalRecords: 0,
    totalPages: 1,
  });

  // Reset to page 1 when site or date filter changes
  useEffect(() => {
    setPageNumber(1);
  }, [selectedSiteId, dateRange]);

  useEffect(() => {
    if (!selectedSiteId) return undefined;

    const controller = new AbortController();
    const bounds = getRangeBounds(dateRange.preset, timeZone, dateRange.customYmd);

    setLoading(true);
    setErrorMsg('');

    async function loadEntries() {
      try {
        const res = await analyticsApi.getEntryExit(
          {
            siteId: selectedSiteId,
            fromUtc: bounds.fromUtc,
            toUtc: bounds.toUtc,
            pageSize: PAGE_SIZE,
            pageNumber,
          },
          controller.signal
        );

        setTableData({
          records: Array.isArray(res?.records) ? res.records : [],
          totalRecords: Number(res?.totalRecords ?? 0),
          totalPages: Math.max(1, Number(res?.totalPages ?? 1)),
        });
      } catch (err) {
        if (err.name !== 'AbortError') {
          setErrorMsg(err?.message || 'Failed to load crowd entry-exit records.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadEntries();
    return () => controller.abort();
  }, [selectedSiteId, timeZone, dateRange, pageNumber]);

  const paginationItems = useMemo(
    () => buildPaginationItems(pageNumber, tableData.totalPages),
    [pageNumber, tableData.totalPages]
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

      <div className="ks-table-card">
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
            {loading ? (
              <tr>
                <td colSpan={5} className="text-center py-5">
                  <Spinner animation="border" size="sm" style={{ color: '#4b9691' }} />
                </td>
              </tr>
            ) : tableData.records.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center text-muted py-5">
                  {t('noRecords')}
                </td>
              </tr>
            ) : (
              tableData.records.map((rec, idx) => {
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

      {!loading && tableData.totalRecords > 0 && (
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
              disabled={pageNumber >= tableData.totalPages}
              onClick={() => setPageNumber((p) => Math.min(tableData.totalPages, p + 1))}
              aria-label="Next page"
            >
              <ChevronRight size={16} />
            </button>
          </nav>

          <div className="text-muted" style={{ fontSize: '0.75rem' }}>
            Page {pageNumber} of {tableData.totalPages.toLocaleString()} &bull;{' '}
            {tableData.totalRecords.toLocaleString()} total records
          </div>
        </div>
      )}
    </div>
  );
}
