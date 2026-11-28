import { marked, type Token, type Tokens } from 'marked';
import { lookupCfpEntry } from '../data/cfpDatabase';
import type {
  Conference,
  DeadlineInfo,
  ParsedTimelineResult,
  Rank,
  SubmissionRequirements,
} from '../types/conference';
import { inferResearchAreas } from './researchAreas';
import {
  buildDeadlineFromGmt7Date,
  buildDeadlineFromOriginal,
  buildTbdDeadline,
} from './timezone';

interface ExtractedCell {
  text: string;
  linkUrl: string | null;
}

/**
 * Strips chatgpt/utm tracking query parameters while keeping all functional
 * query params (e.g., EasyChair `?conf=ease2027`).
 */
export function cleanUrl(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(
      (param) => parsed.searchParams.delete(param),
    );
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function extractInlineLink(tokens?: Token[]): string | null {
  if (!tokens) return null;
  for (const token of tokens) {
    if (token.type === 'link') {
      return cleanUrl((token as Tokens.Link).href);
    }
    if ('tokens' in token && Array.isArray(token.tokens)) {
      const nested = extractInlineLink(token.tokens);
      if (nested) return nested;
    }
  }
  return null;
}

function extractPlainText(tokens?: Token[], fallback = ''): string {
  if (!tokens) return fallback;
  let out = '';
  for (const token of tokens) {
    if (token.type === 'link') {
      out += extractPlainText((token as Tokens.Link).tokens, (token as Tokens.Link).text);
    } else if ('tokens' in token && Array.isArray(token.tokens)) {
      out += extractPlainText(token.tokens);
    } else if ('text' in token && typeof token.text === 'string') {
      out += token.text;
    } else if ('raw' in token && typeof token.raw === 'string') {
      out += token.raw;
    }
  }
  return out;
}

function parseCell(cell: Tokens.TableCell): ExtractedCell {
  const rawText = extractPlainText(cell.tokens, cell.text).trim();
  const linkUrl = extractInlineLink(cell.tokens);
  return { text: rawText, linkUrl };
}

function normalizeName(raw: string): { name: string; isNew: boolean } {
  const isNew = raw.includes('🆕');
  const cleaned = raw
    .replace(/🆕/g, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { name: cleaned, isNew };
}

function parseRank(raw: string): { rank: Rank; rankRaw: string } {
  const cleaned = raw.replace(/\*\*/g, '').replace(/\\/g, '').trim();
  if (!cleaned) return { rank: 'Unverified', rankRaw: 'Unverified' };
  if (/^A\*/i.test(cleaned)) return { rank: 'A*', rankRaw: cleaned };
  if (/^A/i.test(cleaned)) return { rank: 'A', rankRaw: cleaned };
  if (/^B/i.test(cleaned)) return { rank: 'B', rankRaw: cleaned };
  if (/^C/i.test(cleaned)) return { rank: 'C', rankRaw: cleaned };
  return { rank: 'Unverified', rankRaw: cleaned };
}

function parseTopics(raw: string): string[] {
  if (!raw || raw === '—' || raw === '-') return [];
  return raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

interface SectionContext {
  month: number;
  year: number;
}

function parseSectionHeading(text: string): SectionContext | null {
  const match = text.match(/(\d{1,2})\/(\d{4})/);
  if (!match) return null;
  const month = Number(match[1]);
  const year = Number(match[2]);
  if (month >= 1 && month <= 12 && year >= 2000) {
    return { month, year };
  }
  return null;
}

function inferYearForShortDate(
  month: number,
  section: SectionContext | null,
  abstractDate?: { day: number; month: number; year: number } | null,
): number {
  if (abstractDate) {
    // e.g. Abstract 26/12/2026 -> Paper 02/01 => 2027
    if (month < abstractDate.month && abstractDate.month >= 11) {
      return abstractDate.year + 1;
    }
    return abstractDate.year;
  }
  if (!section) return 2027;
  // Under "# 12/2026", dates like "02/01".."30/01" roll over to Jan 2027
  if (section.month >= 11 && month <= 3) {
    return section.year + 1;
  }
  return section.year;
}

interface ParsedRawDate {
  day: number;
  month: number;
  year: number;
}

function extractNumericDate(
  raw: string,
  section: SectionContext | null,
  abstractDate?: ParsedRawDate | null,
): ParsedRawDate | null {
  const cleaned = raw
    .replace(/[🟢🟡🔴🆕*]/gu, '')
    .replace(/\*\*/g, '')
    .trim();
  if (!cleaned || cleaned === '—' || cleaned === '-' || /^tbd$/i.test(cleaned)) {
    return null;
  }

  const fullMatch = cleaned.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (fullMatch) {
    return {
      day: Number(fullMatch[1]),
      month: Number(fullMatch[2]),
      year: Number(fullMatch[3]),
    };
  }

  const shortMatch = cleaned.match(/(\d{1,2})\/(\d{1,2})/);
  if (shortMatch) {
    const day = Number(shortMatch[1]);
    const month = Number(shortMatch[2]);
    const year = inferYearForShortDate(month, section, abstractDate);
    return { day, month, year };
  }

  return null;
}

function formatConferenceDates(raw: string, defaultYear: number): string {
  const cleaned = raw.trim();
  if (!cleaned || cleaned === '—' || cleaned === '-') return 'TBD';
  if (/^tbd$/i.test(cleaned)) return 'TBD';
  // Append year if not already present and looks like day-month ranges
  if (!/\d{4}/.test(cleaned) && /\d{1,2}/.test(cleaned)) {
    return `${cleaned} (${defaultYear})`;
  }
  return cleaned;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

type ColumnRole =
  | 'index'
  | 'conference'
  | 'rank'
  | 'topics'
  | 'abstract'
  | 'paper'
  | 'confDates'
  | 'submissionType'
  | 'unknown';

function classifyHeader(headerText: string): ColumnRole {
  const h = headerText.toLowerCase().trim();
  if (h === 'stt' || h === '#' || h === 'no') return 'index';
  if (h.includes('conference') && !/\d{4}/.test(h)) return 'conference';
  if (h.includes('rank') || h.includes('icore') || h.includes('core')) return 'rank';
  if (h.includes('topic') || h.includes('hướng nghiên cứu') || h.includes('research'))
    return 'topics';
  if (h.includes('abstract')) return 'abstract';
  if (h.includes('paper') || h === 'deadline') return 'paper';
  if (/conference\s*\d{4}/i.test(h) || h.includes('event date') || h.includes('dates'))
    return 'confDates';
  if (h.includes('loại') || h.includes('type') || h.includes('cycle'))
    return 'submissionType';
  return 'unknown';
}

function inferConferenceYear(headers: string[], paperYear: number | null): number {
  for (const h of headers) {
    const match = h.match(/conference\s*(\d{4})/i);
    if (match) return Number(match[1]);
  }
  if (paperYear) {
    return paperYear === 2026 ? 2027 : paperYear;
  }
  return 2027;
}

function buildRequirementsFromData(
  name: string,
  mdLinkUrl: string | null,
): SubmissionRequirements {
  const entry = lookupCfpEntry(name);
  if (!entry) {
    return {
      platform: 'Unverified',
      mandatoryAbstract: 'Unverified',
      abstractNotes: 'Not yet verified against official CFP. Check official website.',
      workflow: 'Unverified — inspect official CFP and submission portal.',
      intermediateDeadlines: [],
      pageLimit: 'Unverified',
      latexTemplate: 'Unverified',
      blindPolicy: 'Unverified',
      supplementaryAndArtifacts: 'Unverified',
      anonymizationPolicy: 'Unverified',
      homepageUrl: mdLinkUrl,
      cfpUrl: mdLinkUrl,
      submissionPortalUrl: null,
      guidelinesUrl: mdLinkUrl,
      officialSources: mdLinkUrl
        ? [{ label: 'Markdown Source Link', url: mdLinkUrl }]
        : [],
      lastVerified: 'Unverified',
    };
  }

  return {
    platform: entry.platform,
    mandatoryAbstract: entry.mandatoryAbstract,
    abstractNotes: entry.abstractNotes,
    workflow: entry.workflow,
    intermediateDeadlines: entry.intermediateDeadlines,
    pageLimit: entry.pageLimit,
    latexTemplate: entry.latexTemplate,
    blindPolicy: entry.blindPolicy,
    supplementaryAndArtifacts: entry.supplementaryAndArtifacts,
    anonymizationPolicy: entry.anonymizationPolicy,
    homepageUrl: entry.homepageUrl ?? mdLinkUrl,
    cfpUrl: entry.cfpUrl ?? mdLinkUrl ?? entry.homepageUrl,
    submissionPortalUrl: entry.submissionPortalUrl,
    guidelinesUrl: entry.guidelinesUrl ?? entry.cfpUrl ?? mdLinkUrl,
    officialSources: entry.officialSources,
    lastVerified: entry.lastVerified,
  };
}

function buildDeadline(
  rawText: string,
  parsedDate: ParsedRawDate | null,
  headerText: string,
  kind: 'abstract' | 'paper',
  conferenceName: string,
): DeadlineInfo | null {
  const entry = lookupCfpEntry(conferenceName);
  const verifiedOriginal =
    kind === 'abstract' ? entry?.verifiedAbstractOriginal : entry?.verifiedPaperOriginal;

  const verifiedMatchesRowMonth = (() => {
    if (!verifiedOriginal) return false;
    if (!parsedDate) return true;
    const rowMs = Date.UTC(parsedDate.year, parsedDate.month - 1, parsedDate.day);
    const verMs = Date.UTC(
      verifiedOriginal.year,
      verifiedOriginal.month - 1,
      verifiedOriginal.day,
    );
    return Math.abs(rowMs - verMs) <= 45 * 86_400_000;
  })();

  if (verifiedOriginal && verifiedMatchesRowMonth) {
    return buildDeadlineFromOriginal({
      year: verifiedOriginal.year,
      month: verifiedOriginal.month,
      day: verifiedOriginal.day,
      hour: verifiedOriginal.hour,
      minute: verifiedOriginal.minute,
      offsetMinutes: verifiedOriginal.offsetMinutes,
      originalTimezone: verifiedOriginal.tzLabel,
      rawText: rawText || `${verifiedOriginal.day}/${verifiedOriginal.month}/${verifiedOriginal.year}`,
      isVerifiedTime: true,
    });
  }

  if (!parsedDate) {
    if (kind === 'abstract') return null;
    return buildTbdDeadline(rawText || 'TBD');
  }

  const headerHasGmt7 = /gmt\+7|utc\+7/i.test(headerText);
  return buildDeadlineFromGmt7Date({
    year: parsedDate.year,
    month: parsedDate.month,
    day: parsedDate.day,
    originalTimezone: headerHasGmt7
      ? 'GMT+7 (from Markdown)'
      : entry?.originalTimezone ?? 'Unverified TZ (treated as EOD GMT+7)',
    rawText,
    isVerifiedTime: false,
  });
}

function extractWarningsFromMarkdown(tokens: Token[]): string[] {
  const warnings: string[] = [];
  let inWarningSection = false;

  for (const token of tokens) {
    if (token.type === 'heading') {
      const heading = token as Tokens.Heading;
      const headingLower = heading.text.toLowerCase();
      inWarningSection =
        headingLower.includes('warming') ||
        headingLower.includes('warning') ||
        headingLower.includes('note');
      continue;
    }

    if (inWarningSection) {
      if (token.type === 'table') {
        inWarningSection = false;
        continue;
      }
      if (token.type === 'list') {
        const list = token as Tokens.List;
        for (const item of list.items) {
          const text = item.text.replace(/\s+/g, ' ').trim();
          if (text) warnings.push(text);
        }
      } else if (token.type === 'paragraph') {
        const text = (token as Tokens.Paragraph).text.trim();
        if (text) warnings.push(text);
      }
    }
  }

  return warnings;
}

function attachWarningToConference(
  confName: string,
  warnings: string[],
): string | null {
  const lower = confName.toLowerCase();
  const match = warnings.find((w) => w.toLowerCase().includes(lower));
  return match ?? null;
}

/**
 * Parses any Markdown document containing GFM conference tables using `marked.lexer`
 * (zero hardcoded conference lists), enriches matching venues with verified CFP metadata,
 * deduplicates overlapping tables, normalizes deadlines to GMT+7, and sorts chronologically.
 */
export function parseConferenceMarkdown(markdown: string): ParsedTimelineResult {
  const tokens = marked.lexer(markdown);
  const warnings = extractWarningsFromMarkdown(tokens);

  let currentSection: SectionContext | null = null;
  let totalRowsParsed = 0;
  let sectionCount = 0;

  const byKey = new Map<string, Conference>();
  let mergedDuplicates = 0;

  for (const token of tokens) {
    if (token.type === 'heading') {
      const parsed = parseSectionHeading((token as Tokens.Heading).text);
      if (parsed) {
        currentSection = parsed;
        sectionCount += 1;
      }
      continue;
    }

    if (token.type !== 'table') continue;

    const table = token as Tokens.Table;
    const headerTexts = table.header.map((h) => h.text.trim());
    const roles = headerTexts.map(classifyHeader);

    const confIdx = roles.indexOf('conference');
    if (confIdx === -1) continue;

    const rankIdx = roles.indexOf('rank');
    const topicsIdx = roles.indexOf('topics');
    const abstractIdx = roles.indexOf('abstract');
    const paperIdx = roles.indexOf('paper');
    const confDatesIdx = roles.indexOf('confDates');
    const subTypeIdx = roles.indexOf('submissionType');

    const abstractHeader = abstractIdx >= 0 ? headerTexts[abstractIdx] : '';
    const paperHeader = paperIdx >= 0 ? headerTexts[paperIdx] : '';

    for (const row of table.rows) {
      totalRowsParsed += 1;
      const cells = row.map(parseCell);

      const confCell = cells[confIdx];
      if (!confCell || !confCell.text) continue;

      const { name, isNew } = normalizeName(confCell.text);
      const mdLinkUrl = confCell.linkUrl;
      const entry = lookupCfpEntry(name);

      const rankCell = rankIdx >= 0 ? cells[rankIdx]?.text ?? '' : '';
      const { rank, rankRaw } = parseRank(rankCell);

      const topicsCell = topicsIdx >= 0 ? cells[topicsIdx]?.text ?? '' : '';
      const topics = parseTopics(topicsCell);

      const abstractRaw = abstractIdx >= 0 ? cells[abstractIdx]?.text ?? '' : '';
      const abstractNumeric = extractNumericDate(abstractRaw, currentSection);

      const paperRaw = paperIdx >= 0 ? cells[paperIdx]?.text ?? '' : '';
      const paperNumeric = extractNumericDate(
        paperRaw,
        currentSection,
        abstractNumeric,
      );

      const confYear = inferConferenceYear(headerTexts, paperNumeric?.year ?? null);

      const abstractDeadline =
        abstractIdx >= 0 && (abstractNumeric || entry?.verifiedAbstractOriginal)
          ? buildDeadline(abstractRaw, abstractNumeric, abstractHeader, 'abstract', name)
          : entry?.verifiedAbstractOriginal
            ? buildDeadline('', null, abstractHeader, 'abstract', name)
            : null;

      const paperDeadline = buildDeadline(
        paperRaw,
        paperNumeric,
        paperHeader,
        'paper',
        name,
      )!;

      const confDatesRaw = confDatesIdx >= 0 ? cells[confDatesIdx]?.text ?? '' : '';
      const conferenceDates =
        confDatesRaw && confDatesRaw !== '—'
          ? formatConferenceDates(confDatesRaw, confYear)
          : entry?.conferenceDatesFallback ?? 'TBD';

      const submissionType =
        subTypeIdx >= 0 && cells[subTypeIdx]?.text
          ? cells[subTypeIdx].text.trim()
          : null;

      const baseSlug = slugify(name);
      const paperMonthKey = paperDeadline.gmt7Iso
        ? paperDeadline.gmt7Iso.slice(0, 7)
        : 'tbd';
      const key = `${baseSlug}::${paperMonthKey}`;
      const existing = byKey.get(key);

      if (existing) {
        mergedDuplicates += 1;
        // Merge fields without discarding richer data from either table
        const mergedTopics = Array.from(new Set([...existing.topics, ...topics]));
        const mergedAreas = inferResearchAreas(mergedTopics, entry?.researchAreas);
        const mergedReqs = existing.requirements;
        if (!mergedReqs.homepageUrl && mdLinkUrl) {
          mergedReqs.homepageUrl = mdLinkUrl;
        }
        if (!mergedReqs.cfpUrl && mdLinkUrl) {
          mergedReqs.cfpUrl = mdLinkUrl;
        }

        byKey.set(key, {
          ...existing,
          isNewInMd: existing.isNewInMd || isNew,
          rank: existing.rank !== 'Unverified' ? existing.rank : rank,
          rankRaw:
            existing.rankRaw !== 'Unverified' ? existing.rankRaw : rankRaw,
          topics: mergedTopics,
          researchAreas: mergedAreas,
          submissionType: existing.submissionType ?? submissionType,
          abstractDeadline: existing.abstractDeadline ?? abstractDeadline,
          paperDeadline:
            existing.paperDeadline.isVerifiedTime || !paperDeadline.isVerifiedTime
              ? existing.paperDeadline
              : paperDeadline,
          conferenceDates:
            existing.conferenceDates !== 'TBD'
              ? existing.conferenceDates
              : conferenceDates,
        });
      } else {
        const requirements = buildRequirementsFromData(name, mdLinkUrl);
        const researchAreas = inferResearchAreas(topics, entry?.researchAreas);

        byKey.set(key, {
          id: baseSlug,
          name,
          fullName: entry?.fullName ?? `${name} ${confYear}`,
          year: confYear,
          rank,
          rankRaw,
          topics,
          researchAreas,
          submissionType,
          warningNote: attachWarningToConference(name, warnings),
          abstractDeadline,
          paperDeadline,
          notificationDate: entry?.notificationDate ?? 'TBD',
          conferenceDates,
          location: entry?.location ?? 'TBD',
          isNewInMd: isNew,
          requirements,
        });
      }
    }
  }

  // Ensure unique React/bookmark IDs when a conference has multiple cycles in different months
  const seenIds = new Set<string>();
  const conferences = Array.from(byKey.values())
    .sort((a, b) => {
      const aMs = a.paperDeadline.timestampMs ?? Number.MAX_SAFE_INTEGER;
      const bMs = b.paperDeadline.timestampMs ?? Number.MAX_SAFE_INTEGER;
      if (aMs !== bMs) return aMs - bMs;
      return a.name.localeCompare(b.name);
    })
    .map((conf) => {
      if (!seenIds.has(conf.id)) {
        seenIds.add(conf.id);
        return conf;
      }
      const mk = conf.paperDeadline.gmt7Iso
        ? conf.paperDeadline.gmt7Iso.slice(0, 7)
        : 'tbd';
      const uniqueId = `${conf.id}-${mk}`;
      seenIds.add(uniqueId);
      return { ...conf, id: uniqueId };
    });

  return {
    conferences,
    warnings,
    sourceInfo: {
      totalRowsParsed,
      mergedDuplicates,
      sectionCount,
    },
  };
}
