import { load as parseYaml } from 'js-yaml';
import { mapWithConcurrency, politeFetch } from './robotsAndVerify.mjs';
import { convertFeedDeadlineToGmt7 } from './timezoneHelper.mjs';

const CCF_RELEVANT_SUBS = new Set(['AI', 'DS', 'DB', 'NW', 'SE']);

/**
 * Canonical acronym mapping so cross-source aliases deduplicate cleanly.
 */
const ALIAS_MAP = new Map([
  ['usenix osdi', 'osdi'],
  ['usenix_osdi', 'osdi'],
  ['usenix atc', 'acm atc'],
  ['usenix_atc', 'acm atc'],
  ['acm sigops atc', 'acm atc'],
  ['atc', 'acm atc'],
  ['usenix nsdi', 'nsdi'],
  ['usenix_nsdi', 'nsdi'],
  ['usenix fast', 'fast'],
  ['usenix_fast', 'fast'],
  ['acm socc', 'socc'],
  ['acm middleware', 'middleware'],
  ['ieee/acm ccgrid', 'ccgrid'],
  ['ieee icdcs', 'icdcs'],
  ['acm hpdc', 'hpdc'],
  ['acm mobisys', 'mobisys'],
  ['acm conext', 'conext'],
  ['acm sigmetrics', 'sigmetrics'],
  ['acm sigir', 'sigir'],
  ['ieee compsac', 'compsac'],
  ['ieee icsme', 'icsme'],
  ['ieee re', 're'],
  ['cec', 'ieee cec'],
  ['ieee/ifip dsn', 'dsn'],
  ['sigmod/pods', 'sigmod'],
  ['pods', 'sigmod'],
  ['pvldb', 'vldb'],
  ['sigkdd', 'kdd'],
]);

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"');
}

export function canonicalConferenceName(rawTitle) {
  const cleaned = decodeHtmlEntities(String(rawTitle || ''))
    .replace(/🆕/g, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const lower = cleaned.toLowerCase();
  if (ALIAS_MAP.has(lower)) {
    const mapped = ALIAS_MAP.get(lower);
    // Preserve nice casing for known acronyms
    if (mapped === 'acm atc') return 'ACM ATC';
    if (mapped === 'ieee cec') return 'IEEE CEC';
    if (mapped === 'dsn') return 'DSN';
    if (mapped === 'sigmod') return 'SIGMOD';
    return mapped.toUpperCase() === mapped ? mapped : cleaned.replace(/^(ACM|IEEE|USENIX)\s+/i, '');
  }
  return cleaned;
}

export function normalizeConferenceKey(name) {
  const canon = canonicalConferenceName(name).toLowerCase();
  return ALIAS_MAP.get(canon) ?? canon;
}

export function normalizeRank(rawRank) {
  if (!rawRank) return null;
  const s = String(rawRank).trim().toUpperCase();
  if (s.startsWith('A*')) return 'A*';
  if (s.startsWith('A')) return 'A';
  if (s.startsWith('B')) return 'B';
  if (s.startsWith('C')) return 'C';
  return null;
}

const TARGET_TOPIC_KEYWORDS = [
  { topic: 'AI Agents', re: /\b(?:agents?|multi-?agents?|autonomous|aamas)\b/i },
  { topic: 'LLM Serving', re: /\b(?:llms?|language models?|computational linguistics|serving|foundation models?|nlp|acl|emnlp|naacl|colm)\b/i },
  { topic: 'KV Cache', re: /\b(?:kv[- ]?cache|memory management|cache)\b/i },
  { topic: 'GPU Kernels', re: /\b(?:gpus?|kernels?|accelerators?|computer architecture|custom computing|micro|isca|hpca|asplos|ppopp|cgo)\b/i },
  { topic: 'Scheduling', re: /\b(?:schedul\w*|resource management|resource allocation|cluster|cloud|orchestrat\w*|automated planning|icaps)\b/i },
  { topic: 'Inference Optimization', re: /\b(?:inference|compil\w*|runtime|mlsys|machine learning systems?|performance analysis|ispass|icml|iclr|neurips|vldb|sigmod)\b/i },
  { topic: 'Distributed Systems', re: /\b(?:distributed systems?|operating systems?|osdi|sosp|nsdi|eurosys|fast|socc|middleware|icdcs|dsn|conext|sigcomm|nossdav)\b/i },
  { topic: 'HPC', re: /\b(?:hpc|high[- ]performance computing|supercomput\w*|parallel computing|sc|ics|hpdc|spaa|euro-?par|ppopp)\b/i },
  { topic: 'Reasoning', re: /\b(?:reasoning|learning theory|machine learning|deep learning|reinforcement learning|colt|aaai|ijcai|ecai|neurips|iclr|icml)\b/i },
  { topic: 'RAG', re: /\b(?:rag|retrieval|information retrieval|sigir|vector|data management|databases?|vldb|sigmod|icde|cikm)\b/i },
];

/**
 * Curated allowlist of top AI, ML, Systems, Architecture, DB, and Networking venues
 * so we always include core venues even if feed tags are minimal.
 */
const RELEVANT_VENUES = new Set([
  'neurips', 'icml', 'iclr', 'acl', 'emnlp', 'naacl', 'colm', 'aaai', 'ijcai', 'ecai', 'aamas', 'icaps', 'colt', 'aistats', 'uai', 'corl', 'mlsys',
  'osdi', 'sosp', 'nsdi', 'eurosys', 'asplos', 'isca', 'micro', 'hpca', 'fast', 'socc', 'acm atc', 'usenix atc', 'hotos', 'middleware', 'apsys', 'vee', 'ispass',
  'sc', 'ics', 'hpdc', 'ppopp', 'spaa', 'ccgrid', 'cluster', 'ipdps', 'euro-par', 'europar', 'cgo', 'pldi', 'popl', 'oopsla', 'ecoop', 'icfp',
  'vldb', 'sigmod', 'icde', 'sigir', 'kdd', 'cikm', 'www', 'thewebconf',
  'sigcomm', 'conext', 'mobisys', 'mobicom', 'sigmetrics', 'dsn', 'icdcs',
  'issta', 'icse', 'fse', 'ase', 'ease', 'icsme', 're', 'icwsm', 'dis', 'gecco', 'cpaior', 'ets', 'compsac', 'ijcnn', 'ieee cec', 'iros', 'icdar', 'icpr', 'ijcb',
]);

export function matchTargetTopics(candidate) {
  const text = `${candidate.name} ${candidate.fullName || ''} ${(candidate.tags || []).join(' ')} ${candidate.sub || ''} ${candidate.note || ''}`;
  const topics = [];
  for (const rule of TARGET_TOPIC_KEYWORDS) {
    if (rule.re.test(text)) {
      topics.push(rule.topic);
    }
  }
  return topics.slice(0, 5);
}

export function inferTopicsFromCandidate(candidate) {
  const matched = matchTargetTopics(candidate);
  if (matched.length > 0) return matched;
  if (Array.isArray(candidate.tags)) {
    return candidate.tags.slice(0, 4);
  }
  return [];
}

export function isCandidateRelevant(candidate) {
  const key = normalizeConferenceKey(candidate.name);
  const rank = candidate.rank;
  const matchedTopics = matchTargetTopics(candidate);
  const isKnownVenue = RELEVANT_VENUES.has(key);

  if (isKnownVenue) return true;
  if ((rank === 'A*' || rank === 'A' || rank === 'B') && matchedTopics.length > 0)
    return true;
  return false;
}

function normalizeCycleLabel(rawNote, comment) {
  const txt = `${rawNote || ''} ${comment || ''}`.toLowerCase();
  if (txt.includes('industry')) return 'Industry Track';
  if (txt.includes('winter')) return 'Winter cycle';
  if (txt.includes('summer')) return 'Summer cycle';
  if (txt.includes('spring')) return 'Spring cycle';
  if (txt.includes('fall')) return 'Fall cycle';
  if (txt.includes('december')) return 'December cycle';
  if (txt.includes('round 1') || txt.includes('cycle 1')) return 'Round 1';
  if (txt.includes('round 2') || txt.includes('cycle 2')) return 'Round 2';
  if (txt.includes('fast-track') || txt.includes('fast track')) return 'AAAI fast-track*';
  return null;
}

/**
 * Fetches candidates from `ds-deadlines/ds-deadlines.github.io`.
 */
export async function fetchDsDeadlines() {
  const url = 'https://raw.githubusercontent.com/ds-deadlines/ds-deadlines.github.io/master/_data/conferences.yml';
  const res = await politeFetch(url);
  if (!res.ok) throw new Error(`ds-deadlines HTTP ${res.status}`);
  const text = await res.text();
  const list = parseYaml(text);
  if (!Array.isArray(list)) return [];

  const results = [];
  for (const item of list) {
    if (!item || !item.title || !item.deadline) continue;
    const tz = item.timezone || 'AoE';
    const paper = convertFeedDeadlineToGmt7(String(item.deadline), tz);
    if (!paper) continue;
    const abstract = item.abstract_deadline
      ? convertFeedDeadlineToGmt7(String(item.abstract_deadline), tz)
      : null;

    let coreRank = null;
    if (Array.isArray(item.rank)) {
      const coreObj = item.rank.find((r) => String(r.source || '').toUpperCase() === 'CORE');
      coreRank = normalizeRank(coreObj?.value);
    }

    results.push({
      sourceName: 'Systems Conference Deadlines (ds-deadlines)',
      sourceUrl: 'https://github.com/ds-deadlines/ds-deadlines.github.io',
      name: canonicalConferenceName(item.title),
      fullName: item.full_name ? String(item.full_name).trim() : null,
      year: Number(item.year) || paper.gmt7.year,
      cycle: normalizeCycleLabel(item.note, ''),
      rank: coreRank,
      tags: Array.isArray(item.sub) ? item.sub : [],
      sub: Array.isArray(item.sub) ? item.sub.join(', ') : String(item.sub || ''),
      note: item.note ? String(item.note) : '',
      homepageUrl: item.link ? String(item.link).trim() : null,
      place: item.place ? String(item.place).trim() : null,
      confDates: item.date ? String(item.date).trim() : null,
      paperDeadline: paper,
      abstractDeadline: abstract,
      notificationDate: null,
    });
  }
  return results;
}

/**
 * Fetches candidates from `paperswithcode/ai-deadlines`.
 */
export async function fetchPwcAiDeadlines() {
  const url = 'https://raw.githubusercontent.com/paperswithcode/ai-deadlines/gh-pages/_data/conferences.yml';
  const res = await politeFetch(url);
  if (!res.ok) throw new Error(`pwc-ai-deadlines HTTP ${res.status}`);
  const text = await res.text();
  const list = parseYaml(text);
  if (!Array.isArray(list)) return [];

  const results = [];
  for (const item of list) {
    if (!item || !item.title || !item.deadline) continue;
    const tz = item.timezone || 'UTC-12';
    const paper = convertFeedDeadlineToGmt7(String(item.deadline), tz);
    if (!paper) continue;
    const abstract = item.abstract_deadline
      ? convertFeedDeadlineToGmt7(String(item.abstract_deadline), tz)
      : null;

    results.push({
      sourceName: 'AI Deadlines (paperswithcode)',
      sourceUrl: 'https://github.com/paperswithcode/ai-deadlines',
      name: canonicalConferenceName(item.title),
      fullName: item.full_name ? String(item.full_name).trim() : null,
      year: Number(item.year) || paper.gmt7.year,
      cycle: normalizeCycleLabel(item.note, ''),
      rank: null,
      tags: item.sub ? [String(item.sub)] : [],
      sub: item.sub ? String(item.sub) : '',
      note: item.note ? String(item.note) : '',
      homepageUrl: item.link ? String(item.link).trim() : null,
      place: item.place ? String(item.place).trim() : null,
      confDates: item.date ? String(item.date).trim() : null,
      paperDeadline: paper,
      abstractDeadline: abstract,
      notificationDate: null,
    });
  }
  return results;
}

/**
 * Fetches candidates from `huggingface/ai-deadlines` (`src/data/conferences/*.yml`).
 */
export async function fetchHuggingFaceAiDeadlines() {
  const listUrl = 'https://api.github.com/repos/huggingface/ai-deadlines/contents/src/data/conferences';
  const res = await politeFetch(listUrl);
  if (!res.ok) throw new Error(`hf-ai-deadlines HTTP ${res.status}`);
  const files = await res.json();
  if (!Array.isArray(files)) return [];

  const ymlFiles = files.filter((f) => f.name && f.name.endsWith('.yml'));
  const results = [];

  await mapWithConcurrency(ymlFiles, 6, async (file) => {
    try {
      const fRes = await politeFetch(file.download_url);
      if (!fRes.ok) return;
      const entries = parseYaml(await fRes.text());
      if (!Array.isArray(entries)) return;

      for (const item of entries) {
        if (!item || !item.title || !Array.isArray(item.deadlines)) continue;
        const paperObj =
          item.deadlines.find((d) => d.type === 'paper') ||
          item.deadlines.find((d) => d.type === 'submission');
        if (!paperObj || !paperObj.date) continue;

        const paper = convertFeedDeadlineToGmt7(
          String(paperObj.date),
          paperObj.timezone || item.timezone || 'AoE',
        );
        if (!paper) continue;

        const absObj = item.deadlines.find((d) => d.type === 'abstract');
        const abstract = absObj?.date
          ? convertFeedDeadlineToGmt7(
              String(absObj.date),
              absObj.timezone || item.timezone || 'AoE',
            )
          : null;

        const notifObj = item.deadlines.find((d) => d.type === 'notification');
        let rank = null;
        if (typeof item.rankings === 'string') {
          const m = item.rankings.match(/CORE:\s*(A\*|A|B|C)/i);
          if (m) rank = normalizeRank(m[1]);
        }

        results.push({
          sourceName: 'AI Deadlines (huggingface)',
          sourceUrl: `https://github.com/huggingface/ai-deadlines/blob/main/src/data/conferences/${file.name}`,
          name: canonicalConferenceName(item.title),
          fullName: item.full_name ? String(item.full_name).trim() : null,
          year: Number(item.year) || paper.gmt7.year,
          cycle: normalizeCycleLabel(item.note, paperObj.label),
          rank,
          tags: Array.isArray(item.tags) ? item.tags : [],
          sub: Array.isArray(item.tags) ? item.tags.join(', ') : '',
          note: item.note ? String(item.note) : '',
          homepageUrl: item.link ? String(item.link).trim() : null,
          place: [item.city, item.country].filter(Boolean).join(', ') || item.place || null,
          confDates: item.date ? String(item.date).trim() : null,
          paperDeadline: paper,
          abstractDeadline: abstract,
          notificationDate: notifObj?.date ? String(notifObj.date).slice(0, 10) : null,
        });
      }
    } catch {
      // skip unreachable/malformed file
    }
  });
  return results;
}

/**
 * Fetches candidates from `ccfddl/ccf-deadlines` across all AI, DS, DB, NW, and SE
 * specifications (no venue allowlist pre-filter, enabling full discovery of new A* / A venues).
 */
export async function fetchCcfddlDeadlines() {
  const treeUrl = 'https://api.github.com/repos/ccfddl/ccf-deadlines/git/trees/main?recursive=1';
  const res = await politeFetch(treeUrl);
  if (!res.ok) throw new Error(`ccfddl tree HTTP ${res.status}`);
  const treeData = await res.json();
  const entries = Array.isArray(treeData.tree) ? treeData.tree : [];

  const ymlPaths = entries
    .map((e) => e.path)
    .filter((p) => {
      if (!p || !p.startsWith('conference/') || !p.endsWith('.yml')) return false;
      const parts = p.split('/');
      return parts.length === 3 && CCF_RELEVANT_SUBS.has(parts[1]);
    });

  const results = [];
  await mapWithConcurrency(ymlPaths, 6, async (relPath) => {
    const rawUrl = `https://raw.githubusercontent.com/ccfddl/ccf-deadlines/main/${relPath}`;
    try {
      const fRes = await politeFetch(rawUrl);
      if (!fRes.ok) return;
      const docs = parseYaml(await fRes.text());
      if (!Array.isArray(docs)) return;

      for (const conf of docs) {
        if (!conf || !conf.title || !Array.isArray(conf.confs)) continue;
        const coreRank = normalizeRank(conf.rank?.core);
        const ccfRank = normalizeRank(conf.rank?.ccf);
        const effectiveRank = coreRank ?? ccfRank;
        // Include CORE/CCF A*, A, and B venues (or explicitly allowlisted venues)
        const key = normalizeConferenceKey(conf.title);
        if (
          effectiveRank !== 'A*' &&
          effectiveRank !== 'A' &&
          effectiveRank !== 'B' &&
          !RELEVANT_VENUES.has(key)
        ) {
          continue;
        }

        for (const edition of conf.confs) {
          if (!edition || !Array.isArray(edition.timeline)) continue;
          const tz = edition.timezone || 'AoE';

          for (const slot of edition.timeline) {
            if (!slot || !slot.deadline) continue;
            const paper = convertFeedDeadlineToGmt7(String(slot.deadline), tz);
            if (!paper) continue;
            const abstract = slot.abstract_deadline
              ? convertFeedDeadlineToGmt7(String(slot.abstract_deadline), tz)
              : null;

            results.push({
              sourceName: 'CCFDDL (ccf-deadlines)',
              sourceUrl: `https://github.com/ccfddl/ccf-deadlines/blob/main/${relPath}`,
              name: canonicalConferenceName(conf.title),
              fullName: conf.description ? String(conf.description).trim() : null,
              year: Number(edition.year) || paper.gmt7.year,
              cycle: normalizeCycleLabel(slot.comment, edition.comment),
              rank: effectiveRank,
              tags: conf.sub ? [String(conf.sub)] : [],
              sub: conf.sub ? String(conf.sub) : '',
              note: slot.comment ? String(slot.comment) : '',
              homepageUrl: edition.link ? String(edition.link).trim() : null,
              place: edition.place ? String(edition.place).trim() : null,
              confDates: edition.date ? String(edition.date).trim() : null,
              paperDeadline: paper,
              abstractDeadline: abstract,
              notificationDate: null,
            });
          }
        }
      }
    } catch {
      // skip unreachable/malformed file
    }
  });
  return results;
}
