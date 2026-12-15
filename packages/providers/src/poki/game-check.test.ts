import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshPokiLogin } from "./api";
import { verifyPokiGame } from "./export";

const roots: string[] = [];
const loginRoot = async () => {
  const root = await mkdtemp(join(tmpdir(), "poki-check-"));
  roots.push(root);
  await mkdir(join(root, "poki"));
  await writeFile(
    join(root, "poki", "auth.json"),
    JSON.stringify({ access_token: "old", refresh_token: "r" }),
  );
  return root;
};
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("verifyPokiGame", () => {
  // The shape Poki's game endpoint returns (JSON:API), trimmed.
  const gameAnswer = Response.json({ data: { type: "games", id: "g", attributes: {} } });

  it("verifies a game the login can open", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(gameAnswer.clone());
    expect(await verifyPokiGame(await loginRoot(), "g")).toEqual({
      status: "verified",
      details: ["Game g found on this account"],
    });
  });
  it("does not verify an answer in an unrecognized shape", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ status: "ok" }));
    const result = await verifyPokiGame(await loginRoot(), "g");
    expect(result.status).toBe("unverifiable");
  });
  it("refreshes an expired token in memory and retries", async () => {
    const calls = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("", { status: 401 }))
      .mockResolvedValueOnce(Response.json({ access_token: "new" }))
      .mockResolvedValueOnce(gameAnswer.clone());
    expect(await verifyPokiGame(await loginRoot(), "g")).toEqual({
      status: "verified",
      details: ["Game g found on this account"],
    });
    expect(calls).toHaveBeenCalledTimes(3);
  });
  it("fails a game the login cannot open", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 403 }));
    expect((await verifyPokiGame(await loginRoot(), "sdsd")).status).toBe("failed");
  });
  it("does not block on server trouble", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 502 }));
    expect((await verifyPokiGame(await loginRoot(), "g")).status).toBe("unverifiable");
  });
});

describe("refreshPokiLogin", () => {
  const savedLogin = async (root: string) =>
    JSON.parse(await readFile(join(root, "poki", "auth.json"), "utf8"));

  it("saves the renewed token and keeps the rest of the login", async () => {
    const root = await loginRoot();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ access_token: "new" }));

    expect(await refreshPokiLogin(root)).toBe("refreshed");
    expect(await savedLogin(root)).toEqual({ access_token: "new", refresh_token: "r" });
  });

  it("leaves the login alone when Poki refuses the refresh token", async () => {
    const root = await loginRoot();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 401 }));

    expect(await refreshPokiLogin(root)).toBe("rejected");
    expect((await savedLogin(root)).access_token).toBe("old");
  });

  it("leaves the login alone when Poki cannot be reached", async () => {
    const root = await loginRoot();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));

    expect(await refreshPokiLogin(root)).toBe("unreachable");
    expect((await savedLogin(root)).access_token).toBe("old");
  });

  it("has nothing to renew for a developer token or a missing login", async () => {
    const root = await loginRoot();
    await writeFile(
      join(root, "poki", "auth.json"),
      JSON.stringify({ access_token: "t", access_type: "Token", refresh_token: "r" }),
    );
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    expect(await refreshPokiLogin(root)).toBe("unchanged");
    expect(await refreshPokiLogin(join(root, "missing"))).toBe("unchanged");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
