import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncCfpDatabaseFile } from './lib/cfpSync.mjs';
import {
  extractVerifiedPaperDeadlinesFromCfp,
  pruneExpiredFromMarkdown,
  updateMarkdownWithDiscoveries,
} from './lib/markdownUpdater.mjs';
import { verifyOfficialCfp } from './lib/robotsAndVerify.mjs';
import {
  fetchCcfddlDeadlines,
  fetchDsDeadlines,
  fetchHuggingFaceAiDeadlines,
  fetchPwcAiDeadlines,
  inferTopicsFromCandidate,
  isCandidateRelevant,
  normalizeConferenceKey,
  normalizeRank,
} from './lib/sources.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const MD_PATH = path.join(ROOT_DIR, 'ConferenceTimeline.md');
const CFP_PATH = path.join(ROOT_DIR, 'src', 'data', 'cfpDatabase.ts');
const STATE_PATH = path.join(ROOT_DIR, 'data', 'discovery-state.json');

const RANK_PRIORITY = { 'A*': 4, A: 3, B: 2, C: 1 };

function parseCliArgs(argv) {
  const args = {
    dryRun: false,
    skipCfpVerify: false,
    pruneExpired: true,
    fixturePath: null,
    minCutoffIso: null,
    maxHorizonDays: 365,
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dry-run') args.dryRun = true;
    else if (argv[i] === '--skip-cfp-verify') args.skipCfpVerify = true;
    else if (argv[i] === '--no-prune') args.pruneExpired = false;
    else if (argv[i] === '--fixture' && argv[i + 1]) {
      args.fixturePath = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return args;
}

/**
 * Merges duplicate candidates discovered across CCFDDL, HuggingFace AI Deadlines,
 * Systems Conference Deadlines (ds-deadlines), and PapersWithCode AI Deadlines.
 * Deduplicates by (normalizedKey, gmt7Month, cycle) and preserves highest-confidence metadata.
 */
export function deduplicateCandidates(rawCandidates) {
  const bySlot = new Map();

  for (const cand of rawCandidates) {
    const key = normalizeConferenceKey(cand.name);
    const g = cand.paperDeadline.gmt7;
    const cycle = (cand.cycle || 'main').toLowerCase();
    // Deduplicate by (conferenceKey, gmt7Month); keep separate slots only if
    // deadlines in the same month are > 2 days apart (e.g., distinct cycles).
    const baseMonthKey = `${key}::${g.year}-${String(g.month).padStart(2, '0')}`;
    let slotKey = `${baseMonthKey}::${cycle}`;

    // Merge unlabeled ('main') with an already-seen slot within ±2 days
    for (const [existingKey, existingVal] of bySlot.entries()) {
      if (!existingKey.startsWith(`${baseMonthKey}::`)) continue;
      const daysDiff = Math.abs(
        (cand.paperDeadline.utcMs - existingVal.paperDeadline.utcMs) / 86_400_000,
      );
      if (daysDiff <= 2) {
        slotKey = existingKey;
        break;
      }
    }

    const existing = bySlot.get(slotKey);
    if (!existing) {
      bySlot.set(slotKey, {
        ...cand,
        topics: inferTopicsFromCandidate(cand),
        allSources: [{ name: cand.sourceName, url: cand.sourceUrl }],
      });
      continue;
    }

    const bestRank =
      (RANK_PRIORITY[normalizeRank(cand.rank)] ?? 0) >
      (RANK_PRIORITY[normalizeRank(existing.rank)] ?? 0)
        ? cand.rank
        : existing.rank;

    const mergedTopics = Array.from(
      new Set([...existing.topics, ...inferTopicsFromCandidate(cand)]),
    ).slice(0, 5);

    bySlot.set(slotKey, {
      ...existing,
      fullName: existing.fullName || cand.fullName,
      rank: bestRank,
      topics: mergedTopics,
      homepageUrl: existing.homepageUrl || cand.homepageUrl,
      place: existing.place || cand.place,
      confDates: existing.confDates || cand.confDates,
      abstractDeadline: existing.abstractDeadline || cand.abstractDeadline,
      notificationDate: existing.notificationDate || cand.notificationDate,
      allSources: [
        ...existing.allSources,
        { name: cand.sourceName, url: cand.sourceUrl },
      ],
    });
  }

  return Array.from(bySlot.values());
}

export async function runDiscoveryAndUpdate(options = {}) {
  const nowMs = options.nowMs ?? Date.now();
  const minCutoffMs = options.minCutoffIso
    ? Date.parse(options.minCutoffIso)
    : nowMs;
  const maxCutoffMs =
    nowMs + (options.maxHorizonDays ?? 365) * 86_400_000;
  const verifiedDate = new Date(nowMs).toISOString().slice(0, 10);

  const sourceReports = [];
  const errors = [];
  let rawCandidates = [];

  if (options.fixtureCandidates) {
    rawCandidates = options.fixtureCandidates;
    sourceReports.push({
      name: 'Fixture Candidates',
      count: rawCandidates.length,
      status: 'ok',
    });
  } else {
    const fetchers = [
      { name: 'CCFDDL (ccf-deadlines)', fn: fetchCcfddlDeadlines },
      { name: 'AI Deadlines (huggingface)', fn: fetchHuggingFaceAiDeadlines },
      { name: 'Systems Conference Deadlines (ds-deadlines)', fn: fetchDsDeadlines },
      { name: 'AI Deadlines (paperswithcode)', fn: fetchPwcAiDeadlines },
    ];

    for (const f of fetchers) {
      try {
        const items = await f.fn();
        rawCandidates.push(...items);
        sourceReports.push({ name: f.name, count: items.length, status: 'ok' });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${f.name}: ${msg}`);
        sourceReports.push({ name: f.name, count: 0, status: `error: ${msg}` });
      }
    }
  }

  // Filter to upcoming/current relevant conferences (prioritizing A*/A & target topics)
  const relevant = rawCandidates.filter((cand) => {
    if (!cand?.paperDeadline?.utcMs) return false;
    if (cand.paperDeadline.utcMs < minCutoffMs) return false;
    if (cand.paperDeadline.utcMs > maxCutoffMs) return false;
    return isCandidateRelevant(cand);
  });

  const deduplicated = deduplicateCandidates(relevant);

  const existingMd = fs.readFileSync(options.mdPath ?? MD_PATH, 'utf-8');
  const cfpContent = fs.existsSync(options.cfpPath ?? CFP_PATH)
    ? fs.readFileSync(options.cfpPath ?? CFP_PATH, 'utf-8')
    : '';
  const verifiedDeadlinesByKey = extractVerifiedPaperDeadlinesFromCfp(cfpContent);

  // Step 1: Automatically remove expired conferences if enabled (default: true)
  const pruneResult =
    options.pruneExpired !== false
      ? pruneExpiredFromMarkdown(existingMd, { nowMs, verifiedDeadlinesByKey })
      : { markdown: existingMd, removed: [], activeKeys: new Set() };

  for (const cand of deduplicated) {
    cand.verifiedUrlOk = Boolean(cand.homepageUrl);
  }

  // Step 2: Merge newly discovered conferences & verified deadline extensions
  const mdResult = updateMarkdownWithDiscoveries(pruneResult.markdown, deduplicated, {
    nowMs,
  });

  // Verify official CFP pages only for newly discovered/active candidates
  // (skip reconstructed previous-auto rows that already exist in cfpDatabase.ts)
  for (const entry of mdResult.newEntries) {
    if (entry._fromPreviousAuto) continue;
    if (entry.homepageUrl) {
      entry.cfpVerification = await verifyOfficialCfp(entry.homepageUrl, {
        skipHtmlFetch: Boolean(options.skipCfpVerify),
      });
    } else {
      entry.cfpVerification = { reachable: false };
    }
  }
  const mdChanged = mdResult.markdown !== existingMd;

  let cfpResult = { changed: false, syncedKeys: [] };
  if (!options.dryRun) {
    if (mdChanged) {
      fs.writeFileSync(options.mdPath ?? MD_PATH, mdResult.markdown, 'utf-8');
    }
    cfpResult = syncCfpDatabaseFile(
      options.cfpPath ?? CFP_PATH,
      mdResult.newEntries,
      verifiedDate,
    );
  }

  const dataChanged = mdChanged || cfpResult.changed;
  const statePath = options.statePath ?? STATE_PATH;

  if (!options.dryRun) {
    let prevState = {};
    if (fs.existsSync(statePath)) {
      try {
        prevState = JSON.parse(fs.readFileSync(statePath, 'utf-8'));
      } catch {
        prevState = {};
      }
    }

    const nextState = {
      schemaVersion: 1,
      lastCheckAt: new Date(nowMs).toISOString(),
      lastSuccessfulUpdateAt: dataChanged
        ? new Date(nowMs).toISOString()
        : prevState.lastSuccessfulUpdateAt ?? new Date(nowMs).toISOString(),
      sourceReports,
      errors,
      lastDiff: {
        added: mdResult.added,
        updated: mdResult.updated,
        removed: pruneResult.removed,
        preservedCount: mdResult.preserved.length,
        cfpSyncedKeys: cfpResult.syncedKeys,
        dataChanged,
      },
    };

    // Only write discovery-state.json when dataChanged or file doesn't exist yet
    // so unchanged runs keep the working tree completely clean!
    if (dataChanged || !fs.existsSync(statePath)) {
      fs.mkdirSync(path.dirname(statePath), { recursive: true });
      fs.writeFileSync(statePath, JSON.stringify(nextState, null, 2) + '\n', 'utf-8');
    }
  }

  return {
    dataChanged,
    mdChanged,
    cfpChanged: cfpResult.changed,
    sourceReports,
    errors,
    totalRaw: rawCandidates.length,
    totalRelevant: relevant.length,
    totalDeduplicated: deduplicated.length,
    added: mdResult.added,
    updated: mdResult.updated,
    removed: pruneResult.removed,
    preservedCount: mdResult.preserved.length,
    cfpSyncedKeys: cfpResult.syncedKeys,
  };
}

// CLI execution
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cli = parseCliArgs(process.argv.slice(2));
  const fixtureCandidates = cli.fixturePath
    ? JSON.parse(fs.readFileSync(cli.fixturePath, 'utf-8'))
    : undefined;

  runDiscoveryAndUpdate({
    dryRun: cli.dryRun,
    skipCfpVerify: cli.skipCfpVerify,
    pruneExpired: cli.pruneExpired,
    fixtureCandidates,
    minCutoffIso: cli.minCutoffIso,
    maxHorizonDays: cli.maxHorizonDays,
  })
    .then((summary) => {
      console.log(JSON.stringify(summary, null, 2));
      if (summary.sourceReports.every((s) => s.status !== 'ok')) {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error('Discovery failed:', err);
      process.exit(1);
    });
}
