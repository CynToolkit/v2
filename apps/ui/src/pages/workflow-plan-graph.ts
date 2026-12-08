import { targetDisplayLabel, targetIconClass } from "../utils/target-display";
import { plannedUsedTargetKeys, releaseBeforeDeployMode, usedTargetKeys } from "@pipelab/shared";
import type {
  Availability,
  IconType,
  ReleaseCatalog,
  ReleaseConfig,
  ReleaseHook,
  ReleaseHookStage,
  ReleasePlan,
} from "@pipelab/shared";
import type { ElkNode } from "elkjs/lib/elk-api";
import { destinationIcon, providerMetadataIcon, sourceIcon } from "../utils/provider-icons";
import type { PlanHook, PlanPoint, NodeCopyResult } from "./workflow-plan-graph.types";
import { outputDescriptor, unavailableOutput } from "./release-flow-model";

export type PlanNodeKind = "source" | "build" | "automatic" | "destination";

interface PlanGraphNode {
  id: string;
  kind: PlanNodeKind;
  label: string;
  detail?: string;
  icon?: IconType;
  /** Icon class of the operating system the node's output runs on. */
  badge?: string;
  /** Commands the node's hooks run, shown discreetly on the card. */
  hooks?: PlanHook[];
  /** Configured but not run: turned off, or its output cannot be built on this host. */
  hidden?: boolean;
  x: number;
  y: number;
}

interface PlanGraphEdge {
  id: string;
  from: string;
  to: string;
  /** Start, bends and end of an orthogonal route, in graph coordinates. */
  points: Array<PlanPoint>;
  /** The edge leads to a deployment that is not run. */
  hidden?: boolean;
}

/** A box drawn around the deployments of one destination. */
export interface PlanGraphFrame {
  id: string;
  label: string;
  icon?: IconType;
  hooks?: PlanHook[];
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlanGraphLayout {
  /** Identifies the graph's shape; equal signatures have equal positions and routes. */
  signature: string;
  nodes: PlanGraphNode[];
  frames: PlanGraphFrame[];
  edges: PlanGraphEdge[];
  width: number;
  height: number;
}

type IconProviders = Parameters<typeof destinationIcon>[0];

export interface PlanGraphCopy {
  source: string;
  automaticStep: string;
  addedByPlanner: string;
  /** Why a deployment is not run: it was turned off, or this host cannot build its output. */
  notRun?: (reason: "off" | "host", availability?: Availability) => string;
}

export const PLAN_NODE_WIDTH = 232;
export const PLAN_NODE_HEIGHT = 60;
const PADDING = 16;
/** Room a destination frame takes around its deployments: a title strip on top, a margin elsewhere. */
export const FRAME_TITLE_HEIGHT = 36;
export const FRAME_PADDING = 18;
const FRAME_ID_PREFIX = "frame:";

/** The commands of the hooks that are on and have something to run. */
const activeHooks = (stage: ReleaseHookStage, hooks: ReleaseHook[] | undefined): PlanHook[] =>
  (hooks ?? [])
    .filter((hook) => hook.enabled && hook.command.trim())
    .map((hook) => ({ stage, command: hook.command.trim() }));

const nodeCopy = (
  node: ReleasePlan["graph"]["nodes"][number],
  config: ReleaseConfig,
  catalog: ReleaseCatalog | undefined,
  providers: IconProviders,
  plan?: ReleasePlan,
  copy?: PlanGraphCopy,
  framed = false,
): NodeCopyResult => {
  if (node.kind === "source") {
    const source = catalog?.sources.find((item) => item.id === config.source.provider);
    return {
      label: source?.label ?? copy?.source ?? "",
      detail: copy?.source ?? "",
      icon: sourceIcon(providers, source),
    };
  }
  if (node.kind === "build") {
    const build = config.builds.find((item) => item.id === node.id);
    const producer = catalog?.producers.find((item) => item.id === build?.engine);
    const used = plan ? plannedUsedTargetKeys(plan) : usedTargetKeys(config);
    const targets = build?.targets
      ?.filter((target) => used.has(`${build.id}:${target.id}`))
      .map((target) => {
        const definition = producer?.targets.find((item) => item.id === target.id);
        return targetDisplayLabel(definition ?? { id: target.id, label: target.id });
      });
    return {
      label: build?.name || producer?.label || node.id,
      detail: targets?.length ? targets.join(", ") : producer?.label,
      icon: producer?.icon ?? providerMetadataIcon(providers, build?.engine ?? ""),
      hooks: [
        ...activeHooks("beforeBuild", build?.beforeBuild),
        ...activeHooks("afterBuild", build?.afterBuild),
      ],
    };
  }
  if (node.kind === "automatic") {
    return {
      label: copy?.automaticStep ?? "",
      detail: copy?.addedByPlanner ?? "",
      icon: { type: "icon", icon: "mdi mdi-auto-fix" },
    };
  }
  const [destinationId, ...rest] = node.id.split(":");
  const slotId = rest.join(":");
  const destination = config.destinations.find((item) => item.id === destinationId);
  const definition = catalog?.destinations.find((item) => item.id === destination?.provider);
  const slot = destination?.slots.find((item) => item.id === slotId);
  const destinationLabel = destination?.name || definition?.label || destinationId || node.id;
  const output = slot?.input && "targetId" in slot.input ? slot.input : undefined;
  const build = output && config.builds.find((item) => item.id === output.buildId);
  const target = build
    ? catalog?.producers
        .find((item) => item.id === build.engine)
        ?.targets.find((item) => item.id === output.targetId)
    : undefined;
  const producerLabel = catalog?.producers.find((item) => item.id === build?.engine)?.label;
  const isBundle = Boolean(build?.inputs?.length);
  const plain = output && (target ?? { id: output.targetId, label: output.targetId });
  // A bundle holds several outputs, so what it ships is the platform they share, if any.
  const platform =
    isBundle && output && catalog
      ? outputDescriptor(config, catalog, output, new Set())?.platform
      : undefined;
  const targetInfo = plain && { ...plain, ...(platform && { output: { platform } }) };
  // A bundle is named after itself: the card says what it ships, not which of its outputs.
  const targetLabel =
    targetInfo &&
    (isBundle
      ? build?.name?.trim() ||
        `${producerLabel ?? output?.buildId} · ${targetDisplayLabel(targetInfo)}`
      : targetDisplayLabel(targetInfo));
  const name = slot?.name?.trim();
  // A frame already names its destination, so the card inside names the deployment. Alone, the
  // card names the destination and says what it deploys.
  const [label, detail] = framed
    ? [name || targetLabel || destinationLabel, name ? targetLabel : undefined]
    : [destinationLabel, name || targetLabel];
  return {
    label,
    detail: detail && detail !== label ? detail : undefined,
    icon: destinationIcon(providers, destination?.provider ?? "", definition?.icon),
    badge: targetInfo && targetIconClass(targetInfo),
    hooks: [
      ...activeHooks(
        "beforeDeploy",
        slot && destination
          ? { inherit: destination.beforeDeploy, custom: slot.beforeDeploy, skip: [] }[
              releaseBeforeDeployMode(slot)
            ]
          : undefined,
      ),
      // A frame carries the destination's after-deployment hooks; a card alone carries them itself.
      ...(framed ? [] : activeHooks("afterDeploy", destination?.afterDeploy)),
    ],
  };
};

const PARTITION: Record<PlanNodeKind, number> = {
  source: 0,
  build: 1,
  automatic: 1,
  destination: 2,
};

const createElk = async () => {
  const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
  return new ELK();
};

const destinationOf = (nodeId: string) => nodeId.split(":")[0] ?? nodeId;

/** A frame groups several deployments; one deployment alone needs no box around it. */
const framedDestinations = (nodes: ReleasePlan["graph"]["nodes"]): Set<string> => {
  const counts = new Map<string, number>();
  for (const node of nodes)
    if (node.kind === "destination")
      counts.set(destinationOf(node.id), (counts.get(destinationOf(node.id)) ?? 0) + 1);
  return new Set([...counts].filter(([, count]) => count > 1).map(([id]) => id));
};

const elkCard = (node: ReleasePlan["graph"]["nodes"][number]): ElkNode => ({
  id: node.id,
  width: PLAN_NODE_WIDTH,
  height: PLAN_NODE_HEIGHT,
  layoutOptions: { "elk.partitioning.partition": String(PARTITION[node.kind]) },
});

/**
 * Deployments of one destination share a compound node, which becomes their frame. Its padding
 * leaves room for the title; the rest of the graph keeps its cards at the root.
 */
const elkChildren = (nodes: ReleasePlan["graph"]["nodes"]): ElkNode[] => {
  const framed = framedDestinations(nodes);
  const children: ElkNode[] = [];
  for (const node of nodes) {
    if (node.kind !== "destination" || !framed.has(destinationOf(node.id))) {
      children.push(elkCard(node));
      continue;
    }
    const destinationId = destinationOf(node.id);
    let group = children.find((child) => child.id === `${FRAME_ID_PREFIX}${destinationId}`);
    if (!group) {
      group = {
        id: `${FRAME_ID_PREFIX}${destinationId}`,
        layoutOptions: {
          "elk.partitioning.partition": String(PARTITION.destination),
          "elk.padding": `[top=${FRAME_TITLE_HEIGHT + FRAME_PADDING},left=${FRAME_PADDING},bottom=${FRAME_PADDING},right=${FRAME_PADDING}]`,
        },
        children: [],
      };
      children.push(group);
    }
    group.children?.push(elkCard(node));
  }
  return children;
};

const elkInput = (graph: ReleasePlan["graph"], edges: ReleasePlan["graph"]["edges"]): ElkNode => ({
  id: "plan",
  layoutOptions: {
    "elk.algorithm": "layered",
    "elk.direction": "RIGHT",
    "elk.edgeRouting": "ORTHOGONAL",
    "elk.partitioning.activate": "true",
    // Edges run from a build straight into a destination's frame.
    "elk.hierarchyHandling": "INCLUDE_CHILDREN",
    "elk.spacing.nodeNode": "28",
    "elk.spacing.edgeEdge": "10",
    "elk.spacing.edgeNode": "20",
    "elk.layered.spacing.nodeNodeBetweenLayers": "96",
    "elk.layered.spacing.edgeNodeBetweenLayers": "24",
    "elk.layered.spacing.edgeEdgeBetweenLayers": "10",
    "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
    // Keep the order of `children`: a destination's deployments stay together, in config order.
    "elk.layered.crossingMinimization.forceNodeModelOrder": "true",
    "elk.padding": `[top=${PADDING},left=${PADDING},bottom=${PADDING},right=${PADDING}]`,
  },
  children: elkChildren(graph.nodes),
  edges: edges.map((edge, index) => ({
    id: `e${index}`,
    sources: [edge.from],
    targets: [edge.to],
  })),
});

/**
 * Load ELK and run one throwaway layout while the page is idle, so the first visit to the plan
 * does not parse the library and warm it up on the main thread.
 */
export const preloadPlanLayout = async (): Promise<void> => {
  const graph: ReleasePlan["graph"] = {
    nodes: [
      { id: "a", kind: "source" },
      { id: "b", kind: "build" },
      { id: "c", kind: "destination" },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
    ],
  };
  await (await createElk()).layout(elkInput(graph, graph.edges));
};

// Edits that leave the graph's shape alone (a label, a depot) reuse the last layout.
let lastLayout: { signature: string; laidOut: ElkNode } | undefined;

const planGraphFrames = (
  boxes: Map<string, ElkNode>,
  config: ReleaseConfig,
  catalog: ReleaseCatalog | undefined,
  providers: IconProviders,
): PlanGraphFrame[] =>
  config.destinations.flatMap((destination) => {
    const box = boxes.get(destination.id);
    if (!box) return [];
    const definition = catalog?.destinations.find((item) => item.id === destination.provider);
    return [
      {
        id: destination.id,
        label: destination.name || definition?.label || destination.id,
        icon: destinationIcon(providers, destination.provider, definition?.icon),
        hooks: activeHooks("afterDeploy", destination.afterDeploy),
        x: box.x ?? 0,
        y: box.y ?? 0,
        width: box.width ?? 0,
        height: box.height ?? 0,
      },
    ];
  });

type PlanEdge = ReleasePlan["graph"]["edges"][number];

interface HiddenSlots {
  nodes: ReleasePlan["graph"]["nodes"];
  edges: PlanEdge[];
  reasons: Map<string, string | undefined>;
}

/**
 * Deployments the plan leaves out although they are configured: turned off by the user, or taking
 * an output this host cannot build (macOS on Linux). They are drawn faded so the plan still shows
 * what a run elsewhere would do.
 */
const hiddenSlots = (
  graph: ReleasePlan["graph"],
  config: ReleaseConfig,
  catalog: ReleaseCatalog | undefined,
  copy: PlanGraphCopy | undefined,
): HiddenSlots => {
  const planned = new Set(graph.nodes.map((node) => node.id));
  const result: HiddenSlots = { nodes: [], edges: [], reasons: new Map() };
  // A bundle the plan left out, because this host cannot build one of its inputs, is still part of
  // the workflow: it is drawn faded between its inputs and the deployments that read it.
  const hiddenBuilds = new Set<string>();
  const addHiddenBuild = (buildId: string): void => {
    if (planned.has(buildId) || hiddenBuilds.has(buildId)) return;
    const build = config.builds.find((item) => item.id === buildId);
    if (!build?.inputs?.length) return;
    hiddenBuilds.add(buildId);
    result.nodes.push({ id: buildId, kind: "build" });
    const unavailable = build.targets
      .map((target) => unavailableOutput(config, catalog, buildId, target.id))
      .find(Boolean);
    result.reasons.set(
      buildId,
      unavailable ? copy?.notRun?.("host", unavailable) : copy?.notRun?.("off"),
    );
    for (const ref of build.inputs) {
      const from = "buildId" in ref ? ref.buildId : "source";
      if ("buildId" in ref) addHiddenBuild(ref.buildId);
      if (planned.has(from) || hiddenBuilds.has(from)) result.edges.push({ from, to: buildId });
    }
  };
  for (const destination of config.destinations) {
    if (!destination.enabled) continue;
    for (const slot of destination.slots) {
      const id = `${destination.id}:${slot.id}`;
      if (planned.has(id) || !slot.input || !("buildId" in slot.input)) continue;
      const { buildId, targetId } = slot.input;
      const unavailable = unavailableOutput(config, catalog, buildId, targetId);
      if (slot.enabled && !unavailable) continue;
      addHiddenBuild(buildId);
      result.nodes.push({ id, kind: "destination" });
      if (planned.has(buildId) || hiddenBuilds.has(buildId))
        result.edges.push({ from: buildId, to: id });
      result.reasons.set(
        id,
        slot.enabled ? copy?.notRun?.("host", unavailable) : copy?.notRun?.("off", unavailable),
      );
    }
  }
  return result;
};

/**
 * ELK does not always stack a frame's cards in the order it was given. Put them back in
 * configuration order, in the slots ELK chose.
 */
const restoreCardOrder = (
  laidOut: ElkNode,
  nodes: ReleasePlan["graph"]["nodes"],
  positions: Map<string, { x: number; y: number }>,
): void => {
  for (const group of laidOut.children ?? []) {
    if (!group.id.startsWith(FRAME_ID_PREFIX)) continue;
    const ids = new Set((group.children ?? []).map((card) => card.id));
    const wanted = nodes.filter((node) => ids.has(node.id)).map((node) => node.id);
    const rows = wanted.map((id) => positions.get(id)?.y ?? 0).sort((a, b) => a - b);
    for (const [index, id] of wanted.entries()) {
      const at = positions.get(id);
      const y = rows[index];
      if (!at || y === undefined || at.y === y) continue;
      positions.set(id, { x: at.x, y });
    }
  }
};

const LANE_GAP = 14;
/** Edges this close to level with their source run straight across. */
const LEVEL_TOLERANCE = 10;

/**
 * Edges leaving one card share a trunk: they leave along the same row, run down a common lane
 * and only part at the deployments they reach, so they read as one line that forks. An edge whose
 * horizontal run would cross another card keeps ELK's own route.
 */
const bundleEdges = (
  edges: PlanGraphEdge[],
  positions: Map<string, { x: number; y: number }>,
  boxes: Map<string, ElkNode>,
): void => {
  const cards = [...positions].map(([id, at]) => ({ id, ...at }));
  const crossesCard = (edge: PlanGraphEdge, from: number, to: number, y: number) =>
    cards.some(
      (card) =>
        card.id !== edge.from &&
        card.id !== edge.to &&
        card.x < to &&
        card.x + PLAN_NODE_WIDTH > from &&
        card.y < y &&
        card.y + PLAN_NODE_HEIGHT > y,
    );
  const bySource = new Map<string, PlanGraphEdge[]>();
  for (const edge of edges) {
    if (!positions.has(edge.from) || !positions.has(edge.to)) continue;
    bySource.set(edge.from, [...(bySource.get(edge.from) ?? []), edge]);
  }
  // Sources in one column share the gap after it, so each takes a lane of its own.
  const columns = new Map<number, string[]>();
  for (const id of bySource.keys()) {
    const x = positions.get(id)!.x;
    columns.set(x, [...(columns.get(x) ?? []), id]);
  }
  for (const [x, ids] of columns) {
    ids.sort((a, b) => positions.get(b)!.y - positions.get(a)!.y);
    for (const [lane, id] of ids.entries()) {
      const group = bySource.get(id)!;
      const source = positions.get(id)!;
      const start = { x: x + PLAN_NODE_WIDTH, y: source.y + PLAN_NODE_HEIGHT / 2 };
      const entry = (edge: PlanGraphEdge) =>
        boxes.get(destinationOf(edge.to))?.x ?? positions.get(edge.to)!.x;
      const nearest = Math.min(...group.map(entry));
      const trunkX =
        start.x +
        LANE_GAP +
        (Math.max(0, nearest - LANE_GAP * 2 - start.x) * (lane + 1)) / (ids.length + 1);
      for (const edge of group) {
        const card = positions.get(edge.to)!;
        const end = { x: card.x, y: card.y + PLAN_NODE_HEIGHT / 2 };
        const level = Math.abs(end.y - start.y) <= LEVEL_TOLERANCE;
        const points = level
          ? [start, { x: end.x, y: start.y }]
          : [start, { x: trunkX, y: start.y }, { x: trunkX, y: end.y }, end];
        if (crossesCard(edge, level ? start.x : trunkX, end.x, level ? start.y : end.y)) continue;
        edge.points = points;
      }
    }
  }
};

/** Destination nodes follow the configuration: destination by destination, slot by slot. */
const orderedNodes = (nodes: ReleasePlan["graph"]["nodes"], config: ReleaseConfig) => {
  const position = (id: string) => {
    const [destinationId, ...rest] = id.split(":");
    const destination = config.destinations.findIndex((item) => item.id === destinationId);
    const slot = config.destinations[destination]?.slots.findIndex(
      (item) => item.id === rest.join(":"),
    );
    return destination < 0 ? Number.MAX_SAFE_INTEGER : destination * 10_000 + (slot ?? 0);
  };
  return [
    ...nodes.filter((node) => node.kind !== "destination"),
    ...nodes
      .filter((node) => node.kind === "destination")
      .sort((a, b) => position(a.id) - position(b.id)),
  ];
};

/**
 * Layered left-to-right layout by ELK with orthogonal edge routing. Partitions keep every
 * source before every build and every build before every destination, so destinations share
 * the last column while chained builds still get a column each.
 */
export const layoutPlanGraph = async (
  planGraph: ReleasePlan["graph"],
  config: ReleaseConfig,
  catalog?: ReleaseCatalog,
  providers: IconProviders = [],
  plan?: ReleasePlan,
  copy?: PlanGraphCopy,
): Promise<PlanGraphLayout> => {
  const hidden = hiddenSlots(planGraph, config, catalog, copy);
  const graph = {
    nodes: orderedNodes([...planGraph.nodes, ...hidden.nodes], config),
    edges: [...planGraph.edges, ...hidden.edges],
  };
  const known = new Set(graph.nodes.map((node) => node.id));
  const baseEdges = graph.edges.filter((edge) => known.has(edge.from) && known.has(edge.to));

  const signature = JSON.stringify([
    graph.nodes.map((node) => [node.id, node.kind]),
    baseEdges.map((edge) => [edge.from, edge.to]),
  ]);
  const cached =
    lastLayout?.signature === signature
      ? lastLayout
      : {
          signature,
          laidOut: await (await createElk()).layout(elkInput(graph, baseEdges)),
        };
  lastLayout = cached;
  const { laidOut } = cached;
  const edges = baseEdges;

  const positions = new Map<string, { x: number; y: number }>();
  const boxes = new Map<string, ElkNode>();
  for (const child of laidOut.children ?? []) {
    if (child.id.startsWith(FRAME_ID_PREFIX))
      boxes.set(child.id.slice(FRAME_ID_PREFIX.length), child);
    else positions.set(child.id, { x: child.x ?? 0, y: child.y ?? 0 });
    for (const card of child.children ?? [])
      positions.set(card.id, {
        x: (child.x ?? 0) + (card.x ?? 0),
        y: (child.y ?? 0) + (card.y ?? 0),
      });
  }
  restoreCardOrder(laidOut, graph.nodes, positions);
  const framed = framedDestinations(graph.nodes);
  const nodes: PlanGraphNode[] = graph.nodes.map((node) => ({
    id: node.id,
    kind: node.kind,
    ...nodeCopy(
      node,
      config,
      catalog,
      providers,
      plan,
      copy,
      node.kind === "destination" && framed.has(destinationOf(node.id)),
    ),
    ...(hidden.reasons.has(node.id) && { hidden: true }),
    x: positions.get(node.id)?.x ?? 0,
    y: positions.get(node.id)?.y ?? 0,
  }));
  for (const node of nodes) {
    const reason = hidden.reasons.get(node.id);
    if (reason) node.detail = reason;
  }
  const frames = planGraphFrames(boxes, config, catalog, providers);
  const routed = new Map((laidOut.edges ?? []).map((edge) => [edge.id, edge]));
  const planEdges: PlanGraphEdge[] = edges.map((edge, index) => {
    const section = routed.get(`e${index}`)?.sections?.[0];
    return {
      id: `${edge.from}>${edge.to}`,
      from: edge.from,
      to: edge.to,
      ...(hidden.reasons.has(edge.to) && { hidden: true }),
      points: section ? [section.startPoint, ...(section.bendPoints ?? []), section.endPoint] : [],
    };
  });
  bundleEdges(planEdges, positions, boxes);
  return {
    signature,
    nodes,
    frames,
    edges: planEdges,
    width: laidOut.width ?? 0,
    height: laidOut.height ?? 0,
  };
};
