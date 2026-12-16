import { timingSafeEqual } from "node:crypto";
import { localPairingPath, localPairingProtocol, pairingTokenPattern } from "@pipelab/constants";
import type { IncomingMessage } from "node:http";
import type { IsTokenEnforcedOptions } from "./server-security.types";

export const DEFAULT_SERVER_HOST = "127.0.0.1";
export const DEFAULT_ALLOWED_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];

/** A single-purpose grant for one hosted editor origin to reach this loopback agent. */
export interface HostedPairing {
  token: string;
  expiresAt: number;
  /** The exact browser origin allowed to pair. */
  origin: string;
  /** The exact Host header of the loopback address the agent listens on; empty until known. */
  host: string;
}

export interface ServerSecurityOptions {
  host?: string;
  authToken?: string;
  hostedPairing?: HostedPairing;
  allowedOrigins?: string[];
  allowUnauthenticated?: boolean;
}

export const isLoopbackHost = (host: string): boolean =>
  host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";

export const requiresAuthentication = (host: string): boolean => !isLoopbackHost(host);

/** A configured token is always enforced, including on loopback binds. */
export const isTokenEnforced = (options: ServerSecurityOptions & IsTokenEnforcedOptions): boolean =>
  Boolean(options.authToken) || requiresAuthentication(options.host);

export const hasValidAuthToken = (
  request: IncomingMessage,
  expectedToken: string | undefined,
): boolean => {
  if (!expectedToken) return false;

  const authorization = request.headers.authorization;
  if (authorization === `Bearer ${expectedToken}`) return true;

  const requestUrl = new URL(request.url || "/", "http://localhost");
  return requestUrl.searchParams.get("token") === expectedToken;
};

export const isAllowedOrigin = (
  request: IncomingMessage,
  allowedOrigins: string[] = [],
  serverHost?: string,
): boolean => {
  const origin = request.headers.origin;
  if (!origin) return true;
  if ((origin === "null" || origin === "file://") && serverHost && isLoopbackHost(serverHost)) {
    return true;
  }
  if (allowedOrigins.includes(origin)) return true;

  const host = request.headers.host;
  return origin === `http://${host}` || origin === `https://${host}`;
};

const isHostedPairingRequest = (
  request: IncomingMessage,
  pairing: HostedPairing,
  now = Date.now(),
): boolean => {
  const offered = request.headers["sec-websocket-protocol"];
  if (
    now >= pairing.expiresAt ||
    request.headers.origin !== pairing.origin ||
    !pairing.host ||
    request.headers.host !== pairing.host ||
    request.url !== localPairingPath ||
    typeof offered !== "string"
  )
    return false;
  const [protocol, token, ...extra] = offered.split(",").map((value) => value.trim());
  return (
    protocol === localPairingProtocol &&
    extra.length === 0 &&
    typeof token === "string" &&
    pairingTokenPattern.test(token) &&
    timingSafeEqual(Buffer.from(token), Buffer.from(pairing.token))
  );
};

export const isAuthorizedRequest = (
  request: IncomingMessage,
  options: ServerSecurityOptions & IsTokenEnforcedOptions,
): boolean => {
  if (options.hostedPairing) return isHostedPairingRequest(request, options.hostedPairing);
  // Never negotiate the reserved protocol/path on a normal CLI or Desktop server.
  if (request.url?.split("?")[0] === localPairingPath) return false;
  if (options.allowUnauthenticated && !options.authToken) {
    const origin = request.headers.origin;
    if (!origin) return true;
    try {
      const originHost = new URL(origin).hostname;
      const requestHost = new URL(`http://${request.headers.host || "localhost"}`).hostname;
      return originHost === requestHost;
    } catch {
      return false;
    }
  }
  if (!isAllowedOrigin(request, options.allowedOrigins, options.host)) return false;
  if (!isTokenEnforced(options)) return true;
  return hasValidAuthToken(request, options.authToken);
};
