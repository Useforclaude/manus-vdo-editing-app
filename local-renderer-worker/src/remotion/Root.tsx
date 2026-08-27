import React from "react";
import { Composition } from "remotion";
import { ReelsComposition } from "./ReelsComposition";
import type { EditPlan } from "../types";

const fallbackPlan: EditPlan = {
  version: "1.0",
  fps: 30,
  format: "1080x1920",
  durationMs: 1000,
  voiceover: { assetName: "voiceover.wav", durationMs: 1000, transcript: "" },
  segments: [],
};

export const Root: React.FC = () => (
  <Composition
    id="ReelsComposition"
    component={ReelsComposition}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={30}
    defaultProps={{ plan: fallbackPlan }}
    calculateMetadata={({ props }) => ({
      width: 1080,
      height: 1920,
      fps: props.plan.fps,
      durationInFrames: Math.max(1, Math.ceil((props.plan.durationMs / 1000) * props.plan.fps)),
    })}
  />
);
