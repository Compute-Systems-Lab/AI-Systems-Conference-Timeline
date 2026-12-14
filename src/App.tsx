import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { FilterBar, type FilterState } from './components/FilterBar';
import { GuidelinesModal } from './components/GuidelinesModal';
import { Header } from './components/Header';
import { TableView } from './components/TableView';
import { TimelineView } from './components/TimelineView';
import { UploadMarkdownModal } from './components/UploadMarkdownModal';
import type { Conference, ViewMode } from './types/conference';
import { downloadIcsFile } from './utils/calendar';
import { parseConferenceMarkdown } from './utils/markdownParser';
import {
  getDeadlineStatus,
  getMonthGroupKey,
  isWithinDays,
} from './utils/timezone';

const STORAGE_KEYS = {
  theme: 'conf-timeline-theme',
  viewMode: 'conf-timeline-view-mode',
  bookmarks: 'conf-timeline-bookmarks',
  filters: 'conf-timeline-filters',
  customMd: 'conf-timeline-custom-markdown',
};

const DEFAULT_FILTERS: FilterState = {
  search: '',
  ranks: [],
  monthYear: 'all',
  platform: 'all',
  status: 'all',
  researchAreas: [],
  highlightWindow: 'all',
  bookmarkedOnly: false,
  hideExpired: true,
};

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function App({ initialMarkdown }: { initialMarkdown?: string }) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.theme);
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    } catch {
      return 'light';
    }
  });

  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    readJsonStorage<ViewMode>(STORAGE_KEYS.viewMode, 'timeline'),
  );

  const [filters, setFilters] = useState<FilterState>(() => ({
    ...DEFAULT_FILTERS,
    ...readJsonStorage<Partial<FilterState>>(STORAGE_KEYS.filters, DEFAULT_FILTERS),
  }));

  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => {
    const arr = readJsonStorage<string[]>(STORAGE_KEYS.bookmarks, []);
    return new Set(arr);
  });

  const [selectedExportIds, setSelectedExportIds] = useState<Set<string>>(
    () => new Set(),
  );

  const [defaultMarkdown, setDefaultMarkdown] = useState<string>(
    initialMarkdown ?? '',
  );
  const [customMarkdown, setCustomMarkdown] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.customMd);
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState<boolean>(!initialMarkdown);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [activeGuidelines, setActiveGuidelines] = useState<Conference | null>(
    null,
  );
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  // Sync Tailwind dark class & localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  // Persist viewMode, filters, bookmarks
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.viewMode, JSON.stringify(viewMode));
    } catch {
      // ignore
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.filters, JSON.stringify(filters));
    } catch {
      // ignore
    }
  }, [filters]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.bookmarks,
        JSON.stringify(Array.from(bookmarkedIds)),
      );
    } catch {
      // ignore
    }
  }, [bookmarkedIds]);

  // Live 1-second clock for TODAY marker & countdown updates
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Fetch ConferenceTimeline.md from public base path when not injected by tests
  useEffect(() => {
    if (initialMarkdown !== undefined) return;
    let cancelled = false;
    const base = import.meta.env.BASE_URL || '/';
    const url = `${base.endsWith('/') ? base : `${base}/`}ConferenceTimeline.md`;

    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
        return res.text();
      })
      .then((text) => {
        if (!cancelled) {
          setDefaultMarkdown(text);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Failed to load ConferenceTimeline.md',
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialMarkdown]);

  const activeMarkdown = customMarkdown ?? defaultMarkdown;

  const parsed = useMemo(
    () => parseConferenceMarkdown(activeMarkdown),
    [activeMarkdown],
  );

  const availableMonths = useMemo(() => {
    const map = new Map<string, string>();
    for (const conf of parsed.conferences) {
      const m = getMonthGroupKey(conf.paperDeadline);
      if (!map.has(m.key)) map.set(m.key, m.label);
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [parsed.conferences]);

  const availablePlatforms = useMemo(() => {
    const set = new Set<string>();
    for (const conf of parsed.conferences) {
      if (conf.requirements.platform) {
        set.add(conf.requirements.platform);
      }
    }
    return Array.from(set).sort();
  }, [parsed.conferences]);

  const filteredConferences = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    return parsed.conferences.filter((conf) => {
      if (query) {
        const haystack = [
          conf.name,
          conf.fullName,
          conf.topics.join(' '),
          conf.researchAreas.join(' '),
          conf.requirements.platform,
          conf.location,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      if (filters.ranks.length > 0 && !filters.ranks.includes(conf.rank)) {
        return false;
      }

      if (filters.monthYear !== 'all') {
        const mk = getMonthGroupKey(conf.paperDeadline).key;
        if (mk !== filters.monthYear) return false;
      }

      if (
        filters.platform !== 'all' &&
        conf.requirements.platform !== filters.platform
      ) {
        return false;
      }

      const st = getDeadlineStatus(conf.paperDeadline.timestampMs, nowMs);
      if (filters.hideExpired && filters.status !== 'expired' && st === 'expired') {
        return false;
      }

      if (filters.status !== 'all' && st !== filters.status) {
        return false;
      }

      if (filters.researchAreas.length > 0) {
        const matchesAnyArea = filters.researchAreas.some((area) =>
          conf.researchAreas.includes(area),
        );
        if (!matchesAnyArea) return false;
      }

      if (filters.bookmarkedOnly && !bookmarkedIds.has(conf.id)) {
        return false;
      }

      return true;
    });
  }, [parsed.conferences, filters, nowMs, bookmarkedIds]);

  const urgentCount = useMemo(
    () =>
      parsed.conferences.filter((c) =>
        isWithinDays(c.paperDeadline.timestampMs, 7, nowMs),
      ).length,
    [parsed.conferences, nowMs],
  );

  const toggleBookmark = (id: string) => {
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectExport = (id: string) => {
    setSelectedExportIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApplyCustomMarkdown = (md: string) => {
    setCustomMarkdown(md);
    try {
      localStorage.setItem(STORAGE_KEYS.customMd, md);
    } catch {
      // ignore
    }
  };

  const handleResetMarkdown = () => {
    setCustomMarkdown(null);
    try {
      localStorage.removeItem(STORAGE_KEYS.customMd);
    } catch {
      // ignore
    }
  };

  const handleExportSelected = () => {
    const chosen = parsed.conferences.filter((c) =>
      selectedExportIds.has(c.id),
    );
    if (chosen.length > 0) {
      downloadIcsFile(chosen, 'selected-conference-deadlines.ics');
    }
  };

  const handleExportBookmarked = () => {
    const chosen = parsed.conferences.filter((c) => bookmarkedIds.has(c.id));
    if (chosen.length > 0) {
      downloadIcsFile(chosen, 'bookmarked-conference-deadlines.ics');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Header
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        totalCount={parsed.conferences.length}
        filteredCount={filteredConferences.length}
        bookmarkedCount={bookmarkedIds.size}
        selectedCount={selectedExportIds.size}
        urgentCount={urgentCount}
        nowMs={nowMs}
        isCustomMarkdown={customMarkdown !== null}
        onOpenUpload={() => setIsUploadOpen(true)}
        onResetMarkdown={handleResetMarkdown}
        onExportSelectedIcs={handleExportSelected}
        onExportBookmarkedIcs={handleExportBookmarked}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* Advisory / Markdown Warnings + Source Summary */}
        {parsed.warnings.length > 0 && (
          <div className="rounded-2xl border border-amber-200/90 bg-amber-50/75 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Markdown Advisory Notes</span>
            </div>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-6">
              {parsed.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Quick Legend & Verification Notice */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/80 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
              <Info className="h-3.5 w-3.5 text-indigo-500" />
              All deadlines normalized to <strong>GMT+7 (Vietnam)</strong> with original timezones preserved.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-red-500" /> Urgent ≤7d
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-orange-500" /> Approaching ≤30d
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Upcoming
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-slate-400" /> Expired
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Parsed {parsed.conferences.length} conferences from Markdown
            </span>
          </div>
        </div>

        <FilterBar
          filters={filters}
          onChange={setFilters}
          onReset={() => setFilters(DEFAULT_FILTERS)}
          availableMonths={availableMonths}
          availablePlatforms={availablePlatforms}
        />

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-16 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
            Parsing ConferenceTimeline.md...
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            Failed to load Markdown source: {loadError}
          </div>
        ) : viewMode === 'timeline' ? (
          <TimelineView
            conferences={filteredConferences}
            nowMs={nowMs}
            bookmarkedIds={bookmarkedIds}
            selectedExportIds={selectedExportIds}
            highlightWindow={filters.highlightWindow}
            onToggleBookmark={toggleBookmark}
            onToggleSelectExport={toggleSelectExport}
            onOpenGuidelines={setActiveGuidelines}
          />
        ) : (
          <TableView
            conferences={filteredConferences}
            nowMs={nowMs}
            bookmarkedIds={bookmarkedIds}
            selectedExportIds={selectedExportIds}
            highlightWindow={filters.highlightWindow}
            onToggleBookmark={toggleBookmark}
            onToggleSelectExport={toggleSelectExport}
            onOpenGuidelines={setActiveGuidelines}
          />
        )}
      </main>

      <GuidelinesModal
        conference={activeGuidelines}
        onClose={() => setActiveGuidelines(null)}
      />

      <UploadMarkdownModal
        isOpen={isUploadOpen}
        currentMarkdown={activeMarkdown}
        onClose={() => setIsUploadOpen(false)}
        onApplyMarkdown={handleApplyCustomMarkdown}
        onResetDefault={handleResetMarkdown}
      />
    </div>
  );
}

export default App;
