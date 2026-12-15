import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { connectionTestFingerprint, hashConnectionTestFingerprint } from "@pipelab/shared";
import { PipelabContext } from "../context";
import { readConnectionTestStates, recordConnectionTest } from "./connection-test-state";

let root: string;
let context: PipelabContext;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "pipelab-connection-tests-"));
  context = new PipelabContext({ userDataPath: root });
});
afterEach(() => rm(root, { recursive: true, force: true }));

const hashOf = async (values: Record<string, string>) =>
  (await hashConnectionTestFingerprint(connectionTestFingerprint("@pipelab/plugin-itch", values)))!;

describe("remembered connection tests", () => {
  it("keeps the latest definitive result per values, and replaces it when it changes", async () => {
    const values = { apiKey: "secret-key" };
    await recordConnectionTest(context, "@pipelab/plugin-itch", values, { status: "verified" });
    const hash = await hashOf(values);
    expect((await readConnectionTestStates(context, [hash]))[hash].result.status).toBe("verified");

    await recordConnectionTest(context, "@pipelab/plugin-itch", values, {
      status: "failed",
      message: "rejected",
    });
    expect((await readConnectionTestStates(context, [hash]))[hash].result).toEqual({
      status: "failed",
      message: "rejected",
    });
  });

  it("keeps the previous state on an unverifiable answer and never stores the values", async () => {
    const values = { apiKey: "secret-key" };
    await recordConnectionTest(context, "@pipelab/plugin-itch", values, { status: "verified" });
    await recordConnectionTest(context, "@pipelab/plugin-itch", values, {
      status: "unverifiable",
      reason: "offline",
    });
    const hash = await hashOf(values);
    expect((await readConnectionTestStates(context, [hash]))[hash].result.status).toBe("verified");
    const { readFile } = await import("node:fs/promises");
    expect(await readFile(context.getConfigPath("connection-tests.json"), "utf8")).not.toContain(
      "secret-key",
    );
  });

  it("answers nothing for values never tested", async () => {
    expect(await readConnectionTestStates(context, [await hashOf({ apiKey: "other" })])).toEqual(
      {},
    );
  });
});
