import "dotenv/config";
import { createHmac, randomUUID } from "node:crypto";
import { access } from "node:fs/promises";
import { createControlPlaneClient, uploadMp4 } from "./api";
import { renderHyperFrames, renderRemotion, validateRenderedMp4, validateRendererDependencies } from "./render";
import type { ClaimedJob, EditPlan } from "./types";

const controlPlaneUrl = required("CONTROL_PLANE_URL").replace(/\/$/, "");
const workerSecret = required("RENDERER_WORKER_SECRET");
const workerId = process.env.WORKER_ID || `frameflow-${randomUUID().slice(0, 12)}`;
const workerLabel = process.env.WORKER_LABEL || "Local FrameFlow Renderer";
const pollInterval = Number(process.env.POLL_INTERVAL_MS || 5000);
const api = createControlPlaneClient(controlPlaneUrl);

function required(key: string) {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required. Create a local .env and set it.`);
  return value;
}

function resolvePlanUrls(plan: EditPlan): EditPlan {
  const resolveUrl = (url: string | undefined) => url ? new URL(url, controlPlaneUrl).toString() : undefined;
  return {
    ...plan,
    voiceover: { ...plan.voiceover, url: resolveUrl(plan.voiceover.url) },
    segments: plan.segments.map((segment) => segment.source ? {
      ...segment,
      source: { ...segment.source, url: resolveUrl(segment.source.url) },
    } : segment),
  };
}

async function heartbeat() {
  await api.renderer.heartbeat.mutate({
    workerSecret,
    workerId,
    label: workerLabel,
    version: "0.1.0",
    capabilities: ["remotion", "hyperframes", "ffmpeg"],
  });
}

async function reportProgress(jobId: number, progress: number, stage: string) {
  const timestamp = Date.now();
  const signature = createHmac("sha256", workerSecret).update(`progress:${workerId}:${jobId}:${progress}:${stage}:${timestamp}`).digest("hex");
  await api.renderer.progress.mutate({ workerSecret, workerId, jobId, progress, stage, timestamp, signature });
}

async function processJob(job: ClaimedJob) {
  let artifact: { finalPath: string; cleanup: () => Promise<void> } | null = null;
  try {
    await reportProgress(job.id, 5, "Validating edit plan");
    const plan = resolvePlanUrls(JSON.parse(job.edlJson) as EditPlan);
    if (plan.format !== "1080x1920" || plan.fps !== 30) throw new Error("This worker accepts only the 1080x1920, 30-fps preset.");
    const completedArtifact = job.compositionMode === "hyperframes"
      ? await renderHyperFrames(job, plan, (progress, stage) => reportProgress(job.id, progress, stage))
      : await renderRemotion(job, plan, (progress, stage) => reportProgress(job.id, progress, stage));
    artifact = completedArtifact;
    await access(completedArtifact.finalPath);
    await reportProgress(job.id, 96, "Quality-checking MP4");
    await validateRenderedMp4(completedArtifact.finalPath, plan.durationMs, job.compositionMode === "remotion" && Boolean(plan.voiceover.url));
    await reportProgress(job.id, 97, "Uploading MP4");
    const upload = await api.renderer.createOutputUpload.mutate({ workerSecret, workerId, jobId: job.id });
    await uploadMp4(upload.uploadUrl, completedArtifact.finalPath);
    const timestamp = Date.now();
    const signature = createHmac("sha256", workerSecret).update(`complete:${workerId}:${job.id}:${upload.key}:${upload.storageUrl}:${timestamp}`).digest("hex");
    await api.renderer.complete.mutate({ workerSecret, workerId, jobId: job.id, outputKey: upload.key, outputUrl: upload.storageUrl, timestamp, signature });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown renderer failure";
    console.error(`[${job.id}] ${errorMessage}`);
    await api.renderer.fail.mutate({ workerSecret, workerId, jobId: job.id, errorMessage }).catch(() => undefined);
  } finally {
    await artifact?.cleanup();
  }
}

async function loop() {
  await validateRendererDependencies();
  console.log(`FrameFlow worker ${workerId} connected to ${controlPlaneUrl}`);
  while (true) {
    try {
      await heartbeat();
      const claimed = await api.renderer.claim.mutate({ workerSecret, workerId });
      if (claimed.job) await processJob(claimed.job as ClaimedJob);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Worker polling failure");
    }
    await new Promise((resolve) => setTimeout(resolve, pollInterval));
  }
}

loop().catch((error) => {
  console.error(error);
  process.exit(1);
});
