import type { ExecutionStep } from "@pipelab/shared";

export interface StepProgressProps {
  progress: NonNullable<ExecutionStep["progress"]>;
}
