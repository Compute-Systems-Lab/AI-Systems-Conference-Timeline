import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildGoogleCalendarUrl, generateIcsContent } from '../utils/calendar';
import { cleanUrl, parseConferenceMarkdown } from '../utils/markdownParser';
import { buildDeadlineFromOriginal, getDeadlineStatus } from '../utils/timezone';

const mdPath = path.resolve(process.cwd(), 'ConferenceTimeline.md');
const realMarkdown = fs.readFileSync(mdPath, 'utf-8');

describe('Markdown Parser & Timezone Normalization', () => {
  it('parses upcoming conferences from ConferenceTimeline.md cleanly', () => {
    const result = parseConferenceMarkdown(realMarkdown);
    expect(result.conferences.length).toBeGreaterThan(0);
    expect(result.sourceInfo.mergedDuplicates).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(result.warnings)).toBe(true);
    for (const conf of result.conferences) {
      expect(conf.id.trim().length).toBeGreaterThan(0);
      expect(conf.name.trim().length).toBeGreaterThan(0);
    }
  });

  it('merges duplicate conference rows across tables and extracts warning notes', () => {
    const fixtureMd = `
# 12/2026
| Deadline | Conference | Rank | Hướng nghiên cứu | Loại submission |
|---|---|---|---|---|
| **24/12** | NAACL | A | NLP, LLM | Commitment |

## Warming:
1. NAACL: 24/12 is commitment after ARR review, not new submission in ARR

# 6/2027
| Conference | Rank | Research Topics | Abstract (GMT+7) | Paper (GMT+7) | Loại submission |
|---|---|---|---|---|---|
| **Middleware** | A | Distributed Systems | 29/05/2027 | **05/06/2027** | Summer cycle |

# 6/2027
| STT | Conference | Rank | Research Topics | Paper (GMT+7) | Conference 2027 |
|---:|---|:---:|---|---|---|
| 1 | [**Middleware**](https://middleware-conf.github.io/2027/) | A | LLM Serving | **05/06/2027** | December 13-17, 2027 |
`;
    const result = parseConferenceMarkdown(fixtureMd);
    expect(result.sourceInfo.mergedDuplicates).toBe(1);
    expect(result.warnings).toHaveLength(1);

    const naacl = result.conferences.find((c) => c.name === 'NAACL');
    expect(naacl?.warningNote).toContain('ARR review');

    const middleware = result.conferences.find((c) => c.name === 'Middleware');
    expect(middleware).toBeDefined();
    expect(middleware?.topics).toEqual(
      expect.arrayContaining(['Distributed Systems', 'LLM Serving']),
    );
    expect(middleware?.submissionType).toBe('Summer cycle');
  });

  it('sorts conferences strictly chronologically by full-paper deadline (GMT+7)', () => {
    const { conferences } = parseConferenceMarkdown(realMarkdown);
    for (let i = 1; i < conferences.length; i += 1) {
      const prev = conferences[i - 1].paperDeadline.timestampMs ?? Infinity;
      const curr = conferences[i].paperDeadline.timestampMs ?? Infinity;
      expect(prev).toBeLessThanOrEqual(curr);
    }
  });

  it('normalizes EST, PT, and AoE deadlines accurately to GMT+7 while preserving original TZ', () => {
    const osdi = buildDeadlineFromOriginal({
      year: 2026,
      month: 12,
      day: 8,
      hour: 17,
      minute: 59,
      offsetMinutes: -5 * 60,
      originalTimezone: 'EST (UTC-5)',
    });
    expect(osdi.gmt7Display).toBe('09/12/2026 · 05:59 GMT+7');
    expect(osdi.originalDisplay).toBe('08/12/2026 · 17:59 EST (UTC-5)');

    const icml = buildDeadlineFromOriginal({
      year: 2027,
      month: 1,
      day: 22,
      hour: 23,
      minute: 59,
      offsetMinutes: -12 * 60,
      originalTimezone: 'AoE (UTC-12)',
    });
    expect(icml.gmt7Display).toBe('23/01/2027 · 18:59 GMT+7');

    const vldb = buildDeadlineFromOriginal({
      year: 2027,
      month: 1,
      day: 1,
      hour: 17,
      minute: 0,
      offsetMinutes: -8 * 60,
      originalTimezone: 'PT (UTC-8)',
    });
    expect(vldb.gmt7Display).toBe('02/01/2027 · 08:00 GMT+7');
  });

  it('strips tracking parameters from links while keeping functional params', () => {
    expect(
      cleanUrl('https://2027.aclweb.org/calls/main/?utm_source=chatgpt.com'),
    ).toBe('https://2027.aclweb.org/calls/main/');
    expect(
      cleanUrl('https://easychair.org/conferences/?conf=ease2027'),
    ).toBe('https://easychair.org/conferences/?conf=ease2027');
  });

  it('does not fabricate info for unknown uploaded conferences', () => {
    const customMd = `
# 5/2027
| STT | Conference | Rank | Research Topics | Abstract (GMT+7) | Paper (GMT+7) | Conference 2027 |
|---|---|---|---|---|---|---|
| 1 | [CustomSys](https://example.org/customsys) | A | LLM Serving | — | 20/05/2027 | TBD |
`;
    const { conferences } = parseConferenceMarkdown(customMd);
    expect(conferences).toHaveLength(1);
    expect(conferences[0].name).toBe('CustomSys');
    expect(conferences[0].requirements.platform).toBe('Unverified');
    expect(conferences[0].requirements.submissionPortalUrl).toBeNull();
    expect(conferences[0].notificationDate).toBe('TBD');
    expect(conferences[0].conferenceDates).toBe('TBD');
  });

  it('computes deadline status and generates valid .ics + Google Calendar links', () => {
    const fixtureMd = `
# 12/2026
| STT | Conference | Rank | Research Topics | Abstract (GMT+7) | Paper (GMT+7) | Conference 2027 |
|---:|---|:---:|---|---|---|---|
| 1 | [**COLING**](https://2027.coling-iccl.org/) | B | LLM Serving | — | **24/12/2026** | May 9-14, 2027 |

# 1/2027
| STT | Conference | Rank | Research Topics | Abstract (GMT+7) | Paper (GMT+7) | Conference 2027 |
|---:|---|:---:|---|---|---|---|
| 1 | [**ICML**](https://icml.cc/Conferences/2027/CallForPapers) | A* | Inference Optimization, Test-Time Compute, Agents | 15/01/2027 | **23/01/2027** | 31/07–06/08 |
`;
    const { conferences } = parseConferenceMarkdown(fixtureMd);
    const icml = conferences.find((c) => c.name === 'ICML')!;
    expect(icml).toBeDefined();
    expect(icml.requirements.platform).not.toBe('Unverified');

    const ics = generateIcsContent([icml]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('ICML 2027 — Abstract Registration');
    expect(ics).toContain('ICML 2027 — Paper Submission');

    const gcal = buildGoogleCalendarUrl(icml, 'paper');
    expect(gcal).toContain('https://calendar.google.com/calendar/render');

    const now = Date.UTC(2027, 0, 18, 0, 0, 0);
    expect(getDeadlineStatus(icml.paperDeadline.timestampMs, now)).toBe('urgent');
    const coling = conferences.find((c) => c.name === 'COLING')!;
    expect(coling).toBeDefined();
    expect(getDeadlineStatus(coling.paperDeadline.timestampMs, now)).toBe('expired');
  });
});
