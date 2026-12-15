import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runWithLiveLogs, type PipelabContext } from "@pipelab/plugin-core";
import { createLocalHost, runWorkflow } from "@pipelab/workflow-runtime";
import { invalidInput, partialDouble } from "@pipelab/shared/test-doubles";
import {
  createSteamUploadTask,
  runSteamCmdExclusively,
  steamStepDirectoryName,
  WORKFLOW_TASK_ID,
} from "./upload-to-steam";

vi.mock("./ensure", () => ({ ensureSteamCmd: vi.fn(async () => "/mock/steamcmd/steamcmd.sh") }));
vi.mock("@pipelab/plugin-core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@pipelab/plugin-core")>()),
  runWithLiveLogs: vi.fn(async () => undefined),
}));

describe("runSteamCmdExclusively", () => {
  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it("runs uploads of one SteamCMD install one at a time", async () => {
    const events: string[] = [];
    const upload = (name: string, ms: number) =>
      runSteamCmdExclusively("/steamcmd", async () => {
        events.push(`start ${name}`);
        await delay(ms);
        events.push(`end ${name}`);
      });

    await Promise.all([upload("windows", 30), upload("linux", 1)]);

    expect(events).toEqual(["start windows", "end windows", "start linux", "end linux"]);
  });

  it("tells an upload it has to wait only when another one holds the install", async () => {
    const waiting: string[] = [];
    const first = runSteamCmdExclusively(
      "/steamcmd-wait",
      () => delay(10),
      () => waiting.push("first"),
    );
    const second = runSteamCmdExclusively(
      "/steamcmd-wait",
      () => delay(1),
      () => waiting.push("second"),
    );

    await Promise.all([first, second]);

    expect(waiting).toEqual(["second"]);
  });

  it("lets the next upload run after one failed, and reports that failure", async () => {
    const failing = runSteamCmdExclusively("/steamcmd", async () => {
      throw new Error("denied");
    });
    const next = runSteamCmdExclusively("/steamcmd", async () => "uploaded");

    await expect(failing).rejects.toThrow("denied");
    await expect(next).resolves.toBe("uploaded");
  });

  it("does not make different installs wait for each other", async () => {
    const events: string[] = [];
    await Promise.all([
      runSteamCmdExclusively("/a", async () => {
        await delay(20);
        events.push("a");
      }),
      runSteamCmdExclusively("/b", async () => void events.push("b")),
    ]);

    expect(events).toEqual(["b", "a"]);
  });
});

describe("steamStepDirectoryName", () => {
  it("gives each step its own plain folder name", () => {
    expect(steamStepDirectoryName("steam-@pipelab/plugin-steam/destination-b6UV")).toBe(
      "steam-_pipelab_plugin-steam_destination-b6UV",
    );
    expect(steamStepDirectoryName("steam-a")).not.toBe(steamStepDirectoryName("steam-b"));
  });
});

describe("Steam upload progress", () => {
  let workspace: string | undefined;

  afterEach(async () => {
    vi.clearAllMocks();
    if (workspace) await rm(workspace, { recursive: true, force: true });
    workspace = undefined;
  });

  it("reports the upload percentage, and names the pass when SteamCMD counts from 0% again", async () => {
    workspace = await mkdtemp(join(tmpdir(), "pipelab-steam-progress-"));
    const upload = vi.mocked(runWithLiveLogs);
    upload.mockResolvedValueOnce(undefined).mockImplementationOnce(async (...args) => {
      const onStdout = args[4]?.onStdout;
      for (const chunk of [
        "\u001b[0m\nUploading content...\n.\u001b[0m 100.0MB (50%)\r\u001b[0m",
        ".\u001b[0m 200.0MB (100%)\r\u001b[0m",
        "\nUploading content...\n 10.0MB (10%)\r",
      ])
        onStdout?.(chunk, invalidInput(undefined));
    });
    const services = { context: partialDouble<PipelabContext>({}) };
    const progress: Array<{ message?: string; percent?: number }> = [];
    const logs: string[] = [];

    const result = await runWorkflow(
      {
        version: 1,
        steps: [
          {
            id: "steam-upload",
            uses: WORKFLOW_TASK_ID,
            with: {
              accountConnectionId: "steam-account",
              folder: workspace,
              appId: "1",
              depotId: "2",
              description: "test",
            },
          },
        ],
      },
      {
        host: createLocalHost(workspace, {
          logger: {
            info: (...args) => logs.push(args.map(String).join(" ")),
            warn: () => undefined,
            error: () => undefined,
          },
        }),
        connectionValues: { "steam-account": { username: "pipelab" } },
        tasks: { [WORKFLOW_TASK_ID]: createSteamUploadTask(services) },
        services,
        onEvent: (event) => {
          if (event.type === "step.progress")
            progress.push({ message: event.message, percent: event.percent });
        },
      },
    );

    expect(result.status).toBe("completed");
    expect(progress).toEqual([
      { message: "Logging in to Steam", percent: undefined },
      { message: "Uploading to Steam", percent: undefined },
      { message: "Uploading to Steam", percent: 50 },
      { message: "Uploading to Steam", percent: 100 },
      { message: "Uploading to Steam (pass 2), 10%", percent: undefined },
    ]);
    expect(logs.filter((line) => line.includes("%"))).toEqual([
      "Uploading to Steam: 50%",
      "Uploading to Steam: 100%",
      "Uploading to Steam (pass 2): 10%",
    ]);
  });
});
