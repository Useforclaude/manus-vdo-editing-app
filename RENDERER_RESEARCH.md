# Remotion renderer research

## Findings captured 2026-08-27

The official Remotion documentation describes local development with Node.js and `npm run dev`, and lists Node.js 16+ (or Bun 1.0.3+) as a prerequisite. Linux hosts additionally need supported system packages, while macOS 15+ is listed as supported.

The official repository describes Remotion as React-based programmatic video tooling that can be used for applications and batch rendering on an operator's own infrastructure. It also states that a commercial license may be required in some cases, so deployment must be checked against the current license terms rather than assumed to be free.

## Implication for this product

The web app should remain the control plane: it owns projects, EDLs, source asset references, and user-visible job status. A separate local Node worker should own rendering: it claims a queued job, runs the Remotion renderer and FFmpeg, uploads the MP4, and posts authenticated status updates to the control plane. The worker does not need a public inbound port if it polls outbound over HTTPS.

## HyperFrames findings

HyperFrames documents local command-line rendering as the standard path: `npx hyperframes render --output final.mp4`. It can render MP4 locally and suggests Docker when a controlled browser, FFmpeg, and font environment is important. The documentation also offers batch and cloud options, but the local worker route keeps the first implementation simple.

The framework defines a composition as HTML, CSS, and JavaScript, renders it through a headless browser, and encodes a video. It is therefore a suitable complement for HTML/CSS/GSAP title cards and kinetic typography, while Remotion remains the main timeline renderer for footage-heavy reels.

## Sources

- https://www.remotion.dev/docs
- https://github.com/remotion-dev/remotion
- https://hyperframes.heygen.com/guides/rendering
- https://developers.heygen.com/hyperframes-overview
