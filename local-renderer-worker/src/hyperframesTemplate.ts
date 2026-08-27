export type HyperFramesMotionData = {
  eyebrow: string;
  headline: string;
  durationSeconds: number;
};

export function buildHyperFramesMotionTemplate(data: HyperFramesMotionData) {
  const safeData = JSON.stringify(data).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FrameFlow local motion card</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: #07100e; }
    #stage { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: radial-gradient(circle at 86% 9%, #173d31 0%, #0c1a18 28%, #07100e 70%); color: #f5fffb; font-family: Arial, sans-serif; }
    .grain { position: absolute; inset: 0; opacity: .14; background-image: radial-gradient(rgba(255,255,255,.75) .8px, transparent .8px); background-size: 7px 7px; mix-blend-mode: soft-light; }
    .bar { position: absolute; left: 84px; top: 187px; width: 10px; height: 0; background: #91f3c9; box-shadow: 0 0 32px rgba(145,243,201,.46); }
    .clip { position: absolute; }
    #eyebrow { left: 118px; top: 205px; color: #91f3c9; font-size: 30px; font-weight: 700; letter-spacing: 11px; opacity: 0; }
    #headline { left: 112px; right: 96px; top: 318px; font-size: 132px; font-weight: 800; letter-spacing: -8px; line-height: .86; text-transform: uppercase; opacity: 0; }
    #line { left: 116px; bottom: 258px; width: 0; height: 2px; background: rgba(245,255,251,.76); }
    #footer { left: 116px; right: 116px; bottom: 190px; display: flex; justify-content: space-between; font-size: 22px; font-weight: 700; letter-spacing: 5px; color: rgba(245,255,251,.58); opacity: 0; }
  </style>
</head>
<body>
  <main id="stage" data-composition-id="frameflow-local-motion" data-start="0" data-width="1080" data-height="1920" data-duration="${data.durationSeconds}" data-fps="30">
    <div class="grain" aria-hidden="true"></div>
    <div id="bar" class="clip" data-start="0" data-duration="${data.durationSeconds}" data-track-index="0"></div>
    <div id="eyebrow" class="clip" data-start="0" data-duration="${data.durationSeconds}" data-track-index="1"></div>
    <div id="headline" class="clip" data-start="0" data-duration="${data.durationSeconds}" data-track-index="2"></div>
    <div id="line" class="clip" data-start="0" data-duration="${data.durationSeconds}" data-track-index="3"></div>
    <div id="footer" class="clip" data-start="0" data-duration="${data.durationSeconds}" data-track-index="4"><span>FRAMEFLOW</span><span>LOCAL RENDER</span></div>
  </main>
  <script src="./gsap.min.js"></script>
  <script>
    const data = ${safeData};
    document.getElementById("eyebrow").textContent = data.eyebrow;
    document.getElementById("headline").textContent = data.headline;
    const holdUntil = Math.max(1.2, data.durationSeconds - 0.55);
    const timeline = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
    timeline.to("#bar", { height: 120, duration: 0.38 }, 0.05);
    timeline.to("#eyebrow", { opacity: 1, y: 0, duration: 0.34 }, 0.18);
    timeline.fromTo("#headline", { opacity: 0, y: 70, clipPath: "inset(0 0 100% 0)" }, { opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)", duration: 0.68 }, 0.33);
    timeline.to("#line", { width: 846, duration: 0.55 }, 0.68);
    timeline.to("#footer", { opacity: 1, duration: 0.32 }, 0.9);
    timeline.to("#headline", { opacity: 0, y: -24, duration: 0.28 }, holdUntil);
    timeline.to("#eyebrow, #footer, #line", { opacity: 0, duration: 0.24 }, holdUntil + 0.06);
    window.__timelines = window.__timelines || {};
    window.__timelines["frameflow-local-motion"] = timeline;
  </script>
</body>
</html>`;
}
