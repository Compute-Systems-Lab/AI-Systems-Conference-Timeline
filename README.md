# AI Systems Conference Timeline

An interactive academic research dashboard and chronological conference submission tracker built with **React**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Lucide Icons**, and **Marked**. It dynamically parses [`ConferenceTimeline.md`](./ConferenceTimeline.md) as the single source of truth, normalizes deadlines to **GMT+7 (Vietnam)** while preserving original time zones, and enriches venues with verified CFP submission requirements.

**Live Site:** https://compute-systems-lab.github.io/AI-Systems-Conference-Timeline/
**Repository:** https://github.com/Compute-Systems-Lab/AI-Systems-Conference-Timeline

---

## Features

- **Markdown Single Source of Truth**: Parses all GFM tables and advisory warnings directly from `ConferenceTimeline.md` at runtime using `marked.lexer` (no hardcoded conference list), deduplicating overlapping rows across sections.
- **Chronological Vertical Timeline**: Grouped by Year and Month (`December 2026` → `April 2027`), alternating left/right conference cards on desktop, horizontal branch connectors, distinct **Abstract Registration** vs **Full-Paper Submission** milestones, and a dynamic **TODAY** marker with live GMT+7 countdowns.
- **Verified Submission Guidelines Drawer**: Displays verified platform (`HotCRP`, `OpenReview`, `ARR / OpenReview`, `EasyChair`, `CMT`, `PCS`, `ChairingTool`, `PaperPlaza`, `Linklings`, `researchr.org`), mandatory abstract registration, workflow & intermediate deadlines, page limits, LaTeX templates, blind review policies, supplementary/artifact rules, anonymization guidelines, official sources, and `Last Verified` dates—explicitly marking unpublished items as `TBD` or `Unverified`.
- **Search, Filters & Views**:
  - Search by name, topic, or platform.
  - Filter by CORE/ICORE ranking (`A*`, `A`, `B`, `C`), Month/Year, Submission Platform, Deadline Status (`Urgent ≤7d`, `Approaching ≤30d`, `Upcoming`, `Expired`), and 10 AI Systems research areas (`AI Agents`, `LLM Serving`, `KV Cache`, `GPU Kernels`, `Scheduler`, `Inference Optimization`, `Distributed Systems`, `HPC`, `Reasoning`, `RAG`).
  - Highlight deadline windows (`≤7`, `≤14`, `≤30` days), toggle **Timeline View** / **Table View**, switch **Light / Dark** modes, bookmark targets, and persist preferences in `localStorage`.
- **Calendar Export & In-Browser Markdown Upload**: Export selected or bookmarked deadlines to `.ics` or Google Calendar, and upload/preview custom `.md` files directly in the UI.

---

## Architecture

```text
AI-Systems-Conference-Timeline/
├── ConferenceTimeline.md          # Single source of truth (Markdown tables)
├── scripts/sync-markdown.mjs      # Syncs root MD -> public/ConferenceTimeline.md
├── .github/workflows/deploy.yml   # GitHub Actions CI + GitHub Pages auto-deploy
├── src/
│   ├── types/conference.ts        # Domain models (DeadlineInfo, Conference, Requirements)
│   ├── data/cfpDatabase.ts        # Verified official CFP metadata & original timezones
│   ├── utils/
│   │   ├── markdownParser.ts      # Marked AST table parser, dedup & enrichment
│   │   ├── timezone.ts            # GMT+7 normalization, countdowns & month grouping
│   │   ├── researchAreas.ts       # Topic -> 10 AI Systems research area mapping
│   │   ├── calendar.ts            # RFC 5545 .ics & Google Calendar link generator
│   │   └── styles.ts              # Ranking & deadline status color tokens
│   ├── components/
│   │   ├── Header.tsx             # Live GMT+7 clock, view switch, export, upload, theme
│   │   ├── FilterBar.tsx          # Search, dropdowns, rank chips, research area pills
│   │   ├── TimelineView.tsx       # Vertical spine, alternating cards, TODAY marker
│   │   ├── TableView.tsx          # Sortable compact dashboard table
│   │   ├── ConferenceCard.tsx     # Card milestones, countdown, 4 action buttons
│   │   ├── GuidelinesModal.tsx    # Detailed CFP requirements & official sources modal
│   │   └── UploadMarkdownModal.tsx# Drag-and-drop / inline .md override editor
│   └── test/                      # Vitest parser, discovery & UI test suite
├── scripts/
│   ├── sync-markdown.mjs          # Syncs root MD -> public/ConferenceTimeline.md
│   ├── check-update-gate.mjs      # Persistent 72-hour scheduler gate
│   ├── discover-and-update.mjs    # Automated multi-source discovery & CFP sync CLI
│   └── lib/                       # Source fetchers, timezone converter, MD/CFP updaters
├── data/discovery-state.json      # Last check/update diff & source audit log
├── .github/workflows/
│   ├── deploy.yml                 # GitHub Pages build & deploy (push + workflow_call)
│   └── update-deadlines.yml       # Daily cron + 72h gate auto-updater
└── docs/
    ├── implementation_report.md   # Initial build & validation report
    └── auto_update_report.md      # Automated discovery & CI validation report
```

---

## Installation & Local Execution

Prerequisites: **Node.js >= 20** and **npm >= 10**.

```bash
# 1. Install dependencies
npm install

# 2. Start development server (automatically syncs ConferenceTimeline.md)
npm run dev

# 3. Run typecheck, lint, tests, and production build
npm run typecheck
npm run lint
npm test
npm run build
# 4. Run automated conference discovery (dry-run or live update)
npm run discover:dry
npm run discover
```

---

## Automated 3-Day Conference Discovery & Updates

The repository includes a deterministic, zero-LLM-cost discovery and verification pipeline ([`scripts/discover-and-update.mjs`](./scripts/discover-and-update.mjs)) wired to [`.github/workflows/update-deadlines.yml`](./.github/workflows/update-deadlines.yml):

1. **Public Data Sources**: Fetches `CCFDDL (ccf-deadlines)`, `AI Deadlines (huggingface)`, `AI Deadlines (paperswithcode)`, and `Systems Conference Deadlines (ds-deadlines)`.
2. **Relevance & Ranking Filter**: Focuses on CORE/ICORE `A*` and `A` venues across `AI Agents`, `LLM Serving`, `KV Cache`, `GPU Kernels`, `Scheduling`, `Inference Optimization`, `Distributed Systems`, `HPC`, `Reasoning`, and `RAG`.
3. **Polite Official CFP Verification**: Checks `robots.txt`, applies per-host rate limiting, resolves official homepages/CFPs, and extracts explicitly stated submission platforms, page limits, LaTeX templates, and blind review rules without fabricating missing values (`TBD` / `Unverified`).
4. **Non-Destructive Sync**: Updates [`ConferenceTimeline.md`](./ConferenceTimeline.md) and [`src/data/cfpDatabase.ts`](./src/data/cfpDatabase.ts) (`// BEGIN AUTO-DISCOVERED ENTRIES`), preserving historical conferences and never overwriting manually verified data with unverified data.
5. **Persistent 72-Hour Gate**: Runs daily at `02:00 UTC` via GitHub Actions and checks a persistent 72-hour gate (`actions/cache` + `data/discovery-state.json`) via [`scripts/check-update-gate.mjs`](./scripts/check-update-gate.mjs) to achieve an exact 3-day cadence without month-end cron irregularities.
6. **Safe Validation & Deployment**: Validates `lint`, `typecheck`, `test`, and `build` before committing to `main`. Only when conference data meaningfully changes does it commit, push, and explicitly invoke [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) via `workflow_call` (avoiding `GITHUB_TOKEN`'s recursive `push` trigger limitation).

### Manual Execution
- **Via GitHub UI**: Open **Actions → Update Conference Deadlines → Run workflow** (`workflow_dispatch`, with `force: true` to bypass the 72-hour gate).
- **Via Local CLI**: Run `npm run discover` (or `npm run discover:dry` to preview diffs without writing files).

---

## Updating Conference Data Manually

1. Edit [`ConferenceTimeline.md`](./ConferenceTimeline.md) at the repository root (add rows, update dates, or adjust rankings/topics).
2. Commit and push to `main`:
   ```bash
   git add ConferenceTimeline.md
   git commit -m "Update conference deadlines"
   git push origin main
   ```
3. GitHub Actions automatically syncs `ConferenceTimeline.md`, runs `lint`, `typecheck`, `test`, and `build`, and redeploys the updated site to GitHub Pages.

For quick local experiments without modifying source code, click **Upload .md** in the top bar to load a custom `.md` file into `localStorage`.

---

## GitHub Pages Deployment

The repository is configured with:
- Vite `base: '/AI-Systems-Conference-Timeline/'` in [`vite.config.ts`](./vite.config.ts).
- Automated workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) triggered on push to `main`, manual dispatch, and `workflow_call` from `update-deadlines.yml`.

To enable GitHub Pages on GitHub if not already active:
1. Open **Settings → Pages** in `Compute-Systems-Lab/AI-Systems-Conference-Timeline`.
2. Set **Source** to **GitHub Actions**.
3. Push to `main` (or trigger **Deploy to GitHub Pages** manually from the **Actions** tab).
