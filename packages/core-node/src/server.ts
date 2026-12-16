import { PipelabContext, isDev, registerAllHandlers, webSocketServer } from "./index";
import { resolveBundledUiFolder } from "./bundled-cli";
import { startTriggerScheduler } from "./triggers";
import { rendererSecurityHeaders } from "./renderer-csp";
import {
  defaultHostedEditorOrigin,
  getUiDevServerMissingWarning,
  pairingTokenTtlMinutes,
  toOrigin,
  uiDevPort,
} from "@pipelab/constants";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import http from "http";
import handler from "serve-handler";
import {
  DEFAULT_ALLOWED_ORIGINS,
  DEFAULT_SERVER_HOST,
  type HostedPairing,
  type ServerSecurityOptions,
} from "./server-security";
import { markDesktopHosted } from "./desktop-host";
import type { ServerSecurityHost } from "./server.types";

export interface ServeOptions {
  port: string | number;
  userData?: string;
  nodePath?: string;
  pnpmPath?: string;
  host?: string;
  authToken?: string;
  allowedOrigin?: string;
  pairHostedEditor?: boolean;
  /** The browser origin allowed to pair. Defaults to the hosted editor. */
  hostedEditorOrigin?: string;
  /** Set when the Desktop app runs the server inside its own process. */
  desktopHosted?: boolean;
}

let startupDone = false;

export const sendStartupProgress = (message: string) => {
  // Late progress (e.g. a run installing PNPM) must not replace the sticky "done" event
  // that new clients replay, or they would sit on the splash screen forever.
  if (startupDone) return;
  webSocketServer.broadcast("startup:progress", {
    type: "progress",
    data: { message },
  });
};

export const sendStartupReady = () => {
  startupDone = true;
  console.log(`[Startup Progress] Ready!`);
  webSocketServer.broadcast("startup:progress", {
    type: "done",
  });
};

export async function serveCommand(options: ServeOptions, version: string, cliDirname: string) {
  if (!options.userData) throw new Error("userDataPath is required for serveCommand");
  if (options.hostedEditorOrigin && !options.pairHostedEditor)
    throw new Error("--hosted-editor-origin only applies with --pair-hosted-editor.");
  const pairingOrigin = toOrigin(options.hostedEditorOrigin ?? defaultHostedEditorOrigin);
  if (options.pairHostedEditor) {
    if (!pairingOrigin)
      throw new Error("--hosted-editor-origin must be an origin such as https://editor.example.");
    if (
      (options.host ?? DEFAULT_SERVER_HOST) !== DEFAULT_SERVER_HOST ||
      options.authToken ||
      options.allowedOrigin ||
      options.desktopHosted
    )
      throw new Error(
        `Hosted pairing listens on ${DEFAULT_SERVER_HOST} only and cannot be combined with auth or origin overrides.`,
      );
  }
  const pairing: HostedPairing | undefined =
    options.pairHostedEditor && pairingOrigin
      ? { token: randomBytes(32).toString("hex"), expiresAt: 0, origin: pairingOrigin, host: "" }
      : undefined;
  if (options.desktopHosted) markDesktopHosted();
  const releaseTag = version.includes("beta") ? "beta" : "latest";
  const context = new PipelabContext({
    userDataPath: options.userData,
    releaseTag,
  });
  const security: ServerSecurityOptions & ServerSecurityHost = {
    host: options.host || DEFAULT_SERVER_HOST,
    authToken: pairing ? undefined : options.authToken || process.env.PIPELAB_AUTH_TOKEN,
    hostedPairing: pairing,
    allowUnauthenticated: isDev,
    allowedOrigins: [
      ...DEFAULT_ALLOWED_ORIGINS,
      ...(options.allowedOrigin ? [options.allowedOrigin] : []),
    ],
  };
  let rawAssetFolder: string | undefined;
  let securityHeaders: ReturnType<typeof rendererSecurityHeaders> | undefined;
  if (!isDev) {
    rawAssetFolder = resolveBundledUiFolder(cliDirname);
    if (existsSync(rawAssetFolder)) securityHeaders = rendererSecurityHeaders(rawAssetFolder);
  }

  const server = http.createServer(async (request, response) => {
    if (isDev) {
      const requestHost = request.headers.host?.split(":")[0] || "localhost";
      response.writeHead(302, {
        Location: `http://${requestHost}:${uiDevPort}${request.url || "/"}`,
      });
      response.end();
      return;
    }

    if (!rawAssetFolder || !existsSync(rawAssetFolder)) {
      response.writeHead(404, { "Content-Type": "text/plain" });
      response.end(
        `Error: UI directory not found at ${rawAssetFolder}.\n` +
          "Please run 'pnpm build' in apps/ui to generate the distribution.",
      );
      return;
    }

    return handler(request, response, {
      public: rawAssetFolder,
      rewrites: [{ source: "/**", destination: "/index.html" }],
      headers: securityHeaders,
    });
  });

  // Start the server EARLY so the UI can connect and receive progress updates
  await webSocketServer.start(Number(options.port), server, security);

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Pipelab server started without a TCP address.");
  }
  const boundPort = address.port;
  console.log(`Pipelab server listening on port ${boundPort}`);

  if (pairing) {
    // Until these are set no pairing request is accepted.
    pairing.host = `${DEFAULT_SERVER_HOST}:${boundPort}`;
    pairing.expiresAt = Date.now() + pairingTokenTtlMinutes * 60_000;
    console.log(
      `Open ${pairing.origin}/dashboard and paste this pairing token (expires in ${pairingTokenTtlMinutes} minutes):`,
    );
    console.log(pairing.token);
  }

  if (isDev) {
    console.info(getUiDevServerMissingWarning());
    console.log(`UI available at http://localhost:${uiDevPort}`);
  } else {
    console.log(`UI available at http://127.0.0.1:${boundPort}`);
  }

  await registerAllHandlers({
    version,
    context,
  });

  const triggers = startTriggerScheduler(context);
  server.on("close", () => triggers.stop());

  sendStartupReady();

  return { server, port: boundPort };
}
