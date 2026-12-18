import type { IncomingMessage } from "node:http";
import type { PairingGate } from "./pairing-gate";
import type { IsTokenEnforcedOptions } from "./server-security.types";

export const DEFAULT_SERVER_HOST = "127.0.0.1";
export const DEFAULT_ALLOWED_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];

export interface ServerSecurityOptions {
  host?: string;
  authToken?: string;
  /** Admits editors served from other origins once the owner approves them. */
  pairing?: PairingGate;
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

export const isAuthorizedRequest = (
  request: IncomingMessage,
  options: ServerSecurityOptions & IsTokenEnforcedOptions,
): boolean => {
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

/**
 * A browser from a pairing origin is admitted by the pairing handshake, unless it already carries
 * the server's token (an existing remote setup keeps working when its origin is also allowed).
 */
export const needsPairingHandshake = (
  request: IncomingMessage,
  options: ServerSecurityOptions,
): boolean =>
  Boolean(options.pairing?.isPairingOrigin(request.headers.origin)) &&
  !hasValidAuthToken(request, options.authToken);
