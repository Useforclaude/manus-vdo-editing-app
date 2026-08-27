import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  createReelsProject,
  createRenderJob,
  getProjectForUser,
  listProjectRenderJobs,
  listReelsProjects,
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
});
