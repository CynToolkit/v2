import { describe, expect, it } from "vitest";
import { agentKey, parseAgentUrl } from "./agent-url";

describe("parseAgentUrl", () => {
  it("derives the WebSocket address from the http address", () => {
    expect(parseAgentUrl("http://127.0.0.1:33753", "https:")).toEqual({
      ok: true,
      url: "http://127.0.0.1:33753",
      socketUrl: "ws://127.0.0.1:33753",
    });
    expect(parseAgentUrl(" https://agent.example.com/ ", "https:")).toEqual({
      ok: true,
      url: "https://agent.example.com",
      socketUrl: "wss://agent.example.com",
    });
  });

  it("keeps a path for an agent served under a prefix", () => {
    expect(parseAgentUrl("https://example.com/pipelab/", "https:")).toMatchObject({
      url: "https://example.com/pipelab",
      socketUrl: "wss://example.com/pipelab",
    });
  });

  it("refuses anything that is not an http(s) address without credentials", () => {
    for (const input of [
      "",
      "agent.example.com",
      "ws://agent.example.com",
      "ftp://x",
      "https://u:p@x.com",
    ])
      expect(parseAgentUrl(input, "https:")).toEqual({ ok: false, reason: "invalid" });
  });

  it("refuses a plain http agent that an https page cannot reach, except on this machine", () => {
    expect(parseAgentUrl("http://agent.example.com", "https:")).toEqual({
      ok: false,
      reason: "insecure",
    });
    expect(parseAgentUrl("http://localhost:33753", "https:").ok).toBe(true);
    expect(parseAgentUrl("http://[::1]:33753", "https:").ok).toBe(true);
    expect(parseAgentUrl("http://agent.example.com", "http:").ok).toBe(true);
  });

  it("identifies an agent the same way however it was typed", () => {
    expect(agentKey("HTTPS://Agent.Example.com/")).toBe(agentKey("https://agent.example.com"));
  });
});
