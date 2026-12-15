// @vitest-environment jsdom
import { createApp, h, type App, type Component } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import StepProgress from "./StepProgress.vue";
import StepProgressRing from "./StepProgressRing.vue";

const mountedApps: App[] = [];
const mount = (component: Component, progress: { message?: string; percent?: number }) => {
  const root = document.createElement("div");
  const app = createApp({ render: () => h(component, { progress }) });
  app.mount(root);
  mountedApps.push(app);
  return root;
};

afterEach(() => {
  while (mountedApps.length) mountedApps.pop()?.unmount();
});

describe("StepProgress", () => {
  it("shows the message on one line", () => {
    const root = mount(StepProgress, { message: "Waiting for another Steam upload to finish" });

    expect(root.textContent).toContain("Waiting for another Steam upload");
    expect(root.querySelector("[title]")?.getAttribute("title")).toContain("Waiting");
  });
});

describe("StepProgressRing", () => {
  it("exposes the percentage as an accessible progress bar and fills the ring", () => {
    const root = mount(StepProgressRing, { message: "Uploading to Steam", percent: 92 });

    const ring = root.querySelector("[role=progressbar]");
    expect(ring?.getAttribute("aria-valuenow")).toBe("92");
    expect(ring?.getAttribute("aria-label")).toBe("Uploading to Steam");
    expect(root.querySelector(".ring-fill")?.getAttribute("stroke-dasharray")).toBe("92 100");
  });
});
