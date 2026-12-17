import React, { useRef } from 'react';
import { Calendar } from 'lucide-react';
import { useSite } from '../../context/SiteContext';
import { formatYmdInTimeZone } from '../../utils/dateUtils';

function formatDisplayDate(ymd, language) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  try {
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-AE' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, d)));
  } catch {
    return ymd;
  }
}

export function DateRangeSelector() {
  const { dateRange, setDateRange, selectedSite, language, t } = useSite();
  const inputRef = useRef(null);
  const timeZone = selectedSite?.timezone || 'UTC';
  const todayYmd = formatYmdInTimeZone(Date.now(), timeZone);
  const activeYmd =
    dateRange.preset === 'custom' && dateRange.customYmd ? dateRange.customYmd : todayYmd;

  const displayLabel =
    activeYmd === todayYmd ? t('today') : formatDisplayDate(activeYmd, language);

  const openNativePicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker();
      } else {
        el.focus();
      }
    } catch {
      // Native click on the overlaid date input handles picker opening as fallback
    }
  };

  const handleDateChange = (e) => {
    const val = e.target.value;
    if (!val || val === todayYmd) {
      setDateRange({ preset: 'today', customYmd: null });
    } else {
      setDateRange({ preset: 'custom', customYmd: val });
    }
  };

  return (
    <div className="ks-date-picker-wrap">
      <div className="ks-date-btn" aria-hidden="true">
        <Calendar size={15} className="flex-shrink-0 text-secondary" />
        <span className="text-truncate">{displayLabel}</span>
      </div>
      <input
        ref={inputRef}
        id="dashboard-date-picker"
        type="date"
        className="ks-date-native-input"
        max={todayYmd}
        value={activeYmd}
        onClick={openNativePicker}
        onChange={handleDateChange}
        aria-label={`${t('customDate')} (${displayLabel})`}
        title={displayLabel}
      />
    </div>
  );
}
