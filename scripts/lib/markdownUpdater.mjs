import { marked } from 'marked';
import { canonicalConferenceName, normalizeConferenceKey } from './sources.mjs';

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseTableHeaderRoles(headerCells) {
  return headerCells.map((cell) => {
    const h = cell.text.toLowerCase().trim();
    if (h === 'stt' || h === '#' || h === 'no') return 'index';
    if (h.includes('conference') && !/\d{4}/.test(h)) return 'conference';
    if (h.includes('rank') || h.includes('icore') || h.includes('core')) return 'rank';
    if (h.includes('topic') || h.includes('hướng nghiên cứu') || h.includes('research'))
      return 'topics';
    if (h.includes('abstract')) return 'abstract';
    if (h.includes('paper') || h === 'deadline') return 'paper';
    if (/conference\s*\d{4}/i.test(h) || h.includes('dates')) return 'confDates';
    if (h.includes('loại') || h.includes('type') || h.includes('cycle'))
      return 'submissionType';
    return 'unknown';
  });
}

function stripMdDecorations(raw) {
  return String(raw || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[🟢🟡🔴🆕*]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractShortOrFullDate(raw, sectionMonth, sectionYear) {
  const cleaned = stripMdDecorations(raw);
  if (!cleaned || cleaned === '—' || cleaned === '-' || /^tbd$/i.test(cleaned)) {
    return null;
  }
  const full = cleaned.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (full) {
    return { day: Number(full[1]), month: Number(full[2]), year: Number(full[3]) };
  }
  const short = cleaned.match(/(\d{1,2})\/(\d{1,2})/);
  if (short) {
    const day = Number(short[1]);
    const month = Number(short[2]);
    let year = sectionYear ?? 2027;
    if (sectionMonth >= 11 && month <= 3) {
      year += 1;
    }
    return { day, month, year };
  }
  return null;
}

/**
 * Indexes all existing conferences in ConferenceTimeline.md by
 * `(normalizedKey, paperYear, paperMonth)` and `(normalizedKey, editionYear, cycle)`.
 */
export function indexExistingMarkdownConferences(markdown) {
  const tokens = marked.lexer(markdown);
  const existing = [];
  let sectionMonth = null;
  let sectionYear = null;

  for (const token of tokens) {
    if (token.type === 'heading') {
      const m = token.text.match(/(\d{1,2})\/(\d{4})/);
      if (m) {
        sectionMonth = Number(m[1]);
        sectionYear = Number(m[2]);
      }
      continue;
    }
    if (token.type !== 'table') continue;
    const roles = parseTableHeaderRoles(token.header);
    const confIdx = roles.indexOf('conference');
    const paperIdx = roles.indexOf('paper');
    const absIdx = roles.indexOf('abstract');
    const rankIdx = roles.indexOf('rank');
    const subTypeIdx = roles.indexOf('submissionType');
    if (confIdx === -1) continue;

    for (const row of token.rows) {
      const confCell = row[confIdx]?.text || '';
      const name = stripMdDecorations(confCell);
      if (!name) continue;
      const paperDate =
        paperIdx >= 0
          ? extractShortOrFullDate(row[paperIdx]?.text || '', sectionMonth, sectionYear)
          : null;
      const absDate =
        absIdx >= 0
          ? extractShortOrFullDate(row[absIdx]?.text || '', sectionMonth, sectionYear)
          : null;
      const rank = rankIdx >= 0 ? stripMdDecorations(row[rankIdx]?.text || '') : '';
      const cycle = subTypeIdx >= 0 ? stripMdDecorations(row[subTypeIdx]?.text || '') : '';
      const linkMatch = confCell.match(/\]\(([^)]+)\)/);
      existing.push({
        key: normalizeConferenceKey(name),
        name,
        rank,
        cycle,
        link: linkMatch ? linkMatch[1] : null,
        paperDate,
        absDate,
        sectionMonth,
        sectionYear,
      });
    }
  }
  return existing;
}

function formatConfDatesForTable(confDates) {
  if (!confDates || /^tbd$/i.test(confDates)) return 'TBD';
  return confDates.replace(/\|/g, '/').trim();
}

function formatRankCell(rank) {
  if (!rank) return 'Unverified';
  return rank;
}

function formatTopicsCell(topics) {
  if (!topics || topics.length === 0) return 'Distributed Systems, AI Systems';
  return topics.join(', ');
}

function escapePipe(s) {
  return String(s || '').replace(/\|/g, '/');
}

const AUTO_SECTION_HEADER = '<!-- AUTO-DISCOVERED-CONFERENCES-START -->';
const AUTO_SECTION_FOOTER = '<!-- AUTO-DISCOVERED-CONFERENCES-END -->';
const ROLLING_MONTHLY_VENUES = new Set(['vldb']);

/**
 * Merges newly discovered conferences (and verified deadline extensions) into
 * `ConferenceTimeline.md` while keeping all existing hand-curated tables and
 * warning notes intact.
 */
export function updateMarkdownWithDiscoveries(existingMarkdown, candidates, options = {}) {
  const { nowMs = Date.now() } = options;
  const existingRows = indexExistingMarkdownConferences(existingMarkdown);

  // Track existing keys so we never duplicate an existing conference in the same month/cycle
  const existingKeysByNameMonth = new Set();
  const existingKeysByNameYearCycle = new Set();
  const existingByName = new Map();

  for (const row of existingRows) {
    if (row.paperDate) {
      existingKeysByNameMonth.add(
        `${row.key}::${row.paperDate.year}-${pad2(row.paperDate.month)}`,
      );
      const editionYear = row.paperDate.year === 2026 ? 2027 : row.paperDate.year;
      existingKeysByNameYearCycle.add(
        `${row.key}::${editionYear}::${(row.cycle || 'main').toLowerCase()}`,
      );
    }
    const prev = existingByName.get(row.key) ?? [];
    prev.push(row);
    existingByName.set(row.key, prev);
  }

  let updatedMarkdown = existingMarkdown;
  const added = [];
  const updated = [];
  const preserved = [];

  // Extract any previously auto-discovered rows so partial runs or temporary
  // feed outages NEVER delete previously discovered conferences.
  let baseMarkdown = existingMarkdown;
  let prevAutoSection = '';
  const startIdx = existingMarkdown.indexOf(AUTO_SECTION_HEADER);
  const endIdx = existingMarkdown.indexOf(AUTO_SECTION_FOOTER);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    prevAutoSection = existingMarkdown.slice(
      startIdx + AUTO_SECTION_HEADER.length,
      endIdx,
    );
    baseMarkdown =
      existingMarkdown.slice(0, startIdx).trimEnd() +
      '\n' +
      existingMarkdown.slice(endIdx + AUTO_SECTION_FOOTER.length).trimStart();
  }
  baseMarkdown = baseMarkdown.trimEnd();

  const previousAutoRows = prevAutoSection
    ? indexExistingMarkdownConferences(prevAutoSection)
    : [];

  // Separate candidates into:
  // 1) matches against manually curated rows (check for verified deadline extensions)
  // 2) genuinely new conferences/cycles not in baseMarkdown
  const baseRows = indexExistingMarkdownConferences(baseMarkdown);
  const baseMonthKeys = new Set();
  const baseRowsByKey = new Map();
  for (const row of baseRows) {
    if (row.paperDate) {
      baseMonthKeys.add(
        `${row.key}::${row.paperDate.year}-${pad2(row.paperDate.month)}`,
      );
    }
    const list = baseRowsByKey.get(row.key) ?? [];
    list.push(row);
    baseRowsByKey.set(row.key, list);
  }

  const newEntries = [];

  for (const cand of candidates) {
    const key = normalizeConferenceKey(cand.name);
    const paperGmt7 = cand.paperDeadline.gmt7;
    const monthKey = `${key}::${paperGmt7.year}-${pad2(paperGmt7.month)}`;

    // Check if candidate matches an existing curated conference row within ±45 days
    const curatedMatches = baseRowsByKey.get(key) ?? [];
    if (ROLLING_MONTHLY_VENUES.has(key) && curatedMatches.length > 0) {
      preserved.push({
        key,
        name: cand.name,
        year: cand.year,
        reason: 'Rolling monthly venue already curated in ConferenceTimeline.md',
      });
      continue;
    }

    const closeCurated = curatedMatches.find((row) => {
      if (!row.paperDate) return false;
      const rowMs = Date.UTC(row.paperDate.year, row.paperDate.month - 1, row.paperDate.day);
      const candMs = Date.UTC(paperGmt7.year, paperGmt7.month - 1, paperGmt7.day);
      return Math.abs(candMs - rowMs) <= 45 * 86_400_000;
    });

    if (closeCurated) {
      const rowMs = Date.UTC(
        closeCurated.paperDate.year,
        closeCurated.paperDate.month - 1,
        closeCurated.paperDate.day,
      );
      const candMs = Date.UTC(paperGmt7.year, paperGmt7.month - 1, paperGmt7.day);
      const deltaDays = Math.round((candMs - rowMs) / 86_400_000);

      // Only apply an extension (> 1 day later and <= 45 days, and conference is still in future)
      // and NEVER overwrite if candidate has unverified rank/url or date moved backward
      if (
        deltaDays >= 2 &&
        deltaDays <= 45 &&
        cand.paperDeadline.utcMs > nowMs &&
        cand.verifiedUrlOk
      ) {
        const oldDdMm = `${pad2(closeCurated.paperDate.day)}/${pad2(closeCurated.paperDate.month)}`;
        const oldFull = `${oldDdMm}/${closeCurated.paperDate.year}`;
        const newDdMm = `${pad2(paperGmt7.day)}/${pad2(paperGmt7.month)}`;
        const newFull = `${newDdMm}/${paperGmt7.year}`;

        // Update matching row in baseMarkdown safely
        const lines = baseMarkdown.split('\n');
        let lineChanged = false;
        const nextLines = lines.map((line) => {
          if (
            line.trim().startsWith('|') &&
            line.toLowerCase().includes(closeCurated.name.toLowerCase()) &&
            (line.includes(oldFull) || line.includes(oldDdMm))
          ) {
            lineChanged = true;
            return line.includes(oldFull)
              ? line.replace(oldFull, newFull)
              : line.replace(oldDdMm, newDdMm);
          }
          return line;
        });

        if (lineChanged) {
          baseMarkdown = nextLines.join('\n');
          updated.push({
            key,
            name: cand.name,
            year: cand.year,
            reason: `Deadline extended from ${oldFull} to ${newFull} (GMT+7)`,
            sourceUrl: cand.sourceUrl,
          });
        }
      } else {
        preserved.push({
          key,
          name: cand.name,
          year: cand.year,
          reason: 'Preserved existing curated entry',
        });
      }
      continue;
    }

    if (baseMonthKeys.has(monthKey)) {
      preserved.push({
        key,
        name: cand.name,
        year: cand.year,
        reason: 'Already present in curated table',
      });
      continue;
    }

    // Deduplicate among newly discovered entries by (key, monthKey) when dates
    // are within ±2 days (avoids duplicate rows when one feed labels "Round 2"
    // and another labels "Main" for the same deadline).
    const dedupNewKey = `${monthKey}::${(cand.cycle || 'main').toLowerCase()}`;
    const sameMonthDup = newEntries.some((e) => {
      if (!e._dedupKey.startsWith(`${monthKey}::`)) return false;
      const diffDays = Math.abs(
        (cand.paperDeadline.utcMs - e.paperDeadline.utcMs) / 86_400_000,
      );
      return diffDays <= 2 || e._dedupKey === dedupNewKey;
    });
    if (sameMonthDup) {
      continue;
    }

    newEntries.push({
      ...cand,
      _dedupKey: dedupNewKey,
      displayName: canonicalConferenceName(cand.name),
    });
  }

  // Merge any previously auto-discovered rows that weren't returned in this run
  for (const prevRow of previousAutoRows) {
    if (!prevRow.paperDate) continue;
    const pYear = prevRow.paperDate.year;
    const pMonth = prevRow.paperDate.month;
    const pDay = prevRow.paperDate.day;
    const monthKey = `${prevRow.key}::${pYear}-${pad2(pMonth)}`;
    const alreadyInNew = newEntries.some((e) =>
      e._dedupKey.startsWith(`${monthKey}::`),
    );
    if (alreadyInNew || baseMonthKeys.has(monthKey)) continue;

    // Reconstruct raw row representation from previous auto section
    const utcMs = Date.UTC(pYear, pMonth - 1, pDay, 18, 59, 0) - 7 * 3_600_000;
    const absDateStr = prevRow.absDate
      ? `${pad2(prevRow.absDate.day)}/${pad2(prevRow.absDate.month)}/${prevRow.absDate.year}`
      : null;

    // Extract original topic & confDates text from prevAutoSection line
    const matchedLine = prevAutoSection
      .split('\n')
      .find(
        (l) =>
          l.trim().startsWith('|') &&
          l.toLowerCase().includes(prevRow.name.toLowerCase()) &&
          l.includes(`${pad2(pDay)}/${pad2(pMonth)}/${pYear}`),
      );
    const cols = matchedLine
      ? matchedLine
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim())
      : [];

    newEntries.push({
      _dedupKey: `${monthKey}::main`,
      _fromPreviousAuto: true,
      displayName: canonicalConferenceName(prevRow.name),
      name: canonicalConferenceName(prevRow.name),
      year: pYear === 2026 ? 2027 : pYear,
      rank: prevRow.rank || 'Unverified',
      topics: cols[3] ? cols[3].split(',').map((t) => t.trim()).filter(Boolean) : [],
      homepageUrl: prevRow.link,
      confDates: cols[6] || 'TBD',
      abstractDeadline: absDateStr
        ? { gmt7: { dateDdMmYyyy: absDateStr } }
        : null,
      paperDeadline: {
        utcMs,
        gmt7: {
          year: pYear,
          month: pMonth,
          day: pDay,
          dateDdMmYyyy: `${pad2(pDay)}/${pad2(pMonth)}/${pYear}`,
          display: `${pad2(pDay)}/${pad2(pMonth)}/${pYear} (preserved)`,
        },
      },
    });
  }

  // Sort new entries chronologically by paperDeadline.utcMs
  newEntries.sort((a, b) => a.paperDeadline.utcMs - b.paperDeadline.utcMs);

  // Group new entries by `# M/YYYY`
  const byMonthSection = new Map();
  for (const item of newEntries) {
    const secKey = `${item.paperDeadline.gmt7.month}/${item.paperDeadline.gmt7.year}`;
    const list = byMonthSection.get(secKey) ?? [];
    list.push(item);
    byMonthSection.set(secKey, list);

    if (!existingKeysByNameMonth.has(`${normalizeConferenceKey(item.name)}::${item.paperDeadline.gmt7.year}-${pad2(item.paperDeadline.gmt7.month)}`)) {
      added.push({
        key: normalizeConferenceKey(item.name),
        name: item.displayName,
        year: item.year,
        cycle: item.cycle || 'Main',
        rank: item.rank || 'Unverified',
        paperGmt7: item.paperDeadline.gmt7.display,
        sourceUrl: item.sourceUrl,
      });
    }
  }

  if (newEntries.length === 0) {
    updatedMarkdown = baseMarkdown + '\n';
    return {
      markdown: updatedMarkdown,
      added,
      updated,
      preserved,
      newEntries: [],
    };
  }

  const autoLines = [
    '',
    AUTO_SECTION_HEADER,
    '<!-- Managed automatically by scripts/discover-and-update.mjs. Do not remove markers. -->',
  ];

  let stt = baseRows.length + 1;
  for (const [secKey, items] of byMonthSection.entries()) {
    const [, secYear] = secKey.split('/');
    const confColYear = Number(secYear) === 2026 ? 2027 : Number(secYear);
    autoLines.push('');
    autoLines.push(`# ${secKey}`);
    autoLines.push(
      `| STT | Conference | Rank | Research Topics | Abstract (GMT+7) | Paper (GMT+7) | Conference ${confColYear} |`,
    );
    autoLines.push('|---:|---|:---:|---|---|---|---|');

    for (const item of items) {
      const confDisplay = item.homepageUrl
        ? `[**${escapePipe(item.displayName)}**](${item.homepageUrl})`
        : `**${escapePipe(item.displayName)}**`;
      const rankCell = formatRankCell(item.rank);
      const topicsCell = escapePipe(formatTopicsCell(item.topics));
      const absCell = item.abstractDeadline
        ? item.abstractDeadline.gmt7.dateDdMmYyyy
        : '—';
      const paperCell = `**${item.paperDeadline.gmt7.dateDdMmYyyy}**`;
      const confDatesCell = escapePipe(formatConfDatesForTable(item.confDates));

      autoLines.push(
        `| ${stt} | ${confDisplay} | ${rankCell} | ${topicsCell} | ${absCell} | ${paperCell} | ${confDatesCell} |`,
      );
      stt += 1;
    }
  }

  autoLines.push(AUTO_SECTION_FOOTER);
  updatedMarkdown = baseMarkdown + '\n' + autoLines.join('\n') + '\n';

  return {
    markdown: updatedMarkdown,
    added,
    updated,
    preserved,
    newEntries,
  };
}
