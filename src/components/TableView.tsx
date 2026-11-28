import { useState } from 'react';
import {
  ArrowDownUp,
  Bookmark,
  CalendarPlus,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  Square,
} from 'lucide-react';
import type { Conference, HighlightWindow } from '../types/conference';
import { buildGoogleCalendarUrl } from '../utils/calendar';
import {
  getRankBadgeClasses,
  getStatusBadgeClasses,
  getStatusLabel,
} from '../utils/styles';
import { getRemainingBreakdown, isWithinDays } from '../utils/timezone';

interface TableViewProps {
  conferences: Conference[];
  nowMs: number;
  bookmarkedIds: Set<string>;
  selectedExportIds: Set<string>;
  highlightWindow: HighlightWindow;
  onToggleBookmark: (id: string) => void;
  onToggleSelectExport: (id: string) => void;
  onOpenGuidelines: (conf: Conference) => void;
}

type SortKey = 'paper' | 'abstract' | 'rank' | 'name';

const RANK_WEIGHT: Record<string, number> = {
  'A*': 1,
  A: 2,
  B: 3,
  C: 4,
  Unverified: 5,
};

export function TableView({
  conferences,
  nowMs,
  bookmarkedIds,
  selectedExportIds,
  highlightWindow,
  onToggleBookmark,
  onToggleSelectExport,
  onOpenGuidelines,
}: TableViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('paper');
  const [sortAsc, setSortAsc] = useState(true);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const sorted = [...conferences].sort((a, b) => {
    let cmp = 0;
    if (sortKey === 'paper') {
      cmp =
        (a.paperDeadline.timestampMs ?? Number.MAX_SAFE_INTEGER) -
        (b.paperDeadline.timestampMs ?? Number.MAX_SAFE_INTEGER);
    } else if (sortKey === 'abstract') {
      cmp =
        (a.abstractDeadline?.timestampMs ?? Number.MAX_SAFE_INTEGER) -
        (b.abstractDeadline?.timestampMs ?? Number.MAX_SAFE_INTEGER);
    } else if (sortKey === 'rank') {
      cmp = (RANK_WEIGHT[a.rank] ?? 9) - (RANK_WEIGHT[b.rank] ?? 9);
    } else {
      cmp = a.name.localeCompare(b.name);
    }
    return sortAsc ? cmp : -cmp;
  });

  if (conferences.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
        No conferences match your current filters.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <th className="px-3 py-3">Sel / ★</th>
              <th className="px-3 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('name')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  Conference <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('rank')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  Rank <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('abstract')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  Abstract (GMT+7) <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-3">
                <button
                  type="button"
                  onClick={() => toggleSort('paper')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                >
                  Paper Deadline (GMT+7) <ArrowDownUp className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-3">Status & Countdown</th>
              <th className="px-3 py-3">Notification & Conf</th>
              <th className="px-3 py-3">Platform / Blind</th>
              <th className="px-3 py-3 text-right">Links & Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {sorted.map((conf) => {
              const remaining = getRemainingBreakdown(
                conf.paperDeadline.timestampMs,
                nowMs,
              );
              const isHighlighted =
                highlightWindow !== 'all' &&
                isWithinDays(
                  conf.paperDeadline.timestampMs,
                  Number(highlightWindow),
                  nowMs,
                );
              const gcalUrl = buildGoogleCalendarUrl(conf, 'paper');

              return (
                <tr
                  key={conf.id}
                  className={`transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                    isHighlighted
                      ? 'bg-indigo-50/60 dark:bg-indigo-950/25'
                      : ''
                  }`}
                >
                  <td className="px-3 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleSelectExport(conf.id)}
                        aria-label={`Select ${conf.name} for export`}
                        className="rounded p-1 text-slate-400 hover:text-indigo-600"
                      >
                        {selectedExportIds.has(conf.id) ? (
                          <CheckSquare className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(conf.id)}
                        aria-label={`Bookmark ${conf.name}`}
                        className="rounded p-1 text-slate-400 hover:text-amber-500"
                      >
                        <Bookmark
                          className={`h-4 w-4 ${
                            bookmarkedIds.has(conf.id)
                              ? 'fill-amber-400 text-amber-500'
                              : ''
                          }`}
                        />
                      </button>
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {conf.name} {conf.year}
                    </div>
                    <div className="mt-0.5 max-w-[220px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {conf.topics.join(', ') || '—'}
                    </div>
                    {conf.submissionType && (
                      <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {conf.submissionType}
                      </span>
                    )}
                  </td>

                  <td className="px-3 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-bold ${getRankBadgeClasses(conf.rank)}`}
                    >
                      {conf.rankRaw}
                    </span>
                  </td>

                  <td className="px-3 py-3 whitespace-nowrap font-mono">
                    {conf.abstractDeadline ? (
                      <div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {conf.abstractDeadline.gmt7Display}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {conf.abstractDeadline.originalDisplay}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400">
                        {conf.requirements.mandatoryAbstract === 'No'
                          ? 'None'
                          : 'TBD'}
                      </span>
                    )}
                  </td>

                  <td className="px-3 py-3 whitespace-nowrap font-mono">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {conf.paperDeadline.gmt7Display}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {conf.paperDeadline.originalDisplay}
                    </div>
                  </td>

                  <td className="px-3 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getStatusBadgeClasses(remaining.status)}`}
                    >
                      {getStatusLabel(remaining.status)} ·{' '}
                      <span className="font-mono">{remaining.label}</span>
                    </span>
                  </td>

                  <td className="px-3 py-3">
                    <div className="text-slate-700 dark:text-slate-200">
                      Notif: <span className="font-medium">{conf.notificationDate}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Conf: {conf.conferenceDates}
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      {conf.requirements.platform}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {conf.requirements.blindPolicy}
                    </div>
                  </td>

                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {conf.requirements.homepageUrl && (
                        <a
                          href={conf.requirements.homepageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Home
                        </a>
                      )}
                      {conf.requirements.cfpUrl && (
                        <a
                          href={conf.requirements.cfpUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          CFP
                        </a>
                      )}
                      {conf.requirements.submissionPortalUrl && (
                        <a
                          href={conf.requirements.submissionPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        >
                          Portal <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenGuidelines(conf)}
                        className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300"
                      >
                        <ClipboardList className="h-3 w-3" />
                        Reqs
                      </button>
                      {gcalUrl && (
                        <a
                          href={gcalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Add to Google Calendar"
                          className="rounded-md border border-slate-200 p-1 text-slate-500 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
