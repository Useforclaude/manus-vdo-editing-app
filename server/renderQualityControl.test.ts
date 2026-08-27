import { describe, expect, it } from "vitest";
import { createDefaultEditPlan } from "../shared/editPlan";
import { getFinalDuplicateError, getRenderQualityError, getRenderQualityIssues } from "./renderQualityControl";

describe("render quality control", () => {
  it("accepts the default contiguous EDL", () => {
    expect(getRenderQualityError(createDefaultEditPlan())).toBeNull();
  });

  it("rejects a source range that is shorter than its shot", () => {
    const plan = createDefaultEditPlan();
    const shot = plan.segments.find((segment) => segment.kind === "shot");
    if (!shot?.source) throw new Error("test fixture must include a source shot");
    shot.source.outMs = shot.source.inMs + 300;
    expect(getRenderQualityError(plan)).toContain("Source range");
  });

  it("rejects a caption that runs past its segment", () => {
    const plan = createDefaultEditPlan();
    const shot = plan.segments.find((segment) => segment.caption);
    if (!shot?.caption) throw new Error("test fixture must include a caption");
    shot.caption.endMs = shot.timelineStartMs + shot.durationMs + 1;
    expect(getRenderQualityError(plan)).toContain("Caption");
  });

  it("keeps an overlong caption as a non-blocking review warning", () => {
    const plan = createDefaultEditPlan();
    const shot = plan.segments.find((segment) => segment.caption);
    if (!shot?.caption) throw new Error("test fixture must include a caption");
    shot.caption.startMs = shot.timelineStartMs;
    shot.caption.endMs = shot.timelineStartMs + Math.min(shot.durationMs, 6200);
    expect(getRenderQualityIssues(plan).some((issue) => issue.code === "caption_long" && issue.severity === "warning")).toBe(true);
  });

  it("blocks a final render plan that duplicates a previously accepted candidate", () => {
    const plan = createDefaultEditPlan();
    expect(getFinalDuplicateError(plan, [createDefaultEditPlan()], 65)).toContain("duplicate gate blocked");
  });

  it("allows a materially different source-footage plan through the final duplicate gate", () => {
    const existing = createDefaultEditPlan();
    const candidate = createDefaultEditPlan();
    candidate.voiceover.transcript = "A different story about a different location.";
    candidate.segments.filter((segment) => segment.kind === "shot").forEach((segment, index) => {
      if (segment.source) segment.source.assetId = `different-asset-${index}`;
    });
    expect(getFinalDuplicateError(candidate, [existing], 65)).toBeNull();
  });
});
