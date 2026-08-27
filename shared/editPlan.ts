import { z } from "zod";

export const ANALYSIS_PROVIDERS = ["gemini", "claude", "gpt"] as const;
export const COMPOSITION_MODES = ["remotion", "hyperframes"] as const;

const sourceRangeSchema = z.object({
  assetId: z.string().min(1),
  label: z.string().min(1).max(120),
  inMs: z.number().int().min(0),
  outMs: z.number().int().positive(),
  url: z.string().min(1).max(1024).optional(),
}).refine((range) => range.outMs > range.inMs, {
  message: "Source out point must be after the in point.",
  path: ["outMs"],
});

const captionSchema = z.object({
  text: z.string().max(260),
  startMs: z.number().int().min(0),
  endMs: z.number().int().positive(),
  emphasis: z.enum(["none", "keyword", "impact"]).default("none"),
}).refine((caption) => caption.endMs > caption.startMs, {
  message: "Caption end must be after caption start.",
  path: ["endMs"],
});

const titleCardSchema = z.object({
  headline: z.string().min(1).max(100),
  eyebrow: z.string().max(80).optional(),
  treatment: z.enum(["clean-cut", "kinetic", "editorial"]),
  compositionMode: z.enum(COMPOSITION_MODES),
});

const voiceoverRangeSchema = z.object({
  startMs: z.number().int().min(0),
  endMs: z.number().int().positive(),
}).refine((range) => range.endMs > range.startMs, {
  message: "Voiceover end must be after voiceover start.",
  path: ["endMs"],
});

export const editSegmentSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["shot", "title_card"]),
  timelineStartMs: z.number().int().min(0),
  durationMs: z.number().int().positive(),
  source: sourceRangeSchema.nullable(),
  caption: captionSchema.nullable(),
  titleCard: titleCardSchema.nullable(),
  voiceoverRange: voiceoverRangeSchema.nullable().default(null),
}).superRefine((segment, ctx) => {
  if (segment.kind === "shot" && !segment.source) {
    ctx.addIssue({ code: "custom", message: "Shot segments need a source range.", path: ["source"] });
  }
  if (segment.kind === "title_card" && !segment.titleCard) {
    ctx.addIssue({ code: "custom", message: "Title-card segments need title-card instructions.", path: ["titleCard"] });
  }
});

export const editPlanSchema = z.object({
  version: z.literal("1.0"),
  fps: z.literal(30),
  format: z.literal("1080x1920"),
  durationMs: z.number().int().positive(),
  voiceover: z.object({
    assetName: z.string().min(1).max(255),
    assetId: z.string().min(1).max(96).optional(),
    url: z.string().min(1).max(1024).optional(),
    durationMs: z.number().int().positive(),
    transcript: z.string().max(5000),
  }),
  segments: z.array(editSegmentSchema).min(1).max(60),
}).superRefine((plan, ctx) => {
  const orderedSegments = [...plan.segments].sort((a, b) => a.timelineStartMs - b.timelineStartMs);
  orderedSegments.forEach((segment, index) => {
    const next = orderedSegments[index + 1];
    if (next && segment.timelineStartMs + segment.durationMs > next.timelineStartMs) {
      ctx.addIssue({
        code: "custom",
        message: "Timeline segments cannot overlap.",
        path: ["segments", index],
      });
    }
  });
});

export type EditPlan = z.infer<typeof editPlanSchema>;

export const createDefaultEditPlan = (): EditPlan => ({
  version: "1.0",
  fps: 30,
  format: "1080x1920",
  durationMs: 28000,
  voiceover: {
    assetName: "narration_master.wav",
    durationMs: 28000,
    transcript: "A small moment in the wild can carry the whole story.",
  },
  segments: [
    {
      id: "title-01",
      kind: "title_card",
      timelineStartMs: 0,
      durationMs: 1800,
      source: null,
      caption: null,
      titleCard: {
        eyebrow: "FIELD NOTE 04",
        headline: "A QUIET KIND OF WILD",
        treatment: "kinetic",
        compositionMode: "hyperframes",
      },
      voiceoverRange: null,
    },
    {
      id: "shot-01",
      kind: "shot",
      timelineStartMs: 1800,
      durationMs: 6200,
      source: { assetId: "shot-01", label: "Establishing / golden hour", inMs: 400, outMs: 6600 },
      caption: { text: "A small moment in the wild", startMs: 2000, endMs: 4800, emphasis: "keyword" },
      titleCard: null,
      voiceoverRange: { startMs: 1800, endMs: 8000 },
    },
    {
      id: "shot-02",
      kind: "shot",
      timelineStartMs: 8000,
      durationMs: 7800,
      source: { assetId: "shot-02", label: "Detail / slow movement", inMs: 1200, outMs: 9000 },
      caption: { text: "can carry the whole story.", startMs: 8500, endMs: 13200, emphasis: "impact" },
      titleCard: null,
      voiceoverRange: { startMs: 8000, endMs: 15800 },
    },
    {
      id: "shot-03",
      kind: "shot",
      timelineStartMs: 15800,
      durationMs: 12200,
      source: { assetId: "shot-03", label: "Closing / eye contact", inMs: 0, outMs: 12200 },
      caption: null,
      titleCard: null,
      voiceoverRange: { startMs: 15800, endMs: 28000 },
    },
  ],
});

export const serializeEditPlan = (plan: EditPlan) => JSON.stringify(plan, null, 2);
