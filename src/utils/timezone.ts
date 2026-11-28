import type { DeadlineInfo, DeadlineStatus } from '../types/conference';

const GMT7_OFFSET_MINUTES = 7 * 60;
const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

export const TIMEZONE_OFFSETS: Record<string, number> = {
  'AoE (UTC-12)': -12 * 60,
  'PT (UTC-8)': -8 * 60,
  'PST (UTC-8)': -8 * 60,
  'PDT (UTC-7)': -7 * 60,
  'EST (UTC-5)': -5 * 60,
  'EDT (UTC-4)': -4 * 60,
  'UTC': 0,
  'CET (UTC+1)': 60,
  'CEST (UTC+2)': 120,
  'GMT+7': 7 * 60,
  'ICT (UTC+7)': 7 * 60,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Converts a wall-clock date/time in a given UTC offset (minutes) into a
 * normalized GMT+7 DeadlineInfo object while preserving the original timezone.
 */
export function buildDeadlineFromOriginal(params: {
  year: number;
  month: number;
  day: number;
  hour?: number;
  minute?: number;
  offsetMinutes: number;
  originalTimezone: string;
  rawText?: string;
  isVerifiedTime?: boolean;
}): DeadlineInfo {
  const {
    year,
    month,
    day,
    hour = 23,
    minute = 59,
    offsetMinutes,
    originalTimezone,
    rawText,
    isVerifiedTime = true,
  } = params;

  const utcMs =
    Date.UTC(year, month - 1, day, hour, minute, 0, 0) -
    offsetMinutes * MS_PER_MINUTE;

  const gmt7Wall = new Date(utcMs + GMT7_OFFSET_MINUTES * MS_PER_MINUTE);
  const gYear = gmt7Wall.getUTCFullYear();
  const gMonth = gmt7Wall.getUTCMonth() + 1;
  const gDay = gmt7Wall.getUTCDate();
  const gHour = gmt7Wall.getUTCHours();
  const gMin = gmt7Wall.getUTCMinutes();

  const gmt7Iso = `${gYear}-${pad2(gMonth)}-${pad2(gDay)}T${pad2(gHour)}:${pad2(gMin)}:00+07:00`;
  const gmt7Display = `${pad2(gDay)}/${pad2(gMonth)}/${gYear} · ${pad2(gHour)}:${pad2(gMin)} GMT+7`;
  const originalDisplay = `${pad2(day)}/${pad2(month)}/${year} · ${pad2(hour)}:${pad2(minute)} ${originalTimezone}`;

  return {
    rawText: rawText ?? `${pad2(day)}/${pad2(month)}/${year}`,
    gmt7Iso,
    gmt7Display,
    originalDisplay,
    originalTimezone,
    timestampMs: utcMs,
    isVerifiedTime,
  };
}

/**
 * Creates a DeadlineInfo when the original date is already expressed in GMT+7
 * (e.g. from Markdown columns labeled "(GMT+7)" or custom uploaded tables).
 */
export function buildDeadlineFromGmt7Date(params: {
  year: number;
  month: number;
  day: number;
  hour?: number;
  minute?: number;
  originalTimezone?: string;
  originalDisplayOverride?: string;
  rawText: string;
  isVerifiedTime?: boolean;
}): DeadlineInfo {
  const {
    year,
    month,
    day,
    hour = 23,
    minute = 59,
    originalTimezone = 'GMT+7 (MD)',
    originalDisplayOverride,
    rawText,
    isVerifiedTime = false,
  } = params;

  const utcMs =
    Date.UTC(year, month - 1, day, hour, minute, 0, 0) -
    GMT7_OFFSET_MINUTES * MS_PER_MINUTE;
  const gmt7Iso = `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:00+07:00`;
  const gmt7Display = isVerifiedTime
    ? `${pad2(day)}/${pad2(month)}/${year} · ${pad2(hour)}:${pad2(minute)} GMT+7`
    : `${pad2(day)}/${pad2(month)}/${year} (EOD GMT+7)`;

  return {
    rawText,
    gmt7Iso,
    gmt7Display,
    originalDisplay:
      originalDisplayOverride ??
      (isVerifiedTime
        ? `${pad2(day)}/${pad2(month)}/${year} · ${pad2(hour)}:${pad2(minute)} ${originalTimezone}`
        : `${pad2(day)}/${pad2(month)}/${year} · ${originalTimezone}`),
    originalTimezone,
    timestampMs: utcMs,
    isVerifiedTime,
  };
}

export function buildTbdDeadline(rawText = 'TBD'): DeadlineInfo {
  return {
    rawText,
    gmt7Iso: null,
    gmt7Display: 'TBD',
    originalDisplay: 'TBD',
    originalTimezone: 'Unverified',
    timestampMs: null,
    isVerifiedTime: false,
  };
}

export function getDeadlineStatus(
  timestampMs: number | null,
  nowMs: number = Date.now(),
): DeadlineStatus {
  if (timestampMs === null) return 'tbd';
  const diff = timestampMs - nowMs;
  if (diff < 0) return 'expired';
  if (diff <= 7 * MS_PER_DAY) return 'urgent';
  if (diff <= 30 * MS_PER_DAY) return 'approaching';
  return 'upcoming';
}

export interface RemainingBreakdown {
  status: DeadlineStatus;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  label: string;
  shortLabel: string;
}

export function getRemainingBreakdown(
  timestampMs: number | null,
  nowMs: number = Date.now(),
): RemainingBreakdown {
  if (timestampMs === null) {
    return {
      status: 'tbd',
      totalMs: Number.POSITIVE_INFINITY,
      days: 0,
      hours: 0,
      minutes: 0,
      label: 'TBD',
      shortLabel: 'TBD',
    };
  }

  const diff = timestampMs - nowMs;
  const status = getDeadlineStatus(timestampMs, nowMs);

  if (diff < 0) {
    const abs = Math.abs(diff);
    const d = Math.floor(abs / MS_PER_DAY);
    const h = Math.floor((abs % MS_PER_DAY) / MS_PER_HOUR);
    const label = d > 0 ? `Closed ${d}d ago` : `Closed ${h}h ago`;
    return {
      status,
      totalMs: diff,
      days: -d,
      hours: -h,
      minutes: 0,
      label,
      shortLabel: `${d}d ago`,
    };
  }

  const days = Math.floor(diff / MS_PER_DAY);
  const hours = Math.floor((diff % MS_PER_DAY) / MS_PER_HOUR);
  const minutes = Math.floor((diff % MS_PER_HOUR) / MS_PER_MINUTE);

  let label: string;
  if (days >= 2) {
    label = `${days}d ${hours}h left`;
  } else if (days === 1) {
    label = `1d ${hours}h ${minutes}m left`;
  } else if (hours > 0) {
    label = `${hours}h ${minutes}m left`;
  } else {
    label = `${minutes}m left`;
  }

  return {
    status,
    totalMs: diff,
    days,
    hours,
    minutes,
    label,
    shortLabel: days >= 1 ? `${days}d` : `${hours}h`,
  };
}

export function isWithinDays(
  timestampMs: number | null,
  maxDays: number,
  nowMs: number = Date.now(),
): boolean {
  if (timestampMs === null) return false;
  const diff = timestampMs - nowMs;
  return diff >= 0 && diff <= maxDays * MS_PER_DAY;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface MonthGroupKey {
  key: string;
  year: number;
  month: number;
  label: string;
}

export function getMonthGroupKey(deadline: DeadlineInfo): MonthGroupKey {
  if (!deadline.gmt7Iso) {
    return { key: '9999-99', year: 9999, month: 99, label: 'TBD' };
  }
  const [datePart] = deadline.gmt7Iso.split('T');
  const [yStr, mStr] = datePart.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  return {
    key: `${year}-${pad2(month)}`,
    year,
    month,
    label: `${MONTH_NAMES[month - 1] ?? 'Month'} ${year}`,
  };
}

export function formatNowGmt7(nowMs: number = Date.now()): string {
  const gmt7 = new Date(nowMs + GMT7_OFFSET_MINUTES * MS_PER_MINUTE);
  const d = pad2(gmt7.getUTCDate());
  const m = pad2(gmt7.getUTCMonth() + 1);
  const y = gmt7.getUTCFullYear();
  const h = pad2(gmt7.getUTCHours());
  const min = pad2(gmt7.getUTCMinutes());
  const sec = pad2(gmt7.getUTCSeconds());
  return `${d}/${m}/${y} · ${h}:${min}:${sec} GMT+7`;
}
