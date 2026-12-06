const USER_AGENT =
  'AI-Systems-Conference-Timeline-Bot/1.0 (+https://github.com/Compute-Systems-Lab/AI-Systems-Conference-Timeline)';
const REQUEST_TIMEOUT_MS = 8000;
const MIN_HOST_DELAY_MS = 350;
const GITHUB_HOST_DELAY_MS = 80;

const robotsCache = new Map();
const lastHostRequestMs = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function rateLimitHost(hostname) {
  const minDelay =
    hostname === 'raw.githubusercontent.com' || hostname === 'api.github.com'
      ? GITHUB_HOST_DELAY_MS
      : MIN_HOST_DELAY_MS;
  const now = Date.now();
  const last = lastHostRequestMs.get(hostname) ?? 0;
  const wait = minDelay - (now - last);
  if (wait > 0) {
    await sleep(wait);
  }
  lastHostRequestMs.set(hostname, Date.now());
}

export async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx;
      idx += 1;
      results[current] = await fn(items[current], current);
    }
  }
  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(1, items.length)) },
    () => worker(),
  );
  await Promise.all(workers);
  return results;
}

export async function politeFetch(url, options = {}) {
  const parsed = new URL(url);
  await rateLimitHost(parsed.hostname);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/json,text/plain,*/*',
        ...(options.headers ?? {}),
      },
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

function parseRobotsDisallow(robotsText) {
  const disallowed = [];
  let applies = false;
  for (const rawLine of robotsText.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const [keyRaw, ...rest] = line.split(':');
    if (!keyRaw || rest.length === 0) continue;
    const key = keyRaw.trim().toLowerCase();
    const val = rest.join(':').trim();
    if (key === 'user-agent') {
      applies =
        val === '*' ||
        val.toLowerCase().includes('ai-systems-conference-timeline');
    } else if (key === 'disallow' && applies && val) {
      disallowed.push(val);
    }
  }
  return disallowed;
}

export async function isAllowedByRobots(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    const origin = parsed.origin;
    let disallows = robotsCache.get(origin);
    if (!disallows) {
      try {
        const res = await politeFetch(`${origin}/robots.txt`);
        if (res.ok) {
          const text = await res.text();
          disallows = parseRobotsDisallow(text);
        } else {
          disallows = [];
        }
      } catch {
        disallows = [];
      }
      robotsCache.set(origin, disallows);
    }
    const pathAndQuery = `${parsed.pathname}${parsed.search}`;
    return !disallows.some((rule) => rule === '/' || pathAndQuery.startsWith(rule));
  } catch {
    return false;
  }
}

function stripHtmlTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectPlatformFromTextAndLinks(html) {
  const patterns = [
    { name: 'HotCRP', re: /https?:\/\/[a-z0-9.-]*hotcrp\.com[^\s"'<>]*/i },
    { name: 'OpenReview', re: /https?:\/\/openreview\.net[^\s"'<>]*/i },
    { name: 'EasyChair', re: /https?:\/\/easychair\.org[^\s"'<>]*/i },
    { name: 'CMT', re: /https?:\/\/cmt3\.research\.microsoft\.com[^\s"'<>]*/i },
    { name: 'PCS', re: /https?:\/\/new\.precisionconference\.com[^\s"'<>]*/i },
    { name: 'ChairingTool', re: /https?:\/\/chairingtool\.com[^\s"'<>]*/i },
    { name: 'PaperPlaza', re: /https?:\/\/ras\.papercept\.net[^\s"'<>]*/i },
  ];

  for (const p of patterns) {
    const m = html.match(p.re);
    if (m) {
      return { platform: p.name, portalUrl: m[0].replace(/[),.]+$/, '') };
    }
  }

  const text = stripHtmlTags(html);
  if (/\bhotcrp\b/i.test(text)) return { platform: 'HotCRP', portalUrl: null };
  if (/\bacl rolling review\b|\bARR\b/.test(text))
    return { platform: 'ARR / OpenReview', portalUrl: null };
  if (/\bopenreview\b/i.test(text)) return { platform: 'OpenReview', portalUrl: null };
  if (/\beasychair\b/i.test(text)) return { platform: 'EasyChair', portalUrl: null };
  if (/\bmicrosoft cmt\b|\bcmt3\b/i.test(text)) return { platform: 'CMT', portalUrl: null };
  return { platform: null, portalUrl: null };
}

function findCfpLink(html, baseUrl) {
  const linkRe = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const candidates = [];
  let match;
  while ((match = linkRe.exec(html)) !== null) {
    const href = match[1];
    const label = stripHtmlTags(match[2]).toLowerCase();
    const combined = `${href} ${label}`;
    if (
      /call[-_ ]?for[-_ ]?papers|\bcfp\b|important[-_ ]?dates|calls\/main|calls\/papers|submit/i.test(
        combined,
      ) &&
      !href.startsWith('#') &&
      !href.startsWith('mailto:')
    ) {
      try {
        const resolved = new URL(href, baseUrl).toString();
        let score = 0;
        if (/calls\/main|call-for-papers|important[-_ ]?dates/i.test(combined)) score += 10;
        if (/research|main/i.test(combined)) score += 5;
        if (/demo|demonstration|workshop|tutorial|doctoral|student|poster/i.test(combined))
          score -= 10;
        candidates.push({ resolved, score });
      } catch {
        continue;
      }
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].resolved;
}

/**
 * Fetches an official conference homepage/CFP (respecting robots.txt and rate limits)
 * and extracts only explicitly observable CFP details without fabricating anything.
 */
export async function verifyOfficialCfp(homepageUrl, options = {}) {
  const { skipHtmlFetch = false } = options;
  if (!homepageUrl || skipHtmlFetch) {
    return {
      reachable: false,
      resolvedHomepageUrl: homepageUrl ?? null,
      cfpUrl: null,
      platform: null,
      portalUrl: null,
      blindPolicy: null,
      pageLimitHint: null,
      latexTemplateHint: null,
      mandatoryAbstractHint: null,
      robotsBlocked: false,
    };
  }

  const allowed = await isAllowedByRobots(homepageUrl);
  if (!allowed) {
    return {
      reachable: false,
      resolvedHomepageUrl: homepageUrl,
      cfpUrl: null,
      platform: null,
      portalUrl: null,
      blindPolicy: null,
      pageLimitHint: null,
      latexTemplateHint: null,
      mandatoryAbstractHint: null,
      robotsBlocked: true,
    };
  }

  try {
    const res = await politeFetch(homepageUrl);
    if (!res.ok) {
      return {
        reachable: false,
        resolvedHomepageUrl: homepageUrl,
        cfpUrl: null,
        platform: null,
        portalUrl: null,
        blindPolicy: null,
        pageLimitHint: null,
        latexTemplateHint: null,
        mandatoryAbstractHint: null,
        robotsBlocked: false,
      };
    }

    const resolvedHomepageUrl = res.url || homepageUrl;
    const html = await res.text();
    let combinedHtml = html;
    const cfpUrl = findCfpLink(html, resolvedHomepageUrl);

    if (cfpUrl && cfpUrl !== resolvedHomepageUrl && (await isAllowedByRobots(cfpUrl))) {
      try {
        const cfpRes = await politeFetch(cfpUrl);
        if (cfpRes.ok) {
          combinedHtml += '\n' + (await cfpRes.text());
        }
      } catch {
        // Keep homepage HTML if CFP subpage fails
      }
    }

    const plain = stripHtmlTags(combinedHtml);
    const { platform, portalUrl } = detectPlatformFromTextAndLinks(combinedHtml);

    let blindPolicy = null;
    if (/double[- ]blind|double[- ]anonymous|dual[- ]anonymous/i.test(plain)) {
      blindPolicy = 'Double-Blind';
    } else if (/single[- ]blind|single[- ]anonymous/i.test(plain)) {
      blindPolicy = 'Single-Blind';
    }

    let pageLimitHint = null;
    const pageMatch = plain.match(
      /(?:up to|at most|maximum(?: of)?|limit(?:ed)? to)\s+(\d{1,2})\s+pages?[^.]{0,80}/i,
    );
    if (pageMatch) {
      pageLimitHint = pageMatch[0].trim();
    }

    let latexTemplateHint = null;
    if (/\bacmart\b|\bsigconf\b|\bsigplan\b/i.test(plain)) {
      latexTemplateHint = 'ACM acmart template (verify exact option on CFP)';
    } else if (/\bIEEEtran\b|IEEE conference template/i.test(plain)) {
      latexTemplateHint = 'IEEE Conference Template';
    } else if (/\bLNCS\b|Lecture Notes in Computer Science/i.test(plain)) {
      latexTemplateHint = 'Springer LNCS template';
    } else if (/\bicml\d{4}\.sty\b|\bacl\.sty\b|\biclr\d{4}\b/i.test(plain)) {
      latexTemplateHint = 'Conference official LaTeX style';
    }

    let mandatoryAbstractHint = null;
    if (/abstract registration (?:is )?mandatory|mandatory abstract/i.test(plain)) {
      mandatoryAbstractHint = 'Yes';
    }

    return {
      reachable: true,
      resolvedHomepageUrl,
      cfpUrl: cfpUrl ?? resolvedHomepageUrl,
      platform,
      portalUrl,
      blindPolicy,
      pageLimitHint,
      latexTemplateHint,
      mandatoryAbstractHint,
      robotsBlocked: false,
    };
  } catch {
    return {
      reachable: false,
      resolvedHomepageUrl: homepageUrl,
      cfpUrl: null,
      platform: null,
      portalUrl: null,
      blindPolicy: null,
      pageLimitHint: null,
      latexTemplateHint: null,
      mandatoryAbstractHint: null,
      robotsBlocked: false,
    };
  }
}
