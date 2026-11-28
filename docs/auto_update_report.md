# Automated Conference Discovery & Update Report

**Repository:** https://github.com/Compute-Systems-Lab/AI-Systems-Conference-Timeline (`main`)  
**Website:** https://compute-systems-lab.github.io/AI-Systems-Conference-Timeline/  
**Run Date:** 2026-11-29 (GMT+7)  

---

## 1. Architecture Summary

1. **Multi-Source Discovery (`scripts/lib/sources.mjs`)**:
   - **CCFDDL (`ccfddl/ccf-deadlines`)**: 667 raw conference editions parsed from relevant `AI`, `DS`, `DB`, `NW`, and `SE` YAML specs.
   - **AI Deadlines (`huggingface/ai-deadlines`)**: 40 conference deadline entries parsed from `src/data/conferences/*.yml`.
   - **Systems Conference Deadlines (`ds-deadlines/ds-deadlines.github.io`)**: 83 conference entries with `ICORE2026` CORE rankings.
   - **AI Deadlines (`paperswithcode/ai-deadlines`)**: 192 entries parsed from `_data/conferences.yml`.
2. **Timezone Normalization (`scripts/lib/timezoneHelper.mjs`)**:
   - Converts `AoE (UTC-12)`, `EST (UTC-5)`, `PT (UTC-8)`, and IANA timezones (e.g., `Europe/Rome` with DST handling via `Intl.DateTimeFormat`) into `GMT+7` while preserving original timezones.
   - Resolved earlier `originalTimezone` label inconsistency in `src/data/cfpDatabase.ts` so unverified-hour Markdown dates explicitly state `Unverified TZ (MD date preserved as EOD GMT+7)` / `GMT+7 (from Markdown; original hour unverified)` instead of contradicting `(EOD GMT+7)`.
3. **Polite Official CFP Verification (`scripts/lib/robotsAndVerify.mjs`)**:
   - Checks `robots.txt` per host (`User-Agent: AI-Systems-Conference-Timeline-Bot/1.0`), enforces `>= 350ms` per-host rate limiting and `8000ms` timeouts, resolves canonical URLs, prioritizes main-track CFP links, and extracts only explicitly observable platform, page-limit, LaTeX template, and blind-review rules (`TBD`/`Unverified` otherwise).
4. **Non-Destructive Sync (`scripts/lib/markdownUpdater.mjs`, `scripts/lib/cfpSync.mjs`, `scripts/discover-and-update.mjs`)**:
   - Preserves all manually curated entries in `ConferenceTimeline.md` and `src/data/cfpDatabase.ts`, and preserves previously auto-discovered rows across partial feed outages.
   - Deduplicates by `(normalizedKey, gmt7Month, cycle)` so distinct cycles (e.g., `Middleware` Winter vs Summer cycle; `CoNEXT` December vs Summer cycle) remain separate timeline entries while cross-source aliases (`IEEE/IFIP DSN` → `DSN`, `SIGMOD/PODS` → `SIGMOD`) merge cleanly.
   - Guards rolling monthly venues (`VLDB`) against false extension detection across monthly cutoffs.
5. **GitHub Actions 72-Hour Gate & Safe Deploy (`.github/workflows/update-deadlines.yml`, `.github/workflows/deploy.yml`)**:
   - Scheduled daily at `02:00 UTC` with a persistent 72-hour gate (`actions/cache` `.cache/update-gate.json` + `data/discovery-state.json` fallback, `70h` threshold to prevent month-end cron irregularities) plus `workflow_dispatch` (`force` input).
   - Concurrency-locked (`ai-systems-conference-deadlines-updater`, `cancel-in-progress: false`).
   - Runs `npm run lint && npm run typecheck && npm test && npm run build` *before* committing; skips commit and deploy when data is unchanged.
   - Invokes `deploy.yml` explicitly via `workflow_call` whenever data changes on `main`, avoiding `GITHUB_TOKEN`'s recursive `push`-trigger restriction.

---

## 2. Real Discovery Run Results

From `npm run discover` (`982` raw records → `57` relevant upcoming records → `45` deduplicated records):

### Discovered & Added Conferences / Cycles
| Conference | Rank | Cycle | Paper Deadline (GMT+7) | Source |
|---|---|---|---|---|
| **SIGMOD** | `A*` | Round 2 | `11/12/2026 · 05:59 GMT+7` | `ds-deadlines` (`Europe/Rome`) + verified `2027.sigmod.org` |
| **NAACL** | `A` | Main (ARR Commitment) | `24/12/2026 · 18:59 GMT+7` | `ccfddl` (`naacl.yml`) + verified `2027.naacl.org` |
| **SIGCOMM** | `A*` | Main | `03/02/2027 · 18:59 GMT+7` | `ccfddl` (`sigcomm.yml`) + verified `conferences.sigcomm.org` |
| **CoNEXT** | `A` | Summer / Main cycle | `05/06/2027 · 18:59 GMT+7` | `ccfddl` (`conext.yml`) |
| **Middleware** | `A` | Summer cycle | `05/06/2027 · 18:59 GMT+7` | `ccfddl` (`middleware.yml`) |

### Detected & Verified Deadline Extension
| Conference | Previous (MD) | Updated (GMT+7) | Verification |
|---|---|---|---|
| **CCGrid** | Abstract `24/11/2026`, Paper `01/12/2026` | Abstract `02/12/2026` (`01/12 AoE`), Paper `09/12/2026` (`08/12 AoE`) | Confirmed via `ccfddl` (`ccgrid.yml`) and `hpcclab.org/ccgrid27` |

- **Preserved Curated Rows**: `39` matched existing rows preserved without overwriting manually verified data.
- **Synced to `src/data/cfpDatabase.ts`**: `naacl`, `sigcomm`, `sigmod` added under `// BEGIN AUTO-DISCOVERED ENTRIES` (`Middleware` and `CoNEXT` already have manually verified entries preserved).
- **Audit Log**: Recorded in `data/discovery-state.json`.

---

## 3. Validation Results

Executed after final edits in `/home/gnut_2004/Documents/Papers/AI-Systems-Conference-Timeline`:

| Check | Command | Outcome | Details |
|---|---|---|---|
| ESLint | `npm run lint` | Passed (exit 0) | 0 errors, 0 warnings |
| TypeScript | `npm run typecheck` | Passed (exit 0) | 0 errors |
| Automated Tests | `npm test` | Passed (16/16) | `markdownParser.test.ts` (6), `autoDiscovery.test.ts` (5), `appUi.test.tsx` (5) |
| Production Build | `npm run build` | Passed (exit 0) | Synced `ConferenceTimeline.md` → `public/`, built `dist/` in `2.40s` |

---

## 4. Known Limitations & Deployment Permission Note

- **HTML CFP Heuristic Limits**: Official conference websites vary widely in DOM structure (JS-rendered tabs, PDF-only CFPs, or separate sub-track pages such as `2027.naacl.org`'s demo page). The CFP verifier records only explicitly matched patterns and leaves ambiguous fields as `Unverified` / `TBD` rather than guessing.
- **GitHub Pages Repository Setting**: API check against `https://api.github.com/repos/Compute-Systems-Lab/AI-Systems-Conference-Timeline/pages` returned `404 Not Found`, indicating GitHub Pages must be enabled by a repository admin under **Settings → Pages → Source: GitHub Actions** before `deploy.yml` can publish to `https://compute-systems-lab.github.io/AI-Systems-Conference-Timeline/`.
