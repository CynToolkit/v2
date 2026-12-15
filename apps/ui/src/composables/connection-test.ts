import { ref } from "vue";
import type {
  ConnectionTestInput,
  ConnectionTestProgress,
  ConnectionTestPromptEvent,
} from "@pipelab/shared";
import { useAPI } from "./api";

/** The question a running connection test is waiting on, shown by one dialog for the whole app. */
const prompt = ref<ConnectionTestPromptEvent>();
/** The answer was sent and the test has not moved on yet. */
const submitting = ref(false);

/**
 * Runs a connection test, and shows the question it may ask along the way (open a link, sign in,
 * paste the address the browser ends on). Every Test button goes through here.
 */
export const useConnectionTest = () => {
  const api = useAPI();

  const run = async (
    input: ConnectionTestInput,
    onProgress?: (progress: ConnectionTestProgress) => void,
  ) => {
    const asked = new Set<string>();
    try {
      return await api.execute("connection:test", input, async (event) => {
        if (event.type === "progress") onProgress?.(event.data);
        else if (event.type === "prompt") {
          asked.add(event.data.id);
          prompt.value = event.data;
          submitting.value = false;
        } else if (event.type === "prompt-closed" && prompt.value?.id === event.data.id) {
          prompt.value = undefined;
          submitting.value = false;
        }
      });
    } finally {
      if (prompt.value && asked.has(prompt.value.id)) {
        prompt.value = undefined;
        submitting.value = false;
      }
    }
  };

  return { run };
};

/** What the question dialog reads and does. */
export const useConnectionTestPrompt = () => {
  const api = useAPI();

  const reply = async (value?: string) => {
    const current = prompt.value;
    if (!current) return;
    if (value === undefined) prompt.value = undefined;
    else submitting.value = true;
    try {
      await api.execute("connection:test:answer", { id: current.id, value });
    } catch {
      submitting.value = false;
    }
  };

  return {
    prompt,
    submitting,
    answer: (value: string) => reply(value),
    cancel: () => reply(),
  };
};
