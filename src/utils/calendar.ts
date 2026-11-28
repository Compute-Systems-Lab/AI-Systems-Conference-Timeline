import type { Conference } from '../types/conference';

function toIcsUtc(timestampMs: number): string {
  const d = new Date(timestampMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function buildDescription(conf: Conference, kind: 'Abstract' | 'Full Paper'): string {
  const lines = [
    `${conf.name} (${conf.fullName}) — ${kind} Deadline`,
    `Rank: ${conf.rankRaw}`,
    `GMT+7: ${kind === 'Abstract' ? conf.abstractDeadline?.gmt7Display : conf.paperDeadline.gmt7Display}`,
    `Original TZ: ${kind === 'Abstract' ? conf.abstractDeadline?.originalDisplay : conf.paperDeadline.originalDisplay}`,
    `Platform: ${conf.requirements.platform}`,
    `Blind Policy: ${conf.requirements.blindPolicy}`,
    `Page Limit: ${conf.requirements.pageLimit}`,
    `Topics: ${conf.topics.join(', ')}`,
  ];
  if (conf.requirements.homepageUrl) {
    lines.push(`Homepage: ${conf.requirements.homepageUrl}`);
  }
  if (conf.requirements.submissionPortalUrl) {
    lines.push(`Portal: ${conf.requirements.submissionPortalUrl}`);
  }
  return lines.join('\n');
}

/**
 * Generates an RFC 5545 compliant .ics calendar file containing both
 * full-paper and abstract deadlines for the selected conferences.
 */
export function generateIcsContent(conferences: Conference[]): string {
  const nowUtc = toIcsUtc(Date.now());
  const events: string[] = [];

  for (const conf of conferences) {
    if (conf.abstractDeadline?.timestampMs) {
      const start = toIcsUtc(conf.abstractDeadline.timestampMs - 30 * 60_000);
      const end = toIcsUtc(conf.abstractDeadline.timestampMs);
      events.push(
        [
          'BEGIN:VEVENT',
          `UID:${conf.id}-abstract@ai-systems-timeline`,
          `DTSTAMP:${nowUtc}`,
          `DTSTART:${start}`,
          `DTEND:${end}`,
          `SUMMARY:${escapeIcsText(`[${conf.rank}] ${conf.name} ${conf.year} — Abstract Registration`)}`,
          `DESCRIPTION:${escapeIcsText(buildDescription(conf, 'Abstract'))}`,
          conf.requirements.submissionPortalUrl || conf.requirements.homepageUrl
            ? `URL:${conf.requirements.submissionPortalUrl ?? conf.requirements.homepageUrl}`
            : '',
          'END:VEVENT',
        ]
          .filter(Boolean)
          .join('\r\n'),
      );
    }

    if (conf.paperDeadline.timestampMs) {
      const start = toIcsUtc(conf.paperDeadline.timestampMs - 30 * 60_000);
      const end = toIcsUtc(conf.paperDeadline.timestampMs);
      events.push(
        [
          'BEGIN:VEVENT',
          `UID:${conf.id}-paper@ai-systems-timeline`,
          `DTSTAMP:${nowUtc}`,
          `DTSTART:${start}`,
          `DTEND:${end}`,
          `SUMMARY:${escapeIcsText(`[${conf.rank}] ${conf.name} ${conf.year} — Paper Submission`)}`,
          `DESCRIPTION:${escapeIcsText(buildDescription(conf, 'Full Paper'))}`,
          conf.requirements.submissionPortalUrl || conf.requirements.homepageUrl
            ? `URL:${conf.requirements.submissionPortalUrl ?? conf.requirements.homepageUrl}`
            : '',
          'END:VEVENT',
        ]
          .filter(Boolean)
          .join('\r\n'),
      );
    }
  }

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AI Systems Conference Timeline//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadIcsFile(conferences: Conference[], filename = 'conference-deadlines.ics'): void {
  const content = generateIcsContent(conferences);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Builds a Google Calendar event creation URL for a conference paper deadline.
 */
export function buildGoogleCalendarUrl(
  conf: Conference,
  kind: 'paper' | 'abstract' = 'paper',
): string | null {
  const deadline = kind === 'abstract' ? conf.abstractDeadline : conf.paperDeadline;
  if (!deadline?.timestampMs) return null;

  const start = toIcsUtc(deadline.timestampMs - 30 * 60_000);
  const end = toIcsUtc(deadline.timestampMs);
  const label = kind === 'abstract' ? 'Abstract Registration' : 'Full Paper Deadline';
  const title = `[${conf.rank}] ${conf.name} ${conf.year} — ${label}`;
  const details = buildDescription(conf, kind === 'abstract' ? 'Abstract' : 'Full Paper');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
    details,
  });
  if (conf.location && conf.location !== 'TBD') {
    params.set('location', conf.location);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
