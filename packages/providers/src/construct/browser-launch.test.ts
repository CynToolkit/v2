import { afterEach, expect, test } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { profileLaunchArguments, stayedOpen } from "./browser-launch";

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })),
  );
});
const temporaryFolder = async () => {
  const folder = await mkdtemp(join(tmpdir(), "construct-launch-"));
  folders.push(folder);
  return folder;
};

test("opens a profile inside a browser data folder by name", async () => {
  const dataFolder = await temporaryFolder();
  await mkdir(join(dataFolder, "Profile 2"));
  await writeFile(join(dataFolder, "Local State"), "{}");

  expect(profileLaunchArguments(join(dataFolder, "Profile 2"))).toEqual([
    `--user-data-dir=${dataFolder}`,
    "--profile-directory=Profile 2",
    "--no-first-run",
    "--no-default-browser-check",
    "https://editor.construct.net/",
  ]);
});

test("opens a profile that is the data folder itself, as Opera keeps it", async () => {
  const dataFolder = await temporaryFolder();
  await writeFile(join(dataFolder, "Preferences"), "{}");

  const args = profileLaunchArguments(dataFolder);

  expect(args[0]).toBe(`--user-data-dir=${dataFolder}`);
  expect(args.some((arg) => arg.startsWith("--profile-directory"))).toBe(false);
});

const run = (script: string) =>
  spawn(process.execPath, ["-e", script], { stdio: ["ignore", "ignore", "pipe"] });

test("a browser that cannot start is reported with its own reason", async () => {
  const child = run('console.error("Missing X server or $DISPLAY"); process.exit(1)');

  await expect(stayedOpen(child)).rejects.toThrow("Missing X server or $DISPLAY");
});

test("a browser that hands the profile to one already running is a success", async () => {
  await expect(stayedOpen(run("process.exit(0)"))).resolves.toBeUndefined();
});
