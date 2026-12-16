import { localPairingPath, localPairingProtocol } from "@pipelab/constants";
import { describe, expect, test } from "vitest";
import type { IncomingMessage } from "node:http";
import {
  hasValidAuthToken,
  isAllowedOrigin,
  isAuthorizedRequest,
  isLoopbackHost,
  isTokenEnforced,
  requiresAuthentication,
} from "./server-security";
import { partialDouble } from "@pipelab/shared/test-doubles";

const request = (headers: Record<string, string>, url = "/") =>
  partialDouble<IncomingMessage>({ headers, url });

describe("server security policy", () => {
  test("treats loopback hosts as local and remote hosts as protected", () => {
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(requiresAuthentication("127.0.0.1")).toBe(false);
    expect(requiresAuthentication("0.0.0.0")).toBe(true);
  });

  test("accepts a bearer token or query token", () => {
    expect(hasValidAuthToken(request({ authorization: "Bearer secret" }), "secret")).toBe(true);
    expect(hasValidAuthToken(request({}, "/?token=secret"), "secret")).toBe(true);
    expect(hasValidAuthToken(request({ authorization: "Bearer wrong" }), "secret")).toBe(false);
  });

  test("allows same-origin and explicitly configured origins only", () => {
    expect(isAllowedOrigin(request({ host: "example.test", origin: "http://example.test" }))).toBe(
      true,
    );
    expect(
      isAllowedOrigin(request({ host: "example.test", origin: "https://trusted.test" }), [
        "https://trusted.test",
      ]),
    ).toBe(true);
    expect(isAllowedOrigin(request({ host: "example.test", origin: "https://evil.test" }))).toBe(
      false,
    );
  });

  test("requires both origin and authentication for remote requests", () => {
    const options = {
      host: "0.0.0.0",
      authToken: "secret",
      allowedOrigins: ["https://trusted.test"],
    };

    expect(
      isAuthorizedRequest(
        request({
          host: "example.test",
          origin: "https://trusted.test",
          authorization: "Bearer secret",
        }),
        options,
      ),
    ).toBe(true);
    expect(
      isAuthorizedRequest(
        request({ host: "example.test", origin: "https://trusted.test" }),
        options,
      ),
    ).toBe(false);
  });

  test("allows unauthenticated development access when explicitly enabled", () => {
    expect(
      isAuthorizedRequest(request({ host: "example.test", origin: "http://example.test" }), {
        host: "0.0.0.0",
        allowedOrigins: [],
        allowUnauthenticated: true,
      }),
    ).toBe(true);
  });

  test("requires the development renderer Origin to match the loopback WebSocket host", () => {
    const options = {
      host: "127.0.0.1",
      allowedOrigins: ["http://localhost:5173", "http://127.0.0.1:5173"],
      allowUnauthenticated: true,
    };

    expect(
      isAuthorizedRequest(
        request({ host: "127.0.0.1:49152", origin: "http://127.0.0.1:5173" }),
        options,
      ),
    ).toBe(true);
    expect(
      isAuthorizedRequest(
        request({ host: "127.0.0.1:49152", origin: "http://localhost:5173" }),
        options,
      ),
    ).toBe(false);
  });

  describe("loopback server with a configured token", () => {
    const options = {
      host: "127.0.0.1",
      authToken: "secret",
      allowedOrigins: ["http://localhost:5173", "http://127.0.0.1:5173"],
    };

    test("enforces the token even though the host is loopback", () => {
      expect(isTokenEnforced(options)).toBe(true);
      expect(isTokenEnforced({ host: "127.0.0.1" })).toBe(false);
    });

    test("rejects a local process that has no token, with or without an Origin", () => {
      expect(isAuthorizedRequest(request({ host: "127.0.0.1:49152" }), options)).toBe(false);
      expect(
        isAuthorizedRequest(
          request({ host: "127.0.0.1:49152", origin: "http://127.0.0.1:49152" }),
          options,
        ),
      ).toBe(false);
    });

    test("rejects a wrong token and accepts the right one", () => {
      expect(
        isAuthorizedRequest(request({ host: "127.0.0.1:49152" }, "/?token=wrong"), options),
      ).toBe(false);
      expect(
        isAuthorizedRequest(request({ host: "127.0.0.1:49152" }, "/?token=secret"), options),
      ).toBe(true);
    });

    test("still enforces the token in development mode", () => {
      expect(
        isAuthorizedRequest(request({ host: "127.0.0.1:49152" }), {
          ...options,
          allowUnauthenticated: true,
        }),
      ).toBe(false);
      expect(
        isAuthorizedRequest(
          request({ host: "127.0.0.1:49152", origin: "http://127.0.0.1:5173" }, "/?token=secret"),
          { ...options, allowUnauthenticated: true },
        ),
      ).toBe(true);
    });
  });
});

describe("opt-in hosted editor pairing", () => {
  const token = "a".repeat(64);
  const origin = "https://editor.example";
  const host = "127.0.0.1:34000";
  const pairing = { token, expiresAt: Infinity, origin, host };
  const options = { host: "127.0.0.1", hostedPairing: pairing };
  const headers = {
    host,
    origin,
    "sec-websocket-protocol": `${localPairingProtocol}, ${token}`,
  };
  const path = localPairingPath;

  test("allows only the fixed endpoint and authenticated exact browser origin", () => {
    expect(isAuthorizedRequest(request(headers, path), options)).toBe(true);
    for (const invalid of [
      { ...headers, origin: `${origin}.evil.test` },
      { ...headers, origin: "https://other.example" },
      { host, "sec-websocket-protocol": headers["sec-websocket-protocol"] },
      { ...headers, host: "localhost:34000" },
      { ...headers, host: "127.0.0.1:33753" },
      { ...headers, "sec-websocket-protocol": `${token}, ${localPairingProtocol}` },
      { ...headers, "sec-websocket-protocol": `${localPairingProtocol}, ${"b".repeat(64)}` },
    ])
      expect(isAuthorizedRequest(request(invalid, path), options)).toBe(false);
    expect(isAuthorizedRequest(request(headers, `${path}?token=${token}`), options)).toBe(false);
    expect(isAuthorizedRequest(request(headers, path), { host: "127.0.0.1" })).toBe(false);
    expect(
      isAuthorizedRequest(request(headers, path), {
        ...options,
        hostedPairing: { ...pairing, expiresAt: 0 },
      }),
    ).toBe(false);
  });

  test("refuses everything until the listening address is known", () => {
    expect(
      isAuthorizedRequest(request(headers, path), {
        ...options,
        hostedPairing: { ...pairing, host: "" },
      }),
    ).toBe(false);
  });

  test("a regular server never negotiates the pairing path", () => {
    expect(isAuthorizedRequest(request(headers, path), { host: "127.0.0.1" })).toBe(false);
  });
});
