import { describe, expect, it } from "vitest";
import type { ReleaseCatalog, ReleaseConfig, ReleasePlan } from "@pipelab/shared";
import { layoutPlanGraph, PLAN_NODE_HEIGHT, PLAN_NODE_WIDTH } from "./workflow-plan-graph";
import { partialDouble } from "@pipelab/shared/test-doubles";

const config = partialDouble<ReleaseConfig>({
  source: { provider: "construct" },
  builds: [
    {
      id: "b1",
      name: "Desktop",
      engine: "electron",
      targets: [{ id: "windows-x64" }, { id: "linux-x64" }],
    },
    { id: "b2", engine: "electron", targets: [] },
  ],
  destinations: [
    {
      id: "d1",
      provider: "steam",
      name: "Steam",
      enabled: true,
      slots: [
        {
          id: "s1",
          name: "Beta",
          enabled: true,
          input: { buildId: "b1", targetId: "windows-x64" },
        },
        { id: "s2" },
      ],
    },
  ],
});

const graph: ReleasePlan["graph"] = {
  nodes: [
    { id: "source", kind: "source" },
    { id: "b1", kind: "build" },
    { id: "b2", kind: "build" },
    { id: "d1:s1", kind: "destination" },
    { id: "d1:s2", kind: "destination" },
  ],
  edges: [
    { from: "source", to: "b1" },
    { from: "source", to: "b2" },
    { from: "b1", to: "d1:s1" },
    { from: "source", to: "d1:s2" },
  ],
};

const copy = {
  source: "Source",
  automaticStep: "Automatic step",
  addedByPlanner: "Added by the planner",
};

const overlaps = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  a.x < b.x + PLAN_NODE_WIDTH &&
  b.x < a.x + PLAN_NODE_WIDTH &&
  a.y < b.y + PLAN_NODE_HEIGHT &&
  b.y < a.y + PLAN_NODE_HEIGHT;

describe("layoutPlanGraph", () => {
  it("labels nodes from the config", async () => {
    const { nodes } = await layoutPlanGraph(graph, config, undefined, [], undefined, copy);
    expect(nodes.find((n) => n.id === "b1")).toMatchObject({
      label: "Desktop",
      detail: "Windows (x64)",
    });
    expect(nodes.find((n) => n.id === "d1:s1")).toMatchObject({
      label: "Beta",
      detail: "Windows (x64)",
    });
  });

  it("orders source, builds and destinations left to right, destinations sharing a column", async () => {
    const { nodes } = await layoutPlanGraph(graph, config, undefined, [], undefined, copy);
    const x = (id: string) => nodes.find((n) => n.id === id)!.x;
    expect(x("source")).toBeLessThan(x("b1"));
    expect(x("b1")).toBeLessThan(x("d1:s1"));
    expect(x("d1:s1")).toBe(x("d1:s2"));
  });

  it("never overlaps two cards", async () => {
    const { nodes } = await layoutPlanGraph(graph, config, undefined, [], undefined, copy);
    for (const [i, a] of nodes.entries())
      for (const b of nodes.slice(i + 1)) expect(overlaps(a, b)).toBe(false);
  });

  it("routes every edge with right angles only", async () => {
    const { edges } = await layoutPlanGraph(graph, config, undefined, [], undefined, copy);
    expect(edges).toHaveLength(4);
    for (const edge of edges) {
      expect(edge.points.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < edge.points.length; i++) {
        const [a, b] = [edge.points[i - 1]!, edge.points[i]!];
        expect(a.x === b.x || a.y === b.y).toBe(true);
      }
    }
  });

  it("drops edges that point at unknown nodes", async () => {
    const { edges } = await layoutPlanGraph(
      { nodes: graph.nodes, edges: [...graph.edges, { from: "ghost", to: "b1" }] },
      config,
      undefined,
      [],
      undefined,
      copy,
    );
    expect(edges).toHaveLength(4);
  });
});

describe("layoutPlanGraph steps", () => {
  it("shows the target by name, with its operating system as a badge", async () => {
    const { nodes } = await layoutPlanGraph(
      graph,
      partialDouble<ReleaseConfig>({
        ...config,
        destinations: [
          {
            id: "d1",
            provider: "steam",
            name: "Steam",
            enabled: true,
            slots: [{ id: "s1", enabled: true, input: { buildId: "b1", targetId: "linux-x64" } }],
          },
        ],
      }),
      undefined,
      [],
      undefined,
      copy,
    );
    expect(nodes.find((n) => n.id === "d1:s1")).toMatchObject({
      label: "Linux (x64)",
      detail: undefined,
      badge: "mdi mdi-linux",
    });
  });

  it("reuses the layout while the graph keeps its shape", async () => {
    const first = await layoutPlanGraph(graph, config, undefined, [], undefined, copy);
    const second = await layoutPlanGraph(graph, config, undefined, [], undefined, copy);
    expect(second.signature).toBe(first.signature);
    expect(second.nodes.map((n) => [n.x, n.y])).toEqual(first.nodes.map((n) => [n.x, n.y]));
    const smaller = await layoutPlanGraph(
      { nodes: graph.nodes.slice(0, 2), edges: graph.edges.slice(0, 1) },
      config,
      undefined,
      [],
      undefined,
      copy,
    );
    expect(smaller.signature).not.toBe(first.signature);
  });
});

describe("layoutPlanGraph order", () => {
  it("lists deployments destination by destination, in configuration order", async () => {
    const slot = (id: string, targetId: string) => ({
      id,
      enabled: true,
      input: { buildId: "b1", targetId },
    });
    const ordered = partialDouble<ReleaseConfig>({
      ...config,
      destinations: [
        {
          id: "d1",
          provider: "steam",
          name: "Steam",
          enabled: true,
          slots: [slot("s1", "windows-x64"), slot("s2", "linux-x64")],
        },
        {
          id: "d2",
          provider: "steam",
          name: "Demo",
          enabled: true,
          slots: [slot("s1", "windows-x64"), slot("s2", "linux-x64")],
        },
      ],
    });
    const { nodes } = await layoutPlanGraph(
      {
        nodes: [
          { id: "source", kind: "source" },
          { id: "b1", kind: "build" },
          { id: "d2:s2", kind: "destination" },
          { id: "d1:s2", kind: "destination" },
          { id: "d2:s1", kind: "destination" },
          { id: "d1:s1", kind: "destination" },
        ],
        edges: [
          { from: "source", to: "b1" },
          { from: "b1", to: "d1:s1" },
          { from: "b1", to: "d1:s2" },
          { from: "b1", to: "d2:s1" },
          { from: "b1", to: "d2:s2" },
        ],
      },
      ordered,
      undefined,
      [],
      undefined,
      copy,
    );
    const top = nodes
      .filter((node) => node.kind === "destination")
      .sort((a, b) => a.y - b.y)
      .map((node) => node.id);
    expect(top).toEqual(["d1:s1", "d1:s2", "d2:s1", "d2:s2"]);
  });

  it("frames a destination's deployments, and leaves a lone deployment unframed", async () => {
    const slot = (id: string, targetId: string) => ({
      id,
      enabled: true,
      input: { buildId: "b1", targetId },
    });
    const framed = partialDouble<ReleaseConfig>({
      ...config,
      destinations: [
        {
          id: "d1",
          provider: "steam",
          name: "Steam",
          enabled: true,
          slots: [slot("s1", "windows-x64"), slot("s2", "linux-x64")],
        },
        {
          id: "d2",
          provider: "steam",
          name: "Demo",
          enabled: true,
          slots: [slot("s1", "windows-x64"), slot("s2", "linux-x64")],
        },
        { id: "d3", provider: "poki", name: "Poki", enabled: true, slots: [slot("s1", "web")] },
      ],
    });
    const { nodes, frames } = await layoutPlanGraph(
      {
        nodes: [
          { id: "source", kind: "source" },
          { id: "b1", kind: "build" },
          { id: "d1:s1", kind: "destination" },
          { id: "d1:s2", kind: "destination" },
          { id: "d2:s1", kind: "destination" },
          { id: "d2:s2", kind: "destination" },
          { id: "d3:s1", kind: "destination" },
        ],
        edges: [
          { from: "source", to: "b1" },
          { from: "b1", to: "d1:s1" },
          { from: "b1", to: "d1:s2" },
          { from: "b1", to: "d2:s1" },
          { from: "b1", to: "d2:s2" },
          { from: "source", to: "d3:s1" },
        ],
      },
      framed,
      undefined,
      [],
      undefined,
      copy,
    );
    expect(frames.map((frame) => frame.label)).toEqual(["Steam", "Demo"]);
    const [steam, demo] = frames as [(typeof frames)[number], (typeof frames)[number]];
    const members: Array<[typeof steam, string[]]> = [
      [steam, ["d1:s1", "d1:s2"]],
      [demo, ["d2:s1", "d2:s2"]],
    ];
    for (const [frame, ids] of members) {
      const inside = nodes.filter((n) => ids.includes(n.id)).sort((a, b) => a.y - b.y);
      expect(inside.map((n) => n.id)).toEqual(ids);
      for (const node of inside) {
        expect(node.x).toBeGreaterThan(frame.x);
        expect(node.x + PLAN_NODE_WIDTH).toBeLessThan(frame.x + frame.width);
        expect(node.y).toBeGreaterThan(frame.y);
        expect(node.y + PLAN_NODE_HEIGHT).toBeLessThan(frame.y + frame.height);
      }
    }
    const [upper, lower] = [steam, demo].sort((a, b) => a.y - b.y) as [typeof steam, typeof demo];
    expect(upper.y + upper.height).toBeLessThanOrEqual(lower.y);
    // Inside a frame the card names the deployment; alone it names the destination.
    expect(nodes.find((n) => n.id === "d1:s1")?.label).toBe("Windows (x64)");
    expect(nodes.find((n) => n.id === "d3:s1")).toMatchObject({ label: "Poki" });
  });
});

describe("layoutPlanGraph hidden deployments", () => {
  it("keeps deployments the plan does not run, faded, with the reason", async () => {
    const slot = (id: string, targetId: string, enabled = true) => ({
      id,
      enabled,
      input: { buildId: "b1", targetId },
    });
    const withHidden = partialDouble<ReleaseConfig>({
      ...config,
      destinations: [
        {
          id: "d1",
          provider: "steam",
          name: "Steam",
          enabled: true,
          slots: [
            slot("s1", "windows-x64"),
            slot("s2", "macos-arm64"),
            slot("s3", "linux-x64", false),
          ],
        },
      ],
    });
    const catalog = partialDouble<ReleaseCatalog>({
      sources: [],
      destinations: [],
      producers: [
        {
          id: "electron",
          targets: [
            { id: "macos-arm64", label: "macos-arm64", availability: { available: false } },
          ],
        },
      ],
    });
    const { nodes, edges } = await layoutPlanGraph(
      {
        nodes: [
          { id: "source", kind: "source" },
          { id: "b1", kind: "build" },
          { id: "d1:s1", kind: "destination" },
        ],
        edges: [
          { from: "source", to: "b1" },
          { from: "b1", to: "d1:s1" },
        ],
      },
      withHidden,
      catalog,
      [],
      undefined,
      { ...copy, notRun: (reason) => (reason === "host" ? "Needs a Mac" : "Turned off") },
    );
    expect(nodes.find((n) => n.id === "d1:s1")?.hidden).toBeUndefined();
    expect(nodes.find((n) => n.id === "d1:s2")).toMatchObject({
      hidden: true,
      label: "macOS (Apple Silicon)",
      detail: "Needs a Mac",
    });
    expect(nodes.find((n) => n.id === "d1:s3")).toMatchObject({
      hidden: true,
      detail: "Turned off",
    });
    expect(edges.filter((edge) => edge.hidden).map((edge) => edge.to)).toEqual(["d1:s2", "d1:s3"]);
    // Configured order, even though the plan only knew the first deployment.
    expect(
      nodes
        .filter((n) => n.kind === "destination")
        .sort((a, b) => a.y - b.y)
        .map((n) => n.id),
    ).toEqual(["d1:s1", "d1:s2", "d1:s3"]);
    for (const edge of edges)
      for (let i = 1; i < edge.points.length; i++)
        expect(
          edge.points[i - 1]!.x === edge.points[i]!.x ||
            edge.points[i - 1]!.y === edge.points[i]!.y,
        ).toBe(true);
  });
});

describe("layoutPlanGraph a bundle this host cannot build", () => {
  it("keeps the bundle and the deployments that read it on the plan, faded", async () => {
    const withBundle = partialDouble<ReleaseConfig>({
      ...config,
      builds: [
        ...config.builds,
        {
          id: "mac",
          name: "macOS",
          type: "bundle",
          engine: "bundle",
          inputs: [{ buildId: "b1", targetId: "macos-arm64" }],
          targets: [{ id: "folder", config: {} }],
        },
      ],
      destinations: [
        {
          id: "d1",
          provider: "steam",
          name: "Steam",
          enabled: true,
          slots: [
            {
              id: "s1",
              enabled: true,
              input: { buildId: "mac", targetId: "folder" },
              config: {},
            },
            {
              id: "s2",
              enabled: true,
              input: { buildId: "mac", targetId: "folder" },
              config: {},
            },
          ],
        },
      ],
    });
    const catalog = partialDouble<ReleaseCatalog>({
      sources: [],
      destinations: [],
      producers: [
        {
          id: "electron",
          targets: [
            {
              id: "macos-arm64",
              label: "macos-arm64",
              output: { kind: "application", platform: "macos", container: "directory" },
              availability: { available: false },
            },
          ],
        },
        {
          id: "bundle",
          inputs: "many",
          targets: [
            {
              id: "folder",
              label: "Folder",
              transform: { changes: { container: "directory" }, remove: ["format"] },
            },
          ],
        },
      ],
    });
    const { nodes, edges } = await layoutPlanGraph(
      {
        nodes: [
          { id: "source", kind: "source" },
          { id: "b1", kind: "build" },
        ],
        edges: [{ from: "source", to: "b1" }],
      },
      withBundle,
      catalog,
      [],
      undefined,
      { ...copy, notRun: () => "Needs a Mac" },
    );
    // Inside the destination's frame, the card says what it ships, with the platform as its badge.
    expect(nodes.find((n) => n.id === "d1:s1")).toMatchObject({
      hidden: true,
      label: "macOS",
      detail: "Needs a Mac",
      badge: expect.stringContaining("apple"),
    });
    // The bundle itself stays on the plan, faded, between its input and the deployments reading it.
    expect(nodes.find((n) => n.id === "mac")).toMatchObject({
      kind: "build",
      hidden: true,
      label: "macOS",
      detail: "Needs a Mac",
    });
    expect(edges.filter((edge) => edge.hidden).map((edge) => [edge.from, edge.to])).toEqual([
      ["b1", "mac"],
      ["mac", "d1:s1"],
      ["mac", "d1:s2"],
    ]);
  });
});

describe("layoutPlanGraph shared trunks", () => {
  const slots = ["s1", "s2", "s3"].map((id) => ({
    id,
    enabled: true,
    input: { buildId: "b1", targetId: "windows-x64" },
  }));
  const trunked = partialDouble<ReleaseConfig>({
    ...config,
    destinations: [
      { id: "d1", provider: "steam", name: "Steam", enabled: true, slots },
      { id: "d2", provider: "steam", name: "Demo", enabled: true, slots },
    ],
  });
  const trunkGraph: ReleasePlan["graph"] = {
    nodes: [
      { id: "source", kind: "source" },
      { id: "b1", kind: "build" },
      ...["d1", "d2"].flatMap((d) =>
        slots.map((slot) => ({ id: `${d}:${slot.id}`, kind: "destination" as const })),
      ),
    ],
    edges: [
      { from: "source", to: "b1" },
      ...["d1", "d2"].flatMap((d) => slots.map((slot) => ({ from: "b1", to: `${d}:${slot.id}` }))),
    ],
  };

  it("sends the edges of one card down one lane, and parts them at each deployment", async () => {
    const { edges, nodes } = await layoutPlanGraph(
      trunkGraph,
      trunked,
      undefined,
      [],
      undefined,
      copy,
    );
    const fromBuild = edges.filter((edge) => edge.from === "b1");
    expect(fromBuild).toHaveLength(6);
    // Same start, same bend: the edges lie on top of each other until they part.
    expect(new Set(fromBuild.map((edge) => JSON.stringify(edge.points[0]))).size).toBe(1);
    expect(new Set(fromBuild.map((edge) => edge.points[1]?.x)).size).toBe(1);
    for (const edge of fromBuild) {
      const node = nodes.find((n) => n.id === edge.to)!;
      expect(edge.points.at(-1)).toEqual({ x: node.x, y: node.y + PLAN_NODE_HEIGHT / 2 });
    }
  });
});

describe("layoutPlanGraph hooks", () => {
  it("puts the enabled hooks on the card they run on", async () => {
    const hook = (id: string, command: string, enabled = true) => ({ id, command, enabled });
    const withHooks = partialDouble<ReleaseConfig>({
      ...config,
      builds: config.builds.map((build) => ({
        ...build,
        beforeBuild: [hook("a", "node ./sdk.js 0"), hook("b", "echo off", false)],
        afterBuild: [hook("c", "  ")],
      })),
      destinations: [
        {
          id: "d1",
          provider: "steam",
          name: "Steam",
          enabled: true,
          beforeDeploy: [hook("d", "echo default")],
          afterDeploy: [hook("e", "notify")],
          slots: [
            { id: "s1", enabled: true, input: { buildId: "b1", targetId: "windows-x64" } },
            {
              id: "s2",
              enabled: true,
              input: { buildId: "b1", targetId: "linux-x64" },
              beforeDeployMode: "custom",
              beforeDeploy: [hook("f", "mv ./* intel/")],
            },
            {
              id: "s3",
              enabled: true,
              input: { buildId: "b1", targetId: "macos-arm64" },
              beforeDeployMode: "skip",
            },
          ],
        },
      ],
    });
    const { nodes, frames } = await layoutPlanGraph(
      {
        nodes: [
          { id: "source", kind: "source" },
          { id: "b1", kind: "build" },
          ...["s1", "s2", "s3"].map((id) => ({ id: `d1:${id}`, kind: "destination" as const })),
        ],
        edges: [
          { from: "source", to: "b1" },
          ...["s1", "s2", "s3"].map((id) => ({ from: "b1", to: `d1:${id}` })),
        ],
      },
      withHooks,
      undefined,
      [],
      undefined,
      copy,
    );
    const hooksOf = (id: string) => nodes.find((n) => n.id === id)?.hooks;
    expect(hooksOf("b1")).toEqual([{ stage: "beforeBuild", command: "node ./sdk.js 0" }]);
    expect(hooksOf("d1:s1")).toEqual([{ stage: "beforeDeploy", command: "echo default" }]);
    expect(hooksOf("d1:s2")).toEqual([{ stage: "beforeDeploy", command: "mv ./* intel/" }]);
    expect(hooksOf("d1:s3")).toEqual([]);
    expect(frames[0]?.hooks).toEqual([{ stage: "afterDeploy", command: "notify" }]);
  });
});
