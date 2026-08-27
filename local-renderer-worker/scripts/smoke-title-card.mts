import { stat } from "node:fs/promises";
import { renderRemotion, validateRendererDependencies } from "../src/render";
import type { ClaimedJob, EditPlan } from "../src/types";

const plan: EditPlan = {
  version: "1.0",
  fps: 30,
  format: "1080x1920",
  durationMs: 1200,
  voiceover: { assetName: "none", durationMs: 1200, transcript: "" },
  segments: [{
    id: "smoke-title",
    kind: "title_card",
    timelineStartMs: 0,
    durationMs: 1200,
    source: null,
    caption: null,
    titleCard: { eyebrow: "FRAMEFLOW", headline: "WORKER READY", treatment: "clean-cut", compositionMode: "remotion" },
    voiceoverRange: null,
  }],
};

const job: ClaimedJob = {
  id: 999,
  projectId: 999,
  title: "Local renderer smoke test",
  compositionMode: "remotion",
  outputPreset: "mp4_9_16",
  edlJson: JSON.stringify(plan),
};

await validateRendererDependencies();
const artifact = await renderRemotion(job, plan, async (progress, stage) => {
  console.log(`Progress ${progress}% — ${stage}`);
});
const info = await stat(artifact.finalPath);
console.log(`MP4 created: ${artifact.finalPath} (${info.size} bytes)`);
await artifact.cleanup();
