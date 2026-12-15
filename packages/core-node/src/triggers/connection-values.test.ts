import { describe, expect, it } from "vitest";
import type { ConnectionsConfig } from "@pipelab/shared";
import { resolveStoredConnectionValues } from "./connection-values";

const connections = {
  version: "1.0.0",
  connections: [{ id: "c1", name: "Steam", pluginName: "steam", token: "secret", extra: "x" }],
  workflowBindings: [{ workflowId: "w", alias: "steam", connectionId: "c1" }],
} as unknown as ConnectionsConfig;

describe("resolveStoredConnectionValues", () => {
  it("reads the fields a run needs from the Connection bound to the alias", () => {
    expect(
      resolveStoredConnectionValues(
        "w",
        [{ alias: "steam", required: true, fields: [{ key: "token", required: true }] }],
        connections,
      ),
    ).toEqual({ steam: { token: "secret" } });
  });

  it("fails when a required alias has no Connection, and skips an optional one", () => {
    const requirement = { alias: "itch", required: true, fields: [] };
    expect(() => resolveStoredConnectionValues("w", [requirement], connections)).toThrow(
      "No Connection is chosen for 'itch'.",
    );
    expect(
      resolveStoredConnectionValues("w", [{ ...requirement, required: false }], connections),
    ).toEqual({});
    expect(() =>
      resolveStoredConnectionValues("other", [{ ...requirement, alias: "steam" }], connections),
    ).toThrow();
  });
});
