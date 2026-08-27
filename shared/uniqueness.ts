export type PlanFingerprint = {
  segmentIds: string[];
  openingId: string | null;
  durationMs: number;
  narration: string;
};

export type SimilarityBreakdown = {
  segmentOverlap: number;
  openingSimilarity: number;
  pacingSimilarity: number;
  narrationSimilarity: number;
  overallSimilarity: number;
};

function normalizedTokens(text: string) {
  return new Set(text.toLowerCase().split(/[^a-z0-9ก-๙]+/i).filter(Boolean));
}

function jaccard(left: Iterable<string>, right: Iterable<string>) {
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  const union = new Set(Array.from(leftSet).concat(Array.from(rightSet)));
  if (union.size === 0) return 0;
  let intersection = 0;
  leftSet.forEach((value) => { if (rightSet.has(value)) intersection += 1; });
  return (intersection / union.size) * 100;
}

export function fingerprintPlan(plan: { durationMs: number; voiceover: { transcript: string }; segments: Array<{ source: { assetId: string; inMs?: number; outMs?: number } | null }> }): PlanFingerprint {
  const segmentIds = plan.segments.flatMap((segment) => segment.source?.assetId ? [`${segment.source.assetId}:${segment.source.inMs ?? 0}-${segment.source.outMs ?? 0}`] : []);
  return {
    segmentIds,
    openingId: segmentIds[0] ?? null,
    durationMs: plan.durationMs,
    narration: plan.voiceover.transcript,
  };
}

export function scoreSimilarity(candidate: PlanFingerprint, existing: PlanFingerprint): SimilarityBreakdown {
  const segmentOverlap = jaccard(candidate.segmentIds, existing.segmentIds);
  const openingSimilarity = candidate.openingId && candidate.openingId === existing.openingId ? 100 : 0;
  const maxDuration = Math.max(candidate.durationMs, existing.durationMs, 1);
  const pacingSimilarity = Math.max(0, 100 - (Math.abs(candidate.durationMs - existing.durationMs) / maxDuration) * 100);
  const narrationSimilarity = jaccard(normalizedTokens(candidate.narration), normalizedTokens(existing.narration));
  const overallSimilarity = Math.round(segmentOverlap * 0.45 + openingSimilarity * 0.25 + pacingSimilarity * 0.2 + narrationSimilarity * 0.1);
  return { segmentOverlap, openingSimilarity, pacingSimilarity, narrationSimilarity, overallSimilarity };
}

export function evaluateUniqueness(candidate: PlanFingerprint, existingPlans: PlanFingerprint[], maximumSimilarity = 65) {
  const comparisons = existingPlans.map((existing) => scoreSimilarity(candidate, existing));
  const worstSimilarity = comparisons.reduce((highest, comparison) => Math.max(highest, comparison.overallSimilarity), 0);
  return {
    accepted: worstSimilarity < maximumSimilarity,
    worstSimilarity,
    comparisons,
  };
}
