const loopbackHostnames = ["127.0.0.1", "localhost", "[::1]"];

export type AgentUrlResult =
  | { ok: true; /** What the user sees and what is remembered. */ url: string; socketUrl: string }
  | { ok: false; reason: "invalid" | "insecure" };

/**
 * An agent's address as typed: an http(s) URL. The WebSocket address is derived from it, so a
 * deployment only ever deals with one URL per agent.
 *
 * A page served over https can only open secure connections, except to this machine, so an
 * `http://` agent elsewhere is refused up front instead of failing silently in the browser.
 */
export const parseAgentUrl = (
  input: string,
  pageProtocol: string = globalThis.location?.protocol ?? "https:",
): AgentUrlResult => {
  let parsed: URL;
  try {
    parsed = new URL(input.trim());
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.username ||
    parsed.password
  )
    return { ok: false, reason: "invalid" };
  if (
    pageProtocol === "https:" &&
    parsed.protocol === "http:" &&
    !loopbackHostnames.includes(parsed.hostname)
  )
    return { ok: false, reason: "insecure" };

  const url = `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  return { ok: true, url, socketUrl: url.replace(/^http/, "ws") };
};

/** Same agent whatever the trailing slash or letter case of the host. */
export const agentKey = (url: string): string => {
  const parsed = parseAgentUrl(url, "http:");
  return parsed.ok ? parsed.url : url;
};
