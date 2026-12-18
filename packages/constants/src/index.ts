export const name = "Pipelab";
export const appIdentifier = "pipelab";

export const getAppBundleId = (version: string) =>
  version.includes("beta") ? "app.pipelab.desktop.beta" : "app.pipelab.desktop";

export const getProductName = (version: string) =>
  version.includes("beta") ? "PipelabBeta" : "Pipelab";

export const getProtocolName = (version: string) =>
  version.includes("beta") ? "pipelab-beta" : "pipelab";

export const outFolderName = (binName: string, platform: string, arch: string) => {
  let platformName = "";
  let archName = "";

  if (platform === "linux") {
    platformName = "linux";
  } else if (platform === "win32") {
    platformName = "win32";
  } else if (platform === "darwin") {
    platformName = "darwin";
  } else {
    throw new Error("Unsupported platform");
  }

  if (arch === "x64") {
    archName = "x64";
  } else if (arch === "arm") {
    archName = "arm";
  } else if (arch === "arm64") {
    archName = "arm64";
  } else if (arch === "ia32") {
    archName = "ia32";
  } else {
    throw new Error("Unsupported architecture");
  }

  return `${binName}-${platformName}-${archName}`;
};

/**
 * Get the binary name for a given platform
 * @param name
 * @param platform If not provided, it will try to use process.platform (Node.js only)
 * @returns
 */
export const getBinName = (name: string, platform?: string) => {
  const p = platform || (typeof process !== "undefined" ? process.platform : "unknown");
  if (p === "win32") {
    return `${name}.exe`;
  }
  if (p === "darwin") {
    return `${name}.app/Contents/MacOS/${name}`;
  }
  return name;
};

export const websocketPort = 33753;
export const defaultHostedEditorOrigin = "https://editor.pipelab.app";
export const docsUrl = "https://docs.pipelab.app";
/** How long an agent keeps a pairing request waiting for the owner. */
export const agentPairingTtlMinutes = 5;

/** The address of an agent on this machine, as a user types it. */
export const getLocalAgentUrl = (port: number | string = websocketPort) =>
  `http://127.0.0.1:${port}`;

/**
 * The command that starts an agent this editor can pair with. `origin` is only spelled out when
 * it is not the default hosted editor.
 */
export const getServeCommand = ({ origin = defaultHostedEditorOrigin }: { origin?: string } = {}) =>
  origin === defaultHostedEditorOrigin
    ? "pipelab serve"
    : `pipelab serve --allowed-origin ${origin}`;

/** `value` as a browser origin (scheme, host and port only), or undefined when it is not one. */
export const toOrigin = (value: string): string | undefined => {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return value === url.origin || value === `${url.origin}/` ? url.origin : undefined;
  } catch {
    return undefined;
  }
};
export const uiDevPort = 5173;

export const uiDevServerInstruction = "pnpm dev --filter=@pipelab/ui";

export const getUiDevServerFatalError = (port: number) => `
--------------------------------------------------------------------------------
  [FATAL ERROR] UI dev server is NOT running on port ${port}
  Please start it manually before running the desktop app:
    '${uiDevServerInstruction}'
--------------------------------------------------------------------------------`;

export const getUiDevServerMissingWarning = () => `
--------------------------------------------------------------------------------
  [DEVELOPMENT MODE] CLI server started (API/WebSocket).
  Start the UI dev server separately on port ${uiDevPort}.
  Open the UI at http://<host>:${uiDevPort}.
--------------------------------------------------------------------------------`;

export const SandboxFolder = {
  Packages: "packages",
  ThirdParty: "thirdparty",
  Config: "config",
  Temp: "temp",
  Cache: "cache",
  Pnpm: "pnpm",
  Artifacts: "artifacts",
} as const;

export type SandboxFolder = (typeof SandboxFolder)[keyof typeof SandboxFolder];

export const DEFAULT_NODE_VERSION = "24.14.1";
export const DEFAULT_PNPM_VERSION = "10.12.0";
export * from "./password-rules";
