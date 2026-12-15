import { homedir } from "node:os";

/** The subset of the PostHog client the crash reporter uses. */
export interface CrashReportClient {
  capture(message: { distinctId: string; event: string; properties: Record<string, string> }): void;
  flush(): Promise<void>;
  shutdown(shutdownTimeoutMs?: number): Promise<void>;
}

export interface CrashReporterOptions {
  /** `undefined` disables reporting (non-production builds). */
  client: CrashReportClient | undefined;
  /**
   * Asked before every report and flush, so a user who turns reporting off stops it immediately.
   * Omitted means always allowed.
   */
  isEnabled?: () => boolean;
  /** Identifies the reporting process, e.g. `desktop-main-process`. */
  distinctId: string;
  version: string;
  platform?: string;
  homeDirectory?: string;
  /** Upper bound for waiting on the network before giving up. */
  timeoutMs?: number;
}

export interface CrashReporter {
  /** Reports a crash and waits (bounded) for it to be sent. Never throws. */
  report(event: string, error: unknown): Promise<void>;
  /** Flushes and closes the client (bounded). Never throws. */
  shutdown(): Promise<void>;
}

const DEFAULT_TIMEOUT_MS = 2000;

/** Replaces the user's home directory so file paths in messages and stacks stay anonymous. */
export const redactHomeDirectory = (text: string, homeDirectory: string = homedir()): string => {
  if (!homeDirectory) return text;
  return text.split(homeDirectory).join("~");
};

const withTimeout = async (work: Promise<unknown>, timeoutMs: number): Promise<void> => {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      work,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } catch {
    // Reporting must never throw from a crash handler.
  } finally {
    clearTimeout(timer);
  }
};

export const createCrashReporter = (options: CrashReporterOptions): CrashReporter => {
  const { client, distinctId, version } = options;
  const isEnabled = () => {
    try {
      return options.isEnabled?.() ?? true;
    } catch {
      return false;
    }
  };
  const platform = options.platform ?? process.platform;
  const homeDirectory = options.homeDirectory ?? homedir();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return {
    async report(event, error) {
      if (!client || !isEnabled()) return;
      try {
        const message = error instanceof Error ? error.message : String(error);
        const stack = error instanceof Error ? error.stack : undefined;
        client.capture({
          distinctId,
          event,
          properties: {
            message: redactHomeDirectory(message, homeDirectory),
            stack: stack ? redactHomeDirectory(stack, homeDirectory) : "",
            platform,
            version,
          },
        });
      } catch {
        return;
      }
      await withTimeout(client.flush(), timeoutMs);
    },
    async shutdown() {
      if (!client) return;
      await withTimeout(client.shutdown(timeoutMs), timeoutMs);
    },
  };
};
