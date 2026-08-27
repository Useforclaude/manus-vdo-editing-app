import { describe, expect, it } from "vitest";
import { createDefaultEditPlan, editPlanSchema } from "../shared/editPlan";

describe("editPlanSchema", () => {
  it("accepts the default 9:16, 30-fps edit plan", () => {
    expect(editPlanSchema.safeParse(createDefaultEditPlan()).success).toBe(true);
  });

  it("rejects overlapping timeline segments", () => {
    const plan = createDefaultEditPlan();
    plan.segments[1]!.timelineStartMs = 1000;
    const result = editPlanSchema.safeParse(plan);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.message.includes("cannot overlap"))).toBe(true);
    }
  });
});
