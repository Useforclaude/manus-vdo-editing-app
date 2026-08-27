# Blueprint: Real-footage AI Reels Factory

## Objective

Produce many **non-duplicative 9:16 MP4 reels** from a reusable library of real footage, paired with either recorded narration or approved text-to-speech. The system does not wait for generative video. AI is used for observation, indexing, editorial planning, caption drafting, and quality control; Remotion and FFmpeg produce the deliverable.

> **Core principle:** a 42-second source clip is not treated as one asset. It becomes a set of independently selectable, metadata-rich candidate segments that the editor can place against a narration beat.

## Production architecture

```mermaid
flowchart LR
  A[Real footage uploads] --> B[Ingest and proxy]
  B --> C[FFmpeg scene and duration analysis]
  C --> D[Vision indexer]
  D --> E[(Footage segments + metadata)]
  F[Recorded voice or TTS] --> G[Transcript + beat map]
  G --> H[Editorial planner]
  E --> H
  H --> I[Candidate EDLs]
  I --> J[Uniqueness engine]
  J -->|accept| K[Human batch review]
  J -->|reject / revise| H
  K --> L[Queue]
  L --> M[Local renderer worker]
  M --> N[Remotion master timeline]
  M --> O[HyperFrames motion segment]
  N --> P[FFmpeg finalisation]
  O --> P
  P --> Q[MP4 storage + QC]
```

The **web app is the control plane**. It owns the projects, library records, edit plans, review state, jobs, and download links. The **local renderer worker is the data plane**. It polls over HTTPS, claims a job once, renders it on the operator’s machine, uploads the MP4 directly to storage through a short-lived URL, then reports progress and completion. No public inbound port, tunnelling service, or long-running web request is required.

| Layer | Responsibility | Design rule |
| --- | --- | --- |
| Footage library | Persist source asset metadata and searchable cut ranges | Store source files once; store segment boundaries and metadata separately |
| Vision index | Identify subject, action, camera treatment, setting, mood, quality, and confidence | Analyse clips in inexpensive passes and escalate only ambiguous candidates |
| Story engine | Convert a transcript into hook, build, tension, payoff, CTA, and timing beats | Narration audio is the master timeline rather than an afterthought |
| Editorial planner | Match beats to eligible source segments and create EDL candidates | Select to narrative constraints, not a random shuffle |
| Uniqueness engine | Compare each candidate against prior accepted work | Reject too-similar opening, segment sequence, pacing, or copy before render |
| Render and QC | Compose 1080×1920 H.264 MP4 and check final delivery | Render only approved plans and preserve an audit trail to each asset range |

## Footage library and segmentation

An ingest job records the source file, technical metadata, a content hash, and a storage reference. A preprocessing pass uses FFmpeg/ffprobe to obtain duration, frame rate, dimensions, audio presence, and optionally a low-resolution proxy. It then proposes conservative scene boundaries. The vision analysis runs on these candidate windows and can merge, split, or flag them for review.

Every accepted segment has a stable identity and a source interval. The planner never refers to an ambiguous filename alone.

```json
{
  "segmentId": "seg_lion_01_006800_010400",
  "footageId": "asset_lion_01",
  "rangeMs": { "in": 6800, "out": 10400 },
  "subject": "lion",
  "action": "starts running",
  "shotType": "medium",
  "camera": "tracking",
  "environment": "savanna",
  "mood": "tension",
  "qualityScore": 88,
  "confidence": 0.91
}
```

This structure is what turns a library of 50 long clips into hundreds or thousands of editorially meaningful pieces without duplicating the original media.

## Narration-first edit planning

Recorded narration and TTS are treated identically after they exist as an audio asset: both have a duration, transcript, timestamped words/sentences, language, and an optional beat map. TTS is generated **before** planning, never during the video render. The planner uses those timestamps to allocate visuals.

| Voice interval | Narrative function | Eligible metadata examples | Editorial constraints |
| --- | --- | --- | --- |
| 0–3 seconds | Hook | face, eye contact, unusual action, close-up | Use a strong, unused or low-frequency opening segment |
| 3–8 seconds | Set-up | establish location, subject approach | Avoid repeating the opening camera treatment |
| 8–16 seconds | Build/tension | movement, reaction, tracking, danger | Increase cut energy and alternate shot scale |
| 16–24 seconds | Payoff | event, escape, reveal, successful action | Use the highest-quality semantically matched segment |
| Final 2 seconds | Resolution/CTA | wide, calm, branded title card | Ensure clean subtitle safe area and no abrupt audio cut |

The AI planner returns a strict JSON EDL and a rationale, then deterministic validation checks source ranges, duration, permitted transitions, caption bounds, and output preset before the plan is shown for approval.

## Uniqueness engine

“Different order” alone is not sufficient. The current implementation scores candidates before render using four dimensions:

| Dimension | Weight | Why it matters |
| --- | ---: | --- |
| Segment overlap | 45% | Prevents reusing the same visual inventory too heavily |
| Opening similarity | 25% | Protects the first impression, which is the most recognisable part of a reel |
| Pacing similarity | 20% | Prevents edits with the same duration and rhythm from feeling cloned |
| Narration similarity | 10% | Prevents nearly identical story copy from dominating the batch |

With an initial similarity threshold of **65%**, a candidate whose worst comparison meets or exceeds the threshold is rejected and sent back for replanning. The threshold should be calibrated using review outcomes, not guessed permanently. Later phases should additionally score visual embeddings, beat ordering, subtitle phrasing, crop paths, music variants, and transition signatures.

## Rendering strategy

**Remotion is the master renderer** for the footage timeline, caption placement, audio alignment, and ordinary animated title cards. Its Node renderer supports the bundle → composition selection → media render workflow and provides a progress callback suited to the queue state in this app. [1] [2]

**FFmpeg is the low-level finishing layer.** It runs after the Remotion render to perform delivery remuxing with `faststart`, and it remains available for audio normalisation, video probe, proxy generation, scene detection, and any reproducible low-level transforms.

**HyperFrames is an opt-in segment renderer**, used when the EDL asks for an HTML/CSS/GSAP-heavy title card or kinetic typography scene. It can render locally from the command line, but its output should be treated as a generated motion segment that is inserted into the master Remotion timeline, not as a second competing full-video renderer. [3] [4]

## Capacity and operational scaling

One local worker processes one job at a time in the initial implementation; this is intentional for predictable RAM, CPU, GPU, and disk use. To assess whether **100 reels per day** is feasible on a particular machine, run a 10-reel pilot and record actual P50 and P95 render durations. Determine worker count from measured results rather than an assumed “clips per hour” figure:

```text
workers required = ceil((target clips × P95 minutes per clip) / available worker minutes × safety headroom)
```

For example, the system can run several registered workers, each with its own durable worker ID. The queue claims jobs atomically, so no two workers process the same job. Start with a single local worker and a 10-clip batch; add a second worker only if the pilot’s throughput and QC results support it.

| Scale | Operating mode | Required guardrails |
| --- | --- | --- |
| 10 clips/day | Single local worker | Manual EDL review and final video watch-through |
| 30–100 clips/day | One or more workers, staggered queue | Asset checks, uniqueness gate, sampled QC, failure retry policy, storage lifecycle |
| 100+ clips/day | Dedicated always-on worker fleet or cloud render runners | Central telemetry, backpressure, quotas, observability, retry queues, commercial-license review |

## Quality-control gates

The renderer must not be the first time a bad plan is discovered. Gate each candidate before queueing and each MP4 before delivery.

1. **Media validity:** every source URL resolves, interval is within its source duration, and audio is present when expected.
2. **Editorial validity:** every narration beat has visual coverage, the opening has a high-quality hook, and visual repetition is inside batch limits.
3. **Caption validity:** text has timing, line length, contrast, and 9:16 safe-area checks.
4. **Render validity:** MP4 can be probed, has 1080×1920 dimensions, a video stream, an audio stream when expected, and a sensible duration.
5. **Similarity validity:** uniqueness score remains under the configured threshold after the final plan is frozen.
6. **Human sampling:** watch 100% of the first pilot batch; after a successful pilot, sample every batch plus all low-confidence or near-threshold cases.

## Practical implementation order

| Milestone | Deliverable | Completion criterion |
| --- | --- | --- |
| 1. Footage pilot | Upload, probe, and manually label 30–50 real clips | Searchable segments are visible and source intervals are correct |
| 2. Voice master | Upload one recorded narration or one approved TTS asset | Transcript and timing beats are editable |
| 3. Candidate planner | Generate 10 EDLs against the same library | Each plan validates and passes or fails uniqueness explicitly |
| 4. Editorial review | Approve a 10-reel pilot in the app | No plan relies on missing source media or arbitrary randomness |
| 5. Local render | Render all approved pilot plans and store MP4s | Each job reports progress and returns a valid 9:16 download |
| 6. Scale | Add workers and increase batch size to 30 then 100 | Throughput and quality meet the agreed acceptance metrics |

## What this app now contains

The product now contains the foundational production data model for assets, analysed segments, voiceover records, batches, candidate plans, render jobs, and local workers. It contains an editable EDL/timeline workspace, a saved batch control for 10/50/100 requested outputs, a deterministic uniqueness scorer, and a local renderer package that validates FFmpeg, polls for work, renders Remotion, uses FFmpeg for MP4 delivery optimisation, uploads to storage, and reports status.

The next functional integration is **secure footage/voiceover ingestion**. Until real asset upload references and analysis results are attached to the EDL, a renderer deliberately rejects a shot with no `source.url`. That guardrail prevents a batch queue from producing partial or misleading output.

## References

[1] [Remotion — Rendering using SSR APIs](https://www.remotion.dev/docs/ssr-node)

[2] [Remotion — `renderMedia()` API](https://www.remotion.dev/docs/renderer/render-media)

[3] [HyperFrames — Render from the command line](https://hyperframes.heygen.com/guides/rendering)

[4] [HeyGen — HyperFrames overview](https://developers.heygen.com/hyperframes-overview)
