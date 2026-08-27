# Local renderer worker

This worker runs on the operator's Mac, Windows, or Linux computer. It polls AI Reels Studio over HTTPS, claims one queued job at a time, renders an approved plan, uploads the finished MP4 using a short-lived upload URL, and marks the job complete. Because the worker polls out to the app, it does **not** need an inbound public port, router rule, or tunnel.

## What runs where

| Component | Runs on | Responsibility |
| --- | --- | --- |
| AI Reels Studio | Managed web app | Users, projects, EDLs, job queue, and MP4 delivery links |
| Local renderer worker | Your computer | Claims work, renders, encodes, uploads, and reports status |
| Remotion | Inside the local worker | Main 9:16 timeline composition from the EDL |
| FFmpeg | Inside the local worker | MP4 fast-start optimization and optional final video operations |
| HyperFrames | Inside the local worker, when enabled | HTML/CSS/GSAP-heavy title-card or motion-graphics composition |

## Prerequisites

Install Node.js 22 or later and FFmpeg. Then open a terminal in `local-renderer-worker`, run `npm install`, and create a local `.env` file from the values below. Do not commit that `.env` file.

```ini
CONTROL_PLANE_URL=https://your-ai-reels-studio.manus.space
RENDERER_WORKER_SECRET=the-same-secret-configured-in-the-web-app
WORKER_ID=studio-mac-mini-01
WORKER_LABEL=Mac-mini-Renderer
POLL_INTERVAL_MS=5000
```

Start the worker with `npm run start`. It validates that FFmpeg is installed before polling. Every heartbeat records worker availability in the app; a worker is treated as online for 30 seconds after its latest heartbeat.

## Security contract

Each worker request presents `RENDERER_WORKER_SECRET` for worker authentication. Progress and completion reports also contain an **HMAC-SHA256 signature** plus a timestamp. The server rejects a signature that does not match the exact job data or is more than five minutes old. This prevents a third party who merely observes a payload from altering its progress percentage, output key, or MP4 URL.

Before starting a worker on your own machine, set a new long random `RENDERER_WORKER_SECRET` in the web app’s secrets settings and copy the exact same value into the worker’s local `.env`. Do not place it in the EDL, source code, or a public repository.

## Render flow

1. A user saves a valid EDL and selects **อนุมัติ & เรนเดอร์**.
2. The web app creates a queued job.
3. The worker claims that job atomically, so two computers cannot render the same job.
4. For `remotion` jobs, the worker creates a reusable bundle and renders `ReelsComposition` as 1080×1920 H.264 at 30 fps. The renderer’s progress callback updates the queue.
5. FFmpeg remuxes the completed asset with `faststart`, so the delivered MP4 starts playing promptly on the web.
6. The worker obtains a short-lived upload URL, uploads the MP4 directly to storage, and completes the job. The user can then download it from the app.

## HyperFrames fallback

Set `HYPERFRAMES_PROJECT_DIR` to an absolute path of a reviewed HyperFrames project only if you want to process `hyperframes` jobs. The worker then runs the HyperFrames CLI from that directory. Keep HyperFrames for title cards, kinetic type, data graphics, and other HTML/CSS/GSAP-oriented clips; keep Remotion as the master timeline renderer.

> The worker deliberately rejects a Remotion shot whose EDL has no `source.url`, or a job whose master voiceover has no storage URL. The workspace writes those URLs when a user uploads and assigns real footage and voiceover before a job is queued. A HyperFrames job also needs `HYPERFRAMES_PROJECT_DIR`.

## Operational guidance

Run one worker first and set its rendering concurrency conservatively. Use a second worker only after verifying CPU, memory, disk space, and output consistency. The worker processes one job at a time by design, which avoids competing encode jobs on a personal machine.

## Licensing and hosting notes

Remotion rendering can run locally, on your own servers, or in cloud environments. Its software is free for individuals and organizations of up to three people, including eligible commercial work; larger automation deployments may need a paid Company License. Cloud compute, storage, and bandwidth are separate from the license. See the current official [Remotion license FAQ](https://www.remotion.dev/docs/license/faq) before production use.

HyperFrames supports local and self-hosted rendering. Its cloud rendering option is a hosted service and is separately billed by its provider. See the official [HyperFrames rendering guide](https://hyperframes.heygen.com/guides/rendering) for current details.
