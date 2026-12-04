import * as p from "@clack/prompts";
import { createPipelabCloudAuthClient, PipelabContext } from "@pipelab/core-node";
import { loginToPoki, loginToSteam } from "@pipelab/providers";
import { isSupabaseAvailable } from "@pipelab/shared";
import type { Command } from "commander";
import { Option } from "commander";
import { CliError, writeJson } from "../output";
import { ink } from "../terminal";
import { getDefaultUserDataPath } from "../paths";
import type { UserDataOptions } from "./options.types";

const contextFor = (userDataPath?: string) =>
  new PipelabContext({ userDataPath: userDataPath || getDefaultUserDataPath() });

const cloudClientFor = (userData: string | undefined, json?: boolean) => {
  const client =
    json && !isSupabaseAvailable() ? undefined : createPipelabCloudAuthClient(contextFor(userData));
  if (!client)
    throw new CliError(
      "CLOUD_UNAVAILABLE",
      "Pipelab Cloud is not configured for this installation.",
    );
  return client;
};

const userDataOption = () => new Option("--user-data <path>", "Custom user-data directory");

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Integration login failed.";

export const registerSettingsCommands = (program: Command) => {
  const settings = program.command("settings").description("Manage Pipelab settings");
  const integrations = settings
    .command("integrations")
    .description("Authenticate publishing integrations");

  const cloud = settings.command("cloud").description("Manage Pipelab Cloud sign-in");
  cloud
    .command("login")
    .description("Sign in to Pipelab Cloud for local artifact uploads")
    .addOption(userDataOption())
    .action(async (options: UserDataOptions) => {
      if (!process.stdin.isTTY || !process.stdout.isTTY) {
        console.error(
          "Pipelab Cloud login needs an interactive terminal. CI authentication is not available.",
        );
        process.exitCode = 1;
        return;
      }
      const email = await p.text({
        message: "Pipelab account email",
        validate: (value) => (value?.trim() ? undefined : "Enter your account email."),
      });
      if (p.isCancel(email)) return;
      const password = await p.password({
        message: "Pipelab account password",
        validate: (value) => (value ? undefined : "Enter your account password."),
      });
      if (p.isCancel(password)) return;

      try {
        const client = createPipelabCloudAuthClient(contextFor(options.userData));
        if (!client) throw new Error("Pipelab Cloud is not configured for this installation.");
        const { data, error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        if (!data.session) {
          console.log("Check your email to verify the account before uploading to Pipelab Cloud.");
          return;
        }
        console.log(
          ink(`Signed in to Pipelab Cloud as ${data.user.email ?? email.trim()}.`, "green"),
        );
        console.log("Your local session is stored in the operating system credential store.");
      } catch (error) {
        console.error(errorMessage(error));
        process.exitCode = 1;
      }
    });

  cloud
    .command("status")
    .description("Check local Pipelab Cloud sign-in")
    .addOption(userDataOption())
    .action(async (_options, command) => {
      const { userData, json } = command.optsWithGlobals();
      const client = cloudClientFor(userData, json);
      const { data, error } = await client.auth.getUser();
      const user = !error && data.user && !data.user.is_anonymous ? data.user : undefined;
      if (json) writeJson({ signedIn: Boolean(user), email: user?.email });
      else if (user)
        console.log(
          ink(`Signed in to Pipelab Cloud as ${user.email ?? "your Pipelab account"}.`, "green"),
        );
      else console.log(ink("Not signed in to Pipelab Cloud.", "dim"));
    });

  cloud
    .command("logout")
    .description("Remove the local Pipelab Cloud session")
    .addOption(userDataOption())
    .action(async (_options, command) => {
      const { userData, json } = command.optsWithGlobals();
      const client = cloudClientFor(userData, json);
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
      if (json) writeJson({ signedIn: false });
      else console.log(ink("Signed out of Pipelab Cloud on this device.", "green"));
    });

  integrations
    .command("poki")
    .description("Manage Poki authentication")
    .command("login [account]")
    .description(
      "Sign in to Poki without uploading a build. Name an account to keep it in Pipelab's managed directory.",
    )
    .addOption(userDataOption())
    .action(async (account: string | undefined, options: UserDataOptions) => {
      try {
        const context = contextFor(options.userData);
        await loginToPoki({ thirdPartyPath: context.getThirdPartyPath(), account });
        console.log(ink("Poki login saved. No build was uploaded.", "green"));
      } catch (error) {
        console.error(errorMessage(error));
        process.exitCode = 1;
      }
    });

  integrations
    .command("steam")
    .description("Manage SteamCMD authentication")
    .command("login")
    .description("Sign in to SteamCMD and save its login cache")
    .addOption(userDataOption())
    .action(async (options: UserDataOptions) => {
      if (!process.stdin.isTTY || !process.stdout.isTTY) {
        console.error(
          "Steam login needs an interactive terminal for your password and Steam Guard code.",
        );
        process.exitCode = 1;
        return;
      }

      const username = await p.text({
        message: "Steam username",
        validate: (value) => (value?.trim() ? undefined : "Enter your Steam username."),
      });
      if (p.isCancel(username)) {
        p.cancel("Steam sign-in cancelled.");
        return;
      }

      try {
        const context = contextFor(options.userData);
        await loginToSteam(context, username);
        console.log(ink("SteamCMD login saved. No build was uploaded.", "green"));
      } catch (error) {
        console.error(errorMessage(error));
        process.exitCode = 1;
      }
    });
};
