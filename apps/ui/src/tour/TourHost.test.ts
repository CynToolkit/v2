// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, withDirectives, type App } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import PrimeVue from "primevue/config";
import Tooltip from "primevue/tooltip";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../i18n";
import { vTour } from "./anchors";
import { createTour } from "./engine";
import TourHost from "./TourHost.vue";

const t = (key: string) => i18n.global.t(key);
const apps: App[] = [];

const makeTour = () => {
  const onFinish = vi.fn();
  const tour = createTour({
    id: "test",
    i18n: "onboarding",
    steps: [
      { id: "workflows", anchors: ["cta"], isDone: ({ path }) => path === "/next" },
      { id: "ship", anchors: [], manual: true },
      { id: "done", anchors: [] },
    ],
    onFinish,
  });
  return { tour, onFinish };
};

const mountApp = async (tour: ReturnType<typeof makeTour>["tour"]) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:rest(.*)*", component: { render: () => null } }],
  });
  await router.push("/");
  const root = document.createElement("div");
  root.id = "app";
  document.body.append(root);
  const Page = defineComponent({
    render: () =>
      h("div", [
        withDirectives(h("button", { id: "cta" }, "Go"), [[vTour, "cta"]]),
        h("button", { id: "other" }, "Other"),
        h(TourHost, { tour }),
      ]),
  });
  const app = createApp(Page).use(PrimeVue).directive("tooltip", Tooltip).use(router).use(i18n);
  app.mount(root);
  apps.push(app);
  await nextTick();
  return router;
};

const frame = async () => {
  await nextTick();
  await nextTick();
};
const bar = () => document.querySelector(".tour-bar");
const button = (label: string) =>
  [...document.querySelectorAll<HTMLElement>(".tour-bar button")].find((b) =>
    b.textContent?.includes(label),
  );

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount());
  document.body.innerHTML = "";
});

describe("TourHost", () => {
  it("shows nothing until the tour starts, then the step copy and a locked app", async () => {
    const { tour } = makeTour();
    await mountApp(tour);
    expect(bar()).toBeNull();

    tour.start();
    await frame();
    expect(bar()?.textContent).toContain(t("onboarding.step-workflows-title"));
    expect(bar()?.textContent).toContain("Step 1 of 3");
    expect(document.getElementById("cta")?.hasAttribute("data-tour-target")).toBe(true);
    expect(document.getElementById("other")?.hasAttribute("inert")).toBe(true);
    expect(document.getElementById("cta")?.hasAttribute("inert")).toBe(false);
    // An action step waits for the person: no Next button.
    expect(button(t("tour.next"))).toBeUndefined();
  });

  it("draws the highlight as an overlay on the target, and removes it with the step", async () => {
    const { tour } = makeTour();
    const router = await mountApp(tour);
    expect(document.querySelector(".tour-ring")).toBeNull();

    tour.start();
    await frame();
    expect(document.querySelector(".tour-ring")).not.toBeNull();

    await router.push("/next");
    await frame();
    // The next step's target is on screen only on this route in the fixture; leaving stops it.
    tour.stop();
    await frame();
    expect(document.querySelector(".tour-ring")).toBeNull();
  });

  it("docks a step that points at something, and centres one that does not", async () => {
    const { tour } = makeTour();
    await mountApp(tour);
    tour.start();
    await frame();
    expect(bar()?.classList.contains("is-bottom")).toBe(true);

    tour.next(); // "ship": no anchors
    await frame();
    expect(bar()?.classList.contains("is-center")).toBe(true);
  });

  it("moves the docked card to the top when the highlighted control is underneath it", async () => {
    const { tour } = makeTour();
    await mountApp(tour);
    const cta = document.getElementById("cta")!;
    const at = (top: number, height: number) =>
      vi.spyOn(cta, "getBoundingClientRect").mockReturnValue({
        top,
        bottom: top + height,
        left: window.innerWidth / 2 - 50,
        right: window.innerWidth / 2 + 50,
        width: 100,
        height,
        x: 0,
        y: top,
        toJSON: () => ({}),
      });

    at(window.innerHeight - 60, 40);
    tour.start();
    await frame();
    await frame();
    expect(bar()?.classList.contains("is-top")).toBe(true);
    tour.stop();
    await frame();

    // A page-sized target is under the card whichever side it takes: stay docked.
    at(0, window.innerHeight);
    tour.start();
    await frame();
    await frame();
    expect(bar()?.classList.contains("is-bottom")).toBe(true);
  });

  it("marks the steps that wait for you with an icon, and not the ones that only explain", async () => {
    const { tour } = makeTour();
    await mountApp(tour);
    tour.start();
    await frame();
    expect(document.querySelector(".tour-bar .tour-action")).not.toBeNull();

    tour.next(); // "ship": only explains
    await frame();
    expect(document.querySelector(".tour-bar .tour-action")).toBeNull();
  });

  it("dims the whole app on a step with nothing to point at, and cuts a hole otherwise", async () => {
    const { tour } = makeTour();
    await mountApp(tour);
    tour.start();
    await frame();
    expect(document.querySelector(".tour-ring")).not.toBeNull();
    expect(document.querySelector(".tour-scrim")).toBeNull();

    tour.next(); // "ship": no anchors
    await frame();
    expect(document.querySelector(".tour-ring")).toBeNull();
    expect(document.querySelector(".tour-scrim")).not.toBeNull();
  });

  it("skips a step that is already done when the tour reaches it", async () => {
    const tour = createTour({
      id: "already-there",
      i18n: "onboarding",
      steps: [
        { id: "welcome", anchors: [] },
        { id: "workflows", anchors: ["cta"], isDone: ({ path }) => path === "/" },
        { id: "ship", anchors: [], manual: true },
      ],
    });
    await mountApp(tour); // the person is on "/" already
    tour.start();
    await frame();
    expect(tour.index.value).toBe(0);

    tour.next(); // onto "workflows", which is true right away
    await frame();
    await frame();
    expect(tour.index.value).toBe(2);
  });

  it("follows the route and offers Next on manual steps", async () => {
    const { tour } = makeTour();
    const router = await mountApp(tour);
    tour.start();
    await frame();

    await router.push("/next");
    await frame();
    expect(tour.index.value).toBe(1);
    expect(bar()?.textContent).toContain(t("onboarding.step-ship-title"));
    expect(button(t("tour.next"))).toBeDefined();
    // The previous target is released.
    expect(document.getElementById("cta")?.hasAttribute("data-tour-target")).toBe(false);
  });

  it("asks before leaving, then releases the app", async () => {
    const { tour, onFinish } = makeTour();
    await mountApp(tour);
    tour.start();
    await frame();

    document.querySelector<HTMLElement>(".tour-close")?.click();
    await frame();
    expect(bar()?.textContent).toContain(t("tour.exit-title"));

    button(t("tour.exit-cancel"))?.click();
    await frame();
    expect(bar()?.textContent).toContain(t("onboarding.step-workflows-title"));

    document.querySelector<HTMLElement>(".tour-close")?.click();
    await frame();
    button(t("tour.exit-confirm"))?.click();
    await frame();
    expect(bar()).toBeNull();
    expect(onFinish).toHaveBeenCalledWith("skipped");
    expect(document.querySelectorAll("[inert]")).toHaveLength(0);
  });
});
