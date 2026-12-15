import * as v from "valibot";
import { stringInput, parseOrUndefined } from "@pipelab/shared";
import { fetchPackage, runWithLiveLogs } from "@pipelab/plugin-core";
import type { PipelabContext } from "@pipelab/plugin-core";
import type { WorkflowTask, WorkflowTaskContext } from "@pipelab/workflow-runtime";
import { dirname, join, delimiter, resolve } from "node:path";
import { writeFile, cp } from "node:fs/promises";
import { findPokiConfigRoot, loginToPoki } from "./auth";
import { pokiGet, refreshPokiLogin } from "./api";
import type {
  ConnectionTestContext,
  ConnectionTestDefinition,
  PreflightContext,
  PreflightResult,
} from "@pipelab/shared";
import { failed, unverifiable, verified } from "../preflight";
import type { PokiTaskServicesExecutables } from "./export.types";

const loginCommand = (account: string) => `pipelab settings integrations poki login ${account}`;

const loginRequiredMessage = (account: string) =>
  `Not signed in to Poki for account '${account}'. In Pipelab, open Connections, edit this connection and press Test to sign in with your browser. From a terminal, run \`${loginCommand(account)}\`. Then rerun this workflow.`;

export const WORKFLOW_TASK_ID = "@pipelab/plugin-poki/poki-upload";
export const POKI_CLI_VERSION = "0.1.19";

export interface PokiTaskServices {
  context: PipelabContext;
  executables: PokiTaskServicesExecutables;
}

export const createPokiUploadTask =
  <TServices extends PokiTaskServices>(services: TServices): WorkflowTask<TServices> =>
  async (taskContext: WorkflowTaskContext<TServices>) => {
    const { context, executables } = services;
    const { inputs, signal, log } = taskContext;
    const node = executables.node;
    const thirdparty = context.getThirdPartyPath();

    const absoluteInputFolder = resolve(stringInput(inputs, "input-folder"));

    log("Starting Poki upload action...");
    log(`- Game ID: ${inputs.project}`);
    log(`- Version name: ${inputs.name}`);
    log(`- Version notes: ${inputs.notes}`);
    log(`- Input folder: ${absoluteInputFolder}`);

    log(`Fetching @poki/cli version ${POKI_CLI_VERSION}...`);
    const { packageDir: pokiDir } = await fetchPackage("@poki/cli", POKI_CLI_VERSION, {
      context,
      installDeps: true,
    });
    const poki = join(pokiDir, "bin", "index.js");
    log(`Successfully resolved @poki/cli. Executable: ${poki}`);

    const tempUploadFolder = await context.createTempFolder("poki-upload-");
    log(`Created temporary upload root directory: ${tempUploadFolder}`);

    const tempDistFolder = join(tempUploadFolder, "dist");
    log(`Copying build files from "${absoluteInputFolder}" to "${tempDistFolder}"...`);
    await cp(absoluteInputFolder, tempDistFolder, {
      recursive: true,
    });

    const pokiJsonPath = join(tempUploadFolder, "poki.json");

    log(`Writing temporary poki.json configuration at: ${pokiJsonPath}`);
    const pokiConfig = {
      game_id: inputs.project,
      build_dir: "dist",
    };
    log(`poki.json configuration content:\n${JSON.stringify(pokiConfig, null, 2)}`);

    // create file at the same place the folder to upload
    await writeFile(pokiJsonPath, JSON.stringify(pokiConfig, undefined, 2), "utf-8");

    const accountConnectionId = String(inputs.accountConnectionId || "").trim();
    if (!accountConnectionId) throw new Error("A Poki account connection is required.");
    const values = taskContext.connectionValues[accountConnectionId];
    if (!values) {
      throw new Error(
        `Poki account Connection '${accountConnectionId}' was not resolved for this run.`,
      );
    }
    const account = String(values.account || "").trim();
    if (!account) throw new Error("The Poki account Connection has no account name.");
    const configRoot = await findPokiConfigRoot(thirdparty, account);

    if (!configRoot) {
      throw new Error(loginRequiredMessage(account));
    }

    // The saved access token lasts two minutes; renew it so the CLI does not start with a dead one.
    const refresh = await refreshPokiLogin(configRoot, signal);
    if (refresh === "rejected") throw new Error(loginRequiredMessage(account));
    log(
      refresh === "refreshed"
        ? "Renewed the Poki login."
        : refresh === "unreachable"
          ? "Could not renew the Poki login (Poki unreachable); trying the saved one."
          : "The Poki login needs no renewal.",
    );

    log("Configuring environment variables:");
    log(`  - XDG_CONFIG_HOME: ${configRoot}`);
    log(`  - LOCALAPPDATA: ${configRoot}`);
    log(`  - PATH: ${dirname(node)}${delimiter}${process.env.PATH}`);
    log(`  - MSW_BRIDGE_PORT: ${process.env.MSW_BRIDGE_PORT || "not set"}`);
    log(`  - NODE_OPTIONS: ${process.env.NODE_OPTIONS || "not set"}`);

    const env: Record<string, string> = {
      ...process.env,
      XDG_CONFIG_HOME: configRoot,
      LOCALAPPDATA: configRoot,
      PATH: `${dirname(node)}${delimiter}${process.env.PATH}`,
    };

    log(
      `Running Poki CLI upload command: node ${poki} upload --name "${inputs.name}" --notes "${inputs.notes}"`,
    );

    let cliOutput = "";
    const captureCliOutput = (data: string) => {
      cliOutput += data;
      log(data);
    };

    try {
      await runWithLiveLogs(
        node,
        [
          poki,
          "upload",
          "--name",
          stringInput(inputs, "name"),
          "--notes",
          stringInput(inputs, "notes"),
        ],
        {
          cwd: tempUploadFolder,
          env,
          cancelSignal: signal,
        },
        log,
        {
          onStderr: captureCliOutput,
          onStdout: captureCliOutput,
        },
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(message, { cause: error });
    }

    if (/\b401\b|\b403\b|unauthorized|invalid (?:developer )?token/i.test(cliOutput)) {
      throw new Error(
        `Poki rejected the cached authentication or denied access to this game. Run \`${loginCommand(account)}\` in an interactive terminal, then rerun this workflow.`,
      );
    }
    if (/ECONNRESET|EPIPE/.test(cliOutput)) {
      throw new Error(
        "Poki closed the connection during the upload. Check the network and rerun this workflow; if it keeps happening, sign in to Poki again from Connections.",
      );
    }
    if (!cliOutput.includes("Version uploaded successfully")) {
      throw new Error(
        `Poki CLI exited without confirming that the upload succeeded. Check the CLI output above; run \`${loginCommand(account)}\` if authentication is missing, then rerun this workflow.`,
      );
    }

    /*
      {
        "game_id": "c7bfd2ba-e23b-486f-9504-a6f196cb44df",
        "build_dir": "dist"
      }
      npx @poki/cli upload --name "$(git rev-parse --short HEAD)" --notes "$(git log -1 --pretty=%B)"
    */

    log("Uploaded to poki");
  };

export interface PokiPreflightServices {
  context: PipelabContext;
}

/**
 * Whether a Poki login is saved for the account. The same check runs once per connection before a
 * run and for the Connections test; a missing login fails both.
 */
const verifyPokiAccount = async (
  account: string,
  services: PokiPreflightServices,
): Promise<PreflightResult> => {
  if (!account) return failed("The Poki account Connection has no account name.");
  const root = await findPokiConfigRoot(services.context.getThirdPartyPath(), account);
  return root
    ? verified(`Saved Poki login found for ${account}`)
    : failed(loginRequiredMessage(account));
};

const pokiGameResponseSchema = v.looseObject({
  data: v.optional(v.looseObject({ type: v.optional(v.unknown()), id: v.optional(v.unknown()) })),
});

/**
 * Asks Poki whether the login can open the game, which is what an upload needs. A refreshed token is
 * only kept in memory: the check never writes the login file. Only a definitive "no access" fails.
 * The endpoint is the Poki CLI's own, not a documented API: an answer this check does not recognize
 * is "cannot verify", never a pass or a failure.
 */
export const verifyPokiGame = async (
  root: string,
  gameId: string,
  signal?: AbortSignal,
): Promise<PreflightResult> => {
  if (!gameId) return failed("The Poki project is empty.");
  const answer = await pokiGet(root, `/games/${encodeURIComponent(gameId)}`, signal);
  if (answer.kind === "no-login") return unverifiable("The Poki login could not be read.");
  if (answer.kind === "rejected")
    return failed("Poki rejected the saved login. Sign in to Poki again.");
  if (answer.kind === "no-refresh") return unverifiable("Poki gave no refreshed login.");
  if (answer.kind === "unreachable") return unverifiable("Poki could not be reached.");
  const { response } = answer;
  if (response.ok) {
    // Poki does not publish this endpoint, so "verified" needs its JSON:API game shape.
    const body = parseOrUndefined(
      pokiGameResponseSchema,
      await response.json().catch((): null => null),
    );
    return body?.data?.type === "games" && typeof body.data.id === "string"
      ? verified(`Game ${gameId} found on this account`)
      : unverifiable("Poki's answer was not recognized; its API may have changed.");
  }
  if (response.status === 403 || response.status === 404) {
    return failed(
      `Poki denied access to game '${gameId}'. Use a game ID from your Poki for Developers account.`,
    );
  }
  return unverifiable(`Poki answered HTTP ${response.status}.`);
};

export const checkPokiPreflight = async ({
  inputs,
  connectionValues,
  services,
  signal,
}: PreflightContext<PokiPreflightServices>): Promise<PreflightResult> => {
  // The account's login was checked once, with the connection, so only the game is left to check.
  const alias = String(inputs.accountConnectionId || "").trim();
  if (!alias) return failed("A Poki account connection is required.");
  const account = String(connectionValues[alias]?.account || "").trim();
  if (!account) return failed("The Poki account Connection has no account name.");
  const root = await findPokiConfigRoot(services.context.getThirdPartyPath(), account);
  if (!root) return unverifiable("No saved Poki login to check the game with.");
  return verifyPokiGame(root, String(inputs.project ?? "").trim(), signal);
};

const testPokiAccount = async ({
  values,
  services,
}: ConnectionTestContext<PokiPreflightServices>): Promise<PreflightResult> =>
  verifyPokiAccount(String(values.account ?? "").trim(), services);

/** A Linux machine with no display (a server) has no browser to open: waiting for one would only hang. */
const canOpenBrowser = (env: NodeJS.ProcessEnv = process.env) =>
  process.platform !== "linux" || Boolean(env.DISPLAY || env.WAYLAND_DISPLAY);

/**
 * The Test button signs in when the account has no saved login: it opens Poki's own sign-in in the
 * browser and saves the login, so nobody has to use a terminal. A run's preflight never does.
 */
export const testPokiConnection: ConnectionTestDefinition<PokiPreflightServices> = {
  async prepare({ values, interactive, services, signal, report, prompt }) {
    const account = String(values.account ?? "").trim();
    // Without a prompt only this machine's own browser can sign in, so a server has no way to.
    if (!interactive || !account || (!prompt && !canOpenBrowser())) return;
    const thirdPartyPath = services.context.getThirdPartyPath();
    if (await findPokiConfigRoot(thirdPartyPath, account)) return;
    report({ message: "Waiting for you to sign in to Poki in your browser" });
    await loginToPoki({ thirdPartyPath, account, terminal: false, signal, prompt });
  },
  test: testPokiAccount,
};
