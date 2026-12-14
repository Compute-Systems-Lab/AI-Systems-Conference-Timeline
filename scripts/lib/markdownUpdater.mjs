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
 * Reads `verifiedPaperOriginal` blocks from `cfpDatabase.ts` so pruning uses
 * exact official timezone timestamps (e.g. OSDI 17:59 EST, ISCA 23:59 AoE).
 */
export function extractVerifiedPaperDeadlinesFromCfp(cfpSource) {
  const map = new Map();
  if (!cfpSource) return map;
  const entryRe =
    /key:\s*'([^']+)'[\s\S]*?(?=verifiedPaperOriginal:\s*\{|\n\s{2}(?:'[^']+'|[a-z0-9_]+):\s*\{|\n\};)/g;
  let em;
  while ((em = entryRe.exec(cfpSource)) !== null) {
    const key = em[1].toLowerCase();
    const slice = cfpSource.slice(em.index, em.index + 900);
    const vMatch = slice.match(
      /verifiedPaperOriginal:\s*\{\s*year:\s*(\d+),\s*month:\s*(\d+),\s*day:\s*(\d+),\s*hour:\s*(\d+),\s*minute:\s*(\d+),\s*offsetMinutes:\s*(-?\d+)/,
    );
    if (vMatch) {
      const year = Number(vMatch[1]);
      const month = Number(vMatch[2]);
      const day = Number(vMatch[3]);
      const hour = Number(vMatch[4]);
      const minute = Number(vMatch[5]);
      const offsetMinutes = Number(vMatch[6]);
      const utcMs =
        Date.UTC(year, month - 1, day, hour, minute, 0, 0) -
        offsetMinutes * 60_000;
      map.set(key, { year, month, day, utcMs });
    }
  }
  return map;
}

function computeRowPaperUtcMs(confKey, paperDate, verifiedDeadlinesByKey) {
  if (!paperDate) return null;
  const verified = verifiedDeadlinesByKey?.get(confKey);
  if (verified) {
    const rowMs = Date.UTC(paperDate.year, paperDate.month - 1, paperDate.day);
    const verDateMs = Date.UTC(verified.year, verified.month - 1, verified.day);
    if (Math.abs(rowMs - verDateMs) <= 45 * 86_400_000) {
      return verified.utcMs;
    }
  }
  // Default: EOD 23:59 GMT+7
  return Date.UTC(paperDate.year, paperDate.month - 1, paperDate.day, 23, 59, 0, 0) - 7 * 3_600_000;
}

/**
 * Automatically removes conferences whose full-paper deadline has passed (`paperUtcMs < nowMs`),
 * cleans up empty tables/month headings, and prunes stale warning items for removed conferences.
 */
export function pruneExpiredFromMarkdown(markdown, options = {}) {
  const { nowMs = Date.now(), verifiedDeadlinesByKey = new Map() } = options;
  const lines = markdown.split('\n');
  const removed = [];
  const removedKeys = new Set();

  let sectionMonth = null;
  let sectionYear = null;
  let inWarning = false;

  // Pass 1: parse table blocks and filter rows
  const outBlocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^#\s+/.test(trimmed) && !/^##/.test(trimmed)) {
      const m = trimmed.match(/(\d{1,2})\/(\d{4})/);
      if (m) {
        sectionMonth = Number(m[1]);
        sectionYear = Number(m[2]);
      }
      inWarning = false;
      outBlocks.push({ type: 'heading', line });
      i += 1;
      continue;
    }

    if (/^##\s+/.test(trimmed)) {
      const lower = trimmed.toLowerCase();
      inWarning = lower.includes('warming') || lower.includes('warning') || lower.includes('note');
      outBlocks.push({ type: 'subheading', line, isWarning: inWarning });
      i += 1;
      continue;
    }

    // Detect GFM table (header + separator + data rows)
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|/.test(lines[i + 1].trim())
    ) {
      inWarning = false;
      const headerLine = lines[i];
      const sepLine = lines[i + 1];
      const headerCells = headerLine
        .split('|')
        .slice(1, -1)
        .map((c) => ({ text: c.trim() }));
      const roles = parseTableHeaderRoles(headerCells);
      const confIdx = roles.indexOf('conference');
      const paperIdx = roles.indexOf('paper');
      const absIdx = roles.indexOf('abstract');
      const idxCol = roles.indexOf('index');

      const keptRows = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().startsWith('|')) {
        const rowLine = lines[j];
        const cells = rowLine
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim());
        const name = confIdx >= 0 ? stripMdDecorations(cells[confIdx] || '') : '';
        const key = name ? normalizeConferenceKey(name) : '';
        const absDate =
          absIdx >= 0
            ? extractShortOrFullDate(cells[absIdx] || '', sectionMonth, sectionYear)
            : null;
        const paperDate =
          paperIdx >= 0
            ? extractShortOrFullDate(cells[paperIdx] || '', sectionMonth, sectionYear)
            : null;

        // Handle year rollover for paperDate using absDate if needed
        if (paperDate && absDate && paperDate.month < absDate.month && absDate.month >= 11) {
          paperDate.year = absDate.year + 1;
        }

        const paperUtcMs = computeRowPaperUtcMs(key, paperDate, verifiedDeadlinesByKey);

        if (confIdx !== -1 && paperUtcMs !== null && paperUtcMs < nowMs) {
          removed.push({
            key,
            name,
            paperDate: `${pad2(paperDate.day)}/${pad2(paperDate.month)}/${paperDate.year}`,
            reason: 'Paper submission deadline passed',
          });
          removedKeys.add(key);
        } else {
          keptRows.push(rowLine);
        }
        j += 1;
      }

      if (keptRows.length > 0) {
        // Renumber STT column cleanly if present
        const renumbered =
          idxCol === 0 && /^\s*\|\s*\d+\s*\|/.test(keptRows[0])
            ? keptRows.map((rl, rIdx) =>
                rl.replace(/^(\s*\|\s*)\d+(\s*\|)/, `$1${rIdx + 1}$2`),
              )
            : keptRows;
        outBlocks.push({
          type: 'table',
          lines: [headerLine, sepLine, ...renumbered],
        });
      } else {
        outBlocks.push({ type: 'empty-table' });
      }
      i = j;
      continue;
    }

    if (inWarning && /^\d+\.\s+/.test(trimmed)) {
      outBlocks.push({ type: 'warning-item', line });
      i += 1;
      continue;
    }

    outBlocks.push({ type: 'other', line });
    i += 1;
  }

  // Pass 2: collect still-active conference keys so stale warning items are pruned cleanly
  const activeKeys = new Set();
  for (const b of outBlocks) {
    if (b.type !== 'table') continue;
    const headerCells = b.lines[0]
      .split('|')
      .slice(1, -1)
      .map((c) => ({ text: c.trim() }));
    const roles = parseTableHeaderRoles(headerCells);
    const confIdx = roles.indexOf('conference');
    if (confIdx === -1) continue;
    for (let r = 2; r < b.lines.length; r += 1) {
      const cells = b.lines[r].split('|').slice(1, -1).map((c) => c.trim());
      const name = stripMdDecorations(cells[confIdx] || '');
      if (name) activeKeys.add(normalizeConferenceKey(name));
    }
  }

  // Pass 3: drop empty `# M/YYYY` headings (whose table became empty) and stale warning items
  const finalLines = [];
  let warningNum = 1;

  for (let bIdx = 0; bIdx < outBlocks.length; bIdx += 1) {
    const block = outBlocks[bIdx];

    if (block.type === 'empty-table') {
      continue;
    }

    if (block.type === 'heading') {
      // Look ahead to check if this `# M/YYYY` heading has any non-empty table before the next heading
      let hasTable = false;
      for (let k = bIdx + 1; k < outBlocks.length; k += 1) {
        if (outBlocks[k].type === 'heading') break;
        if (outBlocks[k].type === 'table') {
          hasTable = true;
          break;
        }
      }
      if (!hasTable) continue;
      finalLines.push(block.line);
      continue;
    }

    if (block.type === 'subheading' && block.isWarning) {
      // Only keep ## Warming: if at least one active warning item follows
      let hasActiveWarning = false;
      for (let k = bIdx + 1; k < outBlocks.length; k += 1) {
        if (outBlocks[k].type === 'heading' || outBlocks[k].type === 'table') break;
        if (outBlocks[k].type === 'warning-item') {
          const itemText = outBlocks[k].line.replace(/^\s*\d+\.\s*/, '');
          const colonMatch = itemText.match(/^([A-Za-z0-9/_-]+):/);
          const wKey = colonMatch ? normalizeConferenceKey(colonMatch[1]) : null;
          if (!wKey || !removedKeys.has(wKey) || activeKeys.has(wKey)) {
            hasActiveWarning = true;
            break;
          }
        }
      }
      if (!hasActiveWarning) continue;
      warningNum = 1;
      finalLines.push(block.line);
      continue;
    }

    if (block.type === 'warning-item') {
      const itemText = block.line.replace(/^\s*\d+\.\s*/, '');
      const colonMatch = itemText.match(/^([A-Za-z0-9/_-]+):/);
      const wKey = colonMatch ? normalizeConferenceKey(colonMatch[1]) : null;
      if (wKey && removedKeys.has(wKey) && !activeKeys.has(wKey)) {
        continue;
      }
      finalLines.push(`${warningNum}. ${itemText}`);
      warningNum += 1;
      continue;
    }

    if (block.type === 'table') {
      finalLines.push(...block.lines);
      continue;
    }

    finalLines.push(block.line);
  }

  const prunedMarkdown =
    finalLines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n';

  return {
    markdown: prunedMarkdown,
    removed,
    activeKeys,
  };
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
      const absDate =
        absIdx >= 0
          ? extractShortOrFullDate(row[absIdx]?.text || '', sectionMonth, sectionYear)
          : null;
      const paperDate =
        paperIdx >= 0
          ? extractShortOrFullDate(row[paperIdx]?.text || '', sectionMonth, sectionYear)
          : null;
      if (paperDate && absDate && paperDate.month < absDate.month && absDate.month >= 11) {
        paperDate.year = absDate.year + 1;
      }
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
  const existingByName = new Map();

  for (const row of existingRows) {
    if (row.paperDate) {
      existingKeysByNameMonth.add(
        `${row.key}::${row.paperDate.year}-${pad2(row.paperDate.month)}`,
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

    // Deduplicate among newly discovered entries by (key, monthKey) within ±2 days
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

    const utcMs = Date.UTC(pYear, pMonth - 1, pDay, 18, 59, 0) - 7 * 3_600_000;
    const absDateStr = prevRow.absDate
      ? `${pad2(prevRow.absDate.day)}/${pad2(prevRow.absDate.month)}/${prevRow.absDate.year}`
      : null;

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

  newEntries.sort((a, b) => a.paperDeadline.utcMs - b.paperDeadline.utcMs);

  const byMonthSection = new Map();
  for (const item of newEntries) {
    const secKey = `${item.paperDeadline.gmt7.month}/${item.paperDeadline.gmt7.year}`;
    const list = byMonthSection.get(secKey) ?? [];
    list.push(item);
    byMonthSection.set(secKey, list);

    if (
      !existingKeysByNameMonth.has(
        `${normalizeConferenceKey(item.name)}::${item.paperDeadline.gmt7.year}-${pad2(item.paperDeadline.gmt7.month)}`,
      )
    ) {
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
