// Seeds a Construct account session into a Chromium profile Pipelab exports with.
//
//   doppler run -- pnpm --filter @pipelab/providers exec tsx \
//     .agents/skills/construct-addon-profile/reseed-account.mts <profile directory>
//
// Credentials come from CONSTRUCT_USERNAME / CONSTRUCT_PASSWORD in the environment and are never
// printed. The profile must not be open in a browser. Prints the account the session belongs to.
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import {
  constructAccountOrigin,
  requestConstructLogin,
} from "../../../packages/providers/src/construct/assets/script.ts";

const [profileArg] = process.argv.slice(2);
if (!profileArg) throw new Error("Usage: reseed-account.mts <profile directory>");
interface LocalForage {
  setItem(key: string, value: unknown): Promise<unknown>;
}

const { CONSTRUCT_USERNAME: username, CONSTRUCT_PASSWORD: password } = process.env;
if (!username || !password)
  throw new Error("CONSTRUCT_USERNAME and CONSTRUCT_PASSWORD must be set");

// The browser Pipelab exports with, from its own package cache.
const dataDir = join(homedir(), ".config", "@pipelab", process.env.PIPELAB_DATA_NAME ?? "app-dev");
const packages = join(dataDir, "packages", "playwright-core");
const version = readdirSync(packages).toSorted().at(-1);
if (!version) throw new Error(`No playwright-core in ${packages}`);
process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(dataDir, "thirdparty", "playwright-browsers");
const { chromium } = createRequire(join(packages, version, "/"))("./index.js");

// A profile directory holds `Preferences`; Chromium opens its parent, by profile name.
const profile = resolve(profileArg);
const nested = existsSync(join(dirname(profile), "Local State"));
const userDataDir = nested ? dirname(profile) : profile;
const args = nested ? [`--profile-directory=${basename(profile)}`] : [];

const login = await requestConstructLogin(username, password, AbortSignal.timeout(30_000));
const origin = constructAccountOrigin(undefined);
const context = await chromium.launchPersistentContext(userDataDir, {
  headless: true,
  channel: "chromium",
  args,
  locale: "en-US",
});
try {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(`${origin}/login?theme=default&lang=en-US&productType=games`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(
    () =>
      typeof (globalThis as unknown as { localforage?: LocalForage }).localforage !== "undefined",
    undefined,
    {
      timeout: 30_000,
    },
  );
  await page.evaluate(async (data: unknown) => {
    await (globalThis as unknown as { localforage?: LocalForage }).localforage?.setItem(
      "login-data",
      data,
    );
  }, login);

  // Open the editor the way an export does: its session exchange names the account.
  const answered = page.waitForResponse(
    (response: { url(): string }) => response.url().includes("/token.json"),
    { timeout: 30_000 },
  );
  await page.goto("https://editor.construct.net/", { waitUntil: "domcontentloaded" });
  const body = await (await answered).json();
  const name = body?.response?.user?.username;
  const licence = body?.response?.license?.type;
  if (!name) throw new Error("Construct did not accept the session: the account is not signed in.");
  console.log(`Seeded the session of "${name}" (${licence} edition) into ${profile}`);
} finally {
  await context.close();
}
