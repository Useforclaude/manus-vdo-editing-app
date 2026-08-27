import { type EditPlan } from "./editPlan";

export type AnalyzedSourceSegment = {
  id: number;
  footageId: number;
  sourceStartMs: number;
  sourceEndMs: number;
  durationMs: number;
  filename: string;
  storageUrl: string;
  subject: string | null;
  action: string | null;
  qualityScore: number;
};

function deterministicIndex(seed: number, position: number, length: number) {
  return Math.abs((seed * 17 + position * 31 + position * position * 7) % length);
}

export function buildCandidateEditPlan(basePlan: EditPlan, sources: AnalyzedSourceSegment[], sequenceNumber: number): EditPlan {
  const available = [...sources].sort((left, right) => right.qualityScore - left.qualityScore || left.id - right.id);
  const used = new Set<number>();
  let shotPosition = 0;
  const narrationBeats = basePlan.voiceover.transcript.split(/[.!?\n]+/).map((beat) => beat.trim()).filter(Boolean);
  const voiceDuration = basePlan.voiceover.durationMs;
  return {
    ...basePlan,
    durationMs: voiceDuration,
    segments: basePlan.segments.map((segment) => {
      if (segment.kind !== "shot") return segment;
      let source = available[deterministicIndex(sequenceNumber, shotPosition, available.length)]!;
      for (let offset = 0; offset < available.length && used.has(source.id); offset += 1) source = available[(deterministicIndex(sequenceNumber, shotPosition, available.length) + offset) % available.length]!;
      used.add(source.id);
      shotPosition += 1;
      const editDuration = Math.min(segment.durationMs, source.durationMs);
      const label = `${source.subject || source.filename} / ${source.action || "natural moment"}`.slice(0, 120);
      const beatIndex = Math.min(narrationBeats.length - 1, Math.floor((segment.timelineStartMs / Math.max(voiceDuration, 1)) * narrationBeats.length));
      const voiceStart = Math.min(segment.timelineStartMs, Math.max(0, voiceDuration - editDuration));
      const voiceEnd = Math.min(voiceDuration, voiceStart + editDuration);
      return {
        ...segment,
        durationMs: editDuration,
        source: { assetId: `${source.footageId}:${source.id}`, label, inMs: source.sourceStartMs, outMs: source.sourceStartMs + editDuration, url: source.storageUrl },
        caption: segment.caption ? { ...segment.caption, text: narrationBeats[beatIndex] || segment.caption.text.replace("{{subject}}", source.subject || "wildlife"), startMs: voiceStart, endMs: voiceEnd } : null,
        voiceoverRange: { startMs: voiceStart, endMs: voiceEnd },
      };
    }),
  };
}
