import { z } from "zod";

export const footageAnalysisSchema = z.object({
  summary: z.string().min(1).max(600),
  tags: z.array(z.string().min(1).max(48)).max(12),
  segments: z.array(z.object({
    sourceStartMs: z.number().int().min(0),
    sourceEndMs: z.number().int().positive(),
    subject: z.string().min(1).max(128),
    action: z.string().min(1).max(128),
    camera: z.string().min(1).max(128),
    shotType: z.string().min(1).max(64),
    mood: z.string().min(1).max(96),
    environment: z.string().min(1).max(128),
    qualityScore: z.number().int().min(1).max(100),
  })).min(1).max(16),
});

export type FootageAnalysis = z.infer<typeof footageAnalysisSchema>;

export function normalizeFootageAnalysis(analysis: FootageAnalysis, sourceDurationMs: number): FootageAnalysis {
  const segments = analysis.segments
    .map((segment) => ({
      ...segment,
      sourceStartMs: Math.min(segment.sourceStartMs, Math.max(0, sourceDurationMs - 200)),
      sourceEndMs: Math.min(segment.sourceEndMs, sourceDurationMs),
    }))
    .filter((segment) => segment.sourceEndMs - segment.sourceStartMs >= 400)
    .sort((a, b) => a.sourceStartMs - b.sourceStartMs);
  if (!segments.length) throw new Error("AI analysis did not return usable source ranges.");
  return { ...analysis, segments };
}

export const footageAnalysisResponseSchema = {
  name: "footage_analysis",
  strict: true,
  schema: {
    type: "object",
    properties: {
      summary: { type: "string" },
      tags: { type: "array", items: { type: "string" } },
      segments: {
        type: "array",
        items: {
          type: "object",
          properties: {
            sourceStartMs: { type: "integer" }, sourceEndMs: { type: "integer" }, subject: { type: "string" },
            action: { type: "string" }, camera: { type: "string" }, shotType: { type: "string" },
            mood: { type: "string" }, environment: { type: "string" }, qualityScore: { type: "integer" },
          },
          required: ["sourceStartMs", "sourceEndMs", "subject", "action", "camera", "shotType", "mood", "environment", "qualityScore"],
          additionalProperties: false,
        },
      },
    },
    required: ["summary", "tags", "segments"],
    additionalProperties: false,
  },
} as const;
