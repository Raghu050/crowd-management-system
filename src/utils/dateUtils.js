/**
 * Date, timezone, and formatting utilities for Kloudspot Crowd Management.
 * All analytics API endpoints expect UTC epoch-milliseconds (`fromUtc`, `toUtc`).
 */

/**
 * Get calendar date parts (year, month, day, hour, minute, second) in a given IANA timezone.
 */
export function getZonedParts(dateInput, timeZone = 'UTC') {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/**
 * Format a Date into YYYY-MM-DD in the specified IANA timezone.
 */
export function formatYmdInTimeZone(dateInput, timeZone = 'UTC') {
  const { year, month, day } = getZonedParts(dateInput, timeZone);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Convert a wall-clock date/time in `timeZone` to UTC epoch milliseconds.
 */
export function zonedDateTimeToUtcMs(year, month, day, hour = 0, minute = 0, second = 0, ms = 0, timeZone = 'UTC') {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const zonedAtGuess = getZonedParts(new Date(utcGuess), timeZone);
  const asIfUtc = Date.UTC(
    zonedAtGuess.year,
    zonedAtGuess.month - 1,
    zonedAtGuess.day,
    zonedAtGuess.hour,
    zonedAtGuess.minute,
    zonedAtGuess.second,
    ms
  );
  const offsetMs = asIfUtc - utcGuess;
  const corrected = utcGuess - offsetMs;

  // Second pass handles DST boundaries cleanly
  const zonedCheck = getZonedParts(new Date(corrected), timeZone);
  const checkAsIfUtc = Date.UTC(
    zonedCheck.year,
    zonedCheck.month - 1,
    zonedCheck.day,
    zonedCheck.hour,
    zonedCheck.minute,
    zonedCheck.second,
    ms
  );
  return corrected - (checkAsIfUtc - utcGuess);
}

/**
 * Compute UTC bounds { fromUtc, toUtc, isToday } for a preset ('today' | 'yesterday' | '7d')
 * or custom YYYY-MM-DD string in the site's timezone.
 */
export function getEffectiveRangeKey(dateRange, timeZone = 'UTC') {
  const preset = dateRange?.preset || 'today';
  const todayYmd = formatYmdInTimeZone(Date.now(), timeZone);
  if (preset === '7d') return `7d:${todayYmd}`;
  if (preset === 'custom' && dateRange?.customYmd) return `day:${dateRange.customYmd}`;
  if (preset === 'yesterday') {
    const [y, m, d] = todayYmd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d - 1));
    const yestYmd = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    return `day:${yestYmd}`;
  }
  return `day:${todayYmd}`;
}

export function getRangeBounds(rangeKey, timeZone = 'UTC', customYmd = null) {
  const nowMs = Date.now();
  const todayYmd = formatYmdInTimeZone(nowMs, timeZone);

  const parseYmd = (ymd) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return { y, m, d };
  };

  const shiftYmd = (ymd, deltaDays) => {
    const { y, m, d } = parseYmd(ymd);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  };

  if (rangeKey === '7d') {
    const startYmd = shiftYmd(todayYmd, -6);
    const { y, m, d } = parseYmd(startYmd);
    return {
      fromUtc: zonedDateTimeToUtcMs(y, m, d, 0, 0, 0, 0, timeZone),
      toUtc: nowMs,
      isToday: true,
      labelKey: 'last7Days',
      ymd: todayYmd,
    };
  }

  let targetYmd = todayYmd;
  if (rangeKey === 'yesterday') {
    targetYmd = shiftYmd(todayYmd, -1);
  } else if (rangeKey === 'custom' && customYmd) {
    targetYmd = customYmd;
  }

  const { y, m, d } = parseYmd(targetYmd);
  const dayStartUtc = zonedDateTimeToUtcMs(y, m, d, 0, 0, 0, 0, timeZone);
  const dayEndUtc = zonedDateTimeToUtcMs(y, m, d, 23, 59, 59, 999, timeZone);
  const isToday = targetYmd === todayYmd;
  const toUtc = isToday ? Math.min(nowMs, dayEndUtc) : dayEndUtc;

  // Previous day bounds for comparison (matched elapsed duration when viewing Today)
  const prevYmd = shiftYmd(targetYmd, -1);
  const prevParts = parseYmd(prevYmd);
  const prevStartUtc = zonedDateTimeToUtcMs(prevParts.y, prevParts.m, prevParts.d, 0, 0, 0, 0, timeZone);
  const elapsedMs = Math.max(60 * 1000, toUtc - dayStartUtc);
  const prevFullEndUtc = zonedDateTimeToUtcMs(prevParts.y, prevParts.m, prevParts.d, 23, 59, 59, 999, timeZone);
  const prevMatchedEndUtc = isToday
    ? Math.min(prevStartUtc + elapsedMs, prevFullEndUtc)
    : prevFullEndUtc;

  return {
    fromUtc: dayStartUtc,
    toUtc,
    prevFromUtc: prevStartUtc,
    prevToUtc: prevMatchedEndUtc,
    prevFullToUtc: prevFullEndUtc,
    isToday,
    ymd: targetYmd,
  };
}

/**
 * Format UTC epoch millis as 12-hour clock like "11:05 AM" in site timezone.
 */
export function formatTime12h(utcMs, timeZone = 'UTC') {
  if (utcMs === null || utcMs === undefined) return '--';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(utcMs));
  } catch {
    return '--';
  }
}

/**
 * Format full date + time for alert cards: { dateText: "March 03 2025", timeText: "10:12" }
 */
export function formatAlertTimestamp(utcMs, timeZone = 'UTC') {
  const date = utcMs ? new Date(utcMs) : new Date();
  try {
    const monthDayYear = new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'long',
      day: '2-digit',
      year: 'numeric',
    })
      .format(date)
      .replace(',', '');
    const timeText = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
    return { dateText: monthDayYear, timeText };
  } catch {
    return { dateText: '', timeText: '' };
  }
}

/**
 * Format avg dwell minutes (float) into "08min 30sec" format matching the KPI card design.
 */
export function formatDwellKpi(avgMinutes) {
  if (avgMinutes === null || avgMinutes === undefined || Number.isNaN(Number(avgMinutes))) {
    return '00min 00sec';
  }
  const totalSeconds = Math.max(0, Math.round(Number(avgMinutes) * 60));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}min ${String(secs).padStart(2, '0')}sec`;
}

/**
 * Format dwell minutes for table column into "HH:MM" (e.g. "00:20") matching Crowd Entries design.
 */
export function formatDwellTable(dwellMinutes) {
  if (dwellMinutes === null || dwellMinutes === undefined) return '--';
  const totalMins = Math.max(0, Math.round(Number(dwellMinutes)));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/**
 * Format API bucket local string "16/12/2026 08:00:00" into clean chart label "8:00" or "Dec 16 08:00".
 */
export function formatBucketLabel(bucket, multiDay = false) {
  if (!bucket) return '';
  if (bucket.local && typeof bucket.local === 'string') {
    const [datePart, timePart] = bucket.local.split(' ');
    if (timePart) {
      const [hh, mm] = timePart.split(':');
      const hourLabel = `${Number(hh)}:${mm}`;
      if (multiDay && datePart) {
        const [dd, mo] = datePart.split('/');
        return `${dd}/${mo} ${hourLabel}`;
      }
      return hourLabel;
    }
  }
  if (bucket.utc) {
    const d = new Date(bucket.utc);
    return `${d.getUTCHours()}:00`;
  }
  return '';
}

/**
 * Compute percentage delta between current and previous values.
 */
export function computeDelta(current, previous) {
  if (previous === null || previous === undefined || previous <= 0) {
    return null;
  }
  const rawPct = ((current - previous) / previous) * 100;
  const absPct = Math.round(Math.abs(rawPct));
  return {
    pct: absPct,
    direction: rawPct >= 0 ? 'up' : 'down',
  };
}
