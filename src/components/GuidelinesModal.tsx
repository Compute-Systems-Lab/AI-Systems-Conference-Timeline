import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarPlus,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  Layers,
  Send,
  ShieldAlert,
  Workflow,
  X,
} from 'lucide-react';
import type { Conference } from '../types/conference';
import { buildGoogleCalendarUrl, downloadIcsFile } from '../utils/calendar';
import { getRankBadgeClasses } from '../utils/styles';

interface GuidelinesModalProps {
  conference: Conference | null;
  onClose: () => void;
}

export function GuidelinesModal({ conference, onClose }: GuidelinesModalProps) {
  if (!conference) return null;
  const { requirements } = conference;
  const googleCalPaper = buildGoogleCalendarUrl(conference, 'paper');
  const googleCalAbstract = buildGoogleCalendarUrl(conference, 'abstract');

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guidelines-title"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Modal Header */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="guidelines-title"
                  className="text-xl font-bold text-slate-900 dark:text-white"
                >
                  {conference.name} {conference.year} — Submission Guidelines
                </h2>
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs font-bold ${getRankBadgeClasses(conference.rank)}`}
                >
                  Rank {conference.rankRaw}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {conference.fullName}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close submission guidelines"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Key Metadata Strip */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Submission Platform
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {requirements.platform}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Mandatory Abstract
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {requirements.mandatoryAbstract}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Review Model
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {requirements.blindPolicy}
              </div>
            </div>
          </div>

          {/* Detailed Sections */}
          <div className="mt-5 space-y-4 text-sm">
            <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
              <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <Workflow className="h-4 w-4 text-indigo-500" />
                Submission Workflow & Intermediate Deadlines
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {requirements.workflow}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                <strong>Abstract notes:</strong> {requirements.abstractNotes}
              </p>

              {requirements.intermediateDeadlines.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {requirements.intermediateDeadlines.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800/80"
                    >
                      <span className="text-slate-500 dark:text-slate-400">
                        {item.label}:{' '}
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {item.date}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <FileCode2 className="h-4 w-4 text-purple-500" />
                  Page Limits & LaTeX Template
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {requirements.pageLimit}
                </p>
                <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                  {requirements.latexTemplate}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
                <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                  <Layers className="h-4 w-4 text-emerald-500" />
                  Supplementary & Artifacts
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {requirements.supplementaryAndArtifacts}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
              <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <ShieldAlert className="h-4 w-4 text-amber-500" />
                Anonymization Policy
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {requirements.anonymizationPolicy}
              </p>
            </div>

            {/* Official Links & Verification */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Official Sources & Verification
                </h3>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Last Verified: {requirements.lastVerified}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {requirements.homepageUrl && (
                  <a
                    href={requirements.homepageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Official Homepage
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>
                )}
                {requirements.cfpUrl && (
                  <a
                    href={requirements.cfpUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <FileText className="h-3.5 w-3.5 text-indigo-500" />
                    Call for Papers
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>
                )}
                {requirements.submissionPortalUrl && (
                  <a
                    href={requirements.submissionPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Submission Portal
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>
                )}
                {requirements.officialSources.map((src) => (
                  <a
                    key={src.url + src.label}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {src.label}
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Footer Calendar Export */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              {googleCalPaper && (
                <a
                  href={googleCalPaper}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Add Paper Deadline to Google Calendar
                </a>
              )}
              {googleCalAbstract && (
                <a
                  href={googleCalAbstract}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Add Abstract to Google Calendar
                </a>
              )}
              <button
                type="button"
                onClick={() =>
                  downloadIcsFile([conference], `${conference.id}-deadlines.ics`)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Download .ics
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
