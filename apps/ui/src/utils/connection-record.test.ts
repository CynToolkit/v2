import { describe, expect, it } from "vitest";
import { createConnectionRecord, initialConnectionValues } from "./connection-record";

const draft = (values: Record<string, string>) => ({
  name: "  Studio  ",
  integration: "@pipelab/plugin-itch",
  integrationName: "Itch Butler Account",
  values,
});

describe("createConnectionRecord", () => {
  it("names the provider, trims the name and keeps values as typed", () => {
    const record = createConnectionRecord(draft({ apiKey: " key " }));
    expect(record).toMatchObject({
      pluginName: "@pipelab/plugin-itch",
      integrationName: "Itch Butler Account",
      name: "Studio",
      apiKey: " key ",
      isDefault: false,
    });
    expect(record.id).toBeTruthy();
  });

  it("copies well-known keys to the fixed properties", () => {
    expect(createConnectionRecord(draft({ username: "me", token: "t" }))).toMatchObject({
      username: "me",
      email: "me",
      apiKey: "t",
    });
  });

  it("leaves unset fixed properties empty and gives each record its own id", () => {
    const [a, b] = [createConnectionRecord(draft({})), createConnectionRecord(draft({}))];
    expect(a.email).toBeUndefined();
    expect(a.id).not.toBe(b.id);
  });
});

describe("initialConnectionValues", () => {
  it("gives a generated field its own id and leaves other fields empty", () => {
    const fields = [
      { key: "account", label: "Account", type: "text", generated: "id" },
      { key: "token", label: "Token", type: "password" },
    ] as const;
    const first = initialConnectionValues(fields);
    const second = initialConnectionValues(fields);
    expect(first.account).toMatch(/^[a-z0-9-]{36}$/);
    expect(first.account).not.toBe(second.account);
    expect(first.token).toBe("");
  });
});
