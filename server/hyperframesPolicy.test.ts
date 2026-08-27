import { describe, expect, it } from "vitest";
import type { EditPlan } from "../shared/editPlan";
import { getHyperFramesLocalPlanError } from "./hyperframesPolicy";

function motionOnlyPlan(): EditPlan {
  return {
    version: "1.0",
    fps: 30,
    format: "1080x1920",
    durationMs: 4000,
    voiceover: { assetName: "motion-only", durationMs: 4000, transcript: "" },
    segments: [{
      id: "motion-title",
      kind: "title_card",
      timelineStartMs: 0,
      durationMs: 4000,
      source: null,
      caption: null,
      titleCard: { eyebrow: "FRAMEFLOW", headline: "LOCAL MOTION", treatment: "kinetic", compositionMode: "hyperframes" },
      voiceoverRange: null,
    }],
  };
}

describe("HyperFrames local rendering policy", () => {
  it("allows a pure HyperFrames motion-graphics plan", () => {
    expect(getHyperFramesLocalPlanError(motionOnlyPlan())).toBeNull();
  });

  it("keeps source-footage edits on Remotion and FFmpeg", () => {
    const plan = motionOnlyPlan();
    plan.segments.push({
      id: "source-shot",
      kind: "shot",
      timelineStartMs: 4000,
      durationMs: 1000,
      source: { assetId: "asset-1", label: "Footage", inMs: 0, outMs: 1000, url: "/manus-storage/source.mp4" },
      caption: null,
      titleCard: null,
      voiceoverRange: null,
    });
    expect(getHyperFramesLocalPlanError(plan)).toContain("footage");
  });
});
