import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { buildHyperFramesMotionTemplate } from "./hyperframesTemplate";
import type { ClaimedJob, EditPlan } from "./types";

const run = promisify(execFile);
let bundleLocation: Promise<string> | null = null;

function parseFrameRate(value: string | undefined) {
  if (!value) return 0;
  const [numerator = 0, denominator = 1] = value.split("/").map(Number);
  return denominator ? numerator / denominator : 0;
}

export function assessRenderedMp4(probe: { format?: { format_name?: string; duration?: string }; streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; avg_frame_rate?: string }> }, expectedDurationMs: number, expectAudio: boolean) {
  const video = probe.streams?.find((stream) => stream.codec_type === "video");
  const audio = probe.streams?.find((stream) => stream.codec_type === "audio");
  const durationMs = Number(probe.format?.duration || 0) * 1000;
  if (!probe.format?.format_name?.includes("mp4")) throw new Error("QC failed: output container is not MP4.");
  if (video?.codec_name !== "h264") throw new Error("QC failed: output video codec must be H.264.");
  if (video.width !== 1080 || video.height !== 1920) throw new Error("QC failed: output dimensions must be 1080x1920.");
  if (Math.abs(parseFrameRate(video.avg_frame_rate) - 30) > 0.02) throw new Error("QC failed: output frame rate must be 30 fps.");
  if (Math.abs(durationMs - expectedDurationMs) > 250) throw new Error("QC failed: output duration differs from the EDL by more than 250 ms.");
  if (expectAudio && !audio) throw new Error("QC failed: a voiceover-backed Remotion job produced no audio stream.");
}

export async function validateRenderedMp4(outputPath: string, expectedDurationMs: number, expectAudio: boolean) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=format_name,duration:stream=codec_type,codec_name,width,height,avg_frame_rate", "-of", "json", outputPath]);
  assessRenderedMp4(JSON.parse(stdout) as Parameters<typeof assessRenderedMp4>[0], expectedDurationMs, expectAudio);
}

async function getBundle() {
  bundleLocation ??= bundle({ entryPoint: path.resolve(import.meta.dirname, "remotion/index.ts") });
  return bundleLocation;
}

export async function validateRendererDependencies() {
  await run("ffmpeg", ["-version"]);
  await run(path.resolve(import.meta.dirname, "../node_modules/.bin/hyperframes"), ["--version"]);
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
      concurrency: 1,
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

export async function renderHyperFrames(job: ClaimedJob, plan: EditPlan, onProgress: (progress: number, stage: string) => Promise<void>) {
  if (plan.segments.some((segment) => segment.kind === "shot")) {
    throw new Error("HyperFrames local worker accepts graphics-only plans. Use Remotion + FFmpeg for source footage.");
  }
  const titleCard = plan.segments.find((segment) => segment.kind === "title_card")?.titleCard;
  if (!titleCard || titleCard.compositionMode !== "hyperframes") {
    throw new Error("A HyperFrames job needs a title-card segment configured for HyperFrames.");
  }
  const workDir = await mkdtemp(path.join(tmpdir(), "frameflow-hyperframes-"));
  const finalPath = path.join(workDir, `frameflow-${job.id}.mp4`);
  const projectDir = path.join(workDir, "project");
  const hyperframesCli = path.resolve(import.meta.dirname, "../node_modules/.bin/hyperframes");
  try {
    await mkdir(projectDir, { recursive: true });
    const durationSeconds = Math.max(2, Math.min(15, Number((plan.durationMs / 1000).toFixed(2))));
    await writeFile(path.join(projectDir, "index.html"), buildHyperFramesMotionTemplate({
      eyebrow: titleCard.eyebrow || "FRAMEFLOW",
      headline: titleCard.headline,
      durationSeconds,
    }));
    await copyFile(path.resolve(import.meta.dirname, "../node_modules/gsap/dist/gsap.min.js"), path.join(projectDir, "gsap.min.js"));
    await onProgress(10, "Preparing local HyperFrames motion composition");
    await run(hyperframesCli, ["check"], { cwd: projectDir });
    await onProgress(18, "Rendering local HyperFrames motion graphic");
    await run(hyperframesCli, ["render", "--output", finalPath, "--fps", "30", "--resolution", "portrait", "--quality", "standard", "--low-memory-mode"], { cwd: projectDir });
    await onProgress(95, "Optimizing MP4 for delivery");
    await run("ffmpeg", ["-y", "-i", finalPath, "-movflags", "+faststart", "-c:v", "copy", "-c:a", "copy", `${finalPath}.optimized.mp4`]);
    await run("mv", [finalPath + ".optimized.mp4", finalPath]);
    return { finalPath, cleanup: () => rm(workDir, { recursive: true, force: true }) };
  } catch (error) {
    await rm(workDir, { recursive: true, force: true });
    throw error;
  }
}
