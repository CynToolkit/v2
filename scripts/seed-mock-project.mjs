#!/usr/bin/env node
// Seeds a "Mock data" project into the local Pipelab config so the editor can be developed and
// reviewed against realistic history: one game with several workflows whose runs cover every
// state (completed, partial delivery failure, failed build/source/timeout, cancelled, running).
//
//   pnpm seed:mock                  create or replace the project
//   pnpm seed:mock --remove         delete the project, its workflows and its history
//   pnpm seed:mock --config-dir <d> target another config directory
//
// Only the "mock-data" project is touched; running again replaces it. Close the app first, or
// restart it afterwards, because the backend keeps its own copy of projects.json in memory.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const PROJECT_ID = "mock-data";
const PROJECT_NAME = "Mock data";
const GAME = "neon-racer";
const SOURCE_PATH = `/home/quentin/projects/${GAME}`;

const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index === -1 ? undefined : (args[index + 1] ?? "");
};
const defaultConfigDir =
  process.platform === "win32"
    ? join(
        process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"),
        "@pipelab",
        "app-dev",
        "config",
      )
    : process.platform === "darwin"
      ? join(homedir(), "Library", "Application Support", "@pipelab", "app-dev", "config")
      : join(
          process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"),
          "@pipelab",
          "app-dev",
          "config",
        );
const configDir = resolve(flag("--config-dir") || defaultConfigDir);
const projectsFile = join(configDir, "projects.json");
const historyFile = join(configDir, "history", `${PROJECT_ID}.history.json`);

// Deterministic ids and numbers, so reruns produce the same shape of data.
let seed = 7;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (min, max) => min + Math.floor(random() * (max - min + 1));
const ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const nid = (length = 21) =>
  Array.from({ length }, () => ID_CHARS[int(0, ID_CHARS.length - 1)]).join("");

const NOW = Date.now();
const HOUR = 3_600_000;

const readJson = (file, fallback) =>
  existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
const loadRepo = () => readJson(projectsFile, { version: "1.0.0", projects: [], workflows: [] });

const removeProject = (repo) => {
  for (const workflow of repo.workflows ?? []) {
    if (workflow.project === PROJECT_ID)
      rmSync(join(configDir, "workflows", `${workflow.id}.json`), { force: true });
  }
  repo.projects = (repo.projects ?? []).filter((project) => project.id !== PROJECT_ID);
  repo.workflows = (repo.workflows ?? []).filter((workflow) => workflow.project !== PROJECT_ID);
  // Runs the app has touched keep what they produced in their own files: remove those too.
  for (const { id } of readJson(historyFile, { entries: [] }).entries)
    rmSync(join(configDir, "history", "runs", `${encodeURIComponent(id)}.json`), { force: true });
  rmSync(historyFile, { force: true });
};

if (args.includes("--remove")) {
  const repo = loadRepo();
  removeProject(repo);
  writeFileSync(projectsFile, JSON.stringify(repo, null, 2));
  console.log(`Removed the "${PROJECT_NAME}" project from ${configDir}`);
  process.exit(0);
}

// ---------- workflows ----------
const GODOT_SOURCE = { provider: "@pipelab/plugin-godot/source", step: "release-godot-source" };
const DESTINATIONS = {
  folder: {
    provider: "@pipelab/core/destination/folder",
    uses: "@pipelab/core/fs/copy",
    name: "Folder",
  },
  steam: {
    provider: "@pipelab/plugin-steam/destination",
    uses: "@pipelab/plugin-steam/steam-upload",
    name: "Steam",
  },
  itch: {
    provider: "@pipelab/plugin-itch/destination",
    uses: "@pipelab/plugin-itch/itch-upload",
    name: "Itch.io",
  },
  poki: {
    provider: "@pipelab/plugin-poki/destination",
    uses: "@pipelab/plugin-poki/poki-upload",
    name: "Poki",
  },
  cloud: {
    provider: "@pipelab/pipelab-cloud/destination",
    uses: "@pipelab/pipelab-cloud/upload",
    name: "Pipelab Cloud",
  },
  zip: {
    provider: "@pipelab/core/destination/zip",
    uses: "@pipelab/core/archive/zip",
    name: "ZIP",
  },
};
const DESKTOP_TARGETS = ["windows-x64", "linux-x64", "macos-arm64"];

const makeWorkflow = ({ name, desktop, destinations, notifications }) => {
  const webId = `WebBuild${nid(6)}`;
  const builds = [
    {
      id: webId,
      type: "web",
      engine: "@pipelab/plugin-godot/producer",
      config: { preset: "Web" },
      input: { source: true },
      targets: [{ id: "web", config: {} }],
    },
  ];
  const desktopTargets = [];
  if (desktop) {
    const desktopId = `Desk${nid(6)}`;
    builds.push({
      id: desktopId,
      type: "desktop",
      engine: `@pipelab/plugin-${desktop}/producer`,
      config: {},
      targets: DESKTOP_TARGETS.map((id) => ({ id, config: {} })),
      input: { buildId: webId, targetId: "web" },
    });
    for (const id of DESKTOP_TARGETS) desktopTargets.push({ buildId: desktopId, targetId: id });
  }
  const slug = name.toLowerCase().replaceAll(" ", "-");
  const flowDestinations = destinations.map((key) => {
    const { provider } = DESTINATIONS[key];
    const config = {
      folder: {},
      cloud: {},
      zip: {},
      poki: { project: nid(8).toLowerCase() },
      steam: { accountConnectionId: "steam-account", appId: String(int(1000000, 3999999)) },
      itch: { accountConnectionId: "itch-account", project: GAME },
    }[key];
    const perTarget = (key === "steam" || key === "itch") && desktopTargets.length > 0;
    const slots = perTarget
      ? desktopTargets.map((input, index) => ({
          id: index === 0 ? "output" : nid(),
          enabled: true,
          config:
            key === "steam"
              ? { depotId: String(int(1000000, 3999999)) }
              : { channel: input.targetId.split("-")[0] },
          input,
        }))
      : [
          {
            id: "output",
            enabled: true,
            config:
              {
                folder: { outputDir: `/home/quentin/data/releases/${slug}` },
                zip: { outputPath: `/home/quentin/data/zips/${slug}.zip` },
                itch: { channel: "web" },
              }[key] ?? {},
            input: { buildId: webId, targetId: "web" },
          },
        ];
    return { id: provider, provider, enabled: true, config, slots };
  });
  return {
    version: "3.1.0",
    id: nid(),
    project: PROJECT_ID,
    name,
    source: { provider: GODOT_SOURCE.provider, config: { path: SOURCE_PATH } },
    builds,
    destinations: flowDestinations,
    settings: { retention: { history: { maxRuns: 100 } }, checkDestinations: true },
    ...(notifications ? { notifications } : {}),
  };
};

const notification = (name, triggers) => ({
  id: nid(),
  provider: "@pipelab/plugin-notifications/discord",
  enabled: true,
  name,
  config: { webhook: "", template: "" },
  triggers,
});

const flows = [
  makeWorkflow({
    name: "Release",
    desktop: "electron",
    destinations: ["steam", "itch", "cloud"],
    notifications: [notification("#releases", [{ on: "success" }, { on: "failure" }])],
  }),
  makeWorkflow({
    name: "Web demo",
    destinations: ["itch", "poki"],
    notifications: [notification("#alerts", [{ on: "failure" }])],
  }),
  makeWorkflow({ name: "Nightly build", destinations: ["cloud", "zip"] }),
  makeWorkflow({ name: "Playtest build", destinations: ["cloud"] }), // never run
];

// ---------- runs ----------
const ERRORS = {
  godot: [
    'Godot export failed with exit code 1: ERROR: Cannot export project with preset "Web" due to configuration errors:\n  No export template found at expected path.',
    "ExportError",
  ],
  steam: [
    "SteamCMD login failed: Invalid Password (Result code 5). Re-enter the Steam Guard code in the Connection.",
    "SteamAuthError",
  ],
  itch: [
    "butler: push failed: 403 Forbidden - this API key does not have access to the game",
    "HttpError",
  ],
  poki: ["Poki upload rejected: build size 312.4 MB exceeds the 250 MB limit", "UploadLimitError"],
  cloud: [
    "Storage quota exceeded: 4.97 GB of 5 GB used. Delete artifacts or upgrade your plan.",
    "QuotaExceeded",
  ],
  zip: ["ENOSPC: no space left on device, write", "ENOSPC"],
  timeout: ["Step timed out after 600000 ms with no output", "TimeoutError"],
};

const makeRun = (flow, scenario, hoursAgo, version) => {
  const start = NOW - Math.round(hoursAgo * HOUR);
  const steps = [];
  const logs = [];
  const artifacts = [];
  const deliveries = [];
  let clock = start + 250;
  const addStep = (id, name, uses, status, duration, stepLogs = [], extra = {}) => {
    const step = { id, name, uses, status, startTime: clock, logs: [], output: extra.output ?? {} };
    if (["completed", "failed", "cancelled"].includes(status))
      Object.assign(step, { endTime: clock + duration, duration });
    for (const [level, message] of stepLogs) {
      const entry = {
        id: nid(),
        timestamp: clock + int(1, Math.max(2, duration)),
        level,
        message,
        source: id,
      };
      step.logs.push(entry);
      logs.push(entry);
    }
    const { output: _output, ...rest } = extra;
    Object.assign(step, rest);
    steps.push(step);
    if (["completed", "failed", "cancelled"].includes(status)) clock += duration + int(2, 30);
    return step;
  };
  const makeError = (message, code, stack) => ({
    message,
    code,
    timestamp: clock,
    ...(stack ? { stack } : {}),
  });

  const plan = [
    { kind: "src", id: GODOT_SOURCE.step, uses: "@pipelab/core/passthrough", duration: 900 },
  ];
  for (const build of flow.builds) {
    if (build.type === "web") {
      plan.push({
        kind: "web",
        id: `${build.id}-export`,
        uses: "@pipelab/plugin-godot/export",
        duration: int(40, 170) * 1000,
      });
    } else {
      for (const target of build.targets) {
        plan.push({
          kind: "desk",
          id: `${build.id}-${target.id}`,
          uses: `@pipelab/plugin-${build.engine.split("/")[0].split("-").at(-1)}/electron:package:v2`,
          duration: int(60, 300) * 1000,
        });
      }
    }
  }
  const deliveriesPlan = flow.destinations.flatMap((destination) =>
    destination.slots.map((slot) => ({
      destination,
      slot,
      meta: Object.values(DESTINATIONS).find((d) => d.provider === destination.provider),
    })),
  );
  const failingDestination =
    scenario === "partial"
      ? deliveriesPlan[Math.min(1, deliveriesPlan.length - 1)].meta.name
      : undefined;
  const cancelAt = scenario === "cancelled" ? int(1, plan.length - 1) : undefined;
  const runningAt = scenario === "running" ? int(1, plan.length - 1) : undefined;

  let stop;
  plan.forEach((item, index) => {
    if (stop) return void addStep(item.id, item.id, item.uses, stop, 0);
    if (index === cancelAt) {
      addStep(item.id, item.id, item.uses, "cancelled", Math.floor(item.duration / 3), [
        ["warn", "Cancellation requested by user"],
      ]);
      stop = "cancelled";
      return;
    }
    if (index === runningAt) {
      addStep(item.id, item.id, item.uses, "running", 0, [["info", "Exporting project…"]]);
      stop = "pending";
      return;
    }
    if (scenario === "source_fail" && item.kind === "src") {
      const message = `Source not found: ${SOURCE_PATH} (ENOENT)`;
      addStep(item.id, item.id, item.uses, "failed", 120, [["error", message]], {
        error: makeError(message, "ENOENT"),
      });
      stop = "skipped";
      return;
    }
    if (
      (scenario === "build_fail" && item.kind === "web") ||
      (scenario === "timeout" && item.kind === "web")
    ) {
      const [message, code] = ERRORS[scenario === "timeout" ? "timeout" : "godot"];
      addStep(
        item.id,
        item.id,
        item.uses,
        "failed",
        Math.floor(item.duration / 2),
        [
          ["info", `Starting ${item.id}`],
          ["error", message],
        ],
        {
          error: makeError(
            `${item.id} failed: ${message}`,
            code,
            "    at runStep (packages/workflow-runtime/src/runtime.ts:993:24)",
          ),
        },
      );
      stop = "skipped";
      return;
    }
    if (scenario === "desktop_fail" && item.kind === "desk") {
      const [message, code] = ERRORS.godot;
      addStep(
        item.id,
        item.id,
        item.uses,
        "failed",
        Math.floor(item.duration / 2),
        [["error", message]],
        { error: makeError(`${item.id} failed: ${message}`, code) },
      );
      stop = "skipped";
      return;
    }
    const stepLogs = [
      ["info", `Starting ${item.id}`],
      ["debug", `Using cache key ${nid(10)}`],
      ["info", `Done in ${(item.duration / 1000).toFixed(1)} s`],
    ];
    if (random() < 0.25)
      stepLogs.splice(2, 0, ["warn", 'Deprecated setting "legacyAudio" ignored']);
    let output = {};
    if (item.kind === "src") output = { output: SOURCE_PATH };
    if (item.kind === "web" || item.kind === "desk") {
      const path = `${configDir.replace(/config$/, "")}artifacts/workflow/RUNID/${item.id}`;
      output = { output: path };
      artifacts.push({
        id: `artifact-${nid(8)}`,
        name: "output",
        path,
        type: "directory",
        descriptor:
          item.kind === "web"
            ? { kind: "files", technology: "web", container: "directory" }
            : {
                kind: "application",
                technology: "electron",
                platform: item.id.split("-").at(-2),
                architecture: item.id.split("-").at(-1),
                container: "directory",
              },
        version,
        stepId: item.id,
        artifact: "output",
        size: int(30, 300) * 1_000_000,
        checksum: `sha256:${nid()}${nid(11)}`,
      });
    }
    addStep(item.id, item.id, item.uses, "completed", item.duration, stepLogs, { output });
  });

  for (const { destination, slot, meta } of deliveriesPlan) {
    const stepId = `${meta.name.toLowerCase().replaceAll(/\W/g, "")}-${destination.provider}-${slot.id}`;
    const extra = {
      destinationId: destination.id,
      slotId: slot.id,
      destinationName: meta.name,
      artifact: "output",
    };
    if (stop) {
      addStep(stepId, meta.name, meta.uses, stop, 0, [], extra);
      continue;
    }
    const duration = int(5, 120) * 1000;
    const artifactId = artifacts.at(-1)?.id ?? "unknown";
    if (meta.name === failingDestination) {
      const key = Object.entries(DESTINATIONS).find(([, d]) => d.name === meta.name)[0];
      const [message, code] = ERRORS[key];
      addStep(
        stepId,
        meta.name,
        meta.uses,
        "failed",
        Math.floor(duration / 2),
        [
          ["info", `Uploading to ${meta.name}`],
          ["error", message],
        ],
        { ...extra, error: makeError(message, code) },
      );
      deliveries.push({
        id: nid(),
        destinationId: destination.id,
        destinationName: meta.name,
        slotId: slot.id,
        artifactId,
        status: "failed",
        startedAt: clock - Math.floor(duration / 2),
        completedAt: clock,
        duration: Math.floor(duration / 2),
        error: message,
      });
      continue;
    }
    const target = {
      Steam: `build ${int(10000000, 19999999)}`,
      "Itch.io": `channel ${slot.config.channel ?? "web"}`,
      "Pipelab Cloud": `https://cloud.pipelab.app/s/${nid(8)}`,
    }[meta.name];
    addStep(
      stepId,
      meta.name,
      meta.uses,
      "completed",
      duration,
      [
        ["info", `Uploading to ${meta.name}`],
        ["info", `Upload complete${target ? ` — ${target}` : ""}`],
      ],
      extra,
    );
    deliveries.push({
      id: nid(),
      destinationId: destination.id,
      destinationName: meta.name,
      slotId: slot.id,
      artifactId,
      status: "completed",
      startedAt: clock - duration,
      completedAt: clock,
      duration,
      ...(meta.name === "Steam" || meta.name === "Itch.io" ? { serviceId: target } : {}),
    });
  }

  const count = (status) => steps.filter((step) => step.status === status).length;
  const failed = count("failed");
  const cancelled = count("cancelled");
  const status = count("running")
    ? "running"
    : cancelled
      ? "cancelled"
      : failed && !deliveries.length
        ? "failed"
        : failed
          ? "completed-with-errors"
          : "completed";
  const run = {
    id: nid(),
    projectId: PROJECT_ID,
    workflowId: flow.id,
    workflowName: flow.name,
    projectName: PROJECT_NAME,
    status,
    version,
    startTime: start,
    steps,
    totalSteps: steps.length,
    completedSteps: count("completed"),
    failedSteps: failed,
    cancelledSteps: cancelled,
    logs,
    createdAt: start,
    updatedAt: status === "running" ? NOW - 30_000 : clock,
  };
  if (status !== "running") Object.assign(run, { endTime: clock, duration: clock - start });
  if (status === "failed") run.error = steps.find((step) => step.status === "failed").error;
  run.artifacts = artifacts;
  run.deliveries = deliveries;
  for (const artifact of artifacts) artifact.path = artifact.path.replace("RUNID", run.id);
  for (const step of steps)
    if (step.output?.output) step.output.output = step.output.output.replace("RUNID", run.id);
  run.output = Object.fromEntries(
    steps.filter((step) => Object.keys(step.output).length).map((step) => [step.id, step.output]),
  );
  return run;
};

const today = new Date(NOW).toISOString().slice(0, 10).replaceAll("-", "");
const plans = [
  [
    ["running", 0.2, "1.4.0"],
    ["partial", 20, "1.4.0"],
    ["ok", 150, "1.3.2"],
    ["ok", 320, "1.3.1"],
    ["build_fail", 340, "1.3.1"],
    ["cancelled", 420, "1.3.0"],
    ["ok", 500, "1.3.0"],
  ],
  [
    ["ok", 21, "1.4.0"],
    ["ok", 150, "1.3.2"],
    ["ok", 320, "1.3.1"],
    ["timeout", 420, "1.3.0"],
    ["ok", 500, "1.3.0"],
  ],
  [
    ["partial", 8, `nightly-${today}`],
    ["ok", 32, "nightly-prev"],
    ["ok", 56, "nightly-prev2"],
    ["source_fail", 80, "nightly-prev3"],
    ["ok", 104, "nightly-prev4"],
    ["ok", 128, "nightly-prev5"],
    ["ok", 152, "nightly-prev6"],
    ["ok", 176, "nightly-prev7"],
    ["ok", 200, "nightly-prev8"],
    ["partial", 224, "nightly-prev9"],
    ["ok", 248, "nightly-prev10"],
  ],
  [],
];
const entries = plans
  .flatMap((runs, index) =>
    runs.map(([scenario, hours, version]) => makeRun(flows[index], scenario, hours, version)),
  )
  .sort((a, b) => b.startTime - a.startTime);

// ---------- write ----------
const repo = loadRepo();
removeProject(repo);
mkdirSync(join(configDir, "workflows"), { recursive: true });
mkdirSync(join(configDir, "history"), { recursive: true });
repo.projects.push({
  id: PROJECT_ID,
  name: PROJECT_NAME,
  description: "Generated sample data covering every run state. Safe to delete.",
});
for (const flow of flows) {
  writeFileSync(join(configDir, "workflows", `${flow.id}.json`), JSON.stringify(flow, null, 2));
  repo.workflows.push({
    id: flow.id,
    project: PROJECT_ID,
    lastModified: new Date(NOW - int(1, 300) * HOUR).toISOString(),
    type: "internal-workflow",
    configName: `workflows/${flow.id}`,
  });
}
writeFileSync(projectsFile, JSON.stringify(repo, null, 2));
writeFileSync(historyFile, JSON.stringify({ version: "1.0.0", entries }, null, 2));

const byStatus = {};
for (const entry of entries) byStatus[entry.status] = (byStatus[entry.status] ?? 0) + 1;
console.log(
  `Seeded "${PROJECT_NAME}" in ${configDir}: ${flows.length} workflows, ${entries.length} runs`,
  byStatus,
);
console.log(
  "Restart the app (or reload the project) to pick it up. Remove it with: pnpm seed:mock --remove",
);
