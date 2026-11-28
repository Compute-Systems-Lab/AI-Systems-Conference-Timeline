import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const GATE_CACHE_PATH = path.join(ROOT_DIR, '.cache', 'update-gate.json');
const STATE_PATH = path.join(ROOT_DIR, 'data', 'discovery-state.json');

// 70-hour threshold implements a reliable 3-day cadence under daily 24h cron
// while tolerating up to 2 hours of GitHub Actions schedule jitter.
const GATE_HOURS = 70;
const GATE_MS = GATE_HOURS * 3_600_000;

export function evaluateGate({
  nowMs = Date.now(),
  force = false,
  gateFile = GATE_CACHE_PATH,
  stateFile = STATE_PATH,
} = {}) {
  if (force) {
    return { shouldRun: true, reason: 'Forced via manual workflow_dispatch', lastRunIso: null };
  }

  let lastRunIso = null;
  for (const candidatePath of [gateFile, stateFile]) {
    if (fs.existsSync(candidatePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidatePath, 'utf-8'));
        const ts = parsed.lastAttemptAt || parsed.lastCheckAt || parsed.lastSuccessfulUpdateAt;
        if (ts && !Number.isNaN(Date.parse(ts))) {
          if (!lastRunIso || Date.parse(ts) > Date.parse(lastRunIso)) {
            lastRunIso = ts;
          }
        }
      } catch {
        // ignore corrupt cache file and fall through
      }
    }
  }

  if (!lastRunIso) {
    return { shouldRun: true, reason: 'No previous run timestamp recorded', lastRunIso: null };
  }

  const elapsedMs = nowMs - Date.parse(lastRunIso);
  const elapsedHours = (elapsedMs / 3_600_000).toFixed(1);
  if (elapsedMs >= GATE_MS) {
    return {
      shouldRun: true,
      reason: `72-hour gate elapsed (${elapsedHours}h since ${lastRunIso})`,
      lastRunIso,
    };
  }

  return {
    shouldRun: false,
    reason: `Skipping: only ${elapsedHours}h elapsed since ${lastRunIso} (gate: ${GATE_HOURS}h)`,
    lastRunIso,
  };
}

export function writeGateTimestamp(nowMs = Date.now(), gateFile = GATE_CACHE_PATH) {
  fs.mkdirSync(path.dirname(gateFile), { recursive: true });
  fs.writeFileSync(
    gateFile,
    JSON.stringify({ lastAttemptAt: new Date(nowMs).toISOString() }, null, 2) + '\n',
    'utf-8',
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const force = process.env.FORCE_RUN === 'true';
  const result = evaluateGate({ force });
  console.log(result.reason);

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `should_run=${result.shouldRun ? 'true' : 'false'}\n`,
    );
  }

  if (result.shouldRun) {
    writeGateTimestamp();
  }
}
