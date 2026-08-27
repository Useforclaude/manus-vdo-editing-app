import { copyFile, stat } from "node:fs/promises";
import { renderHyperFrames, validateRenderedMp4, validateRendererDependencies } from "../src/render";
import type { ClaimedJob, EditPlan } from "../src/types";

const plan: EditPlan = {
  version: "1.0",
  fps: 30,
  format: "1080x1920",
  durationMs: 3200,
  voiceover: { assetName: "motion-only", durationMs: 3200, transcript: "" },
  segments: [{
    id: "local-motion-title",
    kind: "title_card",
    timelineStartMs: 0,
    durationMs: 3200,
    source: null,
    caption: null,
    titleCard: { eyebrow: "FRAMEFLOW", headline: "LOCAL MOTION", treatment: "kinetic", compositionMode: "hyperframes" },
    voiceoverRange: null,
  }],
};

const job: ClaimedJob = {
  id: 1002,
  projectId: 1,
  title: "HyperFrames local smoke test",
  compositionMode: "hyperframes",
  outputPreset: "mp4_9_16",
  edlJson: JSON.stringify(plan),
};

await validateRendererDependencies();
const artifact = await renderHyperFrames(job, plan, async (progress, stage) => {
  console.log(`Progress ${progress}% — ${stage}`);
});
await validateRenderedMp4(artifact.finalPath, plan.durationMs, false);
const outputPath = "/home/ubuntu/video-analysis/hyperframes-local-motion-smoke.mp4";
await copyFile(artifact.finalPath, outputPath);
const info = await stat(outputPath);
console.log(`MP4 created: ${outputPath} (${info.size} bytes)`);
await artifact.cleanup();
