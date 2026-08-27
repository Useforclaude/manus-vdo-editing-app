import type { EditPlan } from "../shared/editPlan";
import { evaluateUniqueness, fingerprintPlan } from "../shared/uniqueness";

export type QualityIssue = {
  code: string;
  message: string;
  severity: "error" | "warning";
};

export function getRenderQualityIssues(plan: EditPlan): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const ordered = [...plan.segments].sort((a, b) => a.timelineStartMs - b.timelineStartMs);
  const first = ordered[0];
  const last = ordered.at(-1);

  if (first && first.timelineStartMs !== 0) {
    issues.push({ code: "timeline_start", severity: "error", message: "Timeline must start at 00:00 to avoid a black opening." });
  }
  if (last && last.timelineStartMs + last.durationMs !== plan.durationMs) {
    issues.push({ code: "timeline_coverage", severity: "error", message: "Timeline must end exactly at the planned output duration." });
  }
  if (plan.voiceover.url && plan.voiceover.durationMs < plan.durationMs) {
    issues.push({ code: "voiceover_short", severity: "error", message: "Master voiceover is shorter than the planned video duration." });
  }

  for (const segment of ordered) {
    const segmentEnd = segment.timelineStartMs + segment.durationMs;
    if (segment.kind === "shot" && segment.source && segment.source.outMs - segment.source.inMs < segment.durationMs) {
      issues.push({ code: "source_range_short", severity: "error", message: `Source range for ${segment.id} is shorter than its timeline duration.` });
    }
    if (segment.caption && (segment.caption.startMs < segment.timelineStartMs || segment.caption.endMs > segmentEnd)) {
      issues.push({ code: "caption_out_of_segment", severity: "error", message: `Caption for ${segment.id} falls outside the active visual segment.` });
    }
    if (segment.caption && segment.caption.endMs - segment.caption.startMs > 6000) {
      issues.push({ code: "caption_long", severity: "warning", message: `Caption for ${segment.id} stays on screen for more than six seconds.` });
    }
    if (segment.voiceoverRange && (segment.voiceoverRange.startMs < 0 || segment.voiceoverRange.endMs > plan.voiceover.durationMs)) {
      issues.push({ code: "voiceover_range", severity: "error", message: `Voiceover range for ${segment.id} exceeds the master audio duration.` });
    }
  }
  return issues;
}

export function getRenderQualityError(plan: EditPlan) {
  return getRenderQualityIssues(plan).find((issue) => issue.severity === "error")?.message ?? null;
}

export function getFinalDuplicateError(plan: EditPlan, existingPlans: EditPlan[], maximumSimilarity = 65) {
  const existingFingerprints = existingPlans.map(fingerprintPlan);
  const uniqueness = evaluateUniqueness(fingerprintPlan(plan), existingFingerprints, maximumSimilarity);
  if (uniqueness.accepted) return null;
  return `Final duplicate gate blocked this EDL: ${uniqueness.worstSimilarity}% similarity exceeds the ${maximumSimilarity}% threshold.`;
}
