import type { EditPlan } from "../shared/editPlan";

/**
 * HyperFrames runs locally in the worker and is intentionally reserved for
 * HTML/CSS/GSAP graphics. Source-footage editing stays with Remotion + FFmpeg.
 */
export function getHyperFramesLocalPlanError(plan: EditPlan): string | null {
  if (plan.segments.some((segment) => segment.kind === "shot")) {
    return "HyperFrames แบบ local ใช้สำหรับ title card และ motion graphic เท่านั้น โปรเจกต์ที่มี footage ต้องเลือก Remotion + FFmpeg.";
  }
  const titleCards = plan.segments.filter((segment) => segment.kind === "title_card");
  if (!titleCards.length) {
    return "HyperFrames แบบ local ต้องมี title card หรือ motion graphic อย่างน้อยหนึ่งรายการ.";
  }
  if (titleCards.some((segment) => segment.titleCard?.compositionMode !== "hyperframes")) {
    return "ตั้งค่า title card เป็น HyperFrames ก่อนส่ง render.";
  }
  return null;
}
