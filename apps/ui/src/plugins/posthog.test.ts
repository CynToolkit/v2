import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const posthog = vi.hoisted(() => ({
  init: vi.fn(),
  register: vi.fn(),
  capture: vi.fn(),
  reset: vi.fn(),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
  has_opted_in_capturing: vi.fn(() => true),
}));
vi.mock("posthog-js", () => ({ default: posthog }));

const load = async () => {
  vi.resetModules();
  return import("./posthog");
};

const stubPackagedWindow = (pathname = "/dashboard") =>
  vi.stubGlobal("window", { isPackaged: true, location: { pathname } });

describe("PostHog consent", () => {
  beforeEach(() => {
    Object.values(posthog).forEach((fn) => fn.mockClear());
    vi.stubEnv("POSTHOG_API_KEY", "test-api-key");
    vi.stubEnv("TEST", "false");
    stubPackagedWindow();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each([undefined, "denied" as const])("never starts while the choice is %s", async (choice) => {
    const { applyTelemetryChoice, trackEvent } = await load();

    applyTelemetryChoice(choice);
    trackEvent("anything");

    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it("starts once it is granted, with autocapture and replay off", async () => {
    const { applyTelemetryChoice } = await load();

    applyTelemetryChoice("granted");
    applyTelemetryChoice("granted");

    expect(posthog.init).toHaveBeenCalledTimes(1);
    expect(posthog.init).toHaveBeenCalledWith(
      "test-api-key",
      expect.objectContaining({
        api_host: "https://eu.i.posthog.com",
        autocapture: false,
        disable_session_recording: true,
        person_profiles: "identified_only",
        capture_pageview: true,
      }),
    );
  });

  it("attaches properties registered before consent once reporting starts", async () => {
    const { applyTelemetryChoice, registerTelemetryProperties } = await load();

    registerTelemetryProperties({ "app-version": "1.2.3" });
    expect(posthog.register).not.toHaveBeenCalled();
    applyTelemetryChoice("granted");

    expect(posthog.register).toHaveBeenCalledWith({ "app-version": "1.2.3" });
  });

  it("stops and forgets the visitor when the choice is withdrawn", async () => {
    const { applyTelemetryChoice } = await load();
    applyTelemetryChoice("granted");

    applyTelemetryChoice("denied");

    expect(posthog.opt_out_capturing).toHaveBeenCalled();
    expect(posthog.reset).toHaveBeenCalled();
  });

  it("disables pageview capture on the auth callback, before its parameters are cleared", async () => {
    stubPackagedWindow("/auth/callback");
    const { applyTelemetryChoice } = await load();

    applyTelemetryChoice("granted");

    expect(posthog.init).toHaveBeenCalledWith(
      "test-api-key",
      expect.objectContaining({ capture_pageview: false, autocapture: false }),
    );
  });

  it("never starts when the environment opts out, even if granted", async () => {
    vi.stubGlobal("window", {
      isPackaged: true,
      telemetryDisabled: true,
      location: { pathname: "/" },
    });
    const { applyTelemetryChoice, isTelemetryAvailable } = await load();

    applyTelemetryChoice("granted");

    expect(isTelemetryAvailable()).toBe(false);
    expect(posthog.init).not.toHaveBeenCalled();
  });

  it("does nothing without a key or outside a packaged build", async () => {
    vi.stubEnv("POSTHOG_API_KEY", "");
    const withoutKey = await load();
    withoutKey.applyTelemetryChoice("granted");

    vi.stubEnv("POSTHOG_API_KEY", "test-api-key");
    vi.stubGlobal("window", { isPackaged: false, location: { pathname: "/" } });
    const unpackaged = await load();
    unpackaged.applyTelemetryChoice("granted");

    expect(posthog.init).not.toHaveBeenCalled();
  });
});
