/** What a release card is doing, independent of the interface language. */
export const RELEASE_STATUSES = [
  "ready",
  "attention",
  "output-required",
  "checking",
  "disabled",
  "unavailable",
  "not-configured",
  "not-used",
] as const;

export type ReleaseStatusKind = (typeof RELEASE_STATUSES)[number];

export interface ReleaseStatusProps {
  status: ReleaseStatusKind;
  /** Replaces the standard text of the status, such as the reason an output is unavailable. */
  label?: string;
  /** Explains the status on hover, such as the first error behind "Needs attention". */
  detail?: string;
}
