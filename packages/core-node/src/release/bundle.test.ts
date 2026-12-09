import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  compileReleasePlan,
  planRelease,
  type CompiledArtifact,
  type CompiledInput,
  type ReleaseBuildProfileConfig,
  type ReleaseConfig,
  type ReleaseDestinationConfig,
  type ReleaseOutputRef,
  type ReleasePlan,
} from "@pipelab/shared";
import { CORE_WORKFLOW_TASKS, createLocalHost, runWorkflow } from "@pipelab/workflow-runtime";
import { createCoreFilesystemWorkflowTasks } from "../workflow-tasks/filesystem";
import { extractZip } from "../utils/fs-extras";
import { buildCoreReleaseRegistry } from "./registry";
import { planReleaseForHost } from "./plan-for-host";
import { buildHostNeutralRegistry } from "./test-registry";

const host = { platform: "linux", architecture: "x64" };
const context = { host };
const registry = buildHostNeutralRegistry();
const BUNDLE = "@pipelab/core/bundle";
const ZIP = "@pipelab/core/destination/zip";

const bundleProducer = () => {
  const producer = registry.producers.find((candidate) => candidate.id === BUNDLE);
  if (!producer) throw new Error(`Missing producer ${BUNDLE}`);
  return producer;
};

const webFolderSource: ReleaseConfig["source"] = {
  provider: "@pipelab/core/source/web-folder",
  config: { path: "/games/web" },
};

const sourceRef: ReleaseOutputRef = { source: true };

const desktopBuild = (id: string, engine: string, targetId: string): ReleaseBuildProfileConfig => ({
  id,
  type: "desktop",
  engine,
  input: sourceRef,
  config: {},
  targets: [{ id: targetId, config: {} }],
});

const electronBuild = desktopBuild("electron", "@pipelab/plugin-electron/producer", "windows-x64");
const electronLinuxBuild = desktopBuild(
  "electron-linux",
  "@pipelab/plugin-electron/producer",
  "linux-x64",
);
const electronMacosBuild = desktopBuild(
  "electron-macos",
  "@pipelab/plugin-electron/producer",
  "macos-arm64",
);

const bundleBuild = (id: string, inputs: ReleaseOutputRef[]): ReleaseBuildProfileConfig => ({
  id,
  type: "bundle",
  engine: BUNDLE,
  inputs,
  config: {},
  targets: [{ id: "zip", config: {} }],
});

const threeInputs: ReleaseOutputRef[] = [
  { buildId: "electron", targetId: "windows-x64" },
  { buildId: "electron-linux", targetId: "linux-x64" },
  { buildId: "electron-macos", targetId: "macos-arm64" },
];

const releaseWith = (
  builds: ReleaseBuildProfileConfig[],
  destinations: ReleaseDestinationConfig[] = [],
): ReleaseConfig => ({
  version: "3.1.0",
  id: "bundle-release",
  project: "project",
  name: "Bundle release",
  source: webFolderSource,
  builds,
  destinations,
});

const errorsOf = (plan: ReleasePlan) => plan.issues.filter((issue) => issue.severity === "error");

/** One destination with a single slot that reads the bundle output. */
const bundleDestination = (
  provider: string,
  config: Record<string, unknown>,
  slotConfig: Record<string, unknown>,
): ReleaseDestinationConfig => ({
  id: "dest",
  provider,
  enabled: true,
  config,
  slots: [
    {
      id: "bundle",
      enabled: true,
      config: slotConfig,
      input: { buildId: "bundle", targetId: "zip" },
    },
  ],
});

const bundleDestinations: Array<[string, ReleaseDestinationConfig]> = [
  [ZIP, bundleDestination(ZIP, {}, { outputPath: "/out/bundle.zip" })],
  [
    "@pipelab/plugin-itch/destination",
    bundleDestination(
      "@pipelab/plugin-itch/destination",
      { accountConnectionId: "itch-account", project: "game" },
      { channel: "windows" },
    ),
  ],
  [
    "@pipelab/plugin-steam/destination",
    bundleDestination(
      "@pipelab/plugin-steam/destination",
      { accountConnectionId: "steam-account", appId: "480100", description: "" },
      { depotId: "480101" },
    ),
  ],
  [
    "@pipelab/plugin-poki/destination",
    bundleDestination(
      "@pipelab/plugin-poki/destination",
      { project: "game", name: "1.0.0", notes: "" },
      {},
    ),
  ],
];

const bundleSlot = (destination: ReleaseDestinationConfig) =>
  planRelease(
    releaseWith(
      [electronBuild, electronLinuxBuild, electronMacosBuild, bundleBuild("bundle", threeInputs)],
      [destination],
    ),
    registry,
    context,
  );

describe("core Bundle producer registration", () => {
  it("registers the Bundle producer as a many-input build with a ZIP output", () => {
    const producer = bundleProducer();
    expect(producer).toMatchObject({
      id: BUNDLE,
      label: "Bundle",
      planning: { mode: "build" },
      inputs: "many",
      accepts: { kind: ["application", "files"], container: ["directory", "archive"] },
      createDefaultConfig: expect.any(Function),
    });
    expect(producer.createDefaultConfig()).toEqual({});
    expect(
      producer.validate(
        {
          id: "bundle",
          provider: BUNDLE,
          enabled: true,
          targets: [],
          config: {},
        },
        context,
      ),
    ).toEqual([]);
    expect(producer.targets).toEqual([
      expect.objectContaining({
        id: "zip",
        label: "ZIP archive",
        buildType: "bundle",
        output: { kind: "files", container: "archive", format: "zip" },
      }),
      expect.objectContaining({
        id: "folder",
        label: "Folder",
        buildType: "bundle",
        transform: { changes: { container: "directory" }, remove: ["format"] },
      }),
    ]);
  });

  it("refuses single-input compilation because a bundle needs several inputs", () => {
    const input: CompiledArtifact = {
      reference: { stepId: "only", artifact: "output" },
      descriptor: { kind: "application", container: "directory" },
    };
    expect(() =>
      bundleProducer().compile(
        input,
        { id: "bundle", provider: BUNDLE, enabled: true, targets: [], config: {} },
        context,
      ),
    ).toThrow(/several inputs/);
  });

  it("accepts a folder-like application and rejects a non-ZIP archive on its inputs", () => {
    const producer = bundleProducer();
    expect(
      producer.acceptsWhen?.(
        { kind: "application", platform: "windows", container: "directory" },
        { host },
      ),
    ).toEqual({ accepted: true });
    expect(
      producer.acceptsWhen?.({ kind: "files", container: "archive", format: "zip" }, { host }),
    ).toEqual({ accepted: true });
    expect(
      producer.acceptsWhen?.({ kind: "files", container: "archive", format: "tar" }, { host }),
    ).toMatchObject({ accepted: false });
  });
});

describe("core Bundle planning", () => {
  it("plans a bundle of three real builds with every input and no errors", () => {
    const plan = planRelease(
      releaseWith([
        electronBuild,
        electronLinuxBuild,
        electronMacosBuild,
        bundleBuild("bundle", threeInputs),
      ]),
      registry,
      context,
    );
    expect(errorsOf(plan)).toEqual([]);
    const bundle = plan.producers.find((producer) => producer.provider === BUNDLE);
    expect(bundle?.inputs).toEqual([
      { producerId: "electron", outputId: "windows-x64" },
      { producerId: "electron-linux", outputId: "linux-x64" },
      { producerId: "electron-macos", outputId: "macos-arm64" },
    ]);
    expect(bundle?.input).toBeUndefined();
    expect(plan.outputs.find((output) => output.buildId === "bundle")?.descriptor).toEqual({
      kind: "files",
      container: "archive",
      format: "zip",
    });
  });

  it("compiles one copy step per input and one ZIP step that all of them feed", () => {
    const config = releaseWith(
      [electronBuild, electronLinuxBuild, electronMacosBuild, bundleBuild("bundle", threeInputs)],
      [bundleDestinations[0][1]],
    );
    const plan = planRelease(config, registry, context);
    const workflow = compileReleasePlan(config, plan, registry, context);
    const bundleSteps = workflow.steps.filter((step) => step.id.startsWith("bundle-"));

    expect(bundleSteps.map((step) => step.id)).toEqual([
      "bundle-input-electron-windows-x64",
      "bundle-input-electron-linux-linux-x64",
      "bundle-input-electron-macos-macos-arm64",
      "bundle-output",
    ]);
    const workspaceStaging = "${{ variables.workspace }}/bundle-staging";
    expect(bundleSteps.slice(0, 3)).toEqual([
      {
        id: "bundle-input-electron-windows-x64",
        uses: CORE_WORKFLOW_TASKS.copy,
        needs: ["electron-windows-x64"],
        artifactInputs: { from: { stepId: "electron-windows-x64", artifact: "electron-build" } },
        with: {
          to: `${workspaceStaging}/electron-windows-x64`,
          recursive: true,
          overwrite: true,
          cleanup: true,
        },
      },
      expect.objectContaining({
        id: "bundle-input-electron-linux-linux-x64",
        needs: ["electron-linux-linux-x64"],
        with: expect.objectContaining({
          to: `${workspaceStaging}/electron-linux-linux-x64`,
        }),
      }),
      expect.objectContaining({
        id: "bundle-input-electron-macos-macos-arm64",
        needs: ["electron-macos-macos-arm64"],
        with: expect.objectContaining({
          to: `${workspaceStaging}/electron-macos-macos-arm64`,
        }),
      }),
    ]);
    expect(bundleSteps[3]).toMatchObject({
      id: "bundle-output",
      uses: CORE_WORKFLOW_TASKS.zip,
      needs: [
        "bundle-input-electron-windows-x64",
        "bundle-input-electron-linux-linux-x64",
        "bundle-input-electron-macos-macos-arm64",
      ],
      with: {
        from: workspaceStaging,
        to: "${{ variables.workspace }}/bundle.zip",
      },
      artifacts: { output: { descriptor: { kind: "files", container: "archive", format: "zip" } } },
    });
    expect(workflow.steps.find((step) => step.id === "bundle-output")).toBeDefined();
  });

  it("plans a nested bundle (a bundle of a bundle) without errors", () => {
    const config = releaseWith(
      [
        electronBuild,
        electronLinuxBuild,
        bundleBuild("inner", [
          { buildId: "electron", targetId: "windows-x64" },
          { buildId: "electron-linux", targetId: "linux-x64" },
        ]),
        bundleBuild("outer", [
          { buildId: "inner", targetId: "zip" },
          { buildId: "electron-linux", targetId: "linux-x64" },
        ]),
      ],
      [
        {
          id: "dest",
          provider: ZIP,
          enabled: true,
          config: {},
          slots: [
            {
              id: "bundle",
              enabled: true,
              config: { outputPath: "/out/outer.zip" },
              input: { buildId: "outer", targetId: "zip" },
            },
          ],
        },
      ],
    );
    const plan = planRelease(config, registry, context);
    expect(errorsOf(plan)).toEqual([]);
    const workflow = compileReleasePlan(config, plan, registry, context);
    expect(workflow.steps.find((step) => step.id === "outer-output")?.needs).toEqual([
      "outer-input-inner-zip",
      "outer-input-electron-linux-linux-x64",
    ]);
  });

  it.each([
    [ZIP, true],
    ["@pipelab/plugin-itch/destination", true],
    ["@pipelab/plugin-steam/destination", false],
    ["@pipelab/plugin-poki/destination", false],
  ] as const)("destination %s accepts the bundle output: %s", (provider, accepted) => {
    const destination = bundleDestinations.find(([candidate]) => candidate === provider)?.[1];
    if (!destination) throw new Error(`Missing destination fixture ${provider}`);
    const plan = bundleSlot(destination);
    const incompatible = plan.issues.filter(
      (issue) => issue.code === "release.destination.input.incompatible",
    );
    if (accepted) expect(errorsOf(plan)).toEqual([]);
    else
      expect(incompatible.map((issue) => issue.code)).toEqual([
        "release.destination.input.incompatible",
      ]);
  });

  it("ZIP destination copies the bundle archive instead of zipping it a second time", () => {
    const config = releaseWith(
      [electronBuild, electronLinuxBuild, electronMacosBuild, bundleBuild("bundle", threeInputs)],
      [bundleDestinations[0][1]],
    );
    const plan = planRelease(config, registry, context);
    expect(errorsOf(plan)).toEqual([]);
    const workflow = compileReleasePlan(config, plan, registry, context);
    expect(workflow.steps.filter((step) => step.id.startsWith("release-zip-"))).toEqual([
      expect.objectContaining({
        uses: CORE_WORKFLOW_TASKS.copy,
        needs: ["bundle-output"],
        with: expect.objectContaining({ to: "/out/bundle.zip", overwrite: true }),
      }),
    ]);
  });
});

describe("core Bundle folder output", () => {
  it("lets Steam read the bundle folder without building a ZIP", () => {
    const [, steam] = bundleDestinations.find(
      ([provider]) => provider === "@pipelab/plugin-steam/destination",
    ) ?? [undefined, undefined];
    if (!steam) throw new Error("Missing Steam destination fixture");
    const destination: ReleaseDestinationConfig = {
      ...steam,
      slots: steam.slots.map((slot) => ({
        ...slot,
        input: { buildId: "bundle", targetId: "folder" },
      })),
    };
    const macBuild: ReleaseBuildProfileConfig = {
      ...desktopBuild("mac", "@pipelab/plugin-electron/producer", "macos-arm64"),
      targets: [
        { id: "macos-arm64", config: {} },
        { id: "macos-x64", config: {} },
      ],
    };
    const bundle: ReleaseBuildProfileConfig = {
      ...bundleBuild("bundle", [
        { buildId: "mac", targetId: "macos-arm64" },
        { buildId: "mac", targetId: "macos-x64" },
      ]),
      config: { paths: { "mac:macos-arm64": "", "mac:macos-x64": "intel" } },
      targets: [{ id: "folder", config: {} }],
    };
    const config = releaseWith([macBuild, bundle], [destination]);
    const plan = planRelease(config, registry, context);
    expect(errorsOf(plan)).toEqual([]);
    const workflow = compileReleasePlan(config, plan, registry, context);
    const ids = workflow.steps.map((step) => step.id);
    expect(ids).toContain("bundle-folder-output");
    expect(ids).not.toContain("bundle-output");
    expect(workflow.steps.find((step) => step.id === "bundle-folder-output")).toMatchObject({
      uses: CORE_WORKFLOW_TASKS.passthrough,
      with: { path: "${{ variables.workspace }}/bundle-staging" },
    });
  });
});

describe("core Bundle folder output across platforms", () => {
  it("is refused by Steam when the inputs target different platforms", () => {
    const [, steam] = bundleDestinations.find(
      ([provider]) => provider === "@pipelab/plugin-steam/destination",
    ) ?? [undefined, undefined];
    if (!steam) throw new Error("Missing Steam destination fixture");
    const config = releaseWith(
      [
        electronBuild,
        electronLinuxBuild,
        electronMacosBuild,
        { ...bundleBuild("bundle", threeInputs), targets: [{ id: "folder", config: {} }] },
      ],
      [
        {
          ...steam,
          slots: steam.slots.map((slot) => ({
            ...slot,
            input: { buildId: "bundle", targetId: "folder" },
          })),
        },
      ],
    );
    expect(planRelease(config, registry, context).issues.map((issue) => issue.code)).toContain(
      "release.destination.input.incompatible",
    );
  });
});

describe("a macOS bundle for Steam on each host", () => {
  const electron = "@pipelab/plugin-electron/producer";
  const steam = "@pipelab/plugin-steam/destination";
  const slot = (id: string, buildId: string, targetId: string, depotId: string) => ({
    id,
    enabled: true,
    input: { buildId, targetId },
    config: { depotId },
  });
  const config = releaseWith(
    [
      {
        id: "electron",
        type: "desktop",
        engine: electron,
        input: sourceRef,
        config: {},
        targets: ["windows-x64", "linux-x64", "macos-x64", "macos-arm64"].map((id) => ({
          id,
          config: {},
        })),
      },
      {
        ...bundleBuild("mac", [
          { buildId: "electron", targetId: "macos-arm64" },
          { buildId: "electron", targetId: "macos-x64" },
        ]),
        config: { paths: { "electron:macos-arm64": "/", "electron:macos-x64": "intel" } },
        targets: [{ id: "folder", config: {} }],
      },
    ],
    [
      {
        id: "steam",
        provider: steam,
        enabled: true,
        config: { accountConnectionId: "steam-account", appId: "480100", description: "" },
        slots: [
          slot("win", "electron", "windows-x64", "1"),
          slot("linux", "electron", "linux-x64", "2"),
          slot("mac", "mac", "folder", "3"),
        ],
      },
    ],
  );
  const plan = (host: { platform: string; architecture: string }) =>
    planReleaseForHost(config, buildCoreReleaseRegistry(), { host });

  it.each([
    ["linux", "x64"],
    ["win32", "x64"],
    ["darwin", "arm64"],
  ])("builds both macOS outputs into one depot on a %s host", (platform, architecture) => {
    const { config: planned, plan: result } = plan({ platform, architecture });
    expect(errorsOf(result)).toEqual([]);
    expect(planned.builds.map((build) => build.id)).toEqual(["electron", "mac"]);
    expect(result.graph.nodes.map((node) => node.id)).toEqual([
      "source",
      "electron",
      "mac",
      "steam:win",
      "steam:linux",
      "steam:mac",
    ]);
  });
});

describe("a macOS bundle built from Electron prebuilts", () => {
  const prebuilt = "@pipelab/plugin-electron/prebuilt";
  const config = releaseWith(
    [
      {
        id: "electron",
        type: "desktop",
        engine: prebuilt,
        input: sourceRef,
        config: { prebuiltRepository: "owner/prebuilts", prebuiltVersion: "v1.2.0" },
        targets: ["windows-x64", "macos-x64", "macos-arm64"].map((id) => ({ id, config: {} })),
      },
      {
        ...bundleBuild("mac", [
          { buildId: "electron", targetId: "macos-arm64" },
          { buildId: "electron", targetId: "macos-x64" },
        ]),
        config: { paths: { "electron:macos-arm64": "/", "electron:macos-x64": "intel" } },
        targets: [{ id: "folder", config: {} }],
      },
    ],
    [
      {
        id: "steam",
        provider: "@pipelab/plugin-steam/destination",
        enabled: true,
        config: { accountConnectionId: "steam-account", appId: "480100", description: "" },
        slots: [
          {
            id: "win",
            enabled: true,
            input: { buildId: "electron", targetId: "windows-x64" },
            config: { depotId: "1" },
          },
          {
            id: "mac",
            enabled: true,
            input: { buildId: "mac", targetId: "folder" },
            config: { depotId: "3" },
          },
        ],
      },
    ],
  );

  it("plans every target on a Linux host", () => {
    const { config: planned, plan } = planReleaseForHost(config, buildCoreReleaseRegistry(), {
      host: { platform: "linux", architecture: "x64" },
    });
    expect(errorsOf(plan)).toEqual([]);
    expect(planned.builds.map((build) => build.id)).toEqual(["electron", "mac"]);
    expect(plan.graph.nodes.map((node) => node.id)).toEqual([
      "source",
      "electron",
      "mac",
      "steam:win",
      "steam:mac",
    ]);
  });
});

describe("core Bundle execution", () => {
  const roots: string[] = [];

  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  const tempRoot = async () => {
    const root = await mkdtemp(join(tmpdir(), "pipelab-bundle-test-"));
    roots.push(root);
    return root;
  };

  /** A passthrough step that exposes a real directory as a compiled input artifact. */
  const fakeInput = async (
    root: string,
    stepId: string,
    descriptor: CompiledArtifact["descriptor"],
    files: Record<string, string>,
  ) => {
    const dir = join(root, stepId);
    await mkdir(dir, { recursive: true });
    for (const [name, content] of Object.entries(files)) await writeFile(join(dir, name), content);
    return {
      step: {
        id: stepId,
        uses: CORE_WORKFLOW_TASKS.passthrough,
        with: { path: dir },
        artifacts: { output: { descriptor } },
      },
      artifact: {
        reference: { stepId, artifact: "output" },
        descriptor,
      },
    };
  };

  it("zips every input into one top-level folder named by its label", async () => {
    const root = await tempRoot();
    const workspace = join(root, "workspace");
    const folder = { kind: "application", platform: "windows", container: "directory" } as const;
    const inputs = [
      await fakeInput(root, "fake-windows", folder, { "game.exe": "windows" }),
      await fakeInput(root, "fake-linux", folder, { "game.bin": "linux" }),
      await fakeInput(root, "fake-mac", folder, { "game.app": "mac" }),
    ];
    const compiled = bundleProducer().compileMany?.(
      [
        {
          artifact: inputs[0].artifact,
          ref: { buildId: "windows", targetId: "x" },
          label: "win-windows",
        },
        {
          artifact: inputs[1].artifact,
          ref: { buildId: "linux", targetId: "x" },
          label: "linux-linux",
        },
        {
          artifact: inputs[2].artifact,
          ref: { buildId: "mac", targetId: "x" },
          label: "mac-macos",
        },
      ] satisfies CompiledInput[],
      { id: "bundle", provider: BUNDLE, enabled: true, targets: [], config: {} },
      context,
    );
    if (!compiled) throw new Error("Bundle producer must implement compileMany");

    const result = await runWorkflow(
      {
        version: 1,
        continueOnError: false,
        steps: [...inputs.map((input) => input.step), ...compiled.steps],
      },
      {
        host: createLocalHost(workspace),
        variables: { workspace },
        tasks: createCoreFilesystemWorkflowTasks(),
      },
    );
    expect(result.status).toBe("completed");

    const extracted = join(root, "extracted");
    await extractZip(join(workspace, "bundle.zip"), extracted);
    expect((await readdir(extracted)).toSorted()).toEqual([
      "linux-linux",
      "mac-macos",
      "win-windows",
    ]);
    expect(await readdir(join(extracted, "win-windows"))).toContain("game.exe");
  });

  it("zips a nested bundle as one folder per inner input inside the outer ZIP", async () => {
    const root = await tempRoot();
    const workspace = join(root, "workspace");
    const folder = { kind: "application", platform: "windows", container: "directory" } as const;
    const a = await fakeInput(root, "fake-a", folder, { "a.txt": "a" });
    const b = await fakeInput(root, "fake-b", folder, { "b.txt": "b" });
    const c = await fakeInput(root, "fake-c", folder, { "c.txt": "c" });
    const compileMany = bundleProducer().compileMany;
    if (!compileMany) throw new Error("Bundle producer must implement compileMany");
    const producerContext = { host };
    const configFor = (id: string) => ({
      id,
      provider: BUNDLE,
      enabled: true,
      targets: [],
      config: {},
    });

    const inner = compileMany(
      [
        { artifact: a.artifact, ref: { buildId: "a", targetId: "x" }, label: "first" },
        { artifact: b.artifact, ref: { buildId: "b", targetId: "x" }, label: "second" },
      ],
      configFor("inner"),
      producerContext,
    );
    const innerZip = inner.artifacts.zip;
    if (!innerZip) throw new Error("Inner bundle must emit its zip artifact");
    const outer = compileMany(
      [
        { artifact: innerZip, ref: { buildId: "inner", targetId: "zip" }, label: "inner-zip" },
        { artifact: c.artifact, ref: { buildId: "c", targetId: "x" }, label: "third" },
      ],
      configFor("outer"),
      producerContext,
    );

    const result = await runWorkflow(
      {
        version: 1,
        continueOnError: false,
        steps: [a.step, b.step, c.step, ...inner.steps, ...outer.steps],
      },
      {
        host: createLocalHost(workspace),
        variables: { workspace },
        tasks: createCoreFilesystemWorkflowTasks(),
      },
    );
    expect(result.status).toBe("completed");

    const extracted = join(root, "extracted");
    await extractZip(join(workspace, "outer.zip"), extracted);
    expect((await readdir(extracted)).toSorted()).toEqual(["inner-zip", "third"]);
    expect((await readdir(join(extracted, "inner-zip"))).toSorted()).toEqual(["first", "second"]);
    expect(await readdir(join(extracted, "inner-zip", "first"))).toContain("a.txt");
  });
  it("places a ZIP-less folder output with each input in its configured folder", async () => {
    const root = await tempRoot();
    const workspace = join(root, "workspace");
    const folder = { kind: "application", platform: "macos", container: "directory" } as const;
    const arm = await fakeInput(root, "fake-arm", folder, { "game.app": "arm" });
    const intel = await fakeInput(root, "fake-intel", folder, { "game.app": "intel" });
    const compiled = bundleProducer().compileMany?.(
      [
        { artifact: intel.artifact, ref: { buildId: "mac", targetId: "x64" }, label: "mac-x64" },
        { artifact: arm.artifact, ref: { buildId: "mac", targetId: "arm64" }, label: "mac-arm64" },
      ] satisfies CompiledInput[],
      {
        id: "bundle",
        provider: BUNDLE,
        enabled: true,
        targets: [{ id: "folder", enabled: true, config: {} }],
        config: { paths: { "mac:arm64": "", "mac:x64": "intel" } },
      },
      context,
    );
    if (!compiled) throw new Error("Bundle producer must implement compileMany");
    expect(Object.keys(compiled.artifacts)).toEqual(["folder"]);

    const result = await runWorkflow(
      {
        version: 1,
        continueOnError: false,
        steps: [arm.step, intel.step, ...compiled.steps],
      },
      {
        host: createLocalHost(workspace),
        variables: { workspace },
        tasks: createCoreFilesystemWorkflowTasks(),
      },
    );
    expect(result.status).toBe("completed");

    const staged = join(workspace, "bundle-staging");
    expect(await readFile(join(staged, "game.app"), "utf8")).toBe("arm");
    expect(await readFile(join(staged, "intel", "game.app"), "utf8")).toBe("intel");
  });

  it("keeps the ZIP when the folder target is also used", () => {
    const compiled = bundleProducer().compileMany?.(
      [],
      {
        id: "bundle",
        provider: BUNDLE,
        enabled: true,
        targets: [
          { id: "zip", enabled: true, config: {} },
          { id: "folder", enabled: true, config: {} },
        ],
        config: {},
      },
      context,
    );
    expect(Object.keys(compiled?.artifacts ?? {}).toSorted()).toEqual(["folder", "zip"]);
  });

  describe("folder placement validation", () => {
    const inputs = [
      { producerId: "mac", outputId: "arm64" },
      { producerId: "mac", outputId: "x64" },
    ];
    const validate = (paths: unknown) =>
      bundleProducer().validate(
        { id: "bundle", provider: BUNDLE, enabled: true, targets: [], inputs, config: { paths } },
        { host } as never,
      );

    it("accepts the root, nested and relative folders", () => {
      expect(validate({ "mac:arm64": "/", "mac:x64": "intel/x64" })).toEqual([]);
    });

    it("rejects a folder that leaves the bundle", () => {
      expect(validate({ "mac:x64": "../intel" }).map((issue) => issue.code)).toEqual([
        "bundle.paths.invalid",
      ]);
      expect(validate({ "mac:x64": "C:/intel" }).map((issue) => issue.code)).toEqual([
        "bundle.paths.invalid",
      ]);
    });

    it("rejects two inputs placed in the same folder", () => {
      expect(validate({ "mac:arm64": "", "mac:x64": "." }).map((issue) => issue.code)).toEqual([
        "bundle.paths.duplicate",
      ]);
    });

    it("ignores folders of inputs that were removed", () => {
      expect(validate({ "gone:x": "../bad" })).toEqual([]);
    });
  });
});
