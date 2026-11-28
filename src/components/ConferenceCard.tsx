import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  Bookmark,
  Calendar,
  CalendarPlus,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  FileText,
  Globe,
  MapPin,
  Send,
  Shield,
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

interface ConferenceCardProps {
  conference: Conference;
  nowMs: number;
  isBookmarked: boolean;
  isSelectedForExport: boolean;
  highlightWindow: HighlightWindow;
  onToggleBookmark: (id: string) => void;
  onToggleSelectExport: (id: string) => void;
  onOpenGuidelines: (conf: Conference) => void;
  side?: 'left' | 'right';
}

export function ConferenceCard({
  conference,
  nowMs,
  isBookmarked,
  isSelectedForExport,
  highlightWindow,
  onToggleBookmark,
  onToggleSelectExport,
  onOpenGuidelines,
  side,
}: ConferenceCardProps) {
  const remaining = getRemainingBreakdown(
    conference.paperDeadline.timestampMs,
    nowMs,
  );
  const abstractRemaining = conference.abstractDeadline
    ? getRemainingBreakdown(conference.abstractDeadline.timestampMs, nowMs)
    : null;

  const isHighlighted =
    highlightWindow !== 'all' &&
    isWithinDays(
      conference.paperDeadline.timestampMs,
      Number(highlightWindow),
      nowMs,
    );

  const googleCalUrl = buildGoogleCalendarUrl(conference, 'paper');
  const { requirements } = conference;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      data-side={side}
      className={`group relative rounded-2xl border bg-white p-5 shadow-sm transition-all hover:shadow-md dark:bg-slate-900/95 ${
        isHighlighted
          ? 'border-indigo-500 ring-2 ring-indigo-500/25 dark:border-indigo-400'
          : remaining.status === 'expired'
            ? 'border-slate-200/70 opacity-80 dark:border-slate-800/70'
            : 'border-slate-200/90 dark:border-slate-800'
      }`}
    >
      {/* Top Row: Name + Rank + Status Countdown + Actions */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-white">
              {conference.name}{' '}
              <span className="font-mono text-xs font-medium text-slate-400">
                {conference.year}
              </span>
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold ${getRankBadgeClasses(conference.rank)}`}
              title={`CORE/ICORE Rank: ${conference.rankRaw}`}
            >
              <Award className="h-3 w-3" />
              {conference.rankRaw}
            </span>
            {conference.submissionType && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {conference.submissionType}
              </span>
            )}
            {conference.isNewInMd && (
              <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
                New
              </span>
            )}
          </div>
          <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
            {conference.fullName}
          </p>
        </div>

        {/* Bookmark + Select + Status Pill */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleSelectExport(conference.id)}
            aria-label={`Select ${conference.name} for calendar export`}
            aria-pressed={isSelectedForExport}
            title="Select for .ics batch export"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
          >
            {isSelectedForExport ? (
              <CheckSquare className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            ) : (
              <Square className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleBookmark(conference.id)}
            aria-label={
              isBookmarked
                ? `Remove ${conference.name} bookmark`
                : `Bookmark ${conference.name}`
            }
            aria-pressed={isBookmarked}
            title={isBookmarked ? 'Bookmarked' : 'Bookmark conference'}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800"
          >
            <Bookmark
              className={`h-4 w-4 ${isBookmarked ? 'fill-amber-400 text-amber-500' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* Warning Note if present (e.g., ISCA Industry Track) */}
      {conference.warningNote && (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{conference.warningNote}</span>
        </div>
      )}

      {/* Countdown + Highlight + Platform + Blind Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClasses(remaining.status)}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                remaining.status === 'urgent'
                  ? 'animate-ping bg-red-500'
                  : remaining.status === 'approaching'
                    ? 'bg-orange-500'
                    : remaining.status === 'upcoming'
                      ? 'bg-emerald-500'
                      : 'bg-slate-400'
              }`}
            />
            {getStatusLabel(remaining.status)} ·{' '}
            <span className="font-mono">{remaining.label}</span>
          </span>

          {isHighlighted && (
            <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white">
              ≤ {highlightWindow}d Window
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium dark:border-slate-700 dark:bg-slate-800/80">
            {requirements.platform}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${
              requirements.blindPolicy === 'Single-Blind'
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300'
            }`}
          >
            <Shield className="h-3 w-3" />
            {requirements.blindPolicy}
          </span>
        </div>
      </div>

      {/* Research Topics */}
      {conference.topics.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {conference.topics.map((topic) => (
            <span
              key={topic}
              className="rounded-md bg-slate-100/90 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800/90 dark:text-slate-300"
            >
              {topic}
            </span>
          ))}
        </div>
      )}

      {/* Milestone Grid: Abstract vs Full-Paper + Notification + Conference Dates */}
      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {/* Abstract Registration Milestone */}
        <div className="rounded-xl border border-sky-200/70 bg-sky-50/45 p-2.5 dark:border-sky-900/60 dark:bg-sky-950/25">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
            <span>Abstract Registration</span>
            {abstractRemaining && (
              <span className="font-mono text-[10px]">
                {abstractRemaining.shortLabel}
              </span>
            )}
          </div>
          {conference.abstractDeadline ? (
            <>
              <div className="mt-1 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {conference.abstractDeadline.gmt7Display}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                Orig: {conference.abstractDeadline.originalDisplay}
              </div>
            </>
          ) : (
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {requirements.mandatoryAbstract === 'No'
                ? 'Not required'
                : requirements.mandatoryAbstract === 'N/A'
                  ? 'N/A (Fast-track / Special)'
                  : 'TBD / Unverified'}
            </div>
          )}
        </div>

        {/* Full-Paper Submission Milestone */}
        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-2.5 dark:border-indigo-900/70 dark:bg-indigo-950/30">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
            <span>Full-Paper Deadline</span>
            <span className="font-mono text-[10px]">{remaining.shortLabel}</span>
          </div>
          <div className="mt-1 font-mono text-xs font-bold text-slate-900 dark:text-white">
            {conference.paperDeadline.gmt7Display}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
            Orig: {conference.paperDeadline.originalDisplay}
          </div>
        </div>
      </div>

      {/* Notification & Conference Dates */}
      <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs sm:grid-cols-2 dark:border-slate-800/80 dark:bg-slate-950/40">
        <div className="flex items-start gap-1.5">
          <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          <div>
            <span className="text-[11px] text-slate-400">Notification: </span>
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {conference.notificationDate}
            </span>
          </div>
        </div>
        <div className="flex items-start gap-1.5">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          <div>
            <span className="text-[11px] text-slate-400">Conference: </span>
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {conference.conferenceDates}
            </span>
            {conference.location !== 'TBD' && (
              <span className="text-slate-400"> · {conference.location}</span>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons: Homepage, CFP, Submission Portal, Submission Guidelines, Google Calendar */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
        {requirements.homepageUrl ? (
          <a
            href={requirements.homepageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Globe className="h-3.5 w-3.5 text-slate-500" />
            Homepage
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
            <Globe className="h-3.5 w-3.5" />
            Homepage Unverified
          </span>
        )}

        {requirements.cfpUrl ? (
          <a
            href={requirements.cfpUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileText className="h-3.5 w-3.5 text-indigo-500" />
            CFP
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900">
            <FileText className="h-3.5 w-3.5" />
            CFP TBD
          </span>
        )}

        {requirements.submissionPortalUrl ? (
          <a
            href={requirements.submissionPortalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950"
          >
            <Send className="h-3.5 w-3.5" />
            Portal
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
        ) : (
          <span
            title="Direct portal URL not yet published; check official CFP"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200/70 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900"
          >
            <Send className="h-3.5 w-3.5" />
            Portal TBD
          </span>
        )}

        <button
          type="button"
          onClick={() => onOpenGuidelines(conference)}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
        >
          <ClipboardList className="h-3.5 w-3.5" />
          Guidelines
        </button>

        {googleCalUrl && (
          <a
            href={googleCalUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Add full-paper deadline to Google Calendar"
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-indigo-400"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">GCal</span>
          </a>
        )}
      </div>
    </motion.article>
  );
}
