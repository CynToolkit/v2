import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkItchPreflight, testItchConnection } from "./itch/export";
import { pokiAccountConfigRoot } from "./poki/auth";
import { checkPokiPreflight, testPokiConnection } from "./poki/export";
import { testSteamConnection } from "./steam/preflight";
import { partialDouble } from "@pipelab/shared/test-doubles";

const itchContext = (apiKey = "key") => ({
  inputs: { accountConnectionId: "acct", project: "game" },
  connectionValues: { acct: { apiKey } },
  services: undefined,
});

describe("Itch preflight", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("verifies an accepted key", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(
        url.endsWith("/me")
          ? { user: { username: "me" } }
          : { games: [{ url: "https://me.itch.io/game" }] },
      ),
    );
    expect(await checkItchPreflight(itchContext())).toMatchObject({
      status: "verified",
      details: [expect.stringContaining("game")],
    });
  });

  it("does not block on network trouble or server errors", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    expect((await checkItchPreflight(itchContext())).status).toBe("unverifiable");
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    expect((await checkItchPreflight(itchContext())).status).toBe("unverifiable");
  });
});

describe("Poki and Steam preflight", () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "preflight-"));
    vi.stubEnv("XDG_CONFIG_HOME", join(root, "empty"));
    vi.stubEnv("LOCALAPPDATA", join(root, "empty"));
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  });

  const services = (thirdParty: string) => ({
    context: { getThirdPartyPath: (...parts: string[]) => join(thirdParty, ...parts) },
  });

  it("fails Poki without an account connection, then without its login, and checks the game once one exists", async () => {
    const context: Parameters<typeof checkPokiPreflight>[0] = {
      inputs: { project: "game" },
      connectionValues: {},
      services: partialDouble(services(join(root, "thirdparty"))),
    };
    expect((await checkPokiPreflight(context)).status).toBe("failed");

    const named: Parameters<typeof checkPokiPreflight>[0] = {
      ...context,
      inputs: { project: "game", accountConnectionId: "studio" },
      connectionValues: { studio: { account: "Studio" } },
    };
    // The login is checked with the connection, so a missing one is not this step's to report.
    expect((await checkPokiPreflight(named)).status).toBe("unverifiable");
    const accountRoot = pokiAccountConfigRoot(join(root, "thirdparty"), "Studio");
    const authDirectory = join(accountRoot, process.platform === "win32" ? "Poki" : "poki");
    await mkdir(authDirectory, { recursive: true });
    await writeFile(join(authDirectory, "auth.json"), "{}");
    // A login file without a token cannot be used to ask Poki, so this stays unverifiable.
    expect((await checkPokiPreflight(named)).status).toBe("unverifiable");
  });

  /** A stand-in for steamcmd.sh: logs each run to `calls`, prints `output`, exits with `code`. */
  const fakeSteamCmd = async (thirdParty: string, code: number, output = "") => {
    const dir = join(thirdParty, "steamcmd", process.platform);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "out.txt"), output);
    await rm(join(dir, "calls"), { force: true });
    await writeFile(
      join(dir, "steamcmd.sh"),
      `#!/bin/sh\ncd "$(dirname "$0")"\necho run >> calls\ncat out.txt\nexit ${code}\n`,
      { mode: 0o755 },
    );
    return async () =>
      (await readFile(join(dir, "calls"), "utf8").catch(() => "")).split("\n").filter(Boolean)
        .length;
  };

  const steamTest = (thirdParty: string) =>
    testSteamConnection({
      values: { username: "Studio" },
      services: partialDouble(services(thirdParty)),
    });

  it.skipIf(process.platform === "win32")(
    "fails a Steam account that SteamCMD cannot log in",
    async () => {
      const thirdParty = join(root, "thirdparty");
      await fakeSteamCmd(thirdParty, 5, "FAILED (No cached credentials and @NoPromptForPassword)");
      expect((await steamTest(thirdParty)).status).toBe("failed");

      // Steam being unreachable says nothing about the credentials.
      await fakeSteamCmd(thirdParty, 5, "Rate Limit Exceeded");
      expect((await steamTest(thirdParty)).status).toBe("unverifiable");
    },
  );

  it.skipIf(process.platform === "win32")(
    "verifies a logged-in Steam account with one SteamCMD login however many ask",
    async () => {
      const thirdParty = join(root, "thirdparty");
      const calls = await fakeSteamCmd(thirdParty, 0);
      const results = await Promise.all([steamTest(thirdParty), steamTest(thirdParty)]);
      const verifiedAsPipelab = {
        status: "verified",
        details: ["Signed in to Steam as Studio", expect.stringContaining("SteamCMD")],
      };
      expect(results).toEqual([verifiedAsPipelab, verifiedAsPipelab]);
      expect(await calls()).toBe(1);
    },
  );
});

describe("Connection tests", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("verifies and rejects an itch key from the connection's own values", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ user: { username: "me" } }));
    expect(await testItchConnection({ values: { apiKey: "k" }, services: {} })).toEqual({
      status: "verified",
      details: ["API key accepted for me"],
    });
    vi.stubGlobal("fetch", async () => new Response("", { status: 401 }));
    expect(await testItchConnection({ values: { apiKey: "k" }, services: {} })).toEqual({
      status: "failed",
      message: "The Itch API key was rejected.",
    });
  });

  it("fails a blank itch key without calling the network", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("network must not be used");
    });
    expect((await testItchConnection({ values: {}, services: {} })).status).toBe("failed");
  });

  it("does not block itch on network trouble", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    expect((await testItchConnection({ values: { apiKey: "k" }, services: {} })).status).toBe(
      "unverifiable",
    );
  });

  it("fails Poki and Steam for blank names and a missing Poki login", async () => {
    const root = await mkdtemp(join(tmpdir(), "conn-test-"));
    try {
      const services = partialDouble<Parameters<typeof testPokiConnection.test>[0]["services"]>({
        context: { getThirdPartyPath: (...parts: string[]) => join(root, "tp", ...parts) },
      });
      vi.stubEnv("XDG_CONFIG_HOME", join(root, "empty"));
      vi.stubEnv("LOCALAPPDATA", join(root, "empty"));
      expect((await testPokiConnection.test({ values: {}, services })).status).toBe("failed");
      expect(
        (await testPokiConnection.test({ values: { account: "studio" }, services })).status,
      ).toBe("failed");
      expect((await testSteamConnection({ values: {}, services })).status).toBe("failed");
    } finally {
      vi.unstubAllEnvs();
      await rm(root, { recursive: true, force: true });
    }
  });
});
