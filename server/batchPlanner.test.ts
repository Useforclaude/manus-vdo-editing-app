import { describe, expect, it } from "vitest";
import { buildCandidateEditPlan } from "../shared/batchPlanner";
import { createDefaultEditPlan } from "../shared/editPlan";
import { fingerprintPlan } from "../shared/uniqueness";

describe("batch candidate planner", () => {
  it("binds analyzed source ranges into shot segments while keeping a valid vertical edit plan", () => {
    const plan = buildCandidateEditPlan(createDefaultEditPlan(), [
      { id: 1, footageId: 101, sourceStartMs: 100, sourceEndMs: 8000, durationMs: 7900, filename: "fox.mp4", storageUrl: "/manus-storage/fox.mp4", subject: "fox", action: "walking", qualityScore: 92 },
      { id: 2, footageId: 102, sourceStartMs: 500, sourceEndMs: 10000, durationMs: 9500, filename: "owl.mp4", storageUrl: "/manus-storage/owl.mp4", subject: "owl", action: "turning", qualityScore: 88 },
      { id: 3, footageId: 103, sourceStartMs: 0, sourceEndMs: 14000, durationMs: 14000, filename: "deer.mp4", storageUrl: "/manus-storage/deer.mp4", subject: "deer", action: "looking", qualityScore: 86 },
    ], 3);
    const shots = plan.segments.filter((segment) => segment.kind === "shot");
    expect(plan.format).toBe("1080x1920");
    expect(shots.every((shot) => shot.source?.url.startsWith("/manus-storage/"))).toBe(true);
    expect(shots.every((shot) => shot.voiceoverRange?.endMs && shot.voiceoverRange.endMs <= plan.voiceover.durationMs)).toBe(true);
    expect(new Set(fingerprintPlan(plan).segmentIds).size).toBe(shots.length);
  });
});
