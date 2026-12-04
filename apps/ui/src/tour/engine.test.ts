import { describe, expect, it, vi } from "vitest";
import {
  createTour,
  isAnyTourRunning,
  placementOf,
  resolveIndex,
  showsNext,
  type TourContext,
  type TourStep,
} from "./engine";
import { firstWorkflowSteps } from "./tours/first-workflow";

const ctx = (path: string, anchors: string[] = []): TourContext => ({
  path,
  has: (anchor) => anchors.includes(anchor),
});

describe("resolveIndex", () => {
  const steps: TourStep[] = [
    { id: "a", anchors: [], isDone: ({ path }) => path !== "/" },
    {
      id: "b",
      anchors: [],
      isDone: ({ has }) => has("dialog"),
      isUndone: ({ path }) => path === "/",
    },
    { id: "c", anchors: [], isUndone: ({ has }) => !has("dialog") },
    { id: "d", anchors: [] },
  ];

  it("skips every finished step", () => {
    expect(resolveIndex(0, ctx("/"), steps)).toBe(0);
    expect(resolveIndex(0, ctx("/x"), steps)).toBe(1);
    expect(resolveIndex(0, ctx("/x", ["dialog"]), steps)).toBe(2);
  });

  it("steps back over undone steps", () => {
    expect(resolveIndex(2, ctx("/x"), steps)).toBe(1);
    expect(resolveIndex(2, ctx("/"), steps)).toBe(0);
  });

  it("never leaves the list", () => {
    expect(resolveIndex(3, ctx("/x", ["dialog"]), steps)).toBe(3);
    expect(resolveIndex(0, ctx("/"), [])).toBe(0);
  });
});

describe("showsNext", () => {
  it("offers Next on manual steps and on steps without an action to wait for", () => {
    expect(showsNext({ id: "a", anchors: [] })).toBe(true);
    expect(showsNext({ id: "a", anchors: [], isDone: () => false })).toBe(false);
    expect(showsNext({ id: "a", anchors: [], isDone: () => false, manual: true })).toBe(true);
  });
});

describe("createTour", () => {
  const make = () => {
    const onFinish = vi.fn();
    const tour = createTour({
      id: "t",
      i18n: "t",
      steps: [
        { id: "a", anchors: [], isDone: ({ path }) => path === "/b" },
        { id: "b", anchors: [] },
      ],
      onFinish,
    });
    return { tour, onFinish };
  };

  it("only follows the person while active", () => {
    const { tour } = make();
    tour.sync(ctx("/b"));
    expect(tour.index.value).toBe(0);
    tour.start();
    tour.sync(ctx("/b"));
    expect(tour.index.value).toBe(1);
  });

  it("reports completion once, then ignores further calls", () => {
    const { tour, onFinish } = make();
    tour.start();
    tour.next();
    tour.next();
    tour.stop();
    expect(tour.isActive.value).toBe(false);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith("completed");
  });

  it("reports a skip", () => {
    const { tour, onFinish } = make();
    tour.start();
    tour.stop();
    expect(onFinish).toHaveBeenCalledWith("skipped");
  });

  it("keeps the person's place when started again while running", () => {
    const { tour } = make();
    tour.start();
    tour.next();
    tour.start();
    expect(tour.index.value).toBe(1);
  });

  it("starts from the first step again once it has ended", () => {
    const { tour } = make();
    tour.start();
    tour.next();
    tour.stop();
    tour.start();
    expect(tour.index.value).toBe(0);
  });
});

describe("first workflow tour, ending", () => {
  it("ends with a centred goodbye right after Ship, leaving the dashboard to its own tip", () => {
    const ids = firstWorkflowSteps.map((step) => step.id);
    expect(ids.slice(-2)).toEqual(["ship", "done"]);
    expect(ids).not.toContain("dashboard-open");
  });
});

describe("placementOf", () => {
  it("docks steps that point at something, and centres text-only ones", () => {
    expect(placementOf({ id: "a", anchors: ["x"] })).toBe("bottom");
    expect(placementOf({ id: "a", anchors: [] })).toBe("center");
  });

  it("lets a step choose", () => {
    expect(placementOf({ id: "a", anchors: ["x"], placement: "top" })).toBe("top");
    expect(placementOf({ id: "a", anchors: [], placement: "bottom" })).toBe("bottom");
  });

  it("opens the first workflow tour and closes it with a centred card", () => {
    const [first] = firstWorkflowSteps;
    const last = firstWorkflowSteps[firstWorkflowSteps.length - 1]!;
    expect(placementOf(first!)).toBe("center");
    expect(placementOf(last)).toBe("center");
  });
});

describe("running tours", () => {
  const make = (id: string, onFinish = vi.fn()) =>
    createTour({ id, i18n: "onboarding", steps: [{ id: "a", anchors: [] }], onFinish });

  it("lets only one tour run: starting another closes the first without reporting", () => {
    const onFinish = vi.fn();
    const first = make("first", onFinish);
    const second = make("second");
    first.start();
    expect(isAnyTourRunning()).toBe(true);
    second.start();
    expect(first.isActive.value).toBe(false);
    expect(second.isActive.value).toBe(true);
    expect(onFinish).not.toHaveBeenCalled();
    second.stop();
    expect(isAnyTourRunning()).toBe(false);
  });
});

describe("first workflow tour", () => {
  const at = (id: string) => firstWorkflowSteps.findIndex((step) => step.id === id);

  it("waits for each real action, and goes back when the wizard is closed", () => {
    // It opens with a welcome and the sidebar, which wait for Next.
    expect(resolveIndex(0, ctx("/dashboard"), firstWorkflowSteps)).toBe(at("welcome"));
    expect(resolveIndex(at("workflows"), ctx("/dashboard"), firstWorkflowSteps)).toBe(
      at("workflows"),
    );
    expect(resolveIndex(at("workflows"), ctx("/workflows"), firstWorkflowSteps)).toBe(
      at("new-workflow"),
    );
    const open = resolveIndex(
      at("new-workflow"),
      ctx("/workflows", ["new-workflow-wizard"]),
      firstWorkflowSteps,
    );
    expect(open).toBe(at("wizard"));
    expect(resolveIndex(open, ctx("/workflows"), firstWorkflowSteps)).toBe(at("new-workflow"));
  });

  it("lands on the new workflow once it is created, then waits on Next", () => {
    const created = ctx("/workflows/flow/project");
    expect(resolveIndex(at("wizard"), created, firstWorkflowSteps)).toBe(at("source"));
    for (const id of ["source", "destinations", "ship"]) {
      expect(resolveIndex(at(id), created, firstWorkflowSteps)).toBe(at(id));
    }
  });
});
