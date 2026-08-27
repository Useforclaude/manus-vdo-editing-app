import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { ClaimedJob, EditPlan } from "./types";

const run = promisify(execFile);
let bundleLocation: Promise<string> | null = null;

async function getBundle() {
  bundleLocation ??= bundle({ entryPoint: path.resolve(import.meta.dirname, "remotion/index.ts") });
  return bundleLocation;
}

export async function validateRendererDependencies() {
  await run("ffmpeg", ["-version"]);
}

export async function renderRemotion(job: ClaimedJob, plan: EditPlan, onProgress: (progress: number, stage: string) => Promise<void>) {
  const workDir = await mkdtemp(path.join(tmpdir(), "frameflow-"));
  const intermediatePath = path.join(workDir, "remotion.mp4");
  const finalPath = path.join(workDir, `frameflow-${job.id}.mp4`);
  try {
    await onProgress(8, "Bundling Remotion composition");
    const serveUrl = await getBundle();
    const composition = await selectComposition({ serveUrl, id: "ReelsComposition", inputProps: { plan } });
    await onProgress(14, "Rendering frames");
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: intermediatePath,
      inputProps: { plan },
      crf: 19,
      x264Preset: "medium",
      onProgress: ({ progress, stitchStage }) => onProgress(Math.min(94, 14 + Math.round(progress * 80)), stitchStage === "encoding" ? "Encoding MP4" : stitchStage === "muxing" ? "Mixing audio" : "Rendering frames"),
    });
    await onProgress(95, "Optimizing MP4 for delivery");
    await run("ffmpeg", ["-y", "-i", intermediatePath, "-movflags", "+faststart", "-c:v", "copy", "-c:a", "copy", finalPath]);
    return { finalPath, cleanup: () => rm(workDir, { recursive: true, force: true }) };
  } catch (error) {
    await rm(workDir, { recursive: true, force: true });
    throw error;
  }
}

export async function renderHyperFrames(job: ClaimedJob, onProgress: (progress: number, stage: string) => Promise<void>) {
  const projectDir = process.env.HYPERFRAMES_PROJECT_DIR;
  if (!projectDir) throw new Error("HYPERFRAMES_PROJECT_DIR is required for HyperFrames jobs.");
  const workDir = await mkdtemp(path.join(tmpdir(), "frameflow-hyperframes-"));
  const finalPath = path.join(workDir, `frameflow-${job.id}.mp4`);
  try {
    await onProgress(12, "Rendering HyperFrames motion segment");
    await run("npx", ["hyperframes", "render", "--output", finalPath], { cwd: projectDir });
    await onProgress(95, "Optimizing MP4 for delivery");
    return { finalPath, cleanup: () => rm(workDir, { recursive: true, force: true }) };
  } catch (error) {
    await rm(workDir, { recursive: true, force: true });
    throw error;
  }
}
