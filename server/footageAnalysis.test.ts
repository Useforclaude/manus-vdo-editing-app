import { describe, expect, it } from "vitest";
import { normalizeFootageAnalysis, type FootageAnalysis } from "./footageAnalysis";

const analysis: FootageAnalysis = { summary: "A lion looks toward camera.", tags: ["lion"], segments: [{ sourceStartMs: 0, sourceEndMs: 4200, subject: "lion", action: "looks", camera: "static", shotType: "medium", mood: "calm", environment: "grassland", qualityScore: 82 }] };

describe("normalizeFootageAnalysis", () => {
  it("clamps an AI source range to the known media duration", () => {
    const result = normalizeFootageAnalysis({ ...analysis, segments: [{ ...analysis.segments[0]!, sourceEndMs: 9000 }] }, 5000);
    expect(result.segments[0]).toMatchObject({ sourceStartMs: 0, sourceEndMs: 5000 });
  });

  it("rejects analysis that leaves no usable footage interval", () => {
    expect(() => normalizeFootageAnalysis({ ...analysis, segments: [{ ...analysis.segments[0]!, sourceStartMs: 4900, sourceEndMs: 5000 }] }, 5000)).toThrow("usable source ranges");
  });
});
