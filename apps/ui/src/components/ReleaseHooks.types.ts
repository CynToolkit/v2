import type { ReleaseHookStage } from "@pipelab/shared";

export interface ReleaseHooksProps {
  stage: ReleaseHookStage;
  supported?: boolean;
  exporter?: boolean;
  destinationDefaults?: boolean;
}
