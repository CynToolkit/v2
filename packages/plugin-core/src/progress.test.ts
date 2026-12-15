import { describe, expect, it } from "vitest";
import { createPercentMilestones } from "./progress";

describe("createPercentMilestones", () => {
  it("accepts each new multiple of the step once", () => {
    const isMilestone = createPercentMilestones(10);

    expect([0, 3, 9, 10, 14, 10, 29, 100].filter(isMilestone)).toEqual([0, 10, 29, 100]);
  });
});
