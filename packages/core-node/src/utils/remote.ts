import { dirname, join } from "node:path";
import { mkdir, mkdtemp, readdir, chmod, rm, cp, rename } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import type { PipelabContext } from "../context";
import { fetchPackage } from "@pipelab/plugin-core";
import { sendStartupProgress } from "../server";
import { downloadFile, extractZip, extractTarGz } from "./fs-extras";
import { DEFAULT_NODE_VERSION, DEFAULT_PNPM_VERSION } from "@pipelab/constants";

export { fetchPackage, runPnpm, isOnline, type FetchOptions } from "@pipelab/plugin-core";

function isNodeJSComplete(nodePath: string): boolean {
  try {
    return existsSync(nodePath) && statSync(nodePath).size > 0;
  } catch {
    return false;
  }
}

/**
 * In-memory lock to prevent concurrent operations on the same resource (e.g., downloading Node.js).
 */
const activeOperations = new Map<string, Promise<string>>();

async function withLock(key: string, fn: () => Promise<string>): Promise<string> {
  const existing = activeOperations.get(key);
  if (existing) {
    console.log(`[Lock] Waiting for concurrent operation on: ${key}`);
    return existing;
  }

  const promise = (async () => {
    try {
      return await fn();
    } finally {
      activeOperations.delete(key);
    }
  })();

  activeOperations.set(key, promise);
  return promise;
}

interface RuntimeInstallOptions {
  onProgress?: (message: string) => void;
  signal?: AbortSignal;
}

function reportRuntimeProgress(message: string, options: RuntimeInstallOptions) {
  sendStartupProgress(message);
  options.onProgress?.(message);
}

/**
 * Installs a specific version of Node.js if not already present.
 */
export async function ensureNodeJS(
  context: PipelabContext,
  version = DEFAULT_NODE_VERSION,
  options: RuntimeInstallOptions = {},
) {
  const isWindows = process.platform === "win32";
  const nodeDir = context.getThirdPartyPath("node", version);
  const finalNodePath = join(nodeDir, isWindows ? "node.exe" : "bin/node");

  if (isNodeJSComplete(finalNodePath)) {
    return finalNodePath;
  }

  const lockKey = `node:${nodeDir}`;
  return withLock(lockKey, async () => {
    if (isNodeJSComplete(finalNodePath)) return finalNodePath;
    options.signal?.throwIfAborted();

    const arch = process.arch === "x64" ? "x64" : process.arch === "arm64" ? "arm64" : "x86";
    const platform = isWindows ? "win" : process.platform === "darwin" ? "osx" : "linux";
    const extension = isWindows ? "zip" : "tar.gz";
    const downloadPlatform = platform === "osx" ? "darwin" : platform;

    const fileName = `node-v${version}-${downloadPlatform}-${arch}.${extension}`;
    const downloadUrl = `https://nodejs.org/dist/v${version}/${fileName}`;
    const tempDir = await context.createTempFolder("node-download-");
    try {
      const archivePath = join(tempDir, fileName);
      reportRuntimeProgress(`Downloading Node.js v${version}`, options);
      if (!options.onProgress) console.log(`Downloading Node.js from ${downloadUrl}...`);
      let lastPercent = 0;
      const hooks = options.onProgress
        ? {
            onProgress: ({ progress }: { progress: number }) => {
              const percent = Math.floor(progress);
              if (percent <= lastPercent) return;
              lastPercent = percent;
              options.onProgress?.(`Downloading Node.js v${version} · ${percent}%`);
            },
          }
        : undefined;
      await downloadFile(downloadUrl, archivePath, hooks, options.signal);

      reportRuntimeProgress(`Extracting Node.js v${version}`, options);
      if (!options.onProgress) console.log(`Extracting Node.js to ${tempDir}...`);
      const extractTempDir = join(tempDir, "extracted");
      if (extension === "zip") {
        await extractZip(archivePath, extractTempDir, options.signal);
      } else {
        await extractTarGz(archivePath, extractTempDir, options.signal);
      }

      const extractedEntries = await readdir(extractTempDir);
      const nodeSubDir = extractedEntries.find((entry) => entry.startsWith(`node-v${version}`));
      if (!nodeSubDir) throw new Error("Could not find extracted Node.js directory");

      const sourceDir = join(extractTempDir, nodeSubDir);
      const parentDir = dirname(nodeDir);
      await mkdir(parentDir, { recursive: true });

      const tempNodeDir = await mkdtemp(join(parentDir, `.tmp-node-${version}-`));
      try {
        reportRuntimeProgress(`Installing Node.js v${version}`, options);
        await cp(sourceDir, tempNodeDir, { recursive: true });
        if (!isWindows) {
          const tempNodePath = join(tempNodeDir, "bin/node");
          await chmod(tempNodePath, 0o755).catch(() => {});
        }

        options.signal?.throwIfAborted();
        if (isNodeJSComplete(finalNodePath)) return finalNodePath;
        if (existsSync(nodeDir)) {
          await rm(nodeDir, { recursive: true, force: true }).catch(() => {});
        }
        try {
          await rename(tempNodeDir, nodeDir);
        } catch (error) {
          if (!isNodeJSComplete(finalNodePath)) throw error;
        }
      } finally {
        await rm(tempNodeDir, { recursive: true, force: true }).catch(() => {});
      }

      return finalNodePath;
    } finally {
      await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  });
}

/**
 * Installs the PNPM package from npm if not already present.
 */
export async function ensurePNPM(
  context: PipelabContext,
  version = DEFAULT_PNPM_VERSION,
  options: RuntimeInstallOptions = {},
) {
  const pnpmDir = context.getPackagesPath("pnpm", version);
  const pnpmPath = join(pnpmDir, "bin", "pnpm.cjs");

  if (existsSync(pnpmPath)) {
    return pnpmPath;
  }

  const lockKey = `pnpm:${pnpmDir}`;
  return withLock(lockKey, async () => {
    if (existsSync(pnpmPath)) return pnpmPath;
    options.signal?.throwIfAborted();
    reportRuntimeProgress(`Preparing pnpm v${version}`, options);
    const { packageDir } = await fetchPackage("pnpm", version, {
      context,
      signal: options.signal,
    });
    return join(packageDir, "bin", "pnpm.cjs");
  });
}
