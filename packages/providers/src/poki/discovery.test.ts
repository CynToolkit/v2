import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { partialDouble } from "@pipelab/shared/test-doubles";
import { pokiAccountConfigRoot } from "./auth";
import { discoverPoki } from "./discovery";

let root: string;
const services = () =>
  partialDouble<Parameters<typeof discoverPoki>[0]["services"]>({
    context: { getThirdPartyPath: (...parts: string[]) => join(root, ...parts) },
  });
const discover = (account = "studio") =>
  discoverPoki({ values: { account }, services: services() });
const signIn = async () => {
  const directory = join(pokiAccountConfigRoot(root, "studio"), "poki");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "auth.json"), JSON.stringify({ access_token: "t" }));
};
// The shape Poki's list endpoint returns (JSON:API), trimmed to what is read.
const game = (id: string, title?: string) => ({
  type: "games",
  id,
  attributes: title === undefined ? {} : { title },
});

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "poki-discovery-"));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

describe("discoverPoki", () => {
  it("lists the account's games by title, with the game ID as the value", async () => {
    await signIn();
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ data: [game("b", "Zebra"), game("a", "Apple")] }));
    const result = await discover();
    expect(result).toEqual({
      status: "ok",
      options: {
        project: [
          expect.objectContaining({ label: "Apple", value: "a" }),
          expect.objectContaining({ label: "Zebra", value: "b" }),
        ],
      },
    });
    expect(String(fetch.mock.calls[0][0])).toContain("/games?page=1&page_size=100");
  });

  it("tells two games with the same title apart by their ID", async () => {
    await signIn();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ data: [game("a", "Same"), game("b", "Same"), game("c")] }),
    );
    const result = await discover();
    expect(result.status === "ok" && result.options.project.map(({ label }) => label)).toEqual([
      "c",
      "Same (a)",
      "Same (b)",
    ]);
  });

  it("follows pages until one is not full", async () => {
    await signIn();
    const full = Array.from({ length: 100 }, (_, index) => game(`g${index}`, `Game ${index}`));
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ data: full }))
      .mockResolvedValueOnce(Response.json({ data: [game("last", "Last")] }));
    const result = await discover();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.status === "ok" && result.options.project).toHaveLength(101);
  });

  it("asks to sign in when the account has no saved login", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    expect(await discover()).toEqual({
      status: "unavailable",
      kind: "not-configured",
      reason: expect.stringContaining("Press Test"),
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says when Poki refuses the login, cannot be reached or answers in another shape", async () => {
    await signIn();
    const fetch = vi.spyOn(globalThis, "fetch");
    fetch.mockResolvedValueOnce(new Response("", { status: 401 })); // no refresh token saved
    expect((await discover()).status).toBe("unavailable");
    fetch.mockRejectedValueOnce(new Error("offline"));
    expect(await discover()).toMatchObject({
      kind: "failed",
      reason: "Poki could not be reached.",
    });
    fetch.mockResolvedValueOnce(Response.json({ status: "ok" }));
    expect(await discover()).toMatchObject({
      kind: "failed",
      reason: expect.stringContaining("not recognized"),
    });
    fetch.mockResolvedValueOnce(new Response("", { status: 502 }));
    expect(await discover()).toMatchObject({ kind: "failed", reason: "Poki answered HTTP 502." });
  });

  it("needs an account name", async () => {
    expect(await discover("")).toMatchObject({ kind: "not-configured" });
  });
});
