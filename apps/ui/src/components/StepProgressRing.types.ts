export interface StepProgressRingProps {
  /** A progress that carries a percentage; without one the step shows its spinner instead. */
  progress: { message?: string; percent: number };
}
