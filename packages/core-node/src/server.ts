import { PipelabContext, isDev, registerAllHandlers, webSocketServer } from "./index";
import { resolveBundledUiFolder } from "./bundled-cli";
import { startTriggerScheduler } from "./triggers";
import { rendererSecurityHeaders } from "./renderer-csp";
import { getUiDevServerMissingWarning, uiDevPort } from "@pipelab/constants";
import { PairedEditorStore } from "./paired-editors";
import { PairingGate, resolvePairingOrigins } from "./pairing-gate";
import { askYesNo, describePairingRequest } from "./pairing-owner";
import { existsSync } from "node:fs";
import http from "http";
import handler from "serve-handler";
import {
  DEFAULT_ALLOWED_ORIGINS,
  DEFAULT_SERVER_HOST,
  isLoopbackHost,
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
  /** Browser origins of editors that may pair with this agent, besides the hosted editor. */
  allowedOrigin?: string | string[];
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
  if (options.desktopHosted) markDesktopHosted();
  const releaseTag = version.includes("beta") ? "beta" : "latest";
  const context = new PipelabContext({
    userDataPath: options.userData,
    releaseTag,
  });
  // The Desktop app's own server is reached by its own window; every other agent can be paired.
  const pairingStore = options.desktopHosted ? undefined : new PairedEditorStore(options.userData);
  const pairingAbort = new Map<string, AbortController>();
  // One terminal question at a time, in the order requests arrive.
  let prompting: Promise<void> = Promise.resolve();
  const pairing = pairingStore
    ? new PairingGate({
        store: pairingStore,
        origins: resolvePairingOrigins(options.allowedOrigin),
        onRequest: (request) => {
          console.log(
            [
              "",
              "An editor asks to pair with this agent:",
              describePairingRequest(request),
              "",
              `Approve it with \`pipelab pair approve ${request.id}\`.`,
              "",
            ].join("\n"),
          );
          // On a terminal the owner can also answer right here.
          if (!process.stdin.isTTY) return;
          const abort = new AbortController();
          pairingAbort.set(request.id, abort);
          prompting = prompting.then(async () => {
            if (abort.signal.aborted) return;
            const approved = await askYesNo(
              "The editor shows this exact code. Approve it?",
              abort.signal,
            );
            pairingAbort.delete(request.id);
            if (abort.signal.aborted) return;
            try {
              if (approved) pairingStore.approve(request.id);
              else pairingStore.deny(request.id);
            } catch {
              // Already answered with \`pipelab pair\`.
            }
          });
        },
        onSettled: (request, outcome) => {
          pairingAbort.get(request.id)?.abort();
          pairingAbort.delete(request.id);
          console.log(
            outcome === "approved"
              ? `Paired with ${request.name} (${request.origin}).`
              : `Pairing request ${request.id} ${outcome === "withdrawn" ? "was withdrawn" : `was ${outcome}`}.`,
          );
        },
      })
    : undefined;
  const host = options.host || DEFAULT_SERVER_HOST;
  const security: ServerSecurityOptions & ServerSecurityHost = {
    host,
    authToken: options.authToken || process.env.PIPELAB_AUTH_TOKEN,
    pairing,
    allowUnauthenticated: isDev,
    allowedOrigins: [...DEFAULT_ALLOWED_ORIGINS, ...[options.allowedOrigin ?? []].flat()],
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

  if (isDev) {
    console.info(getUiDevServerMissingWarning());
    console.log(`UI available at http://localhost:${uiDevPort}`);
  } else {
    console.log(`UI available at http://127.0.0.1:${boundPort}`);
  }
  if (pairing) {
    console.log(
      `Editors served from ${pairing.origins.join(", ")} can pair with this agent. Requests are approved here or with \`pipelab pair\`.`,
    );
    if (!isLoopbackHost(host))
      console.log(
        "This agent listens beyond this machine: put it behind HTTPS (a reverse proxy or tunnel), since a hosted editor only reaches secure agents.",
      );
    webSocketServer.onClientChange((event, name) =>
      console.log(
        event === "connected" ? `Editor connected: ${name}.` : `Editor disconnected: ${name}.`,
      ),
    );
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
