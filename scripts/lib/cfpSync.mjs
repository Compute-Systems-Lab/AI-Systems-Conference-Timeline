import fs from 'node:fs';
import { normalizeConferenceKey } from './sources.mjs';

const BEGIN_MARKER = '// BEGIN AUTO-DISCOVERED ENTRIES';
const END_MARKER = '// END AUTO-DISCOVERED ENTRIES';

function escapeTsString(val) {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, ' ');
}

function formatVerifiedDeadlineObj(d) {
  if (!d) return null;
  return `{
      year: ${d.original.year},
      month: ${d.original.month},
      day: ${d.original.day},
      hour: ${d.original.hour},
      minute: ${d.original.minute},
      offsetMinutes: ${d.original.offsetMinutes},
      tzLabel: '${escapeTsString(d.original.tzLabel)}',
    }`;
}

function serializeCfpEntry(entry) {
  const sourcesLiteral = entry.officialSources
    .map(
      (s) =>
        `{ label: '${escapeTsString(s.label)}', url: '${escapeTsString(s.url)}' }`,
    )
    .join(', ');

  const absBlock = entry.verifiedAbstractOriginal
    ? `\n    verifiedAbstractOriginal: ${formatVerifiedDeadlineObj(entry.verifiedAbstractOriginal)},`
    : '';
  const paperBlock = entry.verifiedPaperOriginal
    ? `\n    verifiedPaperOriginal: ${formatVerifiedDeadlineObj(entry.verifiedPaperOriginal)},`
    : '';

  return `  '${escapeTsString(entry.key)}': {
    key: '${escapeTsString(entry.key)}',
    fullName: '${escapeTsString(entry.fullName)}',
    location: '${escapeTsString(entry.location)}',
    notificationDate: '${escapeTsString(entry.notificationDate)}',
    originalTimezone: '${escapeTsString(entry.originalTimezone)}',${absBlock}${paperBlock}
    platform: '${escapeTsString(entry.platform)}',
    mandatoryAbstract: '${escapeTsString(entry.mandatoryAbstract)}',
    abstractNotes: '${escapeTsString(entry.abstractNotes)}',
    workflow: '${escapeTsString(entry.workflow)}',
    intermediateDeadlines: [],
    pageLimit: '${escapeTsString(entry.pageLimit)}',
    latexTemplate: '${escapeTsString(entry.latexTemplate)}',
    blindPolicy: '${escapeTsString(entry.blindPolicy)}',
    supplementaryAndArtifacts: '${escapeTsString(entry.supplementaryAndArtifacts)}',
    anonymizationPolicy: '${escapeTsString(entry.anonymizationPolicy)}',
    homepageUrl: ${entry.homepageUrl ? `'${escapeTsString(entry.homepageUrl)}'` : 'null'},
    cfpUrl: ${entry.cfpUrl ? `'${escapeTsString(entry.cfpUrl)}'` : 'null'},
    submissionPortalUrl: ${entry.submissionPortalUrl ? `'${escapeTsString(entry.submissionPortalUrl)}'` : 'null'},
    guidelinesUrl: ${entry.guidelinesUrl ? `'${escapeTsString(entry.guidelinesUrl)}'` : 'null'},
    officialSources: [${sourcesLiteral}],
    lastVerified: '${escapeTsString(entry.lastVerified)}',
  },`;
}

/**
 * Extracts manually curated keys present outside the auto-discovered markers
 * so we NEVER overwrite manually verified entries in cfpDatabase.ts.
 */
function getManualKeys(cfpSource) {
  const startIdx = cfpSource.indexOf(BEGIN_MARKER);
  const manualPart = startIdx === -1 ? cfpSource : cfpSource.slice(0, startIdx);
  const keys = new Set();
  const re = /key:\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(manualPart)) !== null) {
    keys.add(m[1].toLowerCase());
  }
  return keys;
}

/**
 * Synchronizes newly discovered & verified conferences into the managed
 * AUTO-DISCOVERED block of `src/data/cfpDatabase.ts`.
 */
export function syncCfpDatabaseFile(cfpFilePath, newEntries, verifiedDate) {
  const content = fs.readFileSync(cfpFilePath, 'utf-8');
  const startIdx = content.indexOf(BEGIN_MARKER);
  const endIdx = content.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    throw new Error(
      `Missing ${BEGIN_MARKER} / ${END_MARKER} markers in ${cfpFilePath}`,
    );
  }

  const manualKeys = getManualKeys(content);
  const existingAutoBlocks = new Map();
  const existingAutoSection = content.slice(startIdx + BEGIN_MARKER.length, endIdx);
  const blockRe = /  '([^']+)':\s*\{[\s\S]*?\n  \},/g;
  let bm;
  while ((bm = blockRe.exec(existingAutoSection)) !== null) {
    existingAutoBlocks.set(bm[1], bm[0]);
  }

  const entriesToWrite = new Map();
  const preservedAutoKeys = new Set();

  for (const cand of newEntries) {
    const key = normalizeConferenceKey(cand.name);
    if (manualKeys.has(key)) {
      // Never overwrite manually curated conference entries
      continue;
    }

    if (cand._fromPreviousAuto && existingAutoBlocks.has(key)) {
      preservedAutoKeys.add(key);
      continue;
    }

    const verify = cand.cfpVerification ?? {};
    const officialSources = [
      { label: cand.sourceName, url: cand.sourceUrl },
    ];
    if (verify.resolvedHomepageUrl || cand.homepageUrl) {
      officialSources.unshift({
        label: `${cand.displayName || cand.name} Official Website`,
        url: verify.resolvedHomepageUrl || cand.homepageUrl,
      });
    }
    if (verify.cfpUrl && verify.cfpUrl !== verify.resolvedHomepageUrl) {
      officialSources.push({
        label: `${cand.displayName || cand.name} CFP`,
        url: verify.cfpUrl,
      });
    }

    entriesToWrite.set(key, {
      key,
      fullName: cand.fullName || `${cand.displayName || cand.name} ${cand.year}`,
      location: cand.place || 'TBD',
      notificationDate: cand.notificationDate || 'TBD',
      originalTimezone: cand.paperDeadline.original.tzLabel,
      verifiedAbstractOriginal: cand.abstractDeadline,
      verifiedPaperOriginal: cand.paperDeadline,
      platform: verify.platform || 'Unverified',
      mandatoryAbstract:
        cand.abstractDeadline
          ? 'Yes'
          : verify.mandatoryAbstractHint || 'Unverified',
      abstractNotes: cand.abstractDeadline
        ? `Abstract deadline ${cand.abstractDeadline.gmt7.display} (${cand.abstractDeadline.original.tzLabel}).`
        : 'Check official CFP for abstract registration requirements.',
      workflow:
        cand.note ||
        `Discovered via ${cand.sourceName}. Verify full submission workflow on official CFP.`,
      pageLimit: verify.pageLimitHint || 'Unverified (check official CFP)',
      latexTemplate: verify.latexTemplateHint || 'Unverified (check official CFP)',
      blindPolicy: verify.blindPolicy || 'Unverified',
      supplementaryAndArtifacts: 'Unverified (check official CFP)',
      anonymizationPolicy:
        verify.blindPolicy === 'Double-Blind'
          ? 'Double-blind review detected on official page; verify exact anonymization checklist on CFP.'
          : 'Unverified (check official CFP)',
      homepageUrl: verify.resolvedHomepageUrl || cand.homepageUrl || null,
      cfpUrl: verify.cfpUrl || verify.resolvedHomepageUrl || cand.homepageUrl || null,
      submissionPortalUrl: verify.portalUrl || null,
      guidelinesUrl: verify.cfpUrl || verify.resolvedHomepageUrl || cand.homepageUrl || null,
      officialSources,
      lastVerified: verify.reachable ? verifiedDate : `${verifiedDate} (feed-only)`,
    });
  }

  const allSerialized = [
    ...Array.from(entriesToWrite.entries()).map(([k, v]) => [k, serializeCfpEntry(v)]),
    ...Array.from(preservedAutoKeys)
      .filter((k) => !entriesToWrite.has(k) && existingAutoBlocks.has(k))
      .map((k) => [k, existingAutoBlocks.get(k)]),
  ]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, block]) => block)
    .join('\n');

  const block =
    allSerialized.length > 0
      ? `${BEGIN_MARKER}\n${allSerialized}\n  ${END_MARKER}`
      : `${BEGIN_MARKER}\n  ${END_MARKER}`;

  const updatedContent =
    content.slice(0, startIdx) +
    block +
    content.slice(endIdx + END_MARKER.length);

  const changed = updatedContent !== content;
  if (changed) {
    fs.writeFileSync(cfpFilePath, updatedContent, 'utf-8');
  }

  return {
    changed,
    syncedKeys: Array.from(entriesToWrite.keys()),
  };
}
