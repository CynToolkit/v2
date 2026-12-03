import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { isRecord } from "@pipelab/shared";
import registryFetch from "npm-registry-fetch";
import { valid } from "semver";
import { parse as parseIntegrity } from "ssri";
import { extract } from "tar";

const packumentRequests = new Map<string, ReturnType<typeof requestPackument>>();

async function requestPackument(packageName: string, cache: string) {
  const response: unknown = await registryFetch.json(`/${encodeURIComponent(packageName)}`, {
    cache,
    headers: { accept: "application/vnd.npm.install-v1+json" },
  });
  if (!isRecord(response) || !isRecord(response.versions))
    throw new Error(`The npm registry returned invalid metadata for ${packageName}.`);

  const tags = response["dist-tags"];
  const distTags = new Map<string, string>();
  if (isRecord(tags)) {
    for (const [tag, version] of Object.entries(tags)) {
      if (
        typeof version === "string" &&
        valid(version) &&
        Object.hasOwn(response.versions, version)
      ) {
        distTags.set(tag, version);
      }
    }
  }
  return { versions: response.versions, distTags };
}

export function loadNpmPackument(packageName: string, cache: string) {
  const existing = packumentRequests.get(packageName);
  if (existing) return existing;
  const request = requestPackument(packageName, cache).catch((error: unknown) => {
    packumentRequests.delete(packageName);
    throw error;
  });
  packumentRequests.set(packageName, request);
  return request;
}

export async function extractNpmPackage(
  packageName: string,
  version: string,
  cache: string,
  temporaryDirectory: string,
  signal?: AbortSignal,
) {
  const { versions } = await loadNpmPackument(packageName, cache);
  const manifest = versions[version];
  const dist = isRecord(manifest) ? manifest.dist : undefined;
  if (!isRecord(dist) || typeof dist.tarball !== "string")
    throw new Error(`The npm registry did not provide an archive for ${packageName}@${version}.`);

  const integrity =
    typeof dist.integrity === "string"
      ? parseIntegrity(dist.integrity, { strict: true })?.toString()
      : typeof dist.shasum === "string" && /^[a-f0-9]{40}$/i.test(dist.shasum)
        ? `sha1-${Buffer.from(dist.shasum, "hex").toString("base64")}`
        : undefined;
  if (!integrity)
    throw new Error(
      `The npm registry did not provide valid integrity for ${packageName}@${version}.`,
    );

  const archive = join(temporaryDirectory, "package.tgz");
  const destination = join(temporaryDirectory, "package");
  const response = await registryFetch(dist.tarball, { cache, integrity, signal });
  if (!response.body) throw new Error(`The npm archive for ${packageName}@${version} was empty.`);

  // The registry client verifies integrity when the response is fully consumed.
  await pipeline(response.body, createWriteStream(archive, { flags: "wx" }), { signal });
  await mkdir(destination);
  await extract({
    file: archive,
    cwd: destination,
    strip: 1,
    noMtime: true,
    filter: (_path, entry) => entry.type !== "Link" && entry.type !== "SymbolicLink",
  });
  return destination;
}
