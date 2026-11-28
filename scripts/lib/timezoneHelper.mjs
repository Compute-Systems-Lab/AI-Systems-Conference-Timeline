const GMT7_OFFSET_MINUTES = 7 * 60;
const MS_PER_MINUTE = 60_000;

const STATIC_TZ_OFFSETS = {
  aoe: -12 * 60,
  'utc-12': -12 * 60,
  utc: 0,
  gmt: 0,
  est: -5 * 60,
  edt: -4 * 60,
  pst: -8 * 60,
  pdt: -7 * 60,
  pt: -8 * 60,
  cet: 60,
  cest: 120,
  'gmt+7': 7 * 60,
  'utc+7': 7 * 60,
  ict: 7 * 60,
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Computes the UTC offset in minutes for an IANA timezone at a given approximate UTC ms.
 */
function getIanaOffsetMinutes(ianaZone, approxUtcMs) {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: ianaZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(new Date(approxUtcMs));
    const map = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = Number(p.value);
    }
    const hour = map.hour === 24 ? 0 : map.hour;
    const zonedAsUtc = Date.UTC(
      map.year,
      map.month - 1,
      map.day,
      hour,
      map.minute,
      map.second,
    );
    return Math.round((zonedAsUtc - approxUtcMs) / MS_PER_MINUTE);
  } catch {
    return null;
  }
}

/**
 * Parses a timezone string (e.g. "AoE", "UTC-12", "EST", "Europe/Rome") into
 * `{ offsetMinutes, label }`, returning null if unrecognized.
 */
export function resolveTimezoneOffset(tzRaw, refDateParts) {
  if (!tzRaw || typeof tzRaw !== 'string') return null;
  const trimmed = tzRaw.trim();
  const lower = trimmed.toLowerCase();

  if (lower in STATIC_TZ_OFFSETS) {
    const offsetMinutes = STATIC_TZ_OFFSETS[lower];
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absH = Math.floor(Math.abs(offsetMinutes) / 60);
    const label =
      lower === 'aoe' || lower === 'utc-12'
        ? 'AoE (UTC-12)'
        : offsetMinutes === 0
          ? 'UTC'
          : `${trimmed.toUpperCase()} (UTC${sign}${absH})`;
    return { offsetMinutes, label };
  }

  const utcMatch = lower.match(/^(?:utc|gmt)\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?$/);
  if (utcMatch) {
    const sign = utcMatch[1] === '-' ? -1 : 1;
    const h = Number(utcMatch[2]);
    const m = Number(utcMatch[3] || 0);
    const offsetMinutes = sign * (h * 60 + m);
    return {
      offsetMinutes,
      label: `${trimmed.toUpperCase()} (UTC${utcMatch[1]}${h}${m ? `:${pad2(m)}` : ''})`,
    };
  }

  if (trimmed.includes('/')) {
    const approxUtcMs = refDateParts
      ? Date.UTC(
          refDateParts.year,
          refDateParts.month - 1,
          refDateParts.day,
          refDateParts.hour ?? 23,
          refDateParts.minute ?? 59,
        )
      : Date.now();
    const offsetMinutes = getIanaOffsetMinutes(trimmed, approxUtcMs);
    if (offsetMinutes !== null) {
      const sign = offsetMinutes >= 0 ? '+' : '-';
      const absH = Math.floor(Math.abs(offsetMinutes) / 60);
      return {
        offsetMinutes,
        label: `${trimmed} (UTC${sign}${absH})`,
      };
    }
  }

  return null;
}

/**
 * Parses a deadline timestamp string like `'2027-01-22 23:59:59'` or `'2027-01-22'`
 * and converts it from `timezoneStr` to GMT+7.
 */
export function convertFeedDeadlineToGmt7(dateStr, timezoneStr = 'AoE') {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const cleaned = dateStr.trim();
  if (!cleaned || /^(tba|tbd|none|-|—)$/i.test(cleaned)) return null;

  const match = cleaned.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 23;
  const minute = match[5] !== undefined ? Number(match[5]) : 59;

  const tz = resolveTimezoneOffset(timezoneStr, { year, month, day, hour, minute });
  if (!tz) return null;

  const utcMs =
    Date.UTC(year, month - 1, day, hour, minute, 0, 0) -
    tz.offsetMinutes * MS_PER_MINUTE;

  const gmt7Wall = new Date(utcMs + GMT7_OFFSET_MINUTES * MS_PER_MINUTE);
  const gYear = gmt7Wall.getUTCFullYear();
  const gMonth = gmt7Wall.getUTCMonth() + 1;
  const gDay = gmt7Wall.getUTCDate();
  const gHour = gmt7Wall.getUTCHours();
  const gMin = gmt7Wall.getUTCMinutes();

  return {
    utcMs,
    gmt7: {
      year: gYear,
      month: gMonth,
      day: gDay,
      hour: gHour,
      minute: gMin,
      dateDdMmYyyy: `${pad2(gDay)}/${pad2(gMonth)}/${gYear}`,
      display: `${pad2(gDay)}/${pad2(gMonth)}/${gYear} · ${pad2(gHour)}:${pad2(gMin)} GMT+7`,
      iso: `${gYear}-${pad2(gMonth)}-${pad2(gDay)}T${pad2(gHour)}:${pad2(gMin)}:00+07:00`,
    },
    original: {
      year,
      month,
      day,
      hour,
      minute,
      offsetMinutes: tz.offsetMinutes,
      tzLabel: tz.label,
    },
  };
}
