#!/usr/bin/env node
import { isDev, isTelemetryEnabledFor, resolvePairingOrigins } from "@pipelab/core-node";
import { resolveCliVersion, startServer } from "./serve";
import { historyCommand } from "./commands/history";
import { usageCommand, purgeCommand } from "./commands/maintenance";
import { setupCommand } from "./commands/setup";
import { registerSettingsCommands } from "./commands/settings";
import {
  deleteWorkflowCommand,
  listWorkflowsCommand,
  workflowUserDataOption,
  runWorkflowCommand,
  workflowRunOptions,
  viewWorkflowCommand,
  printWorkflowSchema,
  workflowReleaseOptions,
  workflowDestinationOption,
  executeWorkflowWorker,
} from "./commands/workflows";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { websocketPort } from "@pipelab/constants";
import { isSupabaseAvailable } from "@pipelab/shared";
import { config } from "dotenv";
import { PostHog } from "posthog-node";
import { askTelemetryConsent, buildCommandTelemetry, shouldAskTelemetryConsent } from "./telemetry";
import { registerRunCommands } from "./commands/runs";
import {
  approvePairCommand,
  denyPairCommand,
  listPairedCommand,
  revokePairCommand,
} from "./commands/pair";
import { CliError, protectMachineStdout, reportError } from "./output";
import { ink } from "./terminal";
import { workflowWorkerArgument, type WorkflowWorkerRequest } from "./commands/workflow-worker";

// Desktop bundles this program as CommonJS, where import.meta is unavailable but __dirname is.
const cliDirname =
  typeof __dirname === "undefined" ? dirname(fileURLToPath(import.meta.url)) : __dirname;
process.env.PIPELAB_CLI_DIR ||= cliDirname;

// Only load .env in development as values are bundled in production by tsdown
if (isDev) {
  const envPath = join(cliDirname, "../../../.env");
  if (existsSync(envPath)) {
    config({ path: envPath, quiet: true });
  }
}

const isProduction = !isDev && process.env.TEST !== "true";

let posthog: PostHog | undefined;
if (isProduction && process.env.POSTHOG_API_KEY) {
  posthog = new PostHog(process.env.POSTHOG_API_KEY, {
    host: "https://eu.i.posthog.com",
  });
}
import { Command } from "commander";
import { getDefaultUserDataPath } from "./paths";

const version = resolveCliVersion(cliDirname);

const program = new Command();

program
  .name("pipelab")
  .description("The command line interface for Pipelab")
  .version(version)
  .option("--json", "Write a versioned JSON result to stdout for supported commands")
  .option("--no-prompt", "Disable terminal prompts")
  .configureHelp({
    styleTitle: (value) => ink(value, "bold"),
    styleCommandText: (value) => ink(value, "cyan"),
    styleOptionText: (value) => ink(value, "cyan"),
  })
  .addHelpText(
    "after",
    `
Anonymous usage reports (the command name only) are off unless you say yes when first
asked, in Desktop's settings, or with PIPELAB_TELEMETRY=1. DO_NOT_TRACK=1 or
PIPELAB_TELEMETRY=0 always turns them off. https://docs.pipelab.app/guide/privacy`,
  )
  .exitOverride();
const args = process.argv.slice(2);
const flags = args.includes("--") ? args.slice(0, args.indexOf("--")) : args;
const machine = flags.includes("--json") || (flags.includes("watch") && flags.includes("--events"));
if (machine) program.configureOutput({ writeErr: () => undefined });
program.hook("preAction", async (_root, command) => {
  const { json, events, prompt } = command.optsWithGlobals();
  if (json || events || command.name() === "schema") {
    protectMachineStdout();
  } else if (!isSupabaseAvailable()) {
    console.warn(
      `${ink("Warning", "yellow", process.stderr)}: Authentication is currently disabled (Cloud services not configured).`,
    );
  }
  if ((json || events || prompt === false) && ["login", "setup"].includes(command.name()))
    throw new CliError("INTERACTION_REQUIRED", "This command requires an interactive terminal.");
  if (json && command.name() === "serve")
    throw new CliError("INVALID_ARGUMENTS", "Use the server's readiness protocol with serve.");

  // First launch: ask before anything can be sent. Builds without a key never ask.
  if (!posthog) return;
  const userDataPath = getDefaultUserDataPath();
  const interactive =
    !json &&
    !events &&
    prompt !== false &&
    command.name() !== "schema" &&
    !!process.stdin.isTTY &&
    !!process.stdout.isTTY;
  if (!shouldAskTelemetryConsent({ userDataPath, env: process.env, interactive })) return;
  if (!(await askTelemetryConsent(userDataPath))) process.exit(130);
});

program
  .command("serve")
  .description("Start the standalone WebSocket server")
  .option("-p, --port <port>", "Port to listen on", String(websocketPort))
  .option("--host <host>", "Interface to bind to", "127.0.0.1")
  .option("--auth-token <token>", "Bearer token required for non-loopback access")
  .option(
    "--allowed-origin <origin>",
    "Origin of an editor that may pair with this agent (repeatable)",
    (value: string, previous: string[] = []) => [...previous, value],
  )
  .option("--user-data <path>", "Custom user data path")
  .action(async (options) => {
    try {
      resolvePairingOrigins(options.allowedOrigin);
    } catch (error) {
      throw new CliError(
        "INVALID_ARGUMENTS",
        error instanceof Error ? error.message : String(error),
      );
    }
    options.userData = options.userData || getDefaultUserDataPath();
    await startServer({ ...options, version, cliDirname });
  });

const pair = program
  .command("pair")
  .description("Approve the editors that may connect to this agent")
  .option("--user-data <path>", "Custom user data path")
  .action((_options, command) => listPairedCommand(command.optsWithGlobals()));

pair
  .command("list")
  .description("List the editors waiting for approval and the paired ones")
  .option("--user-data <path>", "Custom user data path")
  .action((_options, command) => listPairedCommand(command.optsWithGlobals()));

pair
  .command("approve [request]")
  .description("Approve a pairing request, after comparing its code with the editor's")
  .option("-y, --yes", "Approve without asking")
  .option("--user-data <path>", "Custom user data path")
  .action((request, _options, command) => approvePairCommand(request, command.optsWithGlobals()));

pair
  .command("deny <request>")
  .description("Decline a pairing request")
  .option("--user-data <path>", "Custom user data path")
  .action((request, _options, command) => denyPairCommand(request, command.optsWithGlobals()));

pair
  .command("revoke <editor>")
  .description("Stop trusting a paired editor")
  .option("--user-data <path>", "Custom user data path")
  .action((editor, _options, command) => revokePairCommand(editor, command.optsWithGlobals()));

program
  .command("history [project-id]")
  .description("View workflow run history for a project")
  .option("--get <build-id>", "Get a specific build entry by ID")
  .option("--user-data <path>", "Custom user data path")
  .option("--limit <number>", "Limit the number of history entries to show", "10")
  .action((projectId, _options, command) => historyCommand(projectId, command.optsWithGlobals()));

program
  .command("usage")
  .description("Show build history storage usage")
  .option("--user-data <path>", "Custom user data path")
  .action((_options, command) => usageCommand(command.optsWithGlobals()));

program
  .command("purge [project-id]")
  .description("Purge build history")
  .option("--user-data <path>", "Custom user data path")
  .option("-f, --force", "Force the destructive operation")
  .action((projectId, _options, command) => purgeCommand(projectId, command.optsWithGlobals()));

program
  .command("setup")
  .description("Run the interactive setup wizard")
  .option("--user-data <path>", "Custom user data path")
  .action((options) => setupCommand(options));

const workflows = program.command("workflow").alias("workflows").description("Manage workflows");
registerSettingsCommands(program);
registerRunCommands(program);

workflows
  .command("ls")
  .alias("list")
  .description("List all workflows")
  .addOption(workflowUserDataOption())
  .action((_options, command) => listWorkflowsCommand(command.optsWithGlobals()));

const workflowRun = workflows
  .command("run <id-or-file>")
  .description("Run a saved workflow or portable workflow file");
workflowRunOptions.forEach((option) => workflowRun.addOption(option));
workflowRun.action((id, _options, command) => runWorkflowCommand(id, command.optsWithGlobals()));

for (const [commandName, description] of [
  ["view", "Inspect a workflow and its prerequisites"],
  ["check", "Check workflow prerequisites and destination accounts"],
]) {
  const command = workflows
    .command(`${commandName} <id-or-file>`)
    .description(description)
    .addOption(workflowUserDataOption());
  workflowReleaseOptions().forEach((option) => command.addOption(option));
  command.addOption(workflowDestinationOption());
  command.action((id, _options, cmd) =>
    viewWorkflowCommand(id, cmd.optsWithGlobals(), commandName === "check"),
  );
}

workflows
  .command("schema")
  .description("Print machine-readable workflow provider metadata")
  .action(printWorkflowSchema);

workflows
  .command("rm <id>")
  .alias("remove")
  .alias("delete")
  .description("Delete a workflow")
  .option("-f, --force", "Confirm deletion")
  .addOption(workflowUserDataOption())
  .action((id, _options, command) => deleteWorkflowCommand(id, command.optsWithGlobals()));

// Opt-in: only after the user said yes (first-launch prompt or Desktop) or set PIPELAB_TELEMETRY=1.
// `DO_NOT_TRACK=1` always wins. Checked per command so a later opt-out applies at once.
program.hook("postAction", (_thisCommand, actionCommand) => {
  if (posthog && isTelemetryEnabledFor(getDefaultUserDataPath())) {
    posthog.capture({
      distinctId: "cli-user",
      event: "command_executed",
      properties: buildCommandTelemetry(actionCommand),
    });
  }
});

if (args.length === 1 && args[0] === workflowWorkerArgument && process.send) {
  process.once("message", (request: WorkflowWorkerRequest) => {
    let acknowledged = false;
    void executeWorkflowWorker(request, (id) => {
      process.send?.({ id });
      acknowledged = true;
    }).catch((error: unknown) => {
      process.exitCode = 1;
      if (!acknowledged && process.connected)
        process.send?.({ error: error instanceof Error ? error.message : String(error) });
    });
  });
} else if (!args.length) {
  program.outputHelp();
} else {
  // The client batches events: without a flush a short-lived command exits before they are sent.
  void program
    .parseAsync(process.argv)
    .catch((error: unknown) => reportError(error, machine))
    .finally(() => posthog?.shutdown(2000).catch(() => undefined));
}
