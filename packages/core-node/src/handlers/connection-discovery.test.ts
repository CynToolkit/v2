import { describe, expect, it } from "vitest";
import type { ConnectionDiscovery, ProviderDefinition } from "@pipelab/shared";
import type { PipelabContext } from "../context";
import type { ProviderServices } from "../workflow-tasks";
import { discoverConnection } from "./connection-discovery";

const context = {} as PipelabContext;
const providerWith = (
  discover: ConnectionDiscovery<ProviderServices>,
): ProviderDefinition<ProviderServices>[] => [
  {
    id: "p",
    name: "P",
    icon: { type: "icon", icon: "pi-x" },
    description: "",
    isOfficial: true,
    packageName: "p",
    connectionDiscovery: { "@pipelab/plugin-x": discover },
  },
];
const request = {
  pluginName: "@pipelab/plugin-x",
  values: { webApiKey: "super-secret-key" },
  scope: { appId: "1" },
};

describe("discoverConnection", () => {
  it("is unavailable for a connection type that cannot list anything", async () => {
    expect(await discoverConnection([], context, request)).toMatchObject({
      status: "unavailable",
    });
  });

  it("passes the values and the scope through", async () => {
    const providers = providerWith(async ({ values, scope }) => ({
      status: "ok",
      options: { appId: [{ label: values.webApiKey ?? "", value: scope.appId ?? "" }] },
    }));
    expect(await discoverConnection(providers, context, request)).toEqual({
      status: "ok",
      options: { appId: [{ label: "super-secret-key", value: "1" }] },
    });
  });

  it("never throws and scrubs the connection's secrets from a failure", async () => {
    const providers = providerWith(async ({ values }) => {
      throw new Error(`boom with ${values.webApiKey}`);
    });
    const result = await discoverConnection(providers, context, request);
    expect(result).toEqual({
      status: "unavailable",
      kind: "failed",
      reason: "boom with ***",
    });
  });
});
