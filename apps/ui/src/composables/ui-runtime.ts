export type UiEnvironment = "desktop" | "browser";

export const getUiEnvironment = (hasElectronBridge: boolean): UiEnvironment =>
  hasElectronBridge ? "desktop" : "browser";

// The build flag controls whether the browser tries to discover an agent on
// startup. It does not restrict a later explicit connection after pairing.
export const shouldAutoConnectAgentOnStartup = (
  environment: UiEnvironment,
  configuredMode: string | undefined,
) => environment === "desktop" || configuredMode !== "hosted";

export const uiEnvironment = getUiEnvironment(
  typeof window !== "undefined" && Boolean(window.electron),
);

/**
 * The hosted editor: a browser build with the hosted startup policy. Desktop and a CLI-served UI
 * are served by their own agent, are never hosted, and keep connecting to it on startup.
 */
export const isHostedEditor = !shouldAutoConnectAgentOnStartup(
  uiEnvironment,
  import.meta.env.VITE_PIPELAB_MODE,
);

export const shouldAutoConnectAgent = !isHostedEditor;
