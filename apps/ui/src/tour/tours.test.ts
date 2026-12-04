import { describe, expect, it } from "vitest";
import de from "../../../../packages/shared/src/i18n/de_DE.json";
import en from "../../../../packages/shared/src/i18n/en_US.json";
import es from "../../../../packages/shared/src/i18n/es_ES.json";
import fr from "../../../../packages/shared/src/i18n/fr_FR.json";
import pt from "../../../../packages/shared/src/i18n/pt_BR.json";
import zh from "../../../../packages/shared/src/i18n/zh_CN.json";
import { resolveIndex } from "./engine";
import { firstWorkflowTour } from "./tours/first-workflow";
import { pageTourFor, pageTours } from "./tours/pages";

const locales = { de, en, es, fr, pt, zh };
const allTours = [firstWorkflowTour, ...pageTours];

describe("tour copy", () => {
  it("has a title and a body for every step, in every language", () => {
    const missing: string[] = [];
    for (const { definition } of allTours) {
      for (const step of definition.steps) {
        for (const [code, messages] of Object.entries(locales)) {
          const copy: unknown = (messages as Record<string, unknown>)[definition.i18n];
          for (const part of ["title", "body"]) {
            const key = `step-${step.id}-${part}`;
            if (typeof copy !== "object" || !copy || !(key in copy)) missing.push(`${code}:${key}`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("labels every page walkthrough's beacon with what it teaches, in every language", () => {
    const missing: string[] = [];
    for (const { definition } of pageTours) {
      for (const [code, messages] of Object.entries(locales)) {
        const copy = (messages as unknown as Record<string, Record<string, string>>).onboarding;
        if (!copy?.[`beacon-${definition.id}`]) missing.push(`${code}:${definition.id}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives every tour unique ids, and step ids that do not collide", () => {
    const ids = allTours.map(({ definition }) => definition.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { definition } of allTours) {
      const steps = definition.steps.map(({ id }) => id);
      expect(new Set(steps).size).toBe(steps.length);
    }
  });
});

describe("page tours", () => {
  const forPath = (path: string, anchors: string[] = []) =>
    pageTourFor({ path, has: (anchor) => anchors.includes(anchor) })?.definition.id;

  it("match their own page, and only that page", () => {
    expect(forPath("/dashboard", ["dashboard-attention"])).toBe("page-dashboard");
    expect(forPath("/connections")).toBe("page-connections");
    expect(forPath("/connections/abc")).toBe("page-connections");
    expect(forPath("/workflows/f/p")).toBe("page-workflow-configuration");
    expect(forPath("/workflows/f/p/builds", ["builds-first"])).toBe("page-builds");
    expect(forPath("/workflows/f/p/runs", ["runs-first"])).toBe("page-runs");
  });

  it("wait until what they point at is on screen", () => {
    expect(forPath("/workflows/f/p/runs")).toBeUndefined();
    expect(forPath("/workflows/f/p/builds")).toBeUndefined();
    expect(forPath("/dashboard")).toBeUndefined();
  });

  it("leave other screens alone", () => {
    expect(forPath("/workflows")).toBeUndefined();
    expect(forPath("/cloud-files")).toBeUndefined();
    expect(forPath("/workflows/f/p/plan")).toBeUndefined();
    expect(forPath("/workflows/f/p/settings")).toBeUndefined();
    expect(forPath("/workflows/f/p/runs/some-run")).toBeUndefined();
  });

  it("are walkthroughs of at least two steps", () => {
    for (const { definition } of pageTours)
      expect(definition.steps.length).toBeGreaterThanOrEqual(2);
  });
});

describe("creation walkthroughs", () => {
  const tour = (id: string) => pageTours.find(({ definition }) => definition.id === id)!.definition;
  const at = (id: string, step: string) => tour(id).steps.findIndex((s) => s.id === step);
  const run = (id: string, from: string, path: string, anchors: string[] = []) =>
    tour(id).steps[
      resolveIndex(
        at(id, from),
        { path, has: (anchor) => anchors.includes(anchor) },
        tour(id).steps,
      )
    ]?.id;

  it("connections: add, pick a service, save, then use it", () => {
    const id = "page-connections";
    expect(run(id, "connections-add", "/connections")).toBe("connections-add");
    expect(run(id, "connections-add", "/connections", ["add-connection-dialog"])).toBe(
      "add-connection-dialog",
    );
    expect(run(id, "add-connection-dialog", "/connections", ["connect-dialog"])).toBe(
      "connect-dialog",
    );
    // Saved: both dialogs gone and the account is listed.
    expect(run(id, "connect-dialog", "/connections", ["connections-first"])).toBe(
      "connections-first",
    );
    // Cancelled: back on the service list.
    expect(run(id, "connect-dialog", "/connections", ["add-connection-dialog"])).toBe(
      "add-connection-dialog",
    );
    // Closed the picker without choosing: back to the button.
    expect(run(id, "add-connection-dialog", "/connections")).toBe("connections-add");
    // Closed the form with nothing saved: all the way back.
    expect(run(id, "connect-dialog", "/connections")).toBe("connections-add");
  });

  it("builds: add one, see it unused, then go and wire a destination to it", () => {
    const id = "page-builds";
    const p = "/workflows/f/p/builds";
    expect(run(id, "builds-add", p, ["add-build-dialog"])).toBe("add-build-dialog");
    expect(run(id, "add-build-dialog", p, ["builds-new"])).toBe("builds-new");
    // The dialog is still closing, or was cancelled.
    expect(run(id, "add-build-dialog", p, ["add-build-dialog", "builds-new"])).toBe(
      "add-build-dialog",
    );
    expect(run(id, "add-build-dialog", p)).toBe("builds-add");
    // A Bundle opens its settings by itself: wait there, then carry on once they are closed.
    expect(run(id, "add-build-dialog", p, ["builds-new", "build-settings-dialog"])).toBe(
      "build-settings-dialog",
    );
    expect(run(id, "build-settings-dialog", p, ["builds-new"])).toBe("builds-new");
    expect(run(id, "builds-new", p, ["builds-new", "build-settings-dialog"])).toBe(
      "build-settings-dialog",
    );
    expect(run(id, "tab-configuration", "/workflows/f/p")).toBe("workflow-destinations");
  });

  it("destinations: add, open, choose an output", () => {
    const id = "page-workflow-configuration";
    const p = "/workflows/f/p";
    expect(run(id, "add-destination-dialog", p, ["destination-new"])).toBe("destination-toggle");
    expect(run(id, "add-destination-dialog", p)).toBe("add-destination");
    expect(run(id, "destination-toggle", p, ["destination-new", "slot-output"])).toBe(
      "slot-output",
    );
    // An output was chosen, so the picker is gone.
    expect(run(id, "slot-output", p, ["destination-new", "destination-toggle"])).toBe(
      "destination-new",
    );
  });
});
