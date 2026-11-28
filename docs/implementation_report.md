# Implementation & Validation Report

**Project:** AI Systems Conference Timeline  
**Repository:** https://github.com/Compute-Systems-Lab/AI-Systems-Conference-Timeline (pushed via `Tng20042005/AI-Systems-Conference-Timeline.git`, `main`)  
**Target GitHub Pages URL:** https://compute-systems-lab.github.io/AI-Systems-Conference-Timeline/ (note: GitHub reported the repository moved from `Tng20042005` to `Compute-Systems-Lab`)  
**Date:** 2026-11-29  

---

## 1. Architecture & Data Flow

- **Single Source of Truth (`ConferenceTimeline.md`)**: Located at the repository root and copied automatically to `public/ConferenceTimeline.md` (gitignored) via `scripts/sync-markdown.mjs` (`predev`, `prebuild`) and the `syncConferenceMarkdownPlugin` in `vite.config.ts`.
- **Runtime Markdown Parsing (`src/utils/markdownParser.ts`)**: Uses `marked.lexer` to parse GFM tables, section headers (`# 11/2026`..`# 4/2027`), inline links (stripping tracking query params like `utm_source`), and `## Warming:` advisory notes. Deduplicates overlapping entries across `# 11/2026` and `# 12/2026` (merging 6 duplicate rows into 42 unique conferences), infers rollover years (e.g., `02/01` under `# 12/2026` → `02/01/2027`), normalizes all deadlines to **GMT+7**, and sorts strictly chronologically by full-paper submission deadline.
- **Verified CFP Database (`src/data/cfpDatabase.ts`)**: Enriches the 42 conferences with verified 2027 submission platforms (`HotCRP`, `OpenReview`, `ARR / OpenReview`, `EasyChair`, `CMT`, `PCS`, `ChairingTool`, `PaperPlaza`, `Linklings`, `researchr.org`), original timezones (`EST`, `PT`, `AoE`), mandatory abstract status, intermediate workflow deadlines, page limits, LaTeX templates, blind review policies (`Double-Blind`, `Single-Blind`, `Mixed`), supplementary/artifact rules, anonymization policies, official links, and `Last Verified` dates (`2026-11-28`). Unpublished portals or notification dates are explicitly labeled `TBD` or `Unverified`—never fabricated.
- **UI & Interactivity (`src/components/`)**:
  - `TimelineView.tsx`: Continuous vertical spine grouped by Year & Month, alternating left/right conference cards on desktop (`lg:`), horizontal branch connectors, distinct abstract vs full-paper milestone nodes, and a dynamic **TODAY** marker positioned chronologically.
  - `TableView.tsx`: Sortable compact table view (`paper`, `abstract`, `rank`, `name`).
  - `FilterBar.tsx`: Search, Month/Year, Platform, Deadline Status, CORE/ICORE Rank (`A*`, `A`, `B`, `C`), 10 AI Systems research area pills, deadline highlight windows (`≤7d`, `≤14d`, `≤30d`), and Bookmarked Only toggle.
  - `GuidelinesModal.tsx` & `UploadMarkdownModal.tsx`: Detailed CFP requirements modal, `.ics` / Google Calendar export, and in-browser `.md` upload persisted in `localStorage`.
  - `Header.tsx`: Live GMT+7 clock, Timeline/Table toggle, Light/Dark mode toggle, and batch `.ics` exports.

---

## 2. Verification Results

Executed in `/home/gnut_2004/Documents/Papers/AI-Systems-Conference-Timeline`:

| Check | Command | Outcome | Details |
|---|---|---|---|
| TypeScript check | `npm run typecheck` | Passed (exit 0) | 0 type errors across `src/` |
| ESLint check | `npm run lint` | Passed (exit 0) | 0 errors, 0 warnings |
| Unit & UI Tests | `npm test` | Passed (11/11 tests) | `markdownParser.test.ts` (6 tests) + `appUi.test.tsx` (5 tests) |
| Production Build | `npm run build` | Passed (exit 0) | Synced `ConferenceTimeline.md`, built `dist/` (`index.html`, CSS, JS) in 2.05s |

### Test Coverage Summary
1. **Markdown Parsing & Deduplication**: Verified 42 unique conferences parsed from `ConferenceTimeline.md` with 6 duplicate rows merged and 2 advisory warnings extracted.
2. **Chronological Sorting**: Verified ascending sort order by normalized GMT+7 full-paper deadline (`CCGrid` first, `ECAI` last).
3. **Timezone Normalization**: Verified `EST (UTC-5)` (OSDI), `AoE (UTC-12)` (ICML), and `PT (UTC-8)` (VLDB) conversions to `GMT+7` while preserving original timezones.
4. **URL Sanitization & Non-Fabrication**: Verified removal of `utm_source` tracking parameters and `Unverified`/`TBD` fallback for unknown uploaded conferences.
5. **Calendar Export & Status Logic**: Verified RFC 5545 `.ics` output, Google Calendar URLs, and `urgent`/`approaching` classification.
6. **UI Behavior**: Verified alternating `left`/`right` card placement, Year/Month headings, `TODAY` marker, search/rank/area filtering, Timeline/Table switching, Guidelines modal rendering, `localStorage` persistence for bookmarks and dark mode, and custom Markdown upload.

---

## 3. GitHub Pages Deployment Configuration & Status

- Vite `base` set to `'/AI-Systems-Conference-Timeline/'` in `vite.config.ts`.
- GitHub Actions workflow `.github/workflows/deploy.yml` configured to run on every push to `main`:
  1. `npm ci`
  2. `npm run typecheck && npm test`
  3. `npm run build` (automatically copies root `ConferenceTimeline.md` into `dist/`)
  4. `actions/upload-pages-artifact@v3` + `actions/deploy-pages@v4`
- **Observed Workflow Run (`#46169054157`)**:
  - `Checkout repository`, `Setup Node.js`, `Install dependencies`, `Typecheck and test`, and `Build production bundle` all **succeeded**.
  - `Setup GitHub Pages` (`actions/configure-pages@v5`) **failed** because GitHub Pages has not yet been enabled in repository **Settings → Pages** (or the `GITHUB_TOKEN` lacks Pages-enablement permission on the `Compute-Systems-Lab` organization repository).
  - **Action Required by Repo Admin**: Enable **Settings → Pages → Build and deployment → Source: GitHub Actions** on `Compute-Systems-Lab/AI-Systems-Conference-Timeline`, then re-run the workflow.
