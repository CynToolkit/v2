import { ref } from "vue";

/**
 * Whether an agent was reached during this visit, so the dialog can say the connection was lost
 * when it is opened again after a disconnect.
 */
export const wasPaired = ref(false);

/** Whether the pairing dialog is open; the agent notice and the status chip open it. */
export const pairingDialogVisible = ref(false);

export type PairingStage =
  | "idle"
  | "connecting"
  | "awaiting-approval"
  | "starting"
  | "failed"
  | "lost";

/** What the pairing dialog shows, from the agent status and whether this visit ever reached it. */
export const getPairingStage = ({
  status,
  attempted,
  wasReady,
  awaitingApproval,
}: {
  status: "offline" | "connecting" | "starting" | "ready";
  attempted: boolean;
  wasReady: boolean;
  awaitingApproval: boolean;
}): PairingStage => {
  if (status === "connecting") return awaitingApproval ? "awaiting-approval" : "connecting";
  if (status === "starting" || status === "ready") return "starting";
  if (attempted) return "failed";
  return wasReady ? "lost" : "idle";
};
