import {
  defaultHostedEditorOrigin,
  getLocalPairingCommand,
  getLocalPairingUrl,
  toOrigin,
  websocketPort,
} from "@pipelab/constants";

/**
 * Where this build is hosted, and which local agent it may pair with. Both come from the build
 * environment so a deployment on another origin, or an agent on another port, needs no code change:
 * `VITE_PIPELAB_HOSTED_ORIGIN` and `VITE_PIPELAB_SERVER_PORT`.
 */
export const hostedEditorOrigin: string =
  toOrigin(import.meta.env.VITE_PIPELAB_HOSTED_ORIGIN ?? "") ?? defaultHostedEditorOrigin;

export const pairingPort: number | string =
  import.meta.env.VITE_PIPELAB_SERVER_PORT || websocketPort;

export const pairingUrl = getLocalPairingUrl(pairingPort);

/** The command to show to the user so the agent matches this build. */
export const pairingCommand = getLocalPairingCommand({
  port: pairingPort,
  origin: hostedEditorOrigin,
});
