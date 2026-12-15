import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exchangeTokenFromReturnUrl, loginToPoki, pokiAccountConfigRoot } from "./auth";

const origin = "http://localhost:4321";

describe("exchangeTokenFromReturnUrl", () => {
  it("reads the token from the address the browser ends on", () => {
    expect(exchangeTokenFromReturnUrl(` ${origin}/?exchange_token=abc `, origin)).toBe("abc");
  });

  it.each([
    ["not a url", /not a URL/],
    ["https://example.com/?exchange_token=abc", /return URL/],
    [`${origin}/other?exchange_token=abc`, /return URL/],
    [`${origin}/`, /does not contain/],
  ])("refuses %s", (pasted, message) => {
    expect(() => exchangeTokenFromReturnUrl(pasted, origin)).toThrow(message);
  });
});

describe("loginToPoki with a prompt", () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "poki-login-"));
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(root, { recursive: true, force: true });
  });

  const stubExchange = () =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ access_token: "secret" }))),
    );

  it("shows the link, asks again after a wrong paste, and saves the login from the right one", async () => {
    stubExchange();
    const requests: Array<{ url: string; error?: string }> = [];
    const prompt = vi.fn(async (request: { url: string; error?: string }) => {
      requests.push(request);
      if (requests.length === 1) return "https://example.com/";
      const callback = new URL(request.url).searchParams.get("cli");
      return `${callback}/?exchange_token=good`;
    });

    await loginToPoki({ thirdPartyPath: root, account: "studio", terminal: false, prompt });

    expect(requests[0].url).toMatch(
      /^https:\/\/app\.poki\.dev\/signin\/\?cli=http%3A%2F%2Flocalhost%3A\d+$/,
    );
    expect(requests[0].error).toBeUndefined();
    expect(requests[1].error).toMatch(/return URL/);
    const saved = await readFile(
      join(pokiAccountConfigRoot(root, "studio"), "poki", "auth.json"),
      "utf8",
    );
    expect(JSON.parse(saved)).toEqual({ access_token: "secret" });
  });

  it("stops when the person cancels", async () => {
    const prompt = vi.fn().mockRejectedValue(new Error("Sign-in cancelled."));
    await expect(
      loginToPoki({ thirdPartyPath: root, account: "studio", terminal: false, prompt }),
    ).rejects.toThrow("Sign-in cancelled.");
  });

  it("withdraws the question once the browser itself reaches this machine", async () => {
    let withdrawn = false;
    const prompt = vi.fn(
      (request: { url: string }, signal?: AbortSignal) =>
        new Promise<string>((_, reject) => {
          const callback = new URL(request.url).searchParams.get("cli")!;
          void fetch(`${callback}/?exchange_token=viaBrowser`, { method: "GET" }).catch(
            () => undefined,
          );
          signal?.addEventListener("abort", () => {
            withdrawn = true;
            reject(new Error("withdrawn"));
          });
        }),
    );
    // The stubbed fetch cannot reach the local server, so reach it with the real one.
    vi.unstubAllGlobals();
    const realFetch = fetch;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url.startsWith("https://auth.poki.io")
        ? Promise.resolve(new Response(JSON.stringify({ access_token: "secret" })))
        : realFetch(url, init),
    );

    await loginToPoki({ thirdPartyPath: root, account: "studio", terminal: false, prompt });
    expect(withdrawn).toBe(true);
  });
});
