import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  createReelsProject,
  createReelBatch,
  createFootageAsset,
  createVoiceoverAsset,
  createRenderJob,
  getProjectForUser,
  listProjectRenderJobs,
  listReelBatches,
  listFootageAssets,
  listReelsProjects,
  listVoiceoverAssets,
  updateReelsProject,
} from "../db";
import { protectedProcedure, router } from "../_core/trpc";
import {
  ANALYSIS_PROVIDERS,
  COMPOSITION_MODES,
  createDefaultEditPlan,
  editPlanSchema,
  serializeEditPlan,
} from "../../shared/editPlan";
import { storageCreateUploadUrl } from "../storage";

const projectIdInput = z.object({ id: z.number().int().positive() });
const editPlanInput = z.object({
  id: z.number().int().positive(),
  edl: editPlanSchema,
  analysisProvider: z.enum(ANALYSIS_PROVIDERS),
  compositionMode: z.enum(COMPOSITION_MODES),
});

export const reelsRouter = router({
  list: protectedProcedure.query(({ ctx }) => listReelsProjects(ctx.user.id)),

  get: protectedProcedure.input(projectIdInput).query(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.id, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return project;
  }),

  create: protectedProcedure
    .input(z.object({
      title: z.string().trim().min(2).max(160),
      analysisProvider: z.enum(ANALYSIS_PROVIDERS).default("gemini"),
      compositionMode: z.enum(COMPOSITION_MODES).default("remotion"),
    }))
    .mutation(async ({ ctx, input }) => {
      const plan = createDefaultEditPlan();
      return createReelsProject({
        userId: ctx.user.id,
        title: input.title,
        analysisProvider: input.analysisProvider,
        compositionMode: input.compositionMode,
        sourceCount: 3,
        voiceoverName: plan.voiceover.assetName,
        voiceoverDurationMs: plan.voiceover.durationMs,
        edlJson: serializeEditPlan(plan),
        timelineJson: JSON.stringify(plan.segments),
      });
    }),

  updateEditPlan: protectedProcedure.input(editPlanInput).mutation(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.id, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });

    return updateReelsProject(input.id, ctx.user.id, {
      status: "ready",
      analysisProvider: input.analysisProvider,
      compositionMode: input.compositionMode,
      voiceoverName: input.edl.voiceover.assetName,
      voiceoverDurationMs: input.edl.voiceover.durationMs,
      edlJson: serializeEditPlan(input.edl),
      timelineJson: JSON.stringify(input.edl.segments),
    });
  }),

  queueRender: protectedProcedure.input(projectIdInput).mutation(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.id, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    if (project.status !== "ready") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Save and approve a valid edit plan before rendering." });
    }
    const parsedPlan = editPlanSchema.safeParse(JSON.parse(project.edlJson));
    if (!parsedPlan.success) throw new TRPCError({ code: "BAD_REQUEST", message: "The stored EDL is invalid." });
    const invalidShot = parsedPlan.data.segments.find((segment) => segment.kind === "shot" && !segment.source?.url?.startsWith("/manus-storage/"));
    if (invalidShot) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `Assign uploaded footage to ${invalidShot.id} before rendering.` });
    }
    if (!parsedPlan.data.voiceover.url?.startsWith("/manus-storage/")) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Assign an uploaded voiceover or TTS asset before rendering." });
    }

    const job = await createRenderJob({
      projectId: project.id,
      userId: ctx.user.id,
      compositionMode: project.compositionMode,
      status: "queued",
      progress: 0,
      stage: "Queued for render worker",
    });
    await updateReelsProject(project.id, ctx.user.id, { status: "rendering" });
    return job;
  }),

  renderJobs: protectedProcedure.input(projectIdInput).query(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.id, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return listProjectRenderJobs(input.id, ctx.user.id);
  }),

  batches: protectedProcedure.input(projectIdInput).query(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.id, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return listReelBatches(input.id, ctx.user.id);
  }),

  createBatch: protectedProcedure.input(z.object({
    projectId: z.number().int().positive(),
    requestedCount: z.number().int().min(1).max(100),
    uniquenessThreshold: z.number().int().min(10).max(95).default(65),
  })).mutation(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.projectId, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return createReelBatch({
      userId: ctx.user.id,
      projectId: project.id,
      label: `Batch ${new Date().toISOString().slice(0, 10)}`,
      requestedCount: input.requestedCount,
      uniquenessThreshold: input.uniquenessThreshold,
      status: "planning",
      configurationJson: JSON.stringify({
        outputPreset: "mp4_9_16",
        voiceoverStrategy: "master_timeline",
        uniquenessDimensions: ["opening", "segments", "pacing", "narration"],
      }),
    });
  }),

  footage: protectedProcedure.input(projectIdInput).query(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.id, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return listFootageAssets(input.id, ctx.user.id);
  }),

  prepareFootageUpload: protectedProcedure.input(z.object({
    projectId: z.number().int().positive(),
    filename: z.string().trim().min(1).max(255),
    mimeType: z.string().regex(/^video\/[a-z0-9.+-]+$/i),
  })).mutation(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.projectId, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    const safeName = input.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    return storageCreateUploadUrl(`footage/${ctx.user.id}/${project.id}/${crypto.randomUUID()}-${safeName}`);
  }),

  registerFootage: protectedProcedure.input(z.object({
    projectId: z.number().int().positive(),
    filename: z.string().trim().min(1).max(255),
    storageKey: z.string().min(1).max(512),
    storageUrl: z.string().min(1).max(1024),
    durationMs: z.number().int().min(100).max(21_600_000),
    width: z.number().int().positive().max(16_384).optional(),
    height: z.number().int().positive().max(16_384).optional(),
    fps: z.number().int().positive().max(240).optional(),
  })).mutation(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.projectId, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    const asset = await createFootageAsset({
      userId: ctx.user.id, projectId: project.id, filename: input.filename, storageKey: input.storageKey,
      storageUrl: input.storageUrl, durationMs: input.durationMs, width: input.width, height: input.height, fps: input.fps,
      status: "uploaded",
    });
    await updateReelsProject(project.id, ctx.user.id, { sourceCount: project.sourceCount + 1 });
    return asset;
  }),

  voiceovers: protectedProcedure.input(projectIdInput).query(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.id, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return listVoiceoverAssets(input.id, ctx.user.id);
  }),

  prepareVoiceoverUpload: protectedProcedure.input(z.object({
    projectId: z.number().int().positive(),
    filename: z.string().trim().min(1).max(255),
    mimeType: z.string().regex(/^audio\/[a-z0-9.+-]+$/i),
  })).mutation(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.projectId, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    const safeName = input.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    return storageCreateUploadUrl(`voiceovers/${ctx.user.id}/${project.id}/${crypto.randomUUID()}-${safeName}`);
  }),

  registerVoiceover: protectedProcedure.input(z.object({
    projectId: z.number().int().positive(),
    label: z.string().trim().min(1).max(255),
    source: z.enum(["recorded", "uploaded", "tts"]),
    storageKey: z.string().min(1).max(512),
    storageUrl: z.string().min(1).max(1024),
    durationMs: z.number().int().min(100).max(7_200_000),
    language: z.string().trim().min(2).max(16).optional(),
  })).mutation(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.projectId, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    return createVoiceoverAsset({ ...input, userId: ctx.user.id, status: "uploaded" });
  }),
});
