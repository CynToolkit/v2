// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import { i18n } from "../i18n";

const execute = vi.fn();
const openExternal = vi.fn();
vi.mock("../composables/api", () => ({ useAPI: () => ({ execute }) }));
vi.mock("../composables/use-shell", () => ({ useShell: () => ({ openExternal }) }));

import ConnectionTestPromptDialog from "./ConnectionTestPromptDialog.vue";
import { useConnectionTestPrompt } from "../composables/connection-test";

const show = (error?: string) => {
  useConnectionTestPrompt().prompt.value = {
    id: error ? "2" : "1",
    title: "Sign in to Poki",
    url: "https://app.poki.dev/signin/?cli=http%3A%2F%2Flocalhost%3A1",
    error,
  };
};
const mounted: VueWrapper[] = [];
const mountDialog = () => {
  const wrapper = mount(ConnectionTestPromptDialog, {
    global: { plugins: [PrimeVue, i18n] },
    attachTo: document.body,
  });
  mounted.push(wrapper);
  return wrapper;
};
const body = () => document.body.textContent ?? "";

beforeEach(() => {
  execute.mockReset().mockResolvedValue({ type: "success", result: "ok" });
  openExternal.mockReset();
  useConnectionTestPrompt().prompt.value = undefined;
  useConnectionTestPrompt().submitting.value = false;
});

afterEach(() => {
  useConnectionTestPrompt().prompt.value = undefined;
  mounted.splice(0).forEach((wrapper) => wrapper.unmount());
});

describe("ConnectionTestPromptDialog", () => {
  it("shows nothing while no test is waiting", () => {
    mountDialog();
    expect(body()).not.toContain("Sign in to Poki");
  });

  it("shows the link and opens it once when the question appears", async () => {
    const wrapper = mountDialog();
    show();
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    expect(body()).toContain("Sign in to Poki");
    expect(body()).toContain("Address after signing in");
    expect(openExternal).toHaveBeenCalledTimes(1);
    expect(openExternal).toHaveBeenCalledWith(expect.stringContaining("app.poki.dev/signin"));
  });

  it("sends what was pasted", async () => {
    const wrapper = mountDialog();
    show();
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    const field = document.getElementById("sign-in-return-url") as HTMLInputElement;
    field.value = " http://localhost:1/?exchange_token=a ";
    field.dispatchEvent(new Event("input"));
    await wrapper.vm.$nextTick();
    (document.querySelector("form") as HTMLFormElement).dispatchEvent(new Event("submit"));
    await wrapper.vm.$nextTick();
    expect(execute).toHaveBeenCalledWith("connection:test:answer", {
      id: "1",
      value: "http://localhost:1/?exchange_token=a",
    });
  });

  it("shows why a pasted address was refused without opening the link again", async () => {
    const wrapper = mountDialog();
    show();
    await wrapper.vm.$nextTick();
    show("Paste the final return URL from the browser.");
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    expect(body()).toContain("Paste the final return URL from the browser.");
    expect(openExternal).toHaveBeenCalledTimes(1);
  });
});
