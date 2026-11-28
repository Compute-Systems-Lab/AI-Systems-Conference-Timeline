# AI Systems Conference Timeline

An interactive academic research dashboard and chronological conference submission tracker built with **React**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Lucide Icons**, and **Marked**. It dynamically parses [`ConferenceTimeline.md`](./ConferenceTimeline.md) as the single source of truth, normalizes deadlines to **GMT+7 (Vietnam)** while preserving original time zones, and enriches venues with verified CFP submission requirements.

**Live Site:** https://tng20042005.github.io/AI-Systems-Conference-Timeline/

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
│   └── test/                      # Vitest parser & React Testing Library UI suite
└── docs/implementation_report.md  # Verification & deployment report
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
```

---

## Updating Conference Data

1. Edit [`ConferenceTimeline.md`](./ConferenceTimeline.md) at the repository root (add rows, update dates, or adjust rankings/topics).
2. Commit and push to `main`:
   ```bash
   git add ConferenceTimeline.md
   git commit -m "Update conference deadlines"
   git push origin main
   ```
3. GitHub Actions automatically syncs `ConferenceTimeline.md`, runs `typecheck`, `test`, and `build`, and redeploys the updated site to GitHub Pages.

For quick local experiments without modifying source code, click **Upload .md** in the top bar to load a custom `.md` file into `localStorage`.

---

## GitHub Pages Deployment

The repository is configured with:
- Vite `base: '/AI-Systems-Conference-Timeline/'` in [`vite.config.ts`](./vite.config.ts).
- Automated workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) triggered on every push to `main`.

To enable GitHub Pages on GitHub if not already active:
1. Open **Settings → Pages** in `Tng20042005/AI-Systems-Conference-Timeline`.
2. Set **Source** to **GitHub Actions**.
3. Push to `main` (or trigger **Deploy to GitHub Pages** manually from the **Actions** tab).
