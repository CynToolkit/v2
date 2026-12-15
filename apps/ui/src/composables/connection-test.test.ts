import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionTestPromptEvent } from "@pipelab/shared";

const execute = vi.fn();
vi.mock("./api", () => ({ useAPI: () => ({ execute }) }));

import { useConnectionTest, useConnectionTestPrompt } from "./connection-test";

type Listener = (event: unknown) => Promise<void> | void;
const input = { pluginName: "@pipelab/plugin-poki", values: { account: "studio" } };
const question = (id: string, error?: string): ConnectionTestPromptEvent => ({
  id,
  title: "Sign in to Poki",
  url: "https://app.poki.dev/signin/?cli=x",
  error,
});

beforeEach(() => {
  execute.mockReset();
  useConnectionTestPrompt().prompt.value = undefined;
});

describe("useConnectionTest", () => {
  it("passes progress on and returns the response", async () => {
    execute.mockImplementation(async (_channel: string, _input: unknown, listener: Listener) => {
      await listener({ type: "progress", data: { message: "Checking" } });
      return { type: "success", result: { status: "verified" } };
    });
    const onProgress = vi.fn();
    const response = await useConnectionTest().run(input, onProgress);
    expect(onProgress).toHaveBeenCalledWith({ message: "Checking" });
    expect(response).toEqual({ type: "success", result: { status: "verified" } });
  });

  it("shows the question while the test waits, replaces it, and clears it when the test ends", async () => {
    const { prompt, submitting } = useConnectionTestPrompt();
    const seen: Array<string | undefined> = [];
    execute.mockImplementation(async (_channel: string, _input: unknown, listener: Listener) => {
      await listener({ type: "prompt", data: question("1") });
      seen.push(prompt.value?.id);
      await listener({ type: "prompt", data: question("2", "Paste the final return URL") });
      seen.push(prompt.value?.id, prompt.value?.error);
      return { type: "success", result: { status: "verified" } };
    });
    await useConnectionTest().run(input);
    expect(seen).toEqual(["1", "2", "Paste the final return URL"]);
    expect(prompt.value).toBeUndefined();
    expect(submitting.value).toBe(false);
  });

  it("drops the question when the host withdraws it", async () => {
    const { prompt } = useConnectionTestPrompt();
    let afterClose: ConnectionTestPromptEvent | undefined = question("x");
    execute.mockImplementation(async (_channel: string, _input: unknown, listener: Listener) => {
      await listener({ type: "prompt", data: question("1") });
      await listener({ type: "prompt-closed", data: { id: "1" } });
      afterClose = prompt.value;
      return { type: "success", result: { status: "verified" } };
    });
    await useConnectionTest().run(input);
    expect(afterClose).toBeUndefined();
  });

  it("ignores the withdrawal of a question that is no longer the open one", async () => {
    const { prompt } = useConnectionTestPrompt();
    let open: string | undefined;
    execute.mockImplementation(async (_channel: string, _input: unknown, listener: Listener) => {
      await listener({ type: "prompt", data: question("2") });
      await listener({ type: "prompt-closed", data: { id: "1" } });
      open = prompt.value?.id;
      return { type: "success", result: { status: "verified" } };
    });
    await useConnectionTest().run(input);
    expect(open).toBe("2");
  });
});

describe("useConnectionTestPrompt", () => {
  it("sends the pasted address and waits for the test to move on", async () => {
    const { prompt, submitting, answer } = useConnectionTestPrompt();
    prompt.value = question("1");
    execute.mockResolvedValue({ type: "success", result: "ok" });
    await answer("http://localhost:1/?exchange_token=a");
    expect(execute).toHaveBeenCalledWith("connection:test:answer", {
      id: "1",
      value: "http://localhost:1/?exchange_token=a",
    });
    expect(submitting.value).toBe(true);
    expect(prompt.value?.id).toBe("1");
  });

  it("cancels the question and closes the dialog at once", async () => {
    const { prompt, cancel } = useConnectionTestPrompt();
    prompt.value = question("1");
    execute.mockResolvedValue({ type: "success", result: "ok" });
    await cancel();
    expect(execute).toHaveBeenCalledWith("connection:test:answer", { id: "1", value: undefined });
    expect(prompt.value).toBeUndefined();
  });
});
