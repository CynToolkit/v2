// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { reactive } from "vue";
import PrimeVue from "primevue/config";
import { i18n } from "../i18n";

const updateSettings = vi.fn();
const openExternal = vi.fn();
const store = reactive<{ loaded: boolean; settings: Record<string, unknown> | undefined }>({
  loaded: true,
  settings: { theme: "dark" },
});
vi.mock("@renderer/store/settings", () => ({
  useAppSettings: () => ({
    get loaded() {
      return store.loaded;
    },
    get settings() {
      return store.settings;
    },
    updateSettings,
  }),
}));
vi.mock("@renderer/composables/use-shell", () => ({ useShell: () => ({ openExternal }) }));

import TelemetryConsent from "./TelemetryConsent.vue";

const mounted: VueWrapper[] = [];
const mountBanner = () => {
  const wrapper = mount(TelemetryConsent, { global: { plugins: [PrimeVue, i18n] } });
  mounted.push(wrapper);
  return wrapper;
};

beforeEach(() => {
  updateSettings.mockReset();
  openExternal.mockReset();
  store.loaded = true;
  store.settings = { theme: "dark" };
  vi.stubEnv("POSTHOG_API_KEY", "test-key");
  vi.stubEnv("TEST", "false");
  vi.stubGlobal("window", Object.assign(window, { isPackaged: true }));
});

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount());
  vi.unstubAllEnvs();
});

describe("TelemetryConsent", () => {
  it("asks once, with the choice not yet made", () => {
    const wrapper = mountBanner();
    expect(wrapper.text()).toContain("Help improve Pipelab?");
  });

  it.each([
    ["Allow", "granted"],
    ["No thanks", "denied"],
  ])("saves the %s answer", async (label, telemetry) => {
    const wrapper = mountBanner();
    const button = wrapper.findAll("button").find((candidate) => candidate.text() === label);
    await button?.trigger("click");

    expect(updateSettings).toHaveBeenCalledWith({ theme: "dark", telemetry });
  });

  it.each([
    ["already answered", () => (store.settings = { theme: "dark", telemetry: "denied" })],
    ["settings not loaded", () => (store.loaded = false)],
    ["no PostHog key in this build", () => vi.stubEnv("POSTHOG_API_KEY", "")],
    ["not a packaged build", () => Object.assign(window, { isPackaged: false })],
  ])("stays hidden when %s", (_name, arrange) => {
    arrange();
    expect(mountBanner().text()).toBe("");
  });

  it("opens the privacy page", async () => {
    const wrapper = mountBanner();
    await wrapper.find("a").trigger("click");
    expect(openExternal).toHaveBeenCalledWith("https://docs.pipelab.app/guide/privacy");
  });
});
