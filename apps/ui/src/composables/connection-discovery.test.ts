import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import type { ConnectionDiscoverInput, ConnectionDiscoveryResult } from "@pipelab/shared";

const execute = vi.fn();
vi.mock("./api", () => ({ useAPI: () => ({ execute }) }));

import { useConnectionDiscovery } from "./connection-discovery";

const ok = (options: Record<string, { label: string; value: string }[]>) => ({
  type: "success",
  result: { status: "ok", options } satisfies ConnectionDiscoveryResult,
});
const request = (appId = ""): ConnectionDiscoverInput => ({
  pluginName: "@pipelab/plugin-steam",
  values: { webApiKey: "secret" },
  scope: appId ? { appId } : {},
});

const mount = (current: () => ConnectionDiscoverInput | undefined) => {
  const scope = effectScope();
  const discovery = scope.run(() => useConnectionDiscovery(current))!;
  return { discovery, stop: () => scope.stop() };
};
const settle = async () => {
  await vi.advanceTimersByTimeAsync(500);
  await nextTick();
};

beforeEach(() => {
  vi.useFakeTimers();
  execute.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("useConnectionDiscovery", () => {
  it("asks nothing while there is no connection", async () => {
    const { discovery, stop } = mount(() => undefined);
    await settle();
    expect(execute).not.toHaveBeenCalled();
    expect(discovery.options.value).toEqual({});
    expect(discovery.loading.value).toBe(false);
    stop();
  });

  it("loads the choices once the request settles, and asks again when the scope changes", async () => {
    execute.mockResolvedValue(ok({ appId: [{ label: "A", value: "1" }] }));
    const appId = ref("");
    const { discovery, stop } = mount(() => request(appId.value));
    await settle();
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith("connection:discover", request());
    expect(discovery.options.value.appId).toHaveLength(1);

    appId.value = "1";
    await settle();
    expect(execute).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenLastCalledWith("connection:discover", request("1"));
    stop();
  });

  it("keeps only the latest answer", async () => {
    let resolveFirst: (value: unknown) => void = () => undefined;
    execute.mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)));
    execute.mockResolvedValueOnce(ok({ appId: [{ label: "New", value: "2" }] }));
    const appId = ref("");
    const { discovery, stop } = mount(() => request(appId.value));
    await settle();
    appId.value = "2";
    await settle();
    resolveFirst(ok({ appId: [{ label: "Old", value: "1" }] }));
    await nextTick();

    expect(discovery.options.value.appId?.[0]?.label).toBe("New");
    stop();
  });

  it("falls back to manual entry with a notice when the provider cannot list", async () => {
    execute.mockResolvedValue({
      type: "success",
      result: { status: "unavailable", kind: "not-configured", reason: "No key." },
    });
    const { discovery, stop } = mount(() => request());
    await settle();
    expect(discovery.options.value).toEqual({});
    expect(discovery.notice.value).toEqual({ kind: "not-configured", reason: "No key." });

    execute.mockRejectedValue(new Error("offline"));
    stop();
    const next = mount(() => request("9"));
    await settle();
    expect(next.discovery.notice.value).toEqual({ kind: "failed", reason: "offline" });
    next.stop();
  });
});
