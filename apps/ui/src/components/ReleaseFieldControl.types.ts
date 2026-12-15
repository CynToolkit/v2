import type { PreflightFact, ReleaseFieldDefinition } from "@pipelab/shared";
import type { ReleaseFieldOption } from "@pipelab/shared";
import type { ValidationIssue } from "@pipelab/shared";

/**
 * Where a `discovered` field's choices stand. `ready` lists them; `loading` and `unavailable` keep
 * the saved value visible but not editable, because the field only accepts what the account lists.
 */
export interface ReleaseFieldDiscovery {
  status: "ready" | "loading" | "unavailable";
  /** Why the field is inert, with the way out. */
  message?: string;
  /** Where the missing setup is done. */
  link?: { to: string; label: string };
  /** Offers a Retry button next to the message. */
  retry?: boolean;
}

/** What the field's Test button last reported; `lines` say what Pipelab saw. */
export interface ReleaseFieldTest {
  status: "running" | "verified" | "failed" | "unverifiable";
  lines: string[];
  /** What Pipelab saw, as chips under the lines. */
  facts?: PreflightFact[];
}

export interface ReleaseFieldControlProps {
  field: ReleaseFieldDefinition;
  options: ReleaseFieldOption[];
  optionsPending?: boolean;
  discovery?: ReleaseFieldDiscovery;
  test?: ReleaseFieldTest;
  inputId: string;
  connectionBinding?: string;
  issues?: ValidationIssue[];
  allowPathEdit?: boolean;
  hideAdvanced?: boolean;
}

export interface ReleaseFieldControlEmits {
  "update:connection-binding": [connectionId: string];
  "add-connection": [integration: string];
  "retry-discovery": [];
  test: [];
  reconnect: [];
}
