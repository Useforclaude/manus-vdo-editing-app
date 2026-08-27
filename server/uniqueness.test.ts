import { describe, expect, it } from "vitest";
import { evaluateUniqueness, scoreSimilarity, type PlanFingerprint } from "../shared/uniqueness";

const original: PlanFingerprint = {
  segmentIds: ["lion-walk", "lion-close", "goat-run", "cliff-escape"],
  openingId: "lion-walk",
  durationMs: 28000,
  narration: "The leopard notices a mountain goat and begins to approach.",
};

describe("uniqueness engine", () => {
  it("rejects an edit plan that repeats the same opening, clips, pacing and narration", () => {
    const result = evaluateUniqueness({ ...original }, [original], 65);
    expect(result.accepted).toBe(false);
    expect(result.worstSimilarity).toBeGreaterThanOrEqual(65);
  });

  it("accepts a materially different edit plan", () => {
    const candidate: PlanFingerprint = {
      segmentIds: ["eagle-wide", "eagle-dive", "river-close", "sunset-wide"],
      openingId: "eagle-wide",
      durationMs: 18000,
      narration: "At first light, an eagle reads the wind above the river.",
    };
    const result = evaluateUniqueness(candidate, [original], 65);
    expect(result.accepted).toBe(true);
    expect(result.worstSimilarity).toBeLessThan(65);
  });

  it("weights opening repetition more heavily than non-opening overlap", () => {
    const sameOpening = scoreSimilarity({ ...original, segmentIds: ["lion-walk", "new-b", "new-c"] }, original);
    const differentOpening = scoreSimilarity({ ...original, segmentIds: ["new-a", "lion-close", "new-c"] , openingId: "new-a" }, original);
    expect(sameOpening.overallSimilarity).toBeGreaterThan(differentOpening.overallSimilarity);
  });
});
