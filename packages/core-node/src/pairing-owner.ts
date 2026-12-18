import { createInterface } from "node:readline";
import type { PairedEditor, PairingRequest } from "./paired-editors";

/** What the owner needs to decide on a request: who is asking and the code to compare. */
export const describePairingRequest = (request: PairingRequest): string =>
  [
    `  Editor   ${request.name}`,
    `  Origin   ${request.origin}`,
    `  From     ${request.from}`,
    `  Code     ${request.code}   (it must match the code the editor shows)`,
    `  Request  ${request.id}`,
  ].join("\n");

export const describePairedEditor = (editor: PairedEditor): string =>
  `${editor.id.slice(0, 8)}  ${editor.name}  ${editor.origin}`;

/** Asks on the terminal; `signal` withdraws the question when the request is settled elsewhere. */
export const askYesNo = (question: string, signal?: AbortSignal): Promise<boolean> =>
  new Promise((resolve) => {
    const reader = createInterface({ input: process.stdin, output: process.stdout });
    const done = (answer: boolean) => {
      reader.close();
      resolve(answer);
    };
    if (signal?.aborted) return done(false);
    reader.question(`${question} [y/N] `, { signal }, (answer) =>
      done(/^y(es)?$/i.test(answer.trim())),
    );
    signal?.addEventListener("abort", () => done(false), { once: true });
  });
