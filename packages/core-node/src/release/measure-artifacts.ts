import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import type { WorkflowArtifactInstance } from "@pipelab/workflow-runtime";

/** The bytes in a file, or in every file below a folder. Links count as themselves, not their target. */
const sizeOf = async (path: string): Promise<number> => {
  const stats = await lstat(path);
  if (!stats.isDirectory()) return stats.size;
  const entries = await readdir(path);
  const sizes = await Promise.all(entries.map((entry) => sizeOf(join(path, entry))));
  return sizes.reduce((sum, size) => sum + size, 0);
};

const checksumOf = async (path: string): Promise<string> => {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return hash.digest("hex");
};

/**
 * Fills in the size of every artifact that has none, and the SHA-256 of the ones that are a single
 * file (a folder has no checksum: hashing every file of a build would cost as much as making it).
 * An artifact whose path is gone is returned as it was.
 */
export const measureArtifacts = async (
  artifacts: readonly WorkflowArtifactInstance[],
): Promise<WorkflowArtifactInstance[]> =>
  Promise.all(
    artifacts.map(async (artifact) => {
      if (typeof artifact.size === "number" && artifact.size > 0) return artifact;
      try {
        const stats = await lstat(artifact.path);
        const size = await sizeOf(artifact.path);
        const checksum =
          artifact.checksum ?? (stats.isFile() ? await checksumOf(artifact.path) : undefined);
        return { ...artifact, size, ...(checksum ? { checksum } : {}) };
      } catch {
        return artifact;
      }
    }),
  );
