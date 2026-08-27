import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import type { EditPlan, EditSegment } from "../types";

function TitleCard({ segment }: { segment: EditSegment }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = Math.min(1, frame / Math.max(1, fps * 0.45));
  const title = segment.titleCard;
  if (!title) return null;
  return <AbsoluteFill style={{ backgroundColor: "#0a0e13", color: "white", justifyContent: "center", padding: 92, fontFamily: "Arial, sans-serif" }}>
    <div style={{ color: "#8ff0c5", fontSize: 28, letterSpacing: 8, opacity: progress }}>{title.eyebrow || "FRAMEFLOW"}</div>
    <div style={{ fontSize: 104, fontWeight: 800, lineHeight: 0.9, letterSpacing: -6, marginTop: 24, transform: `translateY(${(1 - progress) * 60}px)`, opacity: progress }}>{title.headline}</div>
  </AbsoluteFill>;
}

function Shot({ segment, fps }: { segment: EditSegment; fps: number }) {
  if (!segment.source?.url) {
    throw new Error(`Segment ${segment.id} is missing source.url. Upload source media before rendering.`);
  }
  const startFrom = Math.floor((segment.source.inMs / 1000) * fps);
  const endAt = Math.floor((segment.source.outMs / 1000) * fps);
  return <AbsoluteFill style={{ background: "#05070a" }}>
    <OffthreadVideo src={segment.source.url} startFrom={startFrom} endAt={endAt} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    {segment.caption ? <div style={{ position: "absolute", left: 56, right: 56, bottom: 180, color: "#fff", fontFamily: "Arial, sans-serif", textAlign: "center", fontSize: 42, fontWeight: 700, lineHeight: 1.1, textShadow: "0 2px 18px rgba(0,0,0,.65)" }}>{segment.caption.text}</div> : null}
  </AbsoluteFill>;
}

export const ReelsComposition: React.FC<{ plan: EditPlan }> = ({ plan }) => {
  const { fps } = useVideoConfig();
  return <AbsoluteFill style={{ backgroundColor: "#05070a" }}>
    {plan.voiceover.url ? <Audio src={plan.voiceover.url} /> : null}
    {plan.segments.map((segment) => <Sequence key={segment.id} from={Math.floor((segment.timelineStartMs / 1000) * fps)} durationInFrames={Math.ceil((segment.durationMs / 1000) * fps)}>
      {segment.kind === "title_card" ? <TitleCard segment={segment} /> : <Shot segment={segment} fps={fps} />}
    </Sequence>)}
  </AbsoluteFill>;
};
