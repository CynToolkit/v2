// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import { ref } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { wasPaired } from "../composables/hosted-pairing";
import HostedPairingPage from "./HostedPairingPage.vue";

const agent = vi.hoisted(() => ({ pairLocal: vi.fn(), disconnect: vi.fn() }));
const status = vi.hoisted(() => ({ value: undefined as unknown }));

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("../composables/useAgentAvailability", () => ({
  useAgentAvailability: () => ({ ...agent, status: status.value }),
}));

const token = "0123456789abcdef".repeat(4);

const setup = (initial: "offline" | "connecting" | "starting" = "offline") => {
  status.value = ref(initial);
  const wrapper = mount(HostedPairingPage, { global: { plugins: [PrimeVue] } });
  return { wrapper, status: status.value as ReturnType<typeof ref<string>> };
};

describe("HostedPairingPage", () => {
  beforeEach(() => {
    agent.pairLocal.mockReset().mockResolvedValue(undefined);
    agent.disconnect.mockReset();
    wasPaired.value = false;
  });

  it("shows the command to run and keeps Connect disabled until the token is complete", async () => {
    const { wrapper } = setup();
    expect(wrapper.text()).toContain("pipelab serve --pair-hosted-editor");
    const submit = wrapper.get("button[type=submit]");
    expect(submit.attributes("disabled")).toBeDefined();
    await wrapper.get("input").setValue(token.slice(1));
    expect(submit.attributes("disabled")).toBeDefined();
    await wrapper.get("input").setValue(token);
    expect(submit.attributes("disabled")).toBeUndefined();
  });

  it("pairs on submit and does not keep the token", async () => {
    const { wrapper } = setup();
    await wrapper.get("input").setValue(token);
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(agent.pairLocal).toHaveBeenCalledWith(token);
    expect((wrapper.get("input").element as HTMLInputElement).value).toBe("");
  });

  it("explains a failed attempt", async () => {
    const { wrapper } = setup();
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
    await wrapper.get("input").setValue(token);
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(wrapper.get("[role=alert]").text()).toContain("hosted-pairing.failed-title");
  });

  it("says the agent disconnected when the page comes back after a successful pairing", async () => {
    const first = setup("starting");
    (first.status as { value: string }).value = "ready";
    await flushPromises();
    first.wrapper.unmount();

    const { wrapper } = setup();
    expect(wrapper.get("[role=alert]").text()).toContain("hosted-pairing.lost-title");
  });

  it("offers cancel while connecting and locks the form", () => {
    const { wrapper } = setup("connecting");
    expect(wrapper.get("input").attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain("hosted-pairing.cancel");
  });
});
