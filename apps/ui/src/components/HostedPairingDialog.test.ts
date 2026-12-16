// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import { computed, ref } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pairingDialogVisible, wasPaired } from "../composables/hosted-pairing";
import HostedPairingDialog from "./HostedPairingDialog.vue";

const agent = vi.hoisted(() => ({ pairLocal: vi.fn(), disconnect: vi.fn() }));
const toastAdd = vi.hoisted(() => vi.fn());
const status = vi.hoisted(() => ({ value: undefined as unknown }));

vi.mock("primevue/usetoast", () => ({ useToast: () => ({ add: toastAdd }) }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("../composables/useAgentAvailability", () => ({
  useAgentAvailability: () => ({
    ...agent,
    status: status.value,
    isReady: computed(() => (status.value as { value: string }).value === "ready"),
  }),
}));

const token = "0123456789abcdef".repeat(4);

const setup = (initial: "offline" | "connecting" | "starting" = "offline") => {
  status.value = ref(initial);
  pairingDialogVisible.value = true;
  const wrapper = mount(HostedPairingDialog, {
    global: {
      plugins: [PrimeVue],
      stubs: {
        // PrimeVue only reveals its content after an enter transition jsdom does not run.
        Dialog: {
          props: ["visible"],
          emits: ["hide"],
          watch: {
            visible(open: boolean) {
              if (!open) this.$emit("hide");
            },
          },
          template: '<section v-if="visible"><slot /></section>',
        },
      },
    },
  });
  return { wrapper, status: status.value as ReturnType<typeof ref<string>> };
};

describe("HostedPairingDialog", () => {
  beforeEach(() => {
    agent.pairLocal.mockReset().mockResolvedValue(undefined);
    agent.disconnect.mockReset();
    wasPaired.value = false;
  });

  it("shows the command to run and keeps Connect disabled until the token is complete", async () => {
    const { wrapper } = setup();
    expect(wrapper.text()).toContain("pipelab serve --mode pairing");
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

  it("closes itself once the agent is ready", async () => {
    const { status: current } = setup("starting");
    expect(pairingDialogVisible.value).toBe(true);
    current.value = "ready";
    await flushPromises();
    expect(pairingDialogVisible.value).toBe(false);
    expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: "success" }));
  });

  it("keeps the agent connected when it closes after a successful pairing", async () => {
    const { status: current } = setup("starting");
    current.value = "ready";
    await flushPromises();
    expect(pairingDialogVisible.value).toBe(false);
    expect(agent.disconnect).not.toHaveBeenCalled();
  });

  it("abandons the attempt when it is closed while connecting", async () => {
    setup("connecting");
    pairingDialogVisible.value = false;
    await flushPromises();
    expect(agent.disconnect).toHaveBeenCalledOnce();
  });

  it("offers cancel while connecting and locks the form", () => {
    const { wrapper } = setup("connecting");
    expect(wrapper.get("input").attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain("hosted-pairing.cancel");
  });
});
