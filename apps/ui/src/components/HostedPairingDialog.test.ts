// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import { computed, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pairingDialogVisible, wasPaired } from "../composables/hosted-pairing";
import HostedPairingDialog from "./HostedPairingDialog.vue";

const agent = vi.hoisted(() => ({
  connectAgent: vi.fn(),
  disconnect: vi.fn(),
  refreshAgents: vi.fn(),
  forgetAgent: vi.fn(),
  getLastAgentUrl: vi.fn(),
}));
const toastAdd = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({
  status: undefined as unknown,
  pairingRequest: undefined as unknown,
  failure: undefined as unknown,
  knownAgents: undefined as unknown,
}));

vi.mock("primevue/usetoast", () => ({ useToast: () => ({ add: toastAdd }) }));
vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string, values?: Record<string, string>) =>
      values?.agent ? `${key}:${values.agent}` : key,
  }),
}));
vi.mock("../composables/useAgentAvailability", () => ({
  useAgentAvailability: () => ({
    ...agent,
    status: state.status,
    pairingRequest: state.pairingRequest,
    failure: state.failure,
    knownAgents: state.knownAgents,
    isReady: computed(() => (state.status as { value: string }).value === "ready"),
  }),
}));

const mounted: Array<{ unmount: () => void }> = [];

const setup = (initial: "offline" | "connecting" | "starting" = "offline") => {
  state.status = ref(initial);
  state.pairingRequest = ref(undefined);
  state.failure = ref(undefined);
  state.knownAgents = ref<string[]>([]);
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
  mounted.push(wrapper);
  return {
    wrapper,
    status: state.status as ReturnType<typeof ref<string>>,
    pairingRequest: state.pairingRequest as ReturnType<typeof ref<{ code: string } | undefined>>,
    failure: state.failure as ReturnType<typeof ref<string | undefined>>,
    knownAgents: state.knownAgents as ReturnType<typeof ref<string[]>>,
  };
};

describe("HostedPairingDialog", () => {
  afterEach(() => {
    // A dialog left mounted would answer the next test's changes to the shared open state.
    for (const wrapper of mounted.splice(0)) wrapper.unmount();
  });

  beforeEach(() => {
    agent.connectAgent.mockReset().mockResolvedValue(undefined);
    agent.disconnect.mockReset();
    agent.refreshAgents.mockReset().mockResolvedValue(undefined);
    agent.forgetAgent.mockReset().mockResolvedValue(undefined);
    agent.getLastAgentUrl.mockReset().mockReturnValue(undefined);
    wasPaired.value = false;
  });

  it("offers the local agent address and the command to start one", () => {
    const { wrapper } = setup();
    expect((wrapper.get("input").element as HTMLInputElement).value).toBe("http://127.0.0.1:33753");
    expect(wrapper.text()).toContain("pipelab serve");
  });

  it("starts from the agent used last", () => {
    agent.getLastAgentUrl.mockReturnValue("https://agent.example.com");
    const { wrapper } = setup();
    expect((wrapper.get("input").element as HTMLInputElement).value).toBe(
      "https://agent.example.com",
    );
  });

  it("connects to the typed address", async () => {
    const { wrapper } = setup();
    await wrapper.get("input").setValue("http://127.0.0.1:4000");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(agent.connectAgent).toHaveBeenCalledWith("http://127.0.0.1:4000");
  });

  it("explains an address that is not usable instead of connecting", async () => {
    const { wrapper } = setup();
    await wrapper.get("input").setValue("agent.example.com");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(agent.connectAgent).not.toHaveBeenCalled();
    expect(wrapper.get("[role=alert]").text()).toContain("hosted-pairing.url-invalid");
  });

  it("shows the verification code while the agent waits for approval", () => {
    const { wrapper, pairingRequest } = setup("connecting");
    pairingRequest.value = { code: "123 456" };
    return wrapper.vm.$nextTick().then(() => {
      expect(wrapper.text()).toContain("123 456");
      expect(wrapper.text()).toContain("hosted-pairing.awaiting-title");
    });
  });

  it("explains an unreachable agent, and a refusal by the agent", async () => {
    const { wrapper, failure } = setup();
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(wrapper.get("[role=alert]").text()).toContain("hosted-pairing.failed-title");

    failure.value = "rejected";
    await flushPromises();
    expect(wrapper.get("[role=alert]").text()).toContain("hosted-pairing.denied-rejected");
  });

  it("lists paired agents, reuses one and forgets another", async () => {
    const { wrapper, knownAgents } = setup();
    knownAgents.value = ["https://agent.example.com"];
    await flushPromises();
    await wrapper.get(".pairing-agent").trigger("click");
    expect((wrapper.get("input").element as HTMLInputElement).value).toBe(
      "https://agent.example.com",
    );
    await wrapper
      .get("[aria-label='hosted-pairing.agents-forget:https://agent.example.com']")
      .trigger("click");
    expect(agent.forgetAgent).toHaveBeenCalledWith("https://agent.example.com");
  });

  it("says the agent disconnected when the page comes back after a successful connection", async () => {
    const first = setup("starting");
    first.status.value = "ready";
    await flushPromises();
    first.wrapper.unmount();

    const { wrapper } = setup();
    expect(wrapper.get("[role=alert]").text()).toContain("hosted-pairing.lost-title");
  });

  it("closes itself once the agent is ready", async () => {
    const { status } = setup("starting");
    expect(pairingDialogVisible.value).toBe(true);
    status.value = "ready";
    await flushPromises();
    expect(pairingDialogVisible.value).toBe(false);
    expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: "success" }));
  });

  it("keeps the agent connected when it closes after a successful connection", async () => {
    const { status } = setup("starting");
    status.value = "ready";
    await flushPromises();
    expect(agent.disconnect).not.toHaveBeenCalled();
  });

  it("abandons the attempt when it is closed while connecting", async () => {
    setup("connecting");
    pairingDialogVisible.value = false;
    await flushPromises();
    expect(agent.disconnect).toHaveBeenCalledOnce();
  });
});
