// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, type App } from "vue";
import PrimeVue from "primevue/config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReleaseConfig, ReleaseFieldDefinition } from "@pipelab/shared";
import ReleaseFieldControl from "./ReleaseFieldControl.vue";
import { i18n } from "../i18n";
import { invalidEnvironmentBindingPaths } from "../pages/release-flow-model";
import { partialDouble } from "@pipelab/shared/test-doubles";

vi.setConfig({ testTimeout: 15_000 });

vi.mock("primevue/button", () => ({
  default: defineComponent({
    props: { label: String },
    setup(props, { attrs }) {
      return () => h("button", attrs, props.label);
    },
  }),
}));

const field: ReleaseFieldDefinition = { key: "title", type: "text", label: "Title" };
const mountedApps: App[] = [];
const flowWithSourcePath = (path: string) =>
  partialDouble<ReleaseConfig>({
    source: { provider: "source/local", config: { path } },
    builds: [],
    destinations: [],
  });

const mountField = (
  value: string,
  fieldDefinition: ReleaseFieldDefinition = field,
  options: Array<{ label: string; value: string }> = [],
  connectionBinding = "",
  allowPathEdit = false,
  extraProps: Record<string, unknown> = {},
) => {
  const root = document.createElement("div");
  const updates: unknown[] = [];
  const bindingUpdates: unknown[] = [];
  const binding = ref(connectionBinding);
  const app = createApp({
    render: () =>
      h(ReleaseFieldControl, {
        field: fieldDefinition,
        value,
        options,
        inputId: "field-title",
        connectionBinding: binding.value,
        allowPathEdit,
        ...extraProps,
        "onUpdate:value": (nextValue: unknown) => updates.push(nextValue),
        "onUpdate:connection-binding": (nextValue: string) => {
          binding.value = nextValue;
          bindingUpdates.push(nextValue);
        },
      }),
  });
  app.use(PrimeVue);
  app.use(i18n);
  app.directive("tooltip", {});
  app.mount(root);
  mountedApps.push(app);
  return { root, updates, bindingUpdates };
};

const environmentToggle = (root: HTMLElement) =>
  root.querySelector(".environment-toggle") as HTMLButtonElement;
const clickEnvironmentToggle = async (root: HTMLElement) => {
  environmentToggle(root).click();
  await nextTick();
};

const dispatchInput = async (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  while (mountedApps.length) mountedApps.pop()?.unmount();
  vi.unstubAllGlobals();
});

describe("ReleaseFieldControl", () => {
  it("keeps the literal text input visible when environment binding is disabled", () => {
    const { root } = mountField("release title");
    const input = root.querySelector("#field-title") as HTMLInputElement | null;

    expect(input).not.toBeNull();
    expect(input?.value).toBe("release title");
  });

  it("keeps the literal select visible when environment binding is disabled", () => {
    const { root } = mountField("stable", { key: "channel", type: "select", label: "Channel" }, [
      { label: "Stable", value: "stable" },
    ]);
    expect(root.querySelector("#field-title")?.textContent?.trim()).toBe("Stable");
  });

  it("shows the environment name instead of an editable serialized text value", () => {
    const { root } = mountField("${{ env.PROJECT_ID }}");

    expect(root.querySelector("#field-title-environment-variable")).toHaveProperty(
      "value",
      "PROJECT_ID",
    );
    expect(root.querySelector("#field-title")).toBeNull();
  });

  it("hides ordinary select and path controls while their values are environment-bound", () => {
    const channel = mountField(
      "${{ env.RELEASE_CHANNEL }}",
      { key: "channel", type: "select", label: "Channel" },
      [{ label: "Stable", value: "stable" }],
    );
    const sourcePath = mountField(
      "${{ env.SOURCE_DIRECTORY }}",
      { key: "path", type: "directory", label: "Folder" },
      [],
      "",
      true,
    );

    expect(channel.root.querySelector("#field-title-environment-variable")).toHaveProperty(
      "value",
      "RELEASE_CHANNEL",
    );
    expect(channel.root.querySelector("#field-title")).toBeNull();
    expect(sourcePath.root.querySelector("#field-title-environment-variable")).toHaveProperty(
      "value",
      "SOURCE_DIRECTORY",
    );
    expect(sourcePath.root.querySelector("#field-title")).toBeNull();
  });

  it("keeps an editable literal path input visible while environment binding is disabled", () => {
    const { root } = mountField(
      "/workspace/game",
      { key: "projectPath", type: "directory", label: "Project folder" },
      [],
      "",
      true,
    );
    const input = root.querySelector("#field-title") as HTMLInputElement | null;

    expect(input).not.toBeNull();
    expect(input?.value).toBe("/workspace/game");
  });

  it("suggests a stable environment name from the inline toggle and restores it after reload", async () => {
    const { root, updates } = mountField("release title");

    expect(root.querySelector("details")).toBeNull();
    expect(environmentToggle(root)).not.toBeNull();
    expect(environmentToggle(root).getAttribute("aria-pressed")).toBe("false");
    expect(root.querySelector("#field-title-environment-variable")).toBeNull();

    await clickEnvironmentToggle(root);

    const variableName = root.querySelector(
      "#field-title-environment-variable",
    ) as HTMLInputElement;
    expect(variableName.value).toBe("PIPELAB_TITLE");
    expect(updates.at(-1)).toBe("${{ env.PIPELAB_TITLE }}");

    const reopened = mountField(String(updates.at(-1)));
    const reopenedName = reopened.root.querySelector(
      "#field-title-environment-variable",
    ) as HTMLInputElement;
    expect(reopenedName.value).toBe("PIPELAB_TITLE");
  });

  it("persists an environment binding and restores the literal when disabled", async () => {
    const { root, updates } = mountField("local title");

    expect(environmentToggle(root).getAttribute("aria-pressed")).toBe("false");
    await clickEnvironmentToggle(root);
    expect(environmentToggle(root).getAttribute("aria-pressed")).toBe("true");
    expect(updates.at(-1)).toBe("${{ env.PIPELAB_TITLE }}");
    expect(invalidEnvironmentBindingPaths(flowWithSourcePath(String(updates.at(-1))))).toEqual([]);
    expect(root.querySelector('[role="alert"]')).toBeNull();

    const variableName = root.querySelector(
      "#field-title-environment-variable",
    ) as HTMLInputElement;
    expect(variableName.value).toBe("PIPELAB_TITLE");
    await dispatchInput(variableName, "BUILD_LABEL");
    expect(updates.at(-1)).toBe("${{ env.BUILD_LABEL }}");

    await clickEnvironmentToggle(root);
    expect(updates.at(-1)).toBe("local title");
    expect(root.querySelector("#field-title")).toHaveProperty("value", "local title");
  });

  it("loads a saved binding and rejects invalid environment variable names", async () => {
    const { root, updates } = mountField("${{ env.BUILD_LABEL }}");
    const variableName = root.querySelector(
      "#field-title-environment-variable",
    ) as HTMLInputElement;

    expect(environmentToggle(root).getAttribute("aria-pressed")).toBe("true");
    expect(variableName.value).toBe("BUILD_LABEL");

    await dispatchInput(variableName, "BUILD-LABEL");
    expect(invalidEnvironmentBindingPaths(flowWithSourcePath(String(updates.at(-1))))).toEqual([
      "source.config.path",
    ]);
    expect(variableName.getAttribute("aria-invalid")).toBe("true");
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      "Use letters, numbers, and underscores only",
    );

    await dispatchInput(variableName, "RELEASE_LABEL");
    expect(updates.at(-1)).toBe("${{ env.RELEASE_LABEL }}");
  });

  it("keeps a brace-containing invalid name blocked and editable after remount", async () => {
    const { root, updates } = mountField("local title");
    await clickEnvironmentToggle(root);

    const variableName = root.querySelector(
      "#field-title-environment-variable",
    ) as HTMLInputElement;
    await dispatchInput(variableName, "BAD}}NAME");
    const invalidDraft = String(updates.at(-1));
    expect(invalidEnvironmentBindingPaths(flowWithSourcePath(invalidDraft))).toEqual([
      "source.config.path",
    ]);

    const reopened = mountField(invalidDraft);
    const reopenedName = reopened.root.querySelector(
      "#field-title-environment-variable",
    ) as HTMLInputElement;
    expect(environmentToggle(reopened.root).getAttribute("aria-pressed")).toBe("true");
    expect(reopenedName.value).toBe("BAD}}NAME");
    expect(reopenedName.getAttribute("aria-invalid")).toBe("true");
  });

  it("shows a marker-shaped saved literal as invalid instead of decoding it", () => {
    const reopened = mountField("${{ env.__pipelab_invalid_binding__:0041 }}");
    const variableName = reopened.root.querySelector(
      "#field-title-environment-variable",
    ) as HTMLInputElement;

    expect(variableName.value).toBe("__pipelab_invalid_binding__:0041");
    expect(variableName.getAttribute("aria-invalid")).toBe("true");
  });

  it("shows an error for an invalid saved environment binding", () => {
    const { root } = mountField("${{ env.BUILD-LABEL }}");
    const variableName = root.querySelector(
      "#field-title-environment-variable",
    ) as HTMLInputElement;

    expect(variableName.getAttribute("aria-invalid")).toBe("true");
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      "Use letters, numbers, and underscores only",
    );
  });

  it("offers the same trailing toggle on select, path and password fields", () => {
    for (const definition of [
      { key: "channel", type: "select", label: "Channel" },
      { key: "path", type: "directory", label: "Folder" },
      { key: "secret", type: "password", label: "Secret" },
    ] as ReleaseFieldDefinition[]) {
      const { root } = mountField("", definition, [], "", true);
      const row = root.querySelector(".field-control-row");
      expect(row?.lastElementChild).toBe(environmentToggle(root));
      expect(row?.firstElementChild).not.toBe(environmentToggle(root));
    }
  });

  it("omits the toggle when advanced controls are hidden", () => {
    const root = document.createElement("div");
    const app = createApp({
      render: () =>
        h(ReleaseFieldControl, {
          field,
          value: "",
          options: [],
          inputId: "field-title",
          hideAdvanced: true,
        }),
    });
    app.use(PrimeVue);
    app.use(i18n);
    app.directive("tooltip", {});
    app.mount(root);
    mountedApps.push(app);

    expect(root.querySelector(".environment-toggle")).toBeNull();
    expect(root.querySelector("#field-title")).not.toBeNull();
  });

  it("renders **bold** and `code` in a description as elements, never as HTML", () => {
    const { root } = mountField("", {
      key: "version",
      type: "text",
      label: "Version",
      description: "**Leave empty** for the saved one. Appended to `editor/` <img src=x>.",
    });
    const help = root.querySelector(".field-help") as HTMLElement;

    expect(help.querySelector("strong")?.textContent).toBe("Leave empty");
    expect(help.querySelector("code")?.textContent).toBe("editor/");
    expect(help.querySelector("img")).toBeNull();
    expect(help.textContent).toContain("<img src=x>");
  });

  it("uses the field placeholder in the empty input", () => {
    const { root } = mountField("", {
      key: "version",
      type: "text",
      label: "Version",
      placeholder: "Empty: the saved release",
    });

    expect((root.querySelector("#field-title") as HTMLInputElement).placeholder).toBe(
      "Empty: the saved release",
    );
  });

  it("offers one-click suggestions on a text field without restricting the value", async () => {
    const { root, updates } = mountField(
      "r400",
      { key: "version", type: "text", label: "Version" },
      [
        { label: "r466-2 · saved in project", value: "r466-2" },
        { label: "latest", value: "latest" },
      ],
    );
    const chips = [...root.querySelectorAll<HTMLButtonElement>(".suggestion-chip")];

    expect(chips.map((chip) => chip.textContent?.trim())).toEqual([
      "r466-2 · saved in project",
      "latest",
    ]);
    // A custom value stays editable and no suggestion claims to be selected.
    expect(chips.every((chip) => chip.getAttribute("aria-pressed") === "false")).toBe(true);

    chips[1]!.click();
    await nextTick();
    expect(updates.at(-1)).toBe("latest");
  });

  it("clears a suggestion that is clicked again so the field falls back to empty", async () => {
    const { root, updates } = mountField("latest", { key: "version", type: "text", label: "V" }, [
      { label: "latest", value: "latest" },
    ]);
    const chip = root.querySelector(".suggestion-chip") as HTMLButtonElement;

    expect(chip.getAttribute("aria-pressed")).toBe("true");
    chip.click();
    await nextTick();
    expect(updates.at(-1)).toBe("");
  });

  it("does not show suggestions for select fields or while an environment variable is bound", () => {
    const options = [{ label: "latest", value: "latest" }];
    const select = mountField("", { key: "channel", type: "select", label: "Channel" }, options);
    const bound = mountField(
      "${{ env.CONSTRUCT_VERSION }}",
      { key: "version", type: "text", label: "Version" },
      options,
    );

    expect(select.root.querySelector(".suggestion-chip")).toBeNull();
    expect(bound.root.querySelector(".suggestion-chip")).toBeNull();
  });

  it("keeps connection fields outside ordinary environment bindings", () => {
    const connectionField: ReleaseFieldDefinition = {
      key: "account",
      type: "connection",
      label: "Account",
      integration: "example",
    };
    const { root } = mountField("${{ env.ACCOUNT }}", connectionField);

    expect(root.querySelector(".environment-toggle")).toBeNull();
    expect(root.querySelector("#field-title-environment-variable")).toBeNull();
    expect(root.querySelector(".connection-field")).not.toBeNull();
  });

  it("edits a workflow alias separately from its local Connection binding", async () => {
    const { root, updates, bindingUpdates } = mountField(
      "publish",
      { key: "account", type: "connection", label: "Store account", integration: "store" },
      [{ label: "Production", value: "connection-prod" }],
      "connection-prod",
    );
    const connection = root.querySelector("#field-title");

    expect(root.querySelector("details")).toBeNull();
    expect(root.querySelector("#field-title-alias")).toBeNull();
    expect(root.querySelector(".alias-caption")?.textContent).toContain("publish");
    (root.querySelector(".alias-edit") as HTMLButtonElement).click();
    await nextTick();
    const alias = root.querySelector("#field-title-alias") as HTMLInputElement;

    expect(alias.value).toBe("publish");
    expect(connection?.textContent?.trim()).toBe("Production");
    expect(root.querySelector(".connection-alias .field-help")?.textContent).toContain(
      "update any CLI or CI --connection overrides",
    );

    await dispatchInput(alias, "release");
    alias.dispatchEvent(new Event("blur"));
    await nextTick();
    expect(updates.at(-1)).toBe("release");

    expect(connection?.textContent?.trim()).toBe("Production");
    expect(bindingUpdates).toEqual([]);
  });

  it("lets an account be picked without a workflow alias, leaving naming to the parent", () => {
    const { root } = mountField(
      "",
      { key: "account", type: "connection", label: "Account", integration: "store" },
      [{ label: "Production", value: "connection-prod" }],
    );

    expect(root.querySelector("#field-title")?.getAttribute("aria-disabled")).not.toBe("true");
    expect(root.querySelector(".alias-caption")).toBeNull();
  });

  it("allows an empty optional Connection alias for profile-only provider sessions", () => {
    const { root } = mountField("", {
      key: "account",
      type: "connection",
      label: "Construct account",
      integration: "Construct Account",
      required: false,
    });

    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelector("#field-title")?.getAttribute("aria-disabled")).not.toBe("true");
  });

  it("shows clear only for a selected connection and hides it again after clearing", async () => {
    const webhook: ReleaseFieldDefinition = {
      key: "webhook",
      type: "connection",
      label: "Webhook",
    };
    const options = [{ label: "Discord alerts", value: "discord-alerts" }];
    const empty = mountField("", webhook, options);
    expect(empty.root.querySelector("#field-title")?.textContent).toContain("Select webhook");
    expect(empty.root.querySelector('[data-pc-section="clearicon"]')).toBeNull();

    const bound = mountField("", webhook, options, "discord-alerts");
    const clear = bound.root.querySelector('[data-pc-section="clearicon"]');
    expect(clear).not.toBeNull();
    clear?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();

    expect(bound.bindingUpdates).toEqual([""]);
    expect(bound.root.querySelector('[data-pc-section="clearicon"]')).toBeNull();
  });

  const appId: ReleaseFieldDefinition = {
    key: "appId",
    type: "text",
    label: "App ID",
    discovered: true,
  };
  const discovered = [{ label: "Spacewar · 480", value: "480" }];

  it("turns a discovered text field into a strict, filterable picker", () => {
    const { root } = mountField("480", appId, discovered, "", false, {
      discovery: { status: "ready" },
    });

    expect(root.querySelector(".p-select")).not.toBeNull();
    expect(root.querySelector(".p-select")?.getAttribute("aria-disabled")).not.toBe("true");
    expect(root.querySelector("input.p-select-label")).toBeNull();
    expect(root.querySelector(".suggestion-chip")).toBeNull();
  });

  it("keeps the saved value but not editable while the list is missing, with the way out", () => {
    const message = mountField("123", appId, [], "", false, {
      discovery: {
        status: "unavailable",
        message: "No connection.",
        link: { to: "/integrations", label: "Open Integrations" },
        retry: true,
      },
    });

    expect(message.root.querySelector(".p-select")?.classList.contains("p-disabled")).toBe(true);
    expect(message.root.textContent).toContain("123");
    expect(message.root.querySelector(".discovery-note")?.textContent).toContain("No connection.");
    expect(message.root.querySelector(".discovery-note")?.textContent).toContain(
      "Open Integrations",
    );
    expect(message.root.querySelector(".discovery-retry")).not.toBeNull();
  });

  it("warns, without erasing it, when the saved value is not in the account's list", () => {
    const { root, updates } = mountField("999", appId, discovered, "", false, {
      discovery: { status: "ready" },
    });

    expect(root.textContent).toContain("999");
    expect(root.querySelector(".field-issue-warning")?.textContent).toContain("999");
    expect(updates).toEqual([]);
  });

  it("is a plain text field when no discovery is offered", () => {
    const { root } = mountField("123", appId);

    expect(root.querySelector(".p-select")).toBeNull();
    expect((root.querySelector("#field-title") as HTMLInputElement).value).toBe("123");
  });

  describe("Test and Reconnect buttons", () => {
    const profile: ReleaseFieldDefinition = {
      key: "profilePath",
      type: "select",
      label: "Browser profile",
      testable: true,
      reconnectable: true,
    };
    const listed = [{ label: "Chromium / Default", value: "/profiles/default" }];

    it("offers a Test button that asks the host to test the current value", () => {
      const onTest = vi.fn();
      const { root } = mountField("/profiles/default", profile, listed, "", false, { onTest });

      const button = root.querySelector<HTMLButtonElement>(".field-test");
      expect(button?.getAttribute("aria-label")).toBe("Test Browser profile");
      button?.click();

      expect(onTest).toHaveBeenCalledOnce();
    });

    it("offers a Reconnect button that asks the host to open the browser", () => {
      const onReconnect = vi.fn();
      const { root } = mountField("/profiles/default", profile, listed, "", false, {
        onReconnect,
      });

      const button = root.querySelector<HTMLButtonElement>(".field-reconnect");
      expect(button?.getAttribute("aria-label")).toBe("Open Browser profile to sign in");
      button?.click();

      expect(onReconnect).toHaveBeenCalledOnce();
    });

    it("shows what the test found as chips, each with its tooltip", () => {
      const { root } = mountField("/profiles/default", profile, listed, "", false, {
        test: {
          status: "verified",
          lines: ["Signed in to Construct"],
          facts: [
            { label: "Edition", value: "Free", description: "The licence of the session." },
            { label: "Addons", value: "3" },
          ],
        },
      });

      const chips = [...root.querySelectorAll(".test-facts li")].map((chip) => [
        chip.querySelector(".fact-label")?.textContent,
        chip.querySelector(".fact-value")?.textContent,
      ]);
      expect(chips).toEqual([
        ["Edition", "Free"],
        ["Addons", "3"],
      ]);
    });

    it("shows a warning as a warning", () => {
      const { root } = mountField("/profiles/default", profile, listed, "", false, {
        test: { status: "unverifiable", lines: ["Runs as a visitor"] },
      });

      const result = root.querySelector(".field-test-result");
      expect(result?.classList.contains("field-test-unverifiable")).toBe(true);
      expect(result?.querySelector(".pi-exclamation-triangle")).not.toBeNull();
    });

    it("has no Test button unless the field is testable", () => {
      const { root } = mountField("/profiles/default", { ...profile, testable: undefined }, listed);

      expect(root.querySelector(".field-test")).toBeNull();
    });

    it("has nothing to test while the field is empty", () => {
      const { root } = mountField("", profile, listed);

      expect(root.querySelector(".field-test")?.hasAttribute("disabled")).toBe(true);
    });

    it("says it is checking while the test runs", () => {
      const { root } = mountField("/profiles/default", profile, listed, "", false, {
        test: { status: "running", lines: [] },
      });

      expect(root.querySelector(".field-test-result")?.textContent).toContain(
        "Checking the profile",
      );
    });

    it("shows what Pipelab saw", () => {
      const { root } = mountField("/profiles/default", profile, listed, "", false, {
        test: { status: "verified", lines: ["Signed in to Construct", "Construct addons found"] },
      });

      const result = root.querySelector(".field-test-result");
      expect(result?.classList.contains("field-test-verified")).toBe(true);
      expect(result?.textContent).toContain("Signed in to Construct");
      expect(result?.textContent).toContain("Construct addons found");
    });
  });
});
