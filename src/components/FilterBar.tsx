import { Bookmark, EyeOff, Filter, Search, Sparkles, X } from 'lucide-react';
import {
  RESEARCH_AREAS,
  type DeadlineStatus,
  type HighlightWindow,
  type Rank,
  type ResearchAreaFilter,
} from '../types/conference';

export interface FilterState {
  search: string;
  ranks: Rank[];
  monthYear: string;
  platform: string;
  status: DeadlineStatus | 'all';
  researchAreas: ResearchAreaFilter[];
  highlightWindow: HighlightWindow;
  bookmarkedOnly: boolean;
  hideExpired: boolean;
}

interface FilterBarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  availableMonths: Array<{ key: string; label: string }>;
  availablePlatforms: string[];
}

const RANK_OPTIONS: Rank[] = ['A*', 'A', 'B', 'C'];
const STATUS_OPTIONS: Array<{ value: DeadlineStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All Statuses' },
  { value: 'urgent', label: 'Urgent (≤7d)' },
  { value: 'approaching', label: 'Approaching (8–30d)' },
  { value: 'upcoming', label: 'Upcoming (>30d)' },
  { value: 'expired', label: 'Expired' },
];

const HIGHLIGHT_OPTIONS: Array<{ value: HighlightWindow; label: string }> = [
  { value: 'all', label: 'Highlight: Off' },
  { value: '7', label: 'Within 7 days' },
  { value: '14', label: 'Within 14 days' },
  { value: '30', label: 'Within 30 days' },
];

export function FilterBar({
  filters,
  onChange,
  onReset,
  availableMonths,
  availablePlatforms,
}: FilterBarProps) {
  const toggleRank = (rank: Rank) => {
    const exists = filters.ranks.includes(rank);
    onChange({
      ...filters,
      ranks: exists
        ? filters.ranks.filter((r) => r !== rank)
        : [...filters.ranks, rank],
    });
  };

  const toggleArea = (area: ResearchAreaFilter) => {
    const exists = filters.researchAreas.includes(area);
    onChange({
      ...filters,
      researchAreas: exists
        ? filters.researchAreas.filter((a) => a !== area)
        : [...filters.researchAreas, area],
    });
  };

  const hasActiveFilters =
    filters.search !== '' ||
    filters.ranks.length > 0 ||
    filters.monthYear !== 'all' ||
    filters.platform !== 'all' ||
    filters.status !== 'all' ||
    filters.researchAreas.length > 0 ||
    filters.bookmarkedOnly ||
    !filters.hideExpired;

  return (
    <section
      aria-label="Conference filters"
      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/90"
    >
      {/* Row 1: Search + Dropdowns + Bookmarked + Highlight */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Search conference, topic, or platform..."
            aria-label="Search conferences"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:focus:bg-slate-950"
          />
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by month and year"
            value={filters.monthYear}
            onChange={(e) => onChange({ ...filters, monthYear: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-200"
          >
            <option value="all">All Months</option>
            {availableMonths.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by submission platform"
            value={filters.platform}
            onChange={(e) => onChange({ ...filters, platform: e.target.value })}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-200"
          >
            <option value="all">All Platforms</option>
            {availablePlatforms.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Filter by deadline status"
            value={filters.status}
            onChange={(e) =>
              onChange({
                ...filters,
                status: e.target.value as DeadlineStatus | 'all',
              })
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-200"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Highlight upcoming deadline window"
            value={filters.highlightWindow}
            onChange={(e) =>
              onChange({
                ...filters,
                highlightWindow: e.target.value as HighlightWindow,
              })
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-200"
          >
            {HIGHLIGHT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Row 2: Rank Chips + Bookmarked + Clear */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Filter className="h-3.5 w-3.5" />
            Rank
          </span>
          {RANK_OPTIONS.map((rank) => {
            const active = filters.ranks.includes(rank);
            const activeStyle =
              rank === 'A*'
                ? 'border-purple-500 bg-purple-600 text-white'
                : rank === 'A'
                  ? 'border-blue-500 bg-blue-600 text-white'
                  : rank === 'B'
                    ? 'border-emerald-500 bg-emerald-600 text-white'
                    : 'border-slate-500 bg-slate-600 text-white';

            return (
              <button
                key={rank}
                type="button"
                onClick={() => toggleRank(rank)}
                aria-pressed={active}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  active
                    ? activeStyle
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {rank}
              </button>
            );
          })}

          <span className="mx-1 hidden h-4 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" />

          <button
            type="button"
            onClick={() =>
              onChange({ ...filters, bookmarkedOnly: !filters.bookmarkedOnly })
            }
            aria-pressed={filters.bookmarkedOnly}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              filters.bookmarkedOnly
                ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/60 dark:text-amber-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${filters.bookmarkedOnly ? 'fill-amber-500 text-amber-500' : ''}`}
            />
            Bookmarked Only
          </button>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...filters,
                hideExpired: !filters.hideExpired,
                status:
                  !filters.hideExpired && filters.status === 'expired'
                    ? 'all'
                    : filters.status,
              })
            }
            aria-pressed={filters.hideExpired}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              filters.hideExpired
                ? 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" />
            Auto-hide Expired
          </button>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
          >
            <X className="h-3.5 w-3.5" />
            Clear filters
          </button>
        )}
      </div>

      {/* Row 3: 10 AI Systems Research Areas */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 pr-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
          Research Areas
        </span>
        {RESEARCH_AREAS.map((area) => {
          const active = filters.researchAreas.includes(area);
          return (
            <button
              key={area}
              type="button"
              onClick={() => toggleArea(area)}
              aria-pressed={active}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                active
                  ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-700 dark:hover:text-indigo-400'
              }`}
            >
              {area}
            </button>
          );
        })}
      </div>
    </section>
  );
}
