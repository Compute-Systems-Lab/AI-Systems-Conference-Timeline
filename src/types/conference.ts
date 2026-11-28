export type Rank = 'A*' | 'A' | 'B' | 'C' | 'Unverified';

export type DeadlineStatus = 'upcoming' | 'approaching' | 'urgent' | 'expired' | 'tbd';

export const RESEARCH_AREAS = [
  'AI Agents',
  'LLM Serving',
  'KV Cache',
  'GPU Kernels',
  'Scheduler',
  'Inference Optimization',
  'Distributed Systems',
  'HPC',
  'Reasoning',
  'RAG',
] as const;

export type ResearchAreaFilter = (typeof RESEARCH_AREAS)[number];

export interface DeadlineInfo {
  /** Raw text extracted from Markdown or verified CFP */
  rawText: string;
  /** ISO-8601 string normalized to GMT+7 (e.g., 2027-01-23T18:59:00+07:00) */
  gmt7Iso: string | null;
  /** Human-readable GMT+7 display string */
  gmt7Display: string;
  /** Original deadline & timezone preserved without modification */
  originalDisplay: string;
  /** Original timezone label (e.g., "AoE (UTC-12)", "EST (UTC-5)", "GMT+7") */
  originalTimezone: string;
  /** UTC epoch milliseconds for chronological sorting and countdowns */
  timestampMs: number | null;
  /** Whether the exact hour/minute & original timezone were verified */
  isVerifiedTime: boolean;
}

export interface IntermediateDeadline {
  label: string;
  date: string;
}

export type BlindPolicy =
  | 'Double-Blind'
  | 'Single-Blind'
  | 'Mixed (Track-Dependent)'
  | 'Unverified';

export interface OfficialSource {
  label: string;
  url: string;
}

export interface SubmissionRequirements {
  platform: string;
  mandatoryAbstract: 'Yes' | 'No' | 'N/A' | 'Unverified';
  abstractNotes: string;
  workflow: string;
  intermediateDeadlines: IntermediateDeadline[];
  pageLimit: string;
  latexTemplate: string;
  blindPolicy: BlindPolicy;
  supplementaryAndArtifacts: string;
  anonymizationPolicy: string;
  homepageUrl: string | null;
  cfpUrl: string | null;
  submissionPortalUrl: string | null;
  guidelinesUrl: string | null;
  officialSources: OfficialSource[];
  lastVerified: string;
}

export interface Conference {
  id: string;
  name: string;
  fullName: string;
  year: number;
  rank: Rank;
  rankRaw: string;
  topics: string[];
  researchAreas: ResearchAreaFilter[];
  submissionType: string | null;
  warningNote: string | null;
  abstractDeadline: DeadlineInfo | null;
  paperDeadline: DeadlineInfo;
  notificationDate: string;
  conferenceDates: string;
  location: string;
  isNewInMd: boolean;
  requirements: SubmissionRequirements;
}

export interface ParsedTimelineResult {
  conferences: Conference[];
  warnings: string[];
  sourceInfo: {
    totalRowsParsed: number;
    mergedDuplicates: number;
    sectionCount: number;
  };
}

export type ViewMode = 'timeline' | 'table';
export type HighlightWindow = 'all' | '7' | '14' | '30';
