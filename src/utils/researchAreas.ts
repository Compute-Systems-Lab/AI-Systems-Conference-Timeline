import { RESEARCH_AREAS, type ResearchAreaFilter } from '../types/conference';

const AREA_KEYWORDS: Record<ResearchAreaFilter, RegExp[]> = {
  'AI Agents': [/\bagent/i, /\bmulti-?agent/i, /\baamas\b/i, /\bplanning\b/i, /\bembodied ai/i],
  'LLM Serving': [/\bllm\b/i, /\bserving\b/i, /\bdisaggregated/i, /\bspeculative/i],
  'KV Cache': [/\bkv cache/i, /\bkv-cache/i],
  'GPU Kernels': [/\bgpu\b/i, /\bkernel/i, /\baccelerator/i],
  Scheduler: [/\bschedul/i, /\bresource allocation/i, /\bresource management/i, /\bplanning/i],
  'Inference Optimization': [
    /\binference\b/i,
    /\btest-time compute/i,
    /\bruntime\b/i,
    /\boptimization\b/i,
    /\bcompiler/i,
  ],
  'Distributed Systems': [
    /\bdistributed/i,
    /\bcloud\b/i,
    /\bmiddleware\b/i,
    /\boperating systems\b/i,
    /\bdependable\b/i,
    /\bfault tolerance/i,
    /\bnetworking\b/i,
    /\bdatacenter/i,
    /\bdata management/i,
  ],
  HPC: [/\bhpc\b/i, /\bsupercomput/i, /\bparallel/i, /\bcluster/i],
  Reasoning: [/\breasoning\b/i, /\bplanning\b/i, /\bconstraint programming/i],
  RAG: [/\brag\b/i, /\bretrieval\b/i, /\bvector db\b/i, /\bdocument\b/i],
};

/**
 * Maps raw Markdown topic tags + optional verified area overrides into the
 * standardized 10 research area filter buckets.
 */
export function inferResearchAreas(
  topics: string[],
  verifiedAreas?: ResearchAreaFilter[],
): ResearchAreaFilter[] {
  const matched = new Set<ResearchAreaFilter>(verifiedAreas ?? []);
  const combined = topics.join(' | ');

  for (const area of RESEARCH_AREAS) {
    const patterns = AREA_KEYWORDS[area];
    if (patterns.some((re) => re.test(combined))) {
      matched.add(area);
    }
  }

  return RESEARCH_AREAS.filter((area) => matched.has(area));
}
