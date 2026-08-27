import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  claimNextRenderJob,
  completeRenderJob,
  failRenderJob,
  getLatestRenderWorker,
  getRenderJobForWorker,
  updateRenderProgress,
  upsertRenderWorker,
} from "../db";
import { storageCreateUploadUrl } from "../storage";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { isWorkerAuthorized, isWorkerSignatureValid } from "../workerAuth";

const workerIdentitySchema = z.object({
  workerSecret: z.string().min(1),
  workerId: z.string().regex(/^[a-zA-Z0-9_-]{8,96}$/),
});

const workerRegistrationSchema = workerIdentitySchema.extend({
  label: z.string().trim().min(2).max(128),
  version: z.string().trim().min(1).max(64),
  capabilities: z.array(z.enum(["remotion", "hyperframes", "ffmpeg"])).min(1).max(3),
});

function requireWorker(input: { workerSecret: string }) {
  if (!isWorkerAuthorized(input.workerSecret)) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Renderer worker authentication failed." });
  }
}

function requireSignedWorker(input: { workerSecret: string; timestamp: number; signature: string }, message: string) {
  requireWorker(input);
  if (Math.abs(Date.now() - input.timestamp) > 5 * 60 * 1000 || !isWorkerSignatureValid(message, input.signature)) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Renderer worker payload signature failed." });
  }
}

export const rendererRouter = router({
  handshake: publicProcedure.input(z.object({ workerSecret: z.string().min(1) })).mutation(({ input }) => {
    requireWorker(input);
    return { connected: true, serverTime: Date.now() } as const;
  }),

  heartbeat: publicProcedure.input(workerRegistrationSchema).mutation(async ({ input }) => {
    requireWorker(input);
    await upsertRenderWorker({
      workerId: input.workerId,
      label: input.label,
      version: input.version,
      capabilitiesJson: JSON.stringify(input.capabilities),
    });
    return { connected: true, serverTime: Date.now() } as const;
  }),

  claim: publicProcedure.input(workerIdentitySchema).mutation(async ({ input }) => {
    requireWorker(input);
    const job = await claimNextRenderJob(input.workerId);
    if (!job) return { job: null } as const;
    return {
      job: {
        id: job.job.id,
        projectId: job.project.id,
        title: job.project.title,
        compositionMode: job.job.compositionMode,
        outputPreset: job.project.outputPreset,
        edlJson: job.project.edlJson,
      },
    } as const;
  }),

  progress: publicProcedure.input(workerIdentitySchema.extend({
    jobId: z.number().int().positive(),
    progress: z.number().int().min(0).max(99),
    stage: z.string().trim().min(2).max(96),
    timestamp: z.number().int().positive(),
    signature: z.string().length(64),
  })).mutation(async ({ input }) => {
    requireSignedWorker(input, `progress:${input.workerId}:${input.jobId}:${input.progress}:${input.stage}:${input.timestamp}`);
    await updateRenderProgress(input.jobId, input.workerId, input.progress, input.stage);
    return { accepted: true } as const;
  }),

  createOutputUpload: publicProcedure.input(workerIdentitySchema.extend({
    jobId: z.number().int().positive(),
  })).mutation(async ({ input }) => {
    requireWorker(input);
    const job = await getRenderJobForWorker(input.jobId, input.workerId);
    if (!job) throw new TRPCError({ code: "NOT_FOUND", message: "Claimed render job not found." });
    return storageCreateUploadUrl(`render-output/${job.userId}/${job.projectId}/${job.id}.mp4`);
  }),

  complete: publicProcedure.input(workerIdentitySchema.extend({
    jobId: z.number().int().positive(),
    outputKey: z.string().min(1).max(512),
    outputUrl: z.string().min(1).max(1024),
    timestamp: z.number().int().positive(),
    signature: z.string().length(64),
  })).mutation(async ({ input }) => {
    requireSignedWorker(input, `complete:${input.workerId}:${input.jobId}:${input.outputKey}:${input.outputUrl}:${input.timestamp}`);
    const completed = await completeRenderJob(input.jobId, input.workerId, input.outputKey, input.outputUrl);
    if (!completed) throw new TRPCError({ code: "NOT_FOUND", message: "Claimed render job not found." });
    return { completed: true } as const;
  }),

  fail: publicProcedure.input(workerIdentitySchema.extend({
    jobId: z.number().int().positive(),
    errorMessage: z.string().trim().min(2).max(4000),
  })).mutation(async ({ input }) => {
    requireWorker(input);
    const failed = await failRenderJob(input.jobId, input.workerId, input.errorMessage);
    if (!failed) throw new TRPCError({ code: "NOT_FOUND", message: "Claimed render job not found." });
    return { failed: true } as const;
  }),

  status: protectedProcedure.query(async () => {
    const worker = await getLatestRenderWorker();
    if (!worker) return { online: false, label: null, lastSeenAt: null } as const;
    const online = Date.now() - worker.lastSeenAt.getTime() < 30_000;
    return { online, label: worker.label, lastSeenAt: worker.lastSeenAt } as const;
  }),
});
