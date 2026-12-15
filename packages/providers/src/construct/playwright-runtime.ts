import { fetchPackage, runWithLiveLogs, type ProviderHostContext } from "@pipelab/plugin-core";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { delimiter, dirname, join } from "node:path";

/** Resolve the cached automation runtime only when a Construct operation needs it. */
export async function loadConstructPlaywright(context: ProviderHostContext) {
  const { packageDir } = await fetchPackage("playwright-core", "1.62.1", {
    installDeps: true,
    context,
  });
  process.env.PLAYWRIGHT_BROWSERS_PATH ||= context.getThirdPartyPath("playwright-browsers");

  // Absolute paths work in both the CLI and Electron's CommonJS bundle.
  const require = createRequire(join(packageDir, "package.json"));
  const playwright: typeof import("playwright") = require(join(packageDir, "index.js"));
  return { packageDir, playwright };
}

interface EnsureConstructChromiumOptions {
  packageDir: string;
  playwright: typeof import("playwright");
  /** The Node.js binary that runs Playwright's installer. */
  node: string;
  abortSignal?: AbortSignal;
  log?: (...args: unknown[]) => void;
}

/**
 * The one browser engine Construct automation runs on, whichever browser a profile came from:
 * Playwright's Chromium, downloaded on first use. The export and the profile checks share it, so a
 * check sees a profile exactly as the export will.
 */
export async function ensureConstructChromium({
  packageDir,
  playwright,
  node,
  abortSignal,
  log = () => {},
}: EnsureConstructChromiumOptions): Promise<string> {
  const executable = playwright.chromium.executablePath();
  const browsersPath = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (existsSync(executable)) {
    log("Browser already exists at", browsersPath, "- skipping download");
    return executable;
  }
  log("Downloading browser to", browsersPath);
  await runWithLiveLogs(
    node,
    [join(packageDir, "cli.js"), "install", "chromium", "--no-shell"],
    {
      env: {
        ...process.env,
        PATH: `${dirname(node)}${delimiter}${process.env.PATH}`,
      },
      cancelSignal: abortSignal,
    },
    log,
    { onStdout: (data) => log(data), onStderr: (data) => log(data) },
  );
  return executable;
}
