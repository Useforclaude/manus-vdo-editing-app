export type CompositionMode = "remotion" | "hyperframes";

export type EditSegment = {
  id: string;
  kind: "shot" | "title_card";
  timelineStartMs: number;
  durationMs: number;
  source: {
    assetId: string;
    label: string;
    inMs: number;
    outMs: number;
    url?: string;
  } | null;
  caption: {
    text: string;
    startMs: number;
    endMs: number;
    emphasis: "none" | "keyword" | "impact";
  } | null;
  titleCard: {
    eyebrow?: string;
    headline: string;
    treatment: "clean-cut" | "kinetic" | "editorial";
    compositionMode: CompositionMode;
  } | null;
  voiceoverRange: { startMs: number; endMs: number } | null;
};

export type EditPlan = {
  version: "1.0";
  fps: 30;
  format: "1080x1920";
  durationMs: number;
  voiceover: { assetName: string; durationMs: number; transcript: string; url?: string };
  segments: EditSegment[];
};

export type ClaimedJob = {
  id: number;
  projectId: number;
  title: string;
  compositionMode: CompositionMode;
  outputPreset: "mp4_9_16";
  edlJson: string;
};
