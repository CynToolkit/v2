// @vitest-environment jsdom
import { createApp, h, nextTick, type App } from "vue";
import Tooltip from "primevue/tooltip";
import { afterEach, describe, expect, it } from "vitest";
import { createI18n } from "vue-i18n";
import { en_US, fr_FR } from "@pipelab/shared";
import ReleaseStatus from "./ReleaseStatus.vue";
import type { ReleaseStatusProps } from "./ReleaseStatus.types";

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  app = undefined;
});

const makeI18n = (locale: "en-US" | "fr-FR") =>
  createI18n({
    legacy: false,
    locale,
    fallbackLocale: "en-US",
    messages: { "en-US": en_US, "fr-FR": fr_FR },
  });

const mountStatus = async (props: ReleaseStatusProps, locale: "en-US" | "fr-FR" = "en-US") => {
  const host = document.createElement("div");
  app = createApp({ render: () => h(ReleaseStatus, props) });
  app.use(makeI18n(locale)).directive("tooltip", Tooltip);
  app.mount(host);
  await nextTick();
  return host;
};

describe("ReleaseStatus", () => {
  // The visual treatment follows the status, never the translated text.
  for (const locale of ["en-US", "fr-FR"] as const) {
    it(`shows a dot for a problem and nothing visible when ready in ${locale}`, async () => {
      const problem = await mountStatus({ status: "attention" }, locale);
      expect(problem.querySelector(".release-status-dot")).not.toBeNull();
      expect(problem.querySelector("[role=img]")?.getAttribute("aria-label")).toBe(
        locale === "fr-FR" ? fr_FR.app["needs-attention"] : en_US.app["needs-attention"],
      );
      app?.unmount();

      const ready = await mountStatus({ status: "ready" }, locale);
      expect(ready.querySelector(".release-status-dot")).toBeNull();
      expect(ready.querySelector(".release-status-ready")).not.toBeNull();
    });
  }

  it("shows neutral states as muted text and honours a custom label", async () => {
    const disabled = await mountStatus({ status: "disabled" });
    expect(disabled.querySelector(".release-status-note")?.textContent).toBe("Disabled");
    app?.unmount();

    const custom = await mountStatus({ status: "unavailable", label: "Needs macOS" });
    expect(custom.querySelector(".release-status-note")?.textContent).toBe("Needs macOS");
  });
});
