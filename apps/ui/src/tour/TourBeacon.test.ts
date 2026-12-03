// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, withDirectives } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vTour } from "./anchors";
import { createTour } from "./engine";
import TourBeacon from "./TourBeacon.vue";

const seen = vi.hoisted(() => ({ ids: new Set<string>(), enabled: true, loaded: true }));
vi.mock("./seen", () => ({
  isTourSeen: (id: string) => seen.ids.has(id),
  areTipsEnabled: () => seen.enabled,
  settingsLoaded: () => seen.loaded,
}));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

const makeTour = (id: string, path: string) =>
  createTour({
    id,
    i18n: "onboarding",
    steps: [{ id: "a", anchors: ["target"], manual: true }],
    appliesTo: (ctx) => ctx.path === path,
    beacon: ["target"],
    nav: ["nav"],
  });

const mount = async (tours: ReturnType<typeof makeTour>[], path: string) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:rest(.*)*", component: { render: () => null } }],
  });
  await router.push(path);
  const Root = defineComponent({
    setup: () => () => [
      withDirectives(h("button", "anchor"), [[vTour, "target"]]),
      withDirectives(h("a", "nav entry"), [[vTour, "nav"]]),
      h(TourBeacon, { tours }),
    ],
  });
  const app = createApp(Root).use(router);
  const host = document.createElement("div");
  document.body.append(host);
  app.mount(host);
  await nextTick();
  await frames();
  return { app, router };
};
// requestAnimationFrame drives the beacon's tracking.
const frames = () => new Promise((resolve) => setTimeout(resolve, 60));
const beacon = () => document.body.querySelector<HTMLButtonElement>("button.tour-beacon");

describe("TourBeacon", () => {
  beforeEach(() => {
    // jsdom has no layout: give the control a size and a place.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(400, 100, 120, 32),
    );
    seen.ids.clear();
    seen.enabled = true;
    seen.loaded = true;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("appears on the control of a walkthrough that is new to the person", async () => {
    const { app } = await mount([makeTour("one", "/a")], "/a");
    expect(beacon()).not.toBeNull();
    app.unmount();
  });

  it("sits on the corner of the control it is about", async () => {
    const { app } = await mount([makeTour("one", "/a")], "/a");
    const style = beacon()!.style;
    // control: x 400..520, y 100; the hit area overhangs its top right corner by 5px
    expect(style.top).toBe("95px");
    expect(style.right).toBe(`${window.innerWidth - 520 - 5}px`);
    app.unmount();
  });

  it("hides when its control has no size, such as a tab that is not shown", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0, 0));
    const { app } = await mount([makeTour("one", "/a")], "/a");
    expect(beacon()).toBeNull();
    app.unmount();
  });

  it("only hints, without being a button, on the navigation entry of another page", async () => {
    const { app } = await mount([makeTour("one", "/a")], "/b");
    expect(beacon()).toBeNull();
    const hint = document.body.querySelector(".tour-beacon.is-hint");
    expect(hint).not.toBeNull();
    expect(hint!.tagName).not.toBe("BUTTON");
    app.unmount();
  });

  it("does not hint on the entry of the page you are already on", async () => {
    const { app } = await mount([makeTour("one", "/a")], "/b");
    document.querySelector("a")!.setAttribute("aria-current", "page");
    await frames();
    expect(document.body.querySelector(".tour-beacon.is-hint")).toBeNull();
    app.unmount();
  });

  it("is gone once the walkthrough was seen, when tips are off, or before settings load", async () => {
    for (const set of [
      () => seen.ids.add("one"),
      () => (seen.enabled = false),
      () => (seen.loaded = false),
    ]) {
      seen.ids.clear();
      seen.enabled = true;
      seen.loaded = true;
      set();
      const { app } = await mount([makeTour("one", "/a")], "/a");
      expect(beacon()).toBeNull();
      app.unmount();
      document.body.innerHTML = "";
    }
  });

  it("starts the walkthrough on click, and hides while it runs", async () => {
    const tour = makeTour("one", "/a");
    const { app } = await mount([tour], "/a");
    beacon()!.click();
    await nextTick();
    await frames();
    expect(tour.isActive.value).toBe(true);
    expect(beacon()).toBeNull();
    tour.stop();
    await nextTick();
    await frames();
    // Skipping leaves it unseen in this test (no onFinish), so the dot returns.
    expect(beacon()).not.toBeNull();
    app.unmount();
  });
});
