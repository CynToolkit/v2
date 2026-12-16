import { pairingTokenPattern } from "@pipelab/constants";
import { ref } from "vue";

/**
 * Whether an agent was paired during this visit, so the dialog can say the connection was lost
 * when it is opened again after a disconnect.
 */
export const wasPaired = ref(false);

/**
 * The token out of whatever was pasted: the bare token, or the terminal line around it.
 * Returns an empty string when no complete token is found.
 */
export const extractPairingToken = (pasted: string): string => {
  const trimmed = pasted.trim();
  if (pairingTokenPattern.test(trimmed)) return trimmed;
  return trimmed.split(/\s+/).find((word) => pairingTokenPattern.test(word)) ?? "";
};

/** Whether the pairing dialog is open; the agent notice opens it. */
export const pairingDialogVisible = ref(false);

export type PairingStage = "idle" | "connecting" | "starting" | "failed" | "lost";

/** What the pairing dialog shows, from the agent status and whether this visit ever reached it. */
export const getPairingStage = (
  status: "offline" | "connecting" | "starting" | "ready",
  attempted: boolean,
  wasReady: boolean,
): PairingStage => {
  if (status === "connecting") return "connecting";
  if (status === "starting" || status === "ready") return "starting";
  if (attempted) return "failed";
  return wasReady ? "lost" : "idle";
};
