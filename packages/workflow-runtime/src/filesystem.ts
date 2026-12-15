import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import type { RemovePathOptions } from "./filesystem.types";

declare global {
  namespace NodeJS {
    interface Process {
      /** Set by Electron: stops `fs` from treating `.asar` paths as archives. */
      noAsar: boolean;
    }
  }
}

const normalizePath = (value: string) =>
  value
    .replace(/[\\/]+$/, "")
    .replaceAll("\\", "/")
    .toLowerCase();
const homeDirectory = normalizePath(resolve(homedir()));
const protectedDirectories = new Set(
  [
    "",
    "/usr",
    "/var",
    "/opt",
    "/etc",
    "/bin",
    "/sbin",
    "/lib",
    "/lib64",
    "/boot",
    "/sys",
    "/proc",
    "/dev",
    "/run",
    "/home",
    "/root",
    "/mnt",
    "/media",
    "/srv",
    "/applications",
    "/library",
    "/system",
    "/volumes",
    "/snap",
    homeDirectory,
    join(homeDirectory, "Downloads"),
    join(homeDirectory, "Documents"),
    join(homeDirectory, "Desktop"),
    join(homeDirectory, ".config"),
    join(homeDirectory, ".local"),
    join(homeDirectory, ".cache"),
    join(homeDirectory, ".ssh"),
    join(homeDirectory, ".gnupg"),
    join(homeDirectory, ".aws"),
    join(homeDirectory, ".docker"),
    join(homeDirectory, ".kube"),
    join(homeDirectory, ".npm"),
    join(homeDirectory, ".pnpm-state"),
    process.cwd(),
    "/tmp",
    "/var/tmp",
    process.env.TEMP,
    process.env.TMP,
  ]
    .filter((value): value is string => Boolean(value))
    .map(normalizePath),
);

export function isWorkflowPathProtected(pathToCheck: string): boolean {
  if (!pathToCheck) return false;
  const normalized = normalizePath(resolve(pathToCheck));
  return (
    normalized === homeDirectory ||
    protectedDirectories.has(normalized) ||
    /^[a-z]:$/.test(normalized)
  );
}

/** Why Pipelab would refuse to clear a directory, or `safe` when it may. */
export type DirectoryCleanupVerdict = "safe" | "protected" | "not-pipelab";

/** Pipelab only clears a directory that is empty or that it created, never a protected one. */
export async function checkDirectoryCleanup(
  directoryPath: string,
): Promise<DirectoryCleanupVerdict> {
  if (!directoryPath) return "safe";
  const resolvedPath = resolve(directoryPath);
  if (isWorkflowPathProtected(resolvedPath)) return "protected";

  try {
    const destinationStats = await stat(resolvedPath);
    if (destinationStats.isDirectory()) {
      const entries = await readdir(resolvedPath);
      if (entries.length > 0 && !entries.includes(".pipelab")) return "not-pipelab";
    }
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }
  return "safe";
}

export async function assertSafeDirectoryCleanup(directoryPath: string): Promise<void> {
  const verdict = await checkDirectoryCleanup(directoryPath);
  if (verdict === "protected") {
    throw new Error(
      `Cannot cleanup/delete protected system or user directory: ${resolve(directoryPath)}`,
    );
  }
  if (verdict === "not-pipelab") {
    throw new Error(
      `Directory is not empty and was not created by Pipelab: ${resolve(directoryPath)}. Aborting to prevent data loss.`,
    );
  }
}

export async function writePipelabFolderMarker(
  directoryPath: string,
  generator = "unknown",
): Promise<void> {
  if (!directoryPath) return;
  const markerDir = join(directoryPath, ".pipelab");
  await mkdir(markerDir, { recursive: true });
  await writeFile(
    join(markerDir, "metadata.json"),
    JSON.stringify({ createdBy: generator, timestamp: Date.now() }, null, 2),
    "utf-8",
  );
}

export interface CopyPathOptions {
  from: string;
  to: string;
  recursive?: boolean;
  overwrite?: boolean;
  cleanup?: boolean;
  log?: (...args: unknown[]) => void;
}

export interface CopyPathResult {
  output: string;
  input: string;
  parentDirectory: string;
}

export async function copyPath({
  from,
  to: requestedDestination,
  recursive = true,
  overwrite = true,
  cleanup = false,
  log = () => undefined,
}: CopyPathOptions): Promise<CopyPathResult> {
  if (!from) throw new Error("Missing source");
  if (!requestedDestination) throw new Error("Missing destination");

  let sourceIsFile: boolean;
  try {
    sourceIsFile = (await stat(from)).isFile();
  } catch (error) {
    log("Error getting file stats", error);
    throw error;
  }
  let to = requestedDestination;
  if (sourceIsFile) {
    try {
      if ((await stat(to)).isDirectory()) to = join(to, basename(from));
    } catch {
      // Missing or inaccessible destinations are treated as explicit output paths.
    }
  }

  log("Copying", from, "to", to, "recursive", recursive, "overwrite", overwrite);
  if (cleanup) {
    try {
      await assertSafeDirectoryCleanup(to);
      log("Cleaning up", to);
      const previousNoAsar = process.noAsar;
      process.noAsar = true;
      try {
        await rm(to, { recursive: true, force: true, maxRetries: 3 });
        if (!sourceIsFile) await mkdir(to, { recursive: true });
      } finally {
        process.noAsar = previousNoAsar;
      }
    } catch (error) {
      log("Error cleaning up file", error);
      throw error;
    }
  }

  const previousNoAsar = process.noAsar;
  process.noAsar = true;
  try {
    // Symlinks are copied as they are. Without this, Node rewrites a relative link to an absolute
    // path into the source, which breaks a macOS .app or a framework once it is moved.
    await cp(from, to, {
      recursive: recursive && !sourceIsFile,
      force: overwrite,
      verbatimSymlinks: true,
    });
    if (!sourceIsFile) await writePipelabFolderMarker(to, "fs:copy");
    log("Copied", from, "to", to);
  } catch (error) {
    log("Error copying file", error);
    throw error;
  } finally {
    process.noAsar = previousNoAsar;
  }

  return { output: to, input: from, parentDirectory: dirname(to) };
}

export async function removePath(from: string, options: RemovePathOptions = {}): Promise<void> {
  if (!from) throw new Error("Missing source");
  const { recursive = true, log = () => undefined } = options;
  log("Removing", from, recursive);
  await assertSafeDirectoryCleanup(from);
  const previousNoAsar = process.noAsar;
  process.noAsar = true;
  try {
    await rm(from, { recursive, force: true, maxRetries: 3 });
  } finally {
    process.noAsar = previousNoAsar;
  }
  log("Removed", from);
}
