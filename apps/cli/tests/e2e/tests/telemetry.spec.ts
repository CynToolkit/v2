import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readTelemetryChoice, settingsFileFor } from "@pipelab/core-node";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askTelemetryConsent,
  buildCommandTelemetry,
  shouldAskTelemetryConsent,
} from "../../../src/telemetry";

const prompts = vi.hoisted(() => ({ answer: false as boolean | symbol }));
vi.mock("@clack/prompts", () => ({
  confirm: async () => prompts.answer,
  isCancel: (value: unknown) => typeof value === "symbol",
  log: { info: () => {}, warn: () => {} },
}));

describe("CLI telemetry", () => {
  it("reports only the command name, never positional arguments", async () => {
    const captured: Record<string, unknown>[] = [];
    const program = new Command("pipelab");
    program.hook("postAction", (_thisCommand, actionCommand) => {
      captured.push(buildCommandTelemetry(actionCommand));
    });
    program
      .command("run")
      .argument("<workflow>")
      .argument("[overrides...]")
      .option("--token <value>")
      .action(() => {});

    await program.parseAsync(["node", "pipelab", "run", "flow.json", "secret-connection-value"]);

    expect(captured).toEqual([{ command: "run" }]);
    expect(JSON.stringify(captured)).not.toContain("secret-connection-value");
  });
});

describe("CLI first-launch consent", () => {
  let userDataPath: string;
  beforeEach(() => {
    userDataPath = mkdtempSync(join(tmpdir(), "pipelab-consent-"));
  });
  afterEach(() => rmSync(userDataPath, { recursive: true, force: true }));

  const shouldAsk = (env: Record<string, string> = {}, interactive = true) =>
    shouldAskTelemetryConsent({ userDataPath, env, interactive });

  it("asks only a person at a terminal whom no variable answers for", () => {
    expect(shouldAsk()).toBe(true);
    expect(shouldAsk({}, false)).toBe(false);
    for (const env of [
      { CI: "true" },
      { DO_NOT_TRACK: "1" },
      { PIPELAB_TELEMETRY: "0" },
      { PIPELAB_TELEMETRY: "1" },
    ]) {
      expect(shouldAsk(env)).toBe(false);
    }
  });

  it.each([
    [true, "granted"],
    [false, "denied"],
  ])("saves the answer %s and does not ask again", async (answer, choice) => {
    prompts.answer = answer;

    await expect(askTelemetryConsent(userDataPath)).resolves.toBe(true);

    expect(readTelemetryChoice(userDataPath)).toBe(choice);
    expect(shouldAsk()).toBe(false);
  });

  it("keeps the other settings when saving", async () => {
    prompts.answer = false;
    await askTelemetryConsent(userDataPath);
    const path = settingsFileFor(userDataPath);
    const { telemetry: _telemetry, ...saved } = JSON.parse(readFileSync(path, "utf8"));
    writeFileSync(path, JSON.stringify({ ...saved, theme: "light" }));

    prompts.answer = true;
    await askTelemetryConsent(userDataPath);

    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({
      ...saved,
      theme: "light",
      telemetry: "granted",
    });
  });

  it("saves nothing when cancelled", async () => {
    prompts.answer = Symbol("cancel");

    await expect(askTelemetryConsent(userDataPath)).resolves.toBe(false);

    expect(readTelemetryChoice(userDataPath)).toBeUndefined();
  });

  it("leaves an unreadable settings file alone", () => {
    mkdirSync(join(userDataPath, "config"));
    writeFileSync(settingsFileFor(userDataPath), "{ nope");

    expect(shouldAsk()).toBe(false);
  });
});
