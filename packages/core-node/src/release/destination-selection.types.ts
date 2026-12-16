import type { ReleaseConfig, ValidationIssue } from "@pipelab/shared";

/** A destination chosen for one run: its id, or `id:slot` to ship a single slot of it. */
export type DestinationSelector = string;

export interface ScopedReleaseConfig {
  /** The workflow with every unselected destination (and slot) turned off; the input when issues exist. */
  config: ReleaseConfig;
  issues: ValidationIssue[];
}
