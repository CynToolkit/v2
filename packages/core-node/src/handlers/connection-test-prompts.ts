import { randomUUID } from "node:crypto";
import type {
  ConnectionTestAnswerInput,
  ConnectionTestPrompt,
  ConnectionTestPromptEvent,
  ConnectionTestPromptRequest,
} from "@pipelab/shared";

interface PendingPrompt {
  resolve: (value: string) => void;
  reject: (error: Error) => void;
}

/** What a host sends to the person who pressed Test, while the test waits on them. */
export interface ConnectionTestPromptSink {
  open: (prompt: ConnectionTestPromptEvent) => void | Promise<void>;
  close: (id: string) => void | Promise<void>;
}

/**
 * The questions running connection tests are waiting on, by id. A test asks through `promptFor`;
 * the person's answer arrives later, from another request, through `answer`.
 */
export class ConnectionTestPrompts {
  private readonly pending = new Map<string, PendingPrompt>();

  promptFor(sink: ConnectionTestPromptSink): ConnectionTestPrompt {
    return (request: ConnectionTestPromptRequest, signal?: AbortSignal) =>
      new Promise<string>((resolve, reject) => {
        const id = randomUUID();
        const finish = () => {
          signal?.removeEventListener("abort", onAbort);
          this.pending.delete(id);
          void sink.close(id);
        };
        const onAbort = () => {
          finish();
          reject(new Error("The question was withdrawn."));
        };
        if (signal?.aborted) return onAbort();
        this.pending.set(id, {
          resolve: (value) => {
            signal?.removeEventListener("abort", onAbort);
            this.pending.delete(id);
            resolve(value);
          },
          reject: (error) => {
            finish();
            reject(error);
          },
        });
        signal?.addEventListener("abort", onAbort, { once: true });
        void sink.open({ ...request, id });
      });
  }

  /** Delivers an answer, or cancels the question when `value` is missing. False if it is gone. */
  answer({ id, value }: ConnectionTestAnswerInput): boolean {
    const pending = this.pending.get(id);
    if (!pending) return false;
    if (value === undefined) pending.reject(new Error("Sign-in cancelled."));
    else pending.resolve(value);
    return true;
  }

  /** Cancels every open question, for a host that is shutting down. */
  cancelAll() {
    for (const id of this.pending.keys()) this.answer({ id });
  }
}
