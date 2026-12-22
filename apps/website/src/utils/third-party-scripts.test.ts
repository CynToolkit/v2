import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadThirdPartyScripts } from "./third-party-scripts";

describe("third-party script loading", () => {
  beforeEach(() => {
    document.head.replaceChildren();
    document.body.replaceChildren();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    document.head.replaceChildren();
    document.body.replaceChildren();
  });

  it("loads analytics without the Tally popup in development", () => {
    vi.stubEnv("DEV", true);
    loadThirdPartyScripts();

    expect(document.head.querySelector("script")?.src).toBe("https://cloud.umami.is/script.js");
    expect(document.body.querySelector("script")).toBeNull();
  });

  it("loads analytics and the Tally widget in production", () => {
    vi.stubEnv("DEV", false);
    loadThirdPartyScripts();

    expect(document.head.querySelector("script")?.src).toBe("https://cloud.umami.is/script.js");
    expect(document.body.querySelector("script")?.src).toBe("https://tally.so/widgets/embed.js");
  });
});
