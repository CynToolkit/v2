import type { IconType } from "@pipelab/shared";

export interface OutputIconProps {
  /** Engine, source or provider icon. */
  icon?: IconType;
  /** Icon class used when `icon` has none. */
  fallback?: string;
  /** Icon class of the operating system, drawn as a small badge on the corner. */
  badge?: string;
}
