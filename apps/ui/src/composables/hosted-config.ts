import { getLocalPairingCommand, getLocalPairingUrl } from "@pipelab/constants";

/**
 * The local agent a hosted editor may pair with: loopback on the standard port. The command to
 * start it is built from the origin this page is served from, so a deployment on another origin
 * needs no build setting; it only differs from the default command when the origin does.
 */
export const pairingUrl = getLocalPairingUrl();

export const pairingCommand = getLocalPairingCommand({
  origin: typeof window === "undefined" ? undefined : window.location.origin,
});
