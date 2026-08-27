import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  createReelsProject,
  createReelBatch,
  createFootageAsset,
  createAiProviderConfig,
  createBatchEditPlans,
  getAiProviderConfigWithSecret,
  getFootageAssetForUser,
  createVoiceoverAsset,
  createRenderJob,
  getProjectForUser,
  getReelBatchForUser,
  listBatchEditPlans,
  listProjectRenderJobs,
  listReelBatches,
  listFootageAssets,
  listAnalyzedFootageSegments,
  listExistingBatchPlans,
  listReelsProjects,
  listVoiceoverAssets,
  listAiProviderConfigs,
  saveFootageAnalysis,
  completeBatchPlanning,
  updateBatchEditPlan,
  updateAiProviderConfigStatus,
  updateReelsProject,
} from "../db";
import { protectedProcedure, router } from "../_core/trpc";
import { getHyperFramesLocalPlanError } from "../hyperframesPolicy";
import { getFinalDuplicateError, getRenderQualityError } from "../renderQualityControl";
import {
  ANALYSIS_PROVIDERS,
  COMPOSITION_MODES,
  createDefaultEditPlan,
  editPlanSchema,
  serializeEditPlan,
} from "../../shared/editPlan";
import { buildCandidateEditPlan } from "../../shared/batchPlanner";
import { evaluateUniqueness, fingerprintPlan } from "../../shared/uniqueness";
import { storageCreateUploadUrl } from "../storage";
import { invokeLLM, listLLMModels } from "../_core/llm";
import { footageAnalysisResponseSchema, footageAnalysisSchema, normalizeFootageAnalysis } from "../footageAnalysis";
import { decryptProviderSecret, encryptProviderSecret } from "../providerConfigCrypto";
import { createOpenRouterAuthorization, setOpenRouterOAuthCookie } from "../openRouterOAuth";
import { probeOpenAICompatibleProvider } from "../providerProbe";
import { createExternalCreativeBrief } from "../externalPlanner";

const projectIdInput = z.object({ id: z.number().int().positive() });
const editPlanInput = z.object({
  id: z.number().int().positive(),
  edl: editPlanSchema,
  analysisProvider: z.enum(ANALYSIS_PROVIDERS),
  compositionMode: z.enum(COMPOSITION_MODES),
});

export const reelsRouter = router({
  list: protectedProcedure.query(({ ctx }) => listReelsProjects(ctx.user.id)),

  aiProviders: protectedProcedure.query(() => [
    { id: "builtin", ready: true },
    { id: "openai", ready: Boolean(process.env.OPENAI_API_KEY) },
    { id: "anthropic", ready: Boolean(process.env.ANTHROPIC_API_KEY) },
    { id: "google", ready: Boolean(process.env.GOOGLE_API_KEY) },
    { id: "mcp", ready: false },
  ]),

  providerConfigs: protectedProcedure.query(({ ctx }) => listAiProviderConfigs(ctx.user.id)),

  startOpenRouterOAuth: protectedProcedure.mutation(({ ctx }) => {
    const connection = createOpenRouterAuthorization(ctx.req, ctx.user.id);
    setOpenRouterOAuthCookie(ctx.res, connection.cookie);
    return { authorizeUrl: connection.authorizeUrl };
  }),

  createProviderConfig: protectedProcedure.input(z.object({
    displayName: z.string().trim().min(2).max(120),
    adapterType: z.enum(["openai_compatible", "oauth", "local_bridge", "mcp"]),
    protocol: z.enum(["openai", "anthropic", "custom"]).default("openai"),
    baseUrl: z.string().url().max(1024).optional(),
    models: z.array(z.object({ id: z.string().trim().min(1).max(160), label: z.string().trim().min(1).max(160) })).max(20).default([]),
    apiKey: z.string().trim().min(1).max(2048).optional(),
    headers: z.record(z.string(), z.string().trim().min(1).max(1024)).default({}),
  })).mutation(async ({ ctx, input }) => {
    const hasCredential = Boolean(input.apiKey || Object.keys(input.headers).length);
    const status = input.adapterType === "oauth" ? "requires_oauth" : input.adapterType === "local_bridge" || input.adapterType === "mcp" ? "requires_bridge" : hasCredential ? "ready" : "draft";
    const credential = input.apiKey || Object.keys(input.headers).length ? encryptProviderSecret(JSON.stringify({ apiKey: input.apiKey ?? "", headers: input.headers })) : undefined;
    return createAiProviderConfig({
      userId: ctx.user.id, displayName: input.displayName, adapterType: input.adapterType,
      protocol: input.protocol, baseUrl: input.baseUrl, credentialCiphertext: credential, modelsJson: JSON.stringify(input.models), status,
    });
  }),

  verifyProviderConfig: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const config = await getAiProviderConfigWithSecret(input.id, ctx.user.id);
    if (!config) throw new TRPCError({ code: "NOT_FOUND", message: "Provider configuration not found." });
    if (config.adapterType !== "openai_compatible" || !config.baseUrl || !config.credentialCiphertext) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Only API providers with an endpoint and credential can be verified here." });
    try {
      const credential = JSON.parse(decryptProviderSecret(config.credentialCiphertext)) as { apiKey?: string; headers?: Record<string, string> };
      const models = await probeOpenAICompatibleProvider(config.baseUrl, { apiKey: credential.apiKey ?? "", headers: credential.headers ?? {} });
      await updateAiProviderConfigStatus(config.id, ctx.user.id, "ready");
      return { ready: true, models };
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 500) : "Connection test failed.";
      await updateAiProviderConfigStatus(config.id, ctx.user.id, "error", message);
      throw new TRPCError({ code: "BAD_GATEWAY", message });
    }
  }),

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
    const qualityError = getRenderQualityError(parsedPlan.data);
    if (qualityError) throw new TRPCError({ code: "BAD_REQUEST", message: qualityError });
    const storedCandidates = await listExistingBatchPlans(project.id, ctx.user.id);
    const existingPlans = storedCandidates.flatMap((candidate) => {
      if (candidate.editPlanJson === project.edlJson) return [];
      const parsed = editPlanSchema.safeParse(JSON.parse(candidate.editPlanJson));
      return parsed.success ? [parsed.data] : [];
    });
    const duplicateError = getFinalDuplicateError(parsedPlan.data, existingPlans);
    if (duplicateError) throw new TRPCError({ code: "BAD_REQUEST", message: duplicateError });
    if (project.compositionMode === "hyperframes") {
      const policyError = getHyperFramesLocalPlanError(parsedPlan.data);
      if (policyError) throw new TRPCError({ code: "BAD_REQUEST", message: policyError });
    } else {
      const invalidShot = parsedPlan.data.segments.find((segment) => segment.kind === "shot" && !segment.source?.url?.startsWith("/manus-storage/"));
      if (invalidShot) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `Assign uploaded footage to ${invalidShot.id} before rendering.` });
      }
      if (!parsedPlan.data.voiceover.url?.startsWith("/manus-storage/")) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Assign an uploaded voiceover or TTS asset before rendering." });
      }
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

  planBatchCandidates: protectedProcedure.input(z.object({
    projectId: z.number().int().positive(),
    batchId: z.number().int().positive(),
    providerConfigId: z.number().int().positive().optional(),
  })).mutation(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.projectId, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    const batch = await getReelBatchForUser(input.batchId, project.id, ctx.user.id);
    if (!batch) throw new TRPCError({ code: "NOT_FOUND", message: "Batch not found." });
    const sourceSegments = await listAnalyzedFootageSegments(project.id, ctx.user.id);
    if (!sourceSegments.length) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Analyze at least one footage file before generating batch candidates." });
    const baseResult = editPlanSchema.safeParse(JSON.parse(project.edlJson));
    if (!baseResult.success) throw new TRPCError({ code: "BAD_REQUEST", message: "The project EDL must be valid before batch planning." });
    const existingRows = await listExistingBatchPlans(project.id, ctx.user.id);
    let creativeBrief: Awaited<ReturnType<typeof createExternalCreativeBrief>> | undefined;
    if (input.providerConfigId) {
      const providerConfig = await getAiProviderConfigWithSecret(input.providerConfigId, ctx.user.id);
      if (!providerConfig) throw new TRPCError({ code: "NOT_FOUND", message: "Selected AI provider configuration was not found." });
      try {
        creativeBrief = await createExternalCreativeBrief(providerConfig, {
          transcript: baseResult.data.voiceover.transcript,
          sourceSummaries: sourceSegments.slice(0, 24).map((segment) => `${segment.subject || "subject"}: ${segment.action || "moment"}, ${segment.shotType || "shot"}, quality ${segment.qualityScore}`),
          count: batch.requestedCount,
        });
      } catch (error) {
        throw new TRPCError({ code: "BAD_GATEWAY", message: error instanceof Error ? error.message : "External AI planner failed." });
      }
    }
    const existingFingerprints = existingRows.flatMap((row) => {
      const parsed = editPlanSchema.safeParse(JSON.parse(row.editPlanJson));
      return parsed.success ? [fingerprintPlan(parsed.data)] : [];
    });
    const accepted: Array<{ plan: typeof baseResult.data; sequenceNumber: number; similarityScore: number; signature: string; opening: string }> = [];
    const attempts = Math.min(500, batch.requestedCount * 8);
    for (let attempt = 1; attempt <= attempts && accepted.length < batch.requestedCount; attempt += 1) {
      const sourceBackedCandidate = buildCandidateEditPlan(baseResult.data, sourceSegments, existingRows.length + attempt);
      const candidate = creativeBrief ? {
        ...sourceBackedCandidate,
        segments: sourceBackedCandidate.segments.map((segment, index) => segment.kind === "title_card" ? { ...segment, titleCard: segment.titleCard ? { ...segment.titleCard, eyebrow: creativeBrief!.titles[(accepted.length + index) % creativeBrief!.titles.length]!.eyebrow, headline: creativeBrief!.titles[(accepted.length + index) % creativeBrief!.titles.length]!.headline } : null } : segment.caption ? { ...segment, caption: { ...segment.caption, text: creativeBrief!.captions[(accepted.length + index) % creativeBrief!.captions.length]! } } : segment),
      } : sourceBackedCandidate;
      const fingerprint = fingerprintPlan(candidate);
      const uniqueness = evaluateUniqueness(fingerprint, [...existingFingerprints, ...accepted.map((item) => fingerprintPlan(item.plan))], batch.uniquenessThreshold);
      if (!uniqueness.accepted) continue;
      accepted.push({ plan: candidate, sequenceNumber: accepted.length + 1, similarityScore: uniqueness.worstSimilarity, signature: fingerprint.segmentIds.join("|"), opening: fingerprint.openingId ?? "none" });
    }
    await createBatchEditPlans(accepted.map((item) => ({
      userId: ctx.user.id, projectId: project.id, batchId: batch.id, sequenceNumber: item.sequenceNumber, status: "candidate",
      editPlanJson: serializeEditPlan(item.plan), segmentSignature: item.signature.slice(0, 512), openingSignature: item.opening.slice(0, 256),
      similarityScore: item.similarityScore, qualityScore: 0,
    })));
    await completeBatchPlanning(batch.id, ctx.user.id, accepted.length);
    return { requested: batch.requestedCount, accepted: accepted.length, rejected: batch.requestedCount - accepted.length };
  }),

  batchCandidates: protectedProcedure.input(z.object({ projectId: z.number().int().positive(), batchId: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const batch = await getReelBatchForUser(input.batchId, input.projectId, ctx.user.id);
    if (!batch) throw new TRPCError({ code: "NOT_FOUND", message: "Batch not found." });
    return listBatchEditPlans(batch.id, input.projectId, ctx.user.id);
  }),

  updateBatchCandidate: protectedProcedure.input(z.object({ projectId: z.number().int().positive(), candidateId: z.number().int().positive(), edl: editPlanSchema })).mutation(async ({ ctx, input }) => {
    const updated = await updateBatchEditPlan(input.candidateId, input.projectId, ctx.user.id, serializeEditPlan(input.edl));
    if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Candidate not found." });
    return { success: true } as const;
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

  analyzeFootage: protectedProcedure.input(z.object({
    projectId: z.number().int().positive(),
    footageId: z.number().int().positive(),
  })).mutation(async ({ ctx, input }) => {
    const project = await getProjectForUser(input.projectId, ctx.user.id);
    if (!project) throw new TRPCError({ code: "NOT_FOUND", message: "Project not found." });
    const asset = await getFootageAssetForUser(input.footageId, project.id, ctx.user.id);
    if (!asset) throw new TRPCError({ code: "NOT_FOUND", message: "Footage asset not found." });
    const catalog = await listLLMModels();
    const model = catalog.data.find((entry) => entry.id === "gemini-3-flash-preview")?.id
      ?? catalog.data.find((entry) => entry.id.startsWith("gemini-"))?.id;
    if (!model) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "No multimodal analysis model is available." });
    const origin = `${ctx.req.protocol}://${ctx.req.get("host")}`;
    const assetUrl = new URL(asset.storageUrl, origin).toString();
    const analysisResponse = await invokeLLM({
      model,
      messages: [
        { role: "system", content: "You are a precise video editor. Analyze real footage only. Return 1-16 non-overlapping usable clips. Use milliseconds. Prefer shots 0.6-8 seconds. Do not invent events outside the input video." },
        { role: "user", content: [{ type: "text", text: `Analyze this ${asset.durationMs}ms footage for vertical animal reels. Identify visually strong usable ranges and editorial metadata.` }, { type: "file_url", file_url: { url: assetUrl, mime_type: "video/mp4" } }] },
      ],
      response_format: { type: "json_schema", json_schema: footageAnalysisResponseSchema },
      max_tokens: 4096,
    });
    const content = analysisResponse.choices[0]?.message?.content;
    if (typeof content !== "string") throw new TRPCError({ code: "BAD_GATEWAY", message: "AI analysis returned an empty response." });
    const parsed = footageAnalysisSchema.safeParse(JSON.parse(content));
    if (!parsed.success) throw new TRPCError({ code: "BAD_GATEWAY", message: "AI analysis output did not match the expected schema." });
    const analysis = normalizeFootageAnalysis(parsed.data, asset.durationMs);
    await saveFootageAnalysis(asset.id, project.id, ctx.user.id, JSON.stringify(analysis), analysis.segments.map((segment) => ({
      userId: ctx.user.id, projectId: project.id, footageId: asset.id, ...segment, durationMs: segment.sourceEndMs - segment.sourceStartMs, analysisJson: JSON.stringify(segment),
    })));
    return analysis;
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
