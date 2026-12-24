import type { ElectronAPI } from "@electron-toolkit/preload";
import type { PipelabBridge } from "@pipelab/shared";

declare global {
  interface Window {
    electron: ElectronAPI;
    version?: string;
    isPackaged?: boolean;
    /** Set by Desktop when `DO_NOT_TRACK` or `PIPELAB_TELEMETRY=0` is in its environment. */
    telemetryDisabled?: boolean;
    isTest?: boolean;
    isCI?: boolean;
    pipelab?: PipelabBridge;
  }
}
 // Make this a module
