import { CalendarClock, Milestone, Radio } from 'lucide-react';
import type { Conference, HighlightWindow } from '../types/conference';
import { getStatusDotClasses } from '../utils/styles';
import {
  formatNowGmt7,
  getMonthGroupKey,
  getRemainingBreakdown,
} from '../utils/timezone';
import { ConferenceCard } from './ConferenceCard';

interface TimelineViewProps {
  conferences: Conference[];
  nowMs: number;
  bookmarkedIds: Set<string>;
  selectedExportIds: Set<string>;
  highlightWindow: HighlightWindow;
  onToggleBookmark: (id: string) => void;
  onToggleSelectExport: (id: string) => void;
  onOpenGuidelines: (conf: Conference) => void;
}

interface MonthGroup {
  key: string;
  label: string;
  items: Array<{ conf: Conference; globalIndex: number }>;
}

function TodayMarker({ nowMs }: { nowMs: number }) {
  return (
    <div
      data-testid="today-marker"
      className="relative my-6 flex items-center justify-start lg:justify-center"
    >
      {/* Mobile left dot */}
      <div className="absolute left-2.5 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full bg-rose-500/20 lg:hidden">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600 dark:bg-rose-400" />
      </div>

      <div className="ml-8 inline-flex items-center gap-2 rounded-full border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 shadow-sm lg:ml-0 dark:border-rose-700/80 dark:bg-rose-950/90 dark:text-rose-200">
        <Radio className="h-3.5 w-3.5 animate-pulse text-rose-600 dark:text-rose-400" />
        <span className="uppercase tracking-wider">Today</span>
        <span className="h-3 w-px bg-rose-300 dark:bg-rose-700" />
        <span className="font-mono">{formatNowGmt7(nowMs)}</span>
      </div>
    </div>
  );
}

export function TimelineView({
  conferences,
  nowMs,
  bookmarkedIds,
  selectedExportIds,
  highlightWindow,
  onToggleBookmark,
  onToggleSelectExport,
  onOpenGuidelines,
}: TimelineViewProps) {
  if (conferences.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-12 text-center dark:border-slate-700 dark:bg-slate-900/50">
        <CalendarClock className="mx-auto h-10 w-10 text-slate-400" />
        <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
          No conferences match your current filters
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Try clearing search terms, rank filters, or research area tags.
        </p>
      </div>
    );
  }

  // Group chronologically sorted conferences by Year & Month
  const groups: MonthGroup[] = [];
  for (let i = 0; i < conferences.length; i += 1) {
    const conf = conferences[i];
    const groupMeta = getMonthGroupKey(conf.paperDeadline);
    const lastGroup = groups[groups.length - 1];
    if (!lastGroup || lastGroup.key !== groupMeta.key) {
      groups.push({
        key: groupMeta.key,
        label: groupMeta.label,
        items: [{ conf, globalIndex: i }],
      });
    } else {
      lastGroup.items.push({ conf, globalIndex: i });
    }
  }

  // Determine exact chronological index for the TODAY marker
  let todayInsertIndex = conferences.findIndex(
    (c) =>
      c.paperDeadline.timestampMs !== null && c.paperDeadline.timestampMs >= nowMs,
  );
  if (todayInsertIndex === -1) {
    todayInsertIndex = conferences.length;
  }

  return (
    <div className="relative py-2">
      {/* Continuous Vertical Central Spine (desktop center, mobile left) */}
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-2.5 top-0 w-0.5 bg-gradient-to-b from-indigo-500/50 via-slate-300 to-slate-200 lg:left-1/2 lg:-translate-x-1/2 dark:from-indigo-400/50 dark:via-slate-700 dark:to-slate-800"
      />

      {groups.map((group) => (
        <section key={group.key} aria-label={group.label} className="relative mb-8">
          {/* Month & Year Marker */}
          <div className="relative z-10 mb-6 flex items-center justify-start lg:justify-center">
            <div className="ml-8 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-bold text-slate-800 shadow-sm lg:ml-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
              <span className="h-2 w-2 rounded-full bg-indigo-500" />
              <span>{group.label}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {group.items.length}
              </span>
            </div>
          </div>

          <div className="space-y-6">
            {group.items.map(({ conf, globalIndex }) => {
              const side: 'left' | 'right' =
                globalIndex % 2 === 0 ? 'left' : 'right';
              const remaining = getRemainingBreakdown(
                conf.paperDeadline.timestampMs,
                nowMs,
              );
              const showTodayBefore = globalIndex === todayInsertIndex;

              const cardEl = (
                <ConferenceCard
                  conference={conf}
                  nowMs={nowMs}
                  isBookmarked={bookmarkedIds.has(conf.id)}
                  isSelectedForExport={selectedExportIds.has(conf.id)}
                  highlightWindow={highlightWindow}
                  onToggleBookmark={onToggleBookmark}
                  onToggleSelectExport={onToggleSelectExport}
                  onOpenGuidelines={onOpenGuidelines}
                  side={side}
                />
              );

              const milestoneCallout = (
                <div
                  className={`hidden flex-col justify-center gap-1.5 lg:flex ${
                    side === 'left' ? 'items-start pl-4 text-left' : 'items-end pr-4 text-right'
                  }`}
                >
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-white/90 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-700 shadow-xs dark:border-indigo-900/70 dark:bg-slate-900 dark:text-indigo-300">
                    <Milestone className="h-3.5 w-3.5" />
                    Paper: {conf.paperDeadline.gmt7Display.split(' · ')[0]}
                  </div>
                  {conf.abstractDeadline && (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200/80 bg-sky-50/70 px-2.5 py-0.5 font-mono text-[11px] font-medium text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-sky-300">
                      Abstract: {conf.abstractDeadline.gmt7Display.split(' · ')[0]}
                    </div>
                  )}
                </div>
              );

              return (
                <div key={conf.id}>
                  {showTodayBefore && <TodayMarker nowMs={nowMs} />}

                  {/* Desktop alternating 3-column row / Mobile left-spined row */}
                  <div className="relative grid grid-cols-1 items-center lg:grid-cols-[1fr_64px_1fr]">
                    {/* Mobile spine connector & node */}
                    <div className="absolute left-2.5 top-7 z-10 flex items-center lg:hidden">
                      <span
                        className={`h-3.5 w-3.5 -translate-x-1/2 rounded-full ring-4 ${getStatusDotClasses(remaining.status)}`}
                      />
                      <span className="h-0.5 w-5 bg-slate-300 dark:bg-slate-700" />
                    </div>

                    {/* Desktop Left Column */}
                    <div className="pl-8 lg:pl-0">
                      {side === 'left' ? cardEl : milestoneCallout}
                    </div>

                    {/* Desktop Center Spine Node & Horizontal Branch Arm */}
                    <div className="relative hidden h-full items-center justify-center lg:flex">
                      {/* Horizontal connector arm */}
                      <div
                        aria-hidden="true"
                        className={`absolute top-1/2 h-0.5 w-1/2 -translate-y-1/2 bg-slate-300 dark:bg-slate-700 ${
                          side === 'left' ? 'left-0' : 'right-0'
                        }`}
                      />
                      {/* Status node on spine */}
                      <div
                        className={`relative z-10 h-4 w-4 rounded-full ring-4 transition-transform ${getStatusDotClasses(remaining.status)}`}
                        title={`${conf.name}: ${remaining.label}`}
                      />
                    </div>

                    {/* Desktop Right Column */}
                    <div className="hidden lg:block">
                      {side === 'right' ? cardEl : milestoneCallout}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {todayInsertIndex === conferences.length && <TodayMarker nowMs={nowMs} />}
    </div>
  );
}
