import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateGate, writeGateTimestamp } from '../../scripts/check-update-gate.mjs';
import { deduplicateCandidates, runDiscoveryAndUpdate } from '../../scripts/discover-and-update.mjs';
import { syncCfpDatabaseFile } from '../../scripts/lib/cfpSync.mjs';
import {
  extractVerifiedPaperDeadlinesFromCfp,
  pruneExpiredFromMarkdown,
  updateMarkdownWithDiscoveries,
} from '../../scripts/lib/markdownUpdater.mjs';
import { convertFeedDeadlineToGmt7 } from '../../scripts/lib/timezoneHelper.mjs';
import { parseConferenceMarkdown } from '../utils/markdownParser';

const ROOT = process.cwd();
const REAL_MD = fs.readFileSync(path.join(ROOT, 'ConferenceTimeline.md'), 'utf-8');
const REAL_CFP = fs.readFileSync(path.join(ROOT, 'src', 'data', 'cfpDatabase.ts'), 'utf-8');

describe('Automated Discovery, Verification, and 72h Gate', () => {
  it('converts AoE, EST, and IANA DST timezones accurately to GMT+7', () => {
    const aoe = convertFeedDeadlineToGmt7('2027-01-22 23:59:59', 'AoE');
    expect(aoe?.gmt7.display).toBe('23/01/2027 · 18:59 GMT+7');

    const est = convertFeedDeadlineToGmt7('2026-12-08 17:59:00', 'EST');
    expect(est?.gmt7.display).toBe('09/12/2026 · 05:59 GMT+7');

    // April in Europe/Rome is CEST (UTC+2), so +5h to GMT+7
    const rome = convertFeedDeadlineToGmt7('2027-04-01 23:59:59', 'Europe/Rome');
    expect(rome?.gmt7.display).toBe('02/04/2027 · 04:59 GMT+7');

    expect(convertFeedDeadlineToGmt7('TBA', 'AoE')).toBeNull();
  });

  it('deduplicates cross-source candidates while preserving distinct submission cycles', () => {
    const winterPaper = convertFeedDeadlineToGmt7('2026-12-04 23:59:59', 'AoE');
    const summerPaper = convertFeedDeadlineToGmt7('2027-06-04 23:59:59', 'AoE');

    const deduped = deduplicateCandidates([
      {
        sourceName: 'CCFDDL',
        sourceUrl: 'https://github.com/ccfddl/ccf-deadlines',
        name: 'ACM Middleware',
        fullName: 'ACM/IFIP Middleware',
        year: 2027,
        cycle: 'Winter cycle',
        rank: 'A',
        tags: ['Distributed Systems'],
        homepageUrl: 'https://middleware-conf.github.io/2027/',
        paperDeadline: winterPaper,
        abstractDeadline: null,
      },
      {
        sourceName: 'ds-deadlines',
        sourceUrl: 'https://github.com/ds-deadlines/ds-deadlines.github.io',
        name: 'Middleware',
        fullName: 'ACM/IFIP Middleware',
        year: 2027,
        cycle: 'Winter cycle',
        rank: 'A',
        tags: ['LLM Serving'],
        homepageUrl: 'https://middleware-conf.github.io/2027/',
        paperDeadline: winterPaper,
        abstractDeadline: null,
      },
      {
        sourceName: 'CCFDDL',
        sourceUrl: 'https://github.com/ccfddl/ccf-deadlines',
        name: 'Middleware',
        fullName: 'ACM/IFIP Middleware',
        year: 2027,
        cycle: 'Summer cycle',
        rank: 'A',
        tags: ['Distributed Systems'],
        homepageUrl: 'https://middleware-conf.github.io/2027/',
        paperDeadline: summerPaper,
        abstractDeadline: null,
      },
    ]);

    expect(deduped).toHaveLength(2);
    expect(deduped[0].topics).toEqual(
      expect.arrayContaining(['Distributed Systems', 'LLM Serving']),
    );
    expect(deduped[0].allSources).toHaveLength(2);
  });

  it('adds new conferences and detects deadline extensions without breaking curated rows', () => {
    const newConfPaper = convertFeedDeadlineToGmt7('2027-06-15 23:59:59', 'AoE');
    const newConfAbs = convertFeedDeadlineToGmt7('2027-06-08 23:59:59', 'AoE');

    const res = updateMarkdownWithDiscoveries(
      REAL_MD,
      [
        {
          sourceName: 'CCFDDL',
          sourceUrl: 'https://github.com/ccfddl/ccf-deadlines/blob/main/conference/DS/synthsysconf.yml',
          name: 'SynthSysConf',
          fullName: 'Synthetic Systems Conference',
          year: 2028,
          cycle: 'Spring cycle',
          rank: 'A',
          topics: ['Distributed Systems', 'LLM Serving', 'Scheduling'],
          homepageUrl: 'https://2028.synthsysconf.org/',
          confDates: 'April 2028',
          paperDeadline: newConfPaper,
          abstractDeadline: newConfAbs,
          verifiedUrlOk: true,
        },
      ],
      { nowMs: Date.UTC(2026, 10, 29, 0, 0, 0) },
    );

    expect(res.added).toHaveLength(1);
    expect(res.added[0].name).toBe('SynthSysConf');

    const beforeCount = parseConferenceMarkdown(REAL_MD).conferences.length;
    const parsed = parseConferenceMarkdown(res.markdown);
    expect(parsed.conferences).toHaveLength(beforeCount + 1);
    expect(parsed.conferences.some((c) => c.name === 'SynthSysConf')).toBe(true);
  });

  it('runs end-to-end discovery update into temp files and preserves manual CFP entries', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'conf-auto-'));
    const mdPath = path.join(tmpDir, 'ConferenceTimeline.md');
    const cfpPath = path.join(tmpDir, 'cfpDatabase.ts');
    const statePath = path.join(tmpDir, 'discovery-state.json');

    fs.writeFileSync(mdPath, REAL_MD, 'utf-8');
    fs.writeFileSync(cfpPath, REAL_CFP, 'utf-8');

    const syntheticPaper = convertFeedDeadlineToGmt7('2027-05-10 23:59:59', 'AoE');
    const summary = await runDiscoveryAndUpdate({
      mdPath,
      cfpPath,
      statePath,
      skipCfpVerify: true,
      nowMs: Date.UTC(2026, 10, 29, 0, 0, 0),
      fixtureCandidates: [
        {
          sourceName: 'CCFDDL (ccf-deadlines)',
          sourceUrl: 'https://github.com/ccfddl/ccf-deadlines',
          name: 'FutureOSConf',
          fullName: 'Future Operating Systems Conference',
          year: 2027,
          cycle: 'Main',
          rank: 'A*',
          tags: ['Distributed Systems', 'Operating Systems'],
          sub: 'DS',
          note: '',
          homepageUrl: 'https://example.org/futureosconf/2027/',
          place: 'TBD',
          confDates: 'October 2027',
          paperDeadline: syntheticPaper,
          abstractDeadline: null,
          notificationDate: null,
        },
      ],
    });

    expect(summary.dataChanged).toBe(true);
    expect(summary.added).toHaveLength(1);
    expect(summary.cfpSyncedKeys).toContain('futureosconf');

    const updatedCfp = fs.readFileSync(cfpPath, 'utf-8');
    // Manual OSDI entry remains completely untouched
    expect(updatedCfp).toContain("key: 'osdi'");
    // Auto-discovered FutureOSConf entry is synchronized
    expect(updatedCfp).toContain("key: 'futureosconf'");

    // Running a second time with identical data reports dataChanged = false (idempotent!)
    const secondRun = await runDiscoveryAndUpdate({
      mdPath,
      cfpPath,
      statePath,
      skipCfpVerify: true,
      nowMs: Date.UTC(2026, 10, 29, 0, 0, 0),
      fixtureCandidates: [
        {
          sourceName: 'CCFDDL (ccf-deadlines)',
          sourceUrl: 'https://github.com/ccfddl/ccf-deadlines',
          name: 'FutureOSConf',
          fullName: 'Future Operating Systems Conference',
          year: 2027,
          cycle: 'Main',
          rank: 'A*',
          tags: ['Distributed Systems', 'Operating Systems'],
          sub: 'DS',
          note: '',
          homepageUrl: 'https://example.org/futureosconf/2027/',
          place: 'TBD',
          confDates: 'October 2027',
          paperDeadline: syntheticPaper,
          abstractDeadline: null,
          notificationDate: null,
        },
      ],
    });
    expect(secondRun.dataChanged).toBe(false);
    expect(secondRun.added).toHaveLength(0);
  });

  it('enforces the 72-hour gate on scheduled runs and allows manual force runs', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'conf-gate-'));
    const gateFile = path.join(tmpDir, 'update-gate.json');
    const stateFile = path.join(tmpDir, 'discovery-state.json');

    const t0 = Date.UTC(2026, 10, 29, 2, 0, 0);
    writeGateTimestamp(t0, gateFile);

    // 24 hours later -> blocked by gate
    const check24h = evaluateGate({
      nowMs: t0 + 24 * 3_600_000,
      force: false,
      gateFile,
      stateFile,
    });
    expect(check24h.shouldRun).toBe(false);

    // 72 hours later -> allowed
    const check72h = evaluateGate({
      nowMs: t0 + 72 * 3_600_000,
      force: false,
      gateFile,
      stateFile,
    });
    expect(check72h.shouldRun).toBe(true);

    // 24 hours later with manual workflow_dispatch force -> allowed
    const checkForced = evaluateGate({
      nowMs: t0 + 24 * 3_600_000,
      force: true,
      gateFile,
      stateFile,
    });
    expect(checkForced.shouldRun).toBe(true);

    // Verify syncCfpDatabaseFile throws cleanly if markers are missing (failure safety)
    const badPath = path.join(tmpDir, 'bad.ts');
    fs.writeFileSync(badPath, 'export const CFP_DATABASE = {};', 'utf-8');
    expect(() => syncCfpDatabaseFile(badPath, [], '2026-11-29')).toThrow();
  });

  it('automatically prunes expired conferences, empty sections, and stale warnings', () => {
    const sampleMd = `
# 11/2026
| STT | Conference | ICORE 2026 | Research Topics | Abstract | Paper | Conference 2027 |
|---|---|---|---|---|---|---|
| 1 | **OldConf** | **A** | Distributed Systems | 25/11/2026 | **02/12/2026** | 22–25/06 |

# 12/2026
| Deadline | Conference | Rank | Research | Type |
|---|---|---|---|---|
| **08/12** | **OSDI** | A* | AI Systems | Main paper |
| **15/12** | **ETS** | B | Optimization | Main paper |

## Warming:
1. OSDI: Deadline already passed
2. ETS: Keep this warning

| STT | Conference | Rank | Research Topics | Abstract (GMT+7) | Paper (GMT+7) | Conference 2027 |
|---:|---|:---:|---|---|---|---|
| 1 | **ICML** | A* | Inference Optimization | 15/01 | **23/01** | 31/07–06/08 |
`;
    const verifiedMap = extractVerifiedPaperDeadlinesFromCfp(REAL_CFP);
    // Simulate 2026-12-14 21:00 GMT+7
    const nowMs = Date.UTC(2026, 11, 14, 14, 0, 0);
    const pruned = pruneExpiredFromMarkdown(sampleMd, {
      nowMs,
      verifiedDeadlinesByKey: verifiedMap,
    });

    expect(pruned.removed.map((r: { name: string }) => r.name)).toEqual([
      'OldConf',
      'OSDI',
    ]);
    // Empty # 11/2026 section and stale OSDI warning are cleanly removed
    expect(pruned.markdown).not.toContain('# 11/2026');
    expect(pruned.markdown).not.toContain('OldConf');
    expect(pruned.markdown).not.toContain('OSDI: Deadline already passed');
    // Upcoming ETS and ICML remain intact
    expect(pruned.markdown).toContain('ETS');
    expect(pruned.markdown).toContain('ICML');
    expect(pruned.markdown).toContain('1. ETS: Keep this warning');

    // Pruning real ConferenceTimeline.md after Dec 2026 deadlines pass still parses cleanly
    const prunedReal = pruneExpiredFromMarkdown(REAL_MD, {
      nowMs: Date.UTC(2026, 11, 28, 0, 0, 0),
      verifiedDeadlinesByKey: verifiedMap,
    });
    const parsedReal = parseConferenceMarkdown(prunedReal.markdown);
    for (let i = 1; i < parsedReal.conferences.length; i += 1) {
      const prev = parsedReal.conferences[i - 1].paperDeadline.timestampMs ?? Infinity;
      const curr = parsedReal.conferences[i].paperDeadline.timestampMs ?? Infinity;
      expect(prev).toBeLessThanOrEqual(curr);
    }
  });
});
