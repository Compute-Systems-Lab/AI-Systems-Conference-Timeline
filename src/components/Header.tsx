import {
  Bookmark,
  CalendarDays,
  Clock,
  Download,
  FileUp,
  GitBranch,
  LayoutList,
  Moon,
  RotateCcw,
  Sun,
  Table as TableIcon,
} from 'lucide-react';
import type { ViewMode } from '../types/conference';
import { formatNowGmt7 } from '../utils/timezone';

interface HeaderProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  totalCount: number;
  filteredCount: number;
  bookmarkedCount: number;
  selectedCount: number;
  urgentCount: number;
  nowMs: number;
  isCustomMarkdown: boolean;
  onOpenUpload: () => void;
  onResetMarkdown: () => void;
  onExportSelectedIcs: () => void;
  onExportBookmarkedIcs: () => void;
}

export function Header({
  theme,
  onToggleTheme,
  viewMode,
  onChangeViewMode,
  totalCount,
  filteredCount,
  bookmarkedCount,
  selectedCount,
  urgentCount,
  nowMs,
  isCustomMarkdown,
  onOpenUpload,
  onResetMarkdown,
  onExportSelectedIcs,
  onExportBookmarkedIcs,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
      <div className="mx-auto max-w-7xl px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Brand + Live GMT+7 Clock */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
                  <CalendarDays className="h-5 w-5" />
                </span>
                <div>
                  <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl dark:text-white">
                    AI Systems Conference Timeline
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 font-mono text-indigo-600 dark:text-indigo-400">
                      <Clock className="h-3.5 w-3.5" />
                      {formatNowGmt7(nowMs)}
                    </span>
                    <span>
                      Showing <strong className="text-slate-700 dark:text-slate-200">{filteredCount}</strong> / {totalCount} venues
                    </span>
                    {urgentCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                        {urgentCount} due ≤ 7d
                      </span>
                    )}
                    {isCustomMarkdown && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                        Custom Markdown Loaded
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Mobile Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 lg:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          {/* Right Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher */}
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => onChangeViewMode('timeline')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                  viewMode === 'timeline'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" />
                Timeline
              </button>
              <button
                type="button"
                onClick={() => onChangeViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <TableIcon className="h-3.5 w-3.5" />
                Table
              </button>
            </div>

            {/* Export Selected / Bookmarked .ics */}
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={onExportSelectedIcs}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export Selected ({selectedCount})
              </button>
            )}

            <button
              type="button"
              onClick={onExportBookmarkedIcs}
              disabled={bookmarkedCount === 0}
              title={
                bookmarkedCount > 0
                  ? 'Download .ics for all bookmarked conferences'
                  : 'Bookmark conferences to export them'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Bookmark className="h-3.5 w-3.5 text-amber-500" />
              Export Starred ({bookmarkedCount})
            </button>

            {/* Upload / Reset Markdown */}
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileUp className="h-3.5 w-3.5 text-indigo-500" />
              Upload .md
            </button>

            {isCustomMarkdown && (
              <button
                type="button"
                onClick={onResetMarkdown}
                title="Restore default ConferenceTimeline.md"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Data
              </button>
            )}

            <a
              href="https://github.com/Compute-Systems-Lab/AI-Systems-Conference-Timeline"
              target="_blank"
              rel="noopener noreferrer"
              title="GitHub Repository"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Source</span>
            </a>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="hidden h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 lg:inline-flex dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
