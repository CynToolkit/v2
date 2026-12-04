import { CommanderError } from "commander";
import { ink } from "./terminal";

export class CliError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: unknown,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

const writeStdout = process.stdout.write.bind(process.stdout);

export function writeJson(data: unknown, type = "result") {
  writeStdout(`${JSON.stringify({ schemaVersion: 1, type, data })}\n`);
}

export function reportError(error: unknown, machine: boolean) {
  if (error instanceof CommanderError && error.exitCode === 0) return;
  process.exitCode = error instanceof CommanderError ? error.exitCode : 1;
  if (!machine) {
    if (error instanceof CliError)
      console.error(`${ink("Error", "red", process.stderr)}: ${error.message}`);
    else if (!(error instanceof CommanderError)) console.error(error);
    return;
  }
  const message = error instanceof Error ? error.message : String(error);
  const code =
    error instanceof CliError
      ? error.code
      : error instanceof CommanderError
        ? "INVALID_ARGUMENTS"
        : "COMMAND_FAILED";
  writeJson(
    {
      code,
      message,
      ...(error instanceof CliError && error.details !== undefined
        ? { details: error.details }
        : {}),
    },
    "error",
  );
}

export function protectMachineStdout() {
  process.stdout.write = process.stderr.write.bind(process.stderr);
}
