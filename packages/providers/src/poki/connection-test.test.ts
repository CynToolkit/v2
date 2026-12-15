import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { partialDouble } from "@pipelab/shared/test-doubles";
import { loginToPoki, pokiAccountConfigRoot } from "./auth";
import { testPokiConnection } from "./export";

vi.mock("./auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./auth")>()),
  loginToPoki: vi.fn(),
}));

type Prepare = NonNullable<typeof testPokiConnection.prepare>;

describe("Poki connection test sign-in", () => {
  let root: string;
  const services = () =>
    partialDouble<Parameters<Prepare>[0]["services"]>({
      context: { getThirdPartyPath: (...parts: string[]) => join(root, ...parts) },
    });
  const prepare = (interactive: boolean, account = "studio") => {
    const report = vi.fn();
    return {
      report,
      done: testPokiConnection.prepare!({
        values: { account },
        interactive,
        services: services(),
        report,
      }),
    };
  };

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "poki-connection-"));
    vi.mocked(loginToPoki).mockReset();
    // A developer machine may be headless; the other tests need a display.
    vi.stubEnv("DISPLAY", ":0");
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  });

  it("opens the browser sign-in, without a terminal, when the Test button finds no login", async () => {
    const { report, done } = prepare(true);
    await done;
    expect(loginToPoki).toHaveBeenCalledWith(
      expect.objectContaining({ thirdPartyPath: root, account: "studio", terminal: false }),
    );
    expect(report).toHaveBeenCalledWith({
      message: "Waiting for you to sign in to Poki in your browser",
    });
  });

  it("signs in through the screen's prompt, even with no display on this machine", async () => {
    vi.stubEnv("DISPLAY", "");
    vi.stubEnv("WAYLAND_DISPLAY", "");
    vi.spyOn(process, "platform", "get").mockReturnValue("linux");
    const prompt = vi.fn();
    try {
      await testPokiConnection.prepare!({
        values: { account: "studio" },
        interactive: true,
        services: services(),
        report: vi.fn(),
        prompt,
      });
      expect(loginToPoki).toHaveBeenCalledWith(
        expect.objectContaining({ prompt, terminal: false }),
      );
    } finally {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    }
  });

  it("does not wait for a browser on a machine with no display", async () => {
    vi.stubEnv("DISPLAY", "");
    vi.stubEnv("WAYLAND_DISPLAY", "");
    vi.spyOn(process, "platform", "get").mockReturnValue("linux");
    try {
      await prepare(true).done;
      expect(loginToPoki).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    }
  });

  it("never signs in during a run's preflight", async () => {
    await prepare(false).done;
    expect(loginToPoki).not.toHaveBeenCalled();
  });

  it("does not sign in again when the account already has a login", async () => {
    const directory = join(pokiAccountConfigRoot(root, "studio"), "poki");
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, "auth.json"), "{}");
    await prepare(true).done;
    expect(loginToPoki).not.toHaveBeenCalled();
  });

  it("does not sign in without an account name", async () => {
    await prepare(true, " ").done;
    expect(loginToPoki).not.toHaveBeenCalled();
  });
});
