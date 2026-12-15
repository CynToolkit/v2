// @vitest-environment jsdom
import { createApp, h, type App } from "vue";
import PrimeVue from "primevue/config";
import { nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RELEASE_HOOK_VARIABLES, type ReleaseHook, type ReleaseHookStage } from "@pipelab/shared";
import ReleaseHooks from "./ReleaseHooks.vue";
import { i18n } from "../i18n";

vi.setConfig({ testTimeout: 15_000 });

const mountedApps: App[] = [];
const mountHooks = (
  stage: ReleaseHookStage,
  props: Record<string, unknown> = {},
  supported = true,
  hooks: ReleaseHook[] = [{ id: "hook-1", enabled: true, command: "node ./script.js" }],
) => {
  const root = document.createElement("div");
  const app = createApp({
    render: () =>
      h(ReleaseHooks, {
        stage,
        supported,
        modelValue: hooks,
        ...props,
      }),
  });
  app.use(PrimeVue);
  app.use(i18n);
  app.directive("tooltip", {});
  app.mount(root);
  mountedApps.push(app);
  return root;
};
const chips = (root: HTMLElement) =>
  [...root.querySelectorAll(".hook-variables li")].map((chip) => ({
    name: chip.querySelector(".variable-name")?.textContent,
    value: chip.querySelector(".variable-value")?.textContent,
    known: chip.querySelector(".variable-value")?.classList.contains("known"),
  }));

afterEach(() => {
  while (mountedApps.length) mountedApps.pop()?.unmount();
  vi.unstubAllGlobals();
});

describe("ReleaseHooks variables", () => {
  it("lists the variables of the stage with their value when it is known", () => {
    const root = mountHooks("beforeDeploy", {
      values: { PIPELAB_DESTINATION_ID: "steam-1", PIPELAB_DEPLOYMENT_SLOT_ID: "slot-2" },
    });

    const listed = chips(root);
    expect(listed.map((chip) => chip.name)).toEqual(
      RELEASE_HOOK_VARIABLES.filter((variable) => variable.stages.includes("beforeDeploy")).map(
        (variable) => variable.name,
      ),
    );
    expect(listed.find((chip) => chip.name === "PIPELAB_DESTINATION_ID")).toMatchObject({
      value: "steam-1",
      known: true,
    });
    expect(listed.find((chip) => chip.name === "PIPELAB_HOOK_STAGE")).toMatchObject({
      value: "beforeDeploy",
      known: true,
    });
    // Only known at run time: a placeholder stands in.
    expect(listed.find((chip) => chip.name === "PIPELAB_ARTIFACT_PATH")).toMatchObject({
      value: "<staged artifact>",
      known: false,
    });
  });

  it("only lists what the stage provides", () => {
    const names = chips(mountHooks("afterDeploy")).map((chip) => chip.name);

    expect(names).toContain("PIPELAB_DESTINATION_ID");
    expect(names).not.toContain("PIPELAB_ARTIFACT_PATH");
    expect(names).not.toContain("PIPELAB_BUILD_PROFILE_ID");
  });

  it("is hidden when the producer cannot run these hooks", () => {
    expect(chips(mountHooks("beforeBuild", {}, false))).toEqual([]);
  });
});

describe("ReleaseHooks", () => {
  it("copies a variable's name when its chip is pressed", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const root = mountHooks("beforeDeploy");

    (root.querySelector(".variable-chip") as HTMLButtonElement).click();
    await nextTick();

    expect(writeText).toHaveBeenCalledWith("PIPELAB_RUN_ID");
    await vi.waitFor(() =>
      expect(root.querySelector(".variable-chip .variable-value")?.textContent).toContain("Copied"),
    );
  });

  it("stays closed when it holds no hook, and opens on demand", async () => {
    const root = mountHooks("afterDeploy", {}, true, []);
    const toggle = root.querySelector(".hook-toggle") as HTMLButtonElement;

    expect(root.querySelector(".hook-variables")).toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    toggle.click();
    await nextTick();

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(root.querySelector(".hook-variables")).not.toBeNull();
  });

  it("is open when it holds a hook, and shows how many", () => {
    const root = mountHooks("afterDeploy");

    expect(root.querySelector(".hook-toggle")?.getAttribute("aria-expanded")).toBe("true");
    expect(root.querySelector(".hook-toggle .hook-count")?.textContent).toBe("1");
  });
});
