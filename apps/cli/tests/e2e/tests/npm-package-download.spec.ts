import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import dns from "node:dns/promises";
import { once } from "node:events";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { promisify } from "node:util";
import { fetchPackage, PipelabContext } from "@pipelab/core-node";
import { createSandbox } from "@pipelab/test-utils";
import { afterEach, expect, test, vi } from "vitest";

const registry = vi.hoisted(() => ({ url: "" }));

vi.mock("npm-registry-fetch", async (importOriginal) => {
  const { default: fetch } = await importOriginal<{
    default: { json: (path: string, options: object) => Promise<unknown> };
  }>();
  const json = fetch.json;
  return {
    default: Object.assign(fetch, {
      json: (path: string, options: object) => json(path, { ...options, registry: registry.url }),
    }),
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("downloads a verified npm package and rejects a later release with the wrong integrity", async () => {
  vi.spyOn(dns, "lookup").mockResolvedValue([]);
  const sandbox = await createSandbox("cli-npm-download");
  const packageName = "@pipelab-fixture/registry-test";
  const server = createServer();
  try {
    await mkdir(join(sandbox.path, "package"));
    await writeFile(
      join(sandbox.path, "package", "package.json"),
      JSON.stringify({ name: packageName, version: "1.0.0", main: "index.js" }),
    );
    await writeFile(join(sandbox.path, "package", "index.js"), "export {};\n");
    const archivePath = join(sandbox.path, "package.tgz");
    await promisify(execFile)("tar", ["-czf", archivePath, "-C", sandbox.path, "package"]);
    const archive = await readFile(archivePath);
    const sri = (bytes: Buffer) => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
    let archiveRequests = 0;
    const metadataRequests: string[] = [];
    server.on("request", (request, response) => {
      if (request.url === "/good.tgz" || request.url === "/bad.tgz") {
        archiveRequests++;
        response.end(archive);
      } else {
        metadataRequests.push(decodeURIComponent(request.url ?? ""));
        response.setHeader("Content-Type", "application/json");
        response.end(
          JSON.stringify({
            "dist-tags": { latest: "1.0.0" },
            versions: {
              "1.0.0": { dist: { tarball: `${registry.url}/good.tgz`, integrity: sri(archive) } },
              "2.0.0": {
                dist: {
                  tarball: `${registry.url}/bad.tgz`,
                  integrity: sri(Buffer.from("different archive")),
                },
              },
              "3.0.0": { dist: { tarball: `${registry.url}/bad.tgz`, integrity: "invalid" } },
            },
          }),
        );
      }
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing registry port.");
    registry.url = `http://127.0.0.1:${address.port}`;

    const context = new PipelabContext({ userDataPath: sandbox.paths.userData });
    const good = await fetchPackage(packageName, "latest", { context });
    expect(good.resolvedVersion).toBe("1.0.0");
    await expect(readFile(join(good.packageDir, "index.js"), "utf8")).resolves.toBe("export {};\n");
    await expect(fetchPackage(packageName, "1.0.0", { context })).resolves.toMatchObject({
      packageDir: good.packageDir,
    });
    await expect(fetchPackage(packageName, "2.0.0", { context })).rejects.toMatchObject({
      code: "EINTEGRITY",
    });
    await expect(fetchPackage(packageName, "3.0.0", { context })).rejects.toThrow(
      "valid integrity",
    );
    expect(await readdir(context.getPackagesPath(packageName))).toEqual(["1.0.0"]);
    expect(archiveRequests).toBe(2);
    expect(metadataRequests).toEqual([`/${packageName}`]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await sandbox.remove();
  }
});
