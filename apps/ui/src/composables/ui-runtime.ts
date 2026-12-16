import { hostedEditorOrigin } from "./hosted-config";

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
 * The hosted editor, served from its own origin. Desktop and a CLI-served UI are served by the
 * agent itself, never match, and keep connecting to that agent on startup.
 */
export const isHostedEditor =
  uiEnvironment === "browser" &&
  typeof window !== "undefined" &&
  window.location.origin === hostedEditorOrigin;

export const shouldAutoConnectAgent =
  !isHostedEditor &&
  shouldAutoConnectAgentOnStartup(uiEnvironment, import.meta.env.VITE_PIPELAB_MODE);
