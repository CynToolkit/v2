import type { ReleaseHookStage } from "@pipelab/shared";

export interface ReleaseHooksProps {
  stage: ReleaseHookStage;
  supported?: boolean;
  exporter?: boolean;
  destinationDefaults?: boolean;
  /** Values known while editing, by variable name. The others show a placeholder. */
  values?: Readonly<Record<string, string | undefined>>;
}
