<template>
  <div class="workflow-page">
    <main class="plan-page" :aria-busy="planning">
      <header class="list-heading">
        <h2>{{ $t("workflow-plan.title") }}</h2>
        <Button
          icon="pi pi-refresh"
          text
          rounded
          size="small"
          :aria-label="$t('workflow-plan.refresh')"
          v-tooltip.top="$t('workflow-plan.refresh')"
          :loading="planning"
          :disabled="!agent.isReady.value"
          @click="load"
        />
      </header>

      <Message v-if="error" severity="error" :closable="false" role="alert">{{ error }}</Message>
      <p v-else-if="!agent.isReady.value && !plan" class="state-copy" role="status">
        {{ $t("workflow-plan.disconnected") }}
      </p>

      <template v-if="layout">
        <div
          class="viewport"
          role="group"
          :aria-label="$t('workflow-plan.graph-aria')"
          @pointerdown.capture="markViewMoved"
          @wheel.capture="markViewMoved"
        >
          <!-- The arrowheads: a compact triangle with soft corners, fixed in size whatever the line. -->
          <svg class="plan-markers" aria-hidden="true" focusable="false">
            <defs>
              <marker
                v-for="name in ['plan-arrow', 'plan-arrow-hidden']"
                :id="name"
                :key="name"
                :class="name"
                viewBox="0 0 12 12"
                markerUnits="userSpaceOnUse"
                markerWidth="12"
                markerHeight="12"
                refX="0"
                refY="6"
                orient="auto"
              >
                <path d="M0.6 0.6 L10.2 6 L0.6 11.4 Z" />
              </marker>
            </defs>
          </svg>
          <VueFlow
            id="plan-graph"
            :nodes="flowNodes"
            :edges="flowEdges"
            :nodes-draggable="false"
            :nodes-connectable="false"
            :elements-selectable="false"
            :zoom-on-double-click="false"
            :min-zoom="0.2"
            :max-zoom="2.5"
            @init="frame"
            :default-viewport="{ x: 0, y: 0, zoom: 1 }"
          >
            <Background
              :gap="20"
              pattern-color="color-mix(in srgb, currentColor 18%, transparent)"
            />
            <Controls :show-interactive="false" position="top-right" />

            <template #node-plan="{ data }">
              <Handle type="target" :position="Position.Left" class="hidden-handle" />
              <div
                :class="['node', `kind-${data.kind}`, { 'is-hidden': data.hidden }]"
                :title="data.hidden ? `${data.label}: ${data.detail}` : undefined"
              >
                <OutputIcon
                  :icon="data.icon"
                  :fallback="fallbackIcon(data.kind)"
                  :badge="data.badge"
                />
                <span class="node-copy">
                  <strong>{{ data.label }}</strong>
                  <small v-if="data.detail">{{ data.detail }}</small>
                </span>
                <span
                  v-if="data.hooks?.length"
                  class="hook-chip"
                  role="img"
                  :aria-label="hookText(data.hooks)"
                  v-tooltip.top="hookTip(data.hooks)"
                >
                  <i class="mdi mdi-console-line" aria-hidden="true" />{{ data.hooks.length }}
                </span>
              </div>
              <Handle type="source" :position="Position.Right" class="hidden-handle" />
            </template>

            <template #node-frame="{ data }">
              <div class="frame">
                <img
                  v-if="providerIconImage(data.icon)"
                  :src="providerIconImage(data.icon)"
                  alt=""
                />
                <i
                  v-else
                  :class="providerIconClass(data.icon, fallbackIcon('destination'))"
                  aria-hidden="true"
                />
                <strong>{{ data.label }}</strong>
                <span
                  v-if="data.hooks?.length"
                  class="hook-chip"
                  role="img"
                  :aria-label="hookText(data.hooks)"
                  v-tooltip.top="hookTip(data.hooks)"
                >
                  <i class="mdi mdi-console-line" aria-hidden="true" />{{ data.hooks.length }}
                </span>
              </div>
            </template>

            <template #edge-plan="{ id, data, markerEnd }">
              <BaseEdge
                :id="id"
                :path="edgePath(data.points)"
                :marker-end="markerEnd"
                :class="{ 'is-hidden': data.hidden }"
              />
            </template>
          </VueFlow>
        </div>
        <ul class="legend" :aria-label="$t('workflow-plan.legend')">
          <li class="kind-source">{{ $t("workflow-plan.source") }}</li>
          <li class="kind-build">{{ $t("workflow-plan.build") }}</li>
          <li v-if="layout.nodes.some((node) => node.kind === 'automatic')" class="kind-automatic">
            {{ $t("workflow-plan.automatic-step") }}
          </li>
          <li class="kind-destination">{{ $t("workflow-plan.destination") }}</li>
          <li class="kind-hidden">{{ $t("workflow-plan.not-run") }}</li>
        </ul>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { useWorkflowTab } from "../composables/workflow-header-state";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useVueFlow, BaseEdge, Handle, Position, VueFlow } from "@vue-flow/core";
import type { Edge, Node } from "@vue-flow/core";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import "@vue-flow/controls/dist/style.css";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { useWorkflowDocument } from "../composables/useWorkflowDocument";
import { useAppStore } from "../store/app";
import {
  layoutPlanGraph,
  PLAN_NODE_HEIGHT,
  PLAN_NODE_WIDTH,
  type PlanGraphLayout,
  type PlanNodeKind,
} from "./workflow-plan-graph";
import type { PlanHook, PlanPoint } from "./workflow-plan-graph.types";
import OutputIcon from "../components/OutputIcon.vue";
import { availabilityText } from "../utils/validation-issue-text";
import { providerIconClass, providerIconImage } from "../utils/provider-icons";
import { Controls } from "@vue-flow/controls";
import { Background } from "@vue-flow/background";
import Button from "primevue/button";
import Message from "primevue/message";

const FALLBACK_ICON = {
  source: "mdi mdi-file-code-outline",
  build: "mdi mdi-hammer-wrench",
  automatic: "mdi mdi-auto-fix",
  destination: "mdi mdi-rocket-launch-outline",
} as const;

const fallbackIcon = (kind: string) =>
  Object.entries(FALLBACK_ICON).find(([name]) => name === kind)?.[1];

const route = useRoute();
const { t } = useI18n();
useWorkflowTab(() => void workflowDoc.sync());
const agent = useAgentAvailability();
const appStore = useAppStore();
const { setViewport, dimensions } = useVueFlow("plan-graph");
const flowId = computed(() => String(route.params.flowId));
const projectId = computed(() => String(route.params.projectId));

// The plan belongs to the shared workflow document; this page only draws it.
const workflowDoc = useWorkflowDocument({ flowId, projectId });
const { flow, plan, planning } = workflowDoc;
const layout = ref<PlanGraphLayout>();
const layoutError = ref("");
const error = computed(
  () => workflowDoc.plannerError.value || workflowDoc.loadError.value || layoutError.value,
);
useRouteReadiness(computed(() => !agent.isReady.value || !!plan.value || !!error.value));

const flowFrames = computed<Node[]>(() =>
  (layout.value?.frames ?? []).map((frame) => ({
    id: `frame:${frame.id}`,
    type: "frame",
    position: { x: frame.x, y: frame.y },
    data: { label: frame.label, icon: frame.icon, hooks: frame.hooks },
    style: { width: `${frame.width}px`, height: `${frame.height}px` },
    zIndex: -1,
    draggable: false,
    selectable: false,
    connectable: false,
    focusable: false,
  })),
);
const flowNodes = computed<Node[]>(() => [
  ...flowFrames.value,
  ...(layout.value?.nodes ?? []).map((node) => ({
    id: node.id,
    type: "plan",
    position: { x: node.x, y: node.y },
    data: {
      kind: node.kind,
      label: node.label,
      detail: node.detail,
      icon: node.icon,
      badge: node.badge,
      hooks: node.hooks,
      hidden: node.hidden,
    },
    style: { width: `${PLAN_NODE_WIDTH}px`, height: `${PLAN_NODE_HEIGHT}px` },
    draggable: false,
    selectable: false,
    connectable: false,
  })),
]);
// Edges that are not run come first, so a run edge that shares their trunk is drawn over them.
const flowEdges = computed<Edge[]>(() =>
  [...(layout.value?.edges ?? [])]
    .sort((a, b) => Number(!!b.hidden) - Number(!!a.hidden))
    .map((edge) => ({
      id: edge.id,
      type: "plan",
      source: edge.from,
      target: edge.to,
      data: { points: edge.points, hidden: edge.hidden },
      markerEnd: edge.hidden ? "plan-arrow-hidden" : "plan-arrow",
      selectable: false,
      focusable: false,
    })),
);
// One line per hook, under the title of its stage: what the chip on a card says on hover.
const hookText = (hooks: PlanHook[]) =>
  hooks.map((hook) => `${t(`release-fields.${hook.stage}-title`)}: ${hook.command}`).join("\n");
const hookTip = (hooks: PlanHook[]) => ({ value: hookText(hooks), class: "plan-hook-tooltip" });
// The arrowhead is drawn from where the line stops to the card, so the line never shows through
// it or pokes out beside its tip.
const ARROW_LENGTH = 10;
const withoutArrowRoom = (points: Array<PlanPoint>) => {
  const end = points.at(-1);
  const before = points.at(-2);
  if (!end || !before) return points;
  const length = Math.hypot(end.x - before.x, end.y - before.y);
  if (length <= ARROW_LENGTH) return points;
  const ratio = (length - ARROW_LENGTH) / length;
  return [
    ...points.slice(0, -1),
    { x: before.x + (end.x - before.x) * ratio, y: before.y + (end.y - before.y) * ratio },
  ];
};
// Sharp corners on purpose: the points already come with right angles.
const edgePath = (points: Array<PlanPoint>) =>
  withoutArrowRoom(points)
    .map((point, index) => `${index ? "L" : "M"}${point.x} ${point.y}`)
    .join(" ");

const FRAME_MARGIN = 0.04;
let viewportReady = false;
let userMovedView: boolean = false;
const markViewMoved = () => {
  userMovedView = true;
};
// Frame the whole layout from its known size: at `init` Vue Flow has not measured the cards yet.
const frame = () => {
  viewportReady = true;
  const size = layout.value;
  if (!size) return;
  const margin = 1 + FRAME_MARGIN * 2;
  const zoom = Math.min(
    1,
    dimensions.value.width / (size.width * margin),
    dimensions.value.height / (size.height * margin),
  );
  void setViewport({
    zoom,
    x: (dimensions.value.width - size.width * zoom) / 2,
    y: (dimensions.value.height - size.height * zoom) / 2,
  });
};

let layoutGeneration = 0;
// Lay the plan out whenever it changes (an edit on any tab, or a refresh).
watch(
  [plan, () => appStore.releaseCatalog],
  async ([value]) => {
    const current = ++layoutGeneration;
    const config = flow.value;
    if (!value || !config) {
      layout.value = undefined;
      return;
    }
    try {
      const laidOut = await layoutPlanGraph(
        value.graph,
        config,
        appStore.releaseCatalog,
        appStore.providerDefinitions,
        value,
        {
          source: t("workflow-plan.source"),
          automaticStep: t("workflow-plan.automatic-step"),
          addedByPlanner: t("workflow-plan.added-by-planner"),
          notRun: (reason, availability) =>
            (reason === "host" && availability
              ? availabilityText(availability, (key, params) => t(key, params ?? {}))
              : undefined) ||
            t(reason === "host" ? "release-flow.unavailable-device" : "workflow-plan.slot-off"),
        },
      );
      if (current !== layoutGeneration) return;
      layoutError.value = "";
      const reshaped = laidOut.signature !== layout.value?.signature;
      layout.value = laidOut;
      // On a refresh the graph is already mounted, so frame the new layout here; the first
      // render is framed by the `init` event once Vue Flow has measured its viewport. An edit
      // that keeps the shape leaves the view where the user put it.
      if (viewportReady && reshaped) {
        await nextTick();
        frame();
      }
    } catch (cause) {
      if (current === layoutGeneration) {
        layout.value = undefined;
        layoutError.value = cause instanceof Error ? cause.message : String(cause);
      }
    }
  },
  { immediate: true },
);

// The runtime catalog knows which targets this host cannot build; the plan fades their deployments.
void appStore.loadReleaseCatalog().catch(() => {});

// A graph framed while its box was still being sized (a tab opened in the background) is framed
// again once the box has its size, unless the user already moved the view.
watch(dimensions, () => {
  if (viewportReady && !userMovedView) frame();
});

const load = () => void workflowDoc.refreshPlan();
</script>

<style scoped>
.plan-page {
  display: grid;
  gap: 16px;
}
.list-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.list-heading h2 {
  margin: 0;
  font-size: 1.1rem;
}
.viewport {
  --plan-edge-color: var(--p-text-muted-color);
  position: relative;
  height: min(520px, 62vh);
  overflow: hidden;
  border: 1px solid var(--pl-border, var(--p-content-border-color));
  border-radius: 12px;
  background: var(--p-content-background, transparent);
  color: var(--p-text-muted-color);
}
.viewport:focus-within {
  box-shadow: var(--pl-ring);
}
.plan-markers {
  position: absolute;
  width: 0;
  height: 0;
}
.plan-markers path {
  fill: var(--plan-edge-color);
  stroke: var(--plan-edge-color);
  stroke-width: 1;
  stroke-linejoin: round;
}
/* Solid, not translucent: the dashed line behind it would show through. */
.plan-markers .plan-arrow-hidden path {
  fill: color-mix(in srgb, var(--plan-edge-color) 45%, var(--p-content-background));
  stroke: color-mix(in srgb, var(--plan-edge-color) 45%, var(--p-content-background));
}
.viewport :deep(.vue-flow__edge-path) {
  stroke: var(--plan-edge-color);
  stroke-width: 3;
  stroke-linejoin: miter;
  stroke-linecap: butt;
}
.viewport :deep(.vue-flow__node-plan) {
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
  cursor: default;
}
.viewport :deep(.vue-flow__node-frame) {
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
  cursor: default;
  pointer-events: none;
}
.viewport :deep(.hidden-handle) {
  opacity: 0;
  pointer-events: none;
}
.viewport :deep(.vue-flow__controls) {
  overflow: hidden;
  border: 1px solid var(--pl-border, var(--p-content-border-color));
  border-radius: 10px;
  box-shadow: var(--pl-shadow-xs);
}
.viewport :deep(.vue-flow__controls-button) {
  color: var(--p-text-color);
  background: var(--pl-card, var(--p-content-background));
  border-bottom-color: var(--pl-border, var(--p-content-border-color));
}
.viewport :deep(.vue-flow__controls-button:hover) {
  background: var(--pl-hover, var(--p-content-hover-background));
}
.viewport :deep(.vue-flow__controls-button svg) {
  fill: currentColor;
}
.frame {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: 11px 18px;
  color: var(--p-text-color);
  background: color-mix(in srgb, var(--pl-ok) 6%, var(--pl-card));
  border: 1px solid color-mix(in srgb, var(--pl-ok) 30%, var(--pl-border));
  border-radius: 16px;
  box-shadow: var(--pl-shadow-xs);
  font-size: 0.78rem;
}
.frame img {
  width: 16px;
  height: 16px;
  margin-top: 1px;
  object-fit: contain;
}
.frame i {
  margin-top: 1px;
  font-size: 16px;
}
.frame strong {
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 18px;
}
.hook-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  color: var(--p-text-muted-color);
  background: var(--pl-card);
  border: 1px solid var(--pl-border);
  border-radius: 999px;
  font-size: 0.66rem;
  line-height: 14px;
  pointer-events: auto;
  cursor: help;
}
.hook-chip i {
  font-size: 12px;
}
.frame .hook-chip {
  align-self: center;
  margin-left: auto;
}
.node .hook-chip {
  position: absolute;
  top: -9px;
  right: 12px;
}
.node {
  --node-accent: var(--p-text-muted-color);
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: 0 14px 0 12px;
  color: var(--p-text-color);
  background: color-mix(in srgb, var(--node-accent) 9%, var(--pl-card));
  border: 2px solid var(--node-accent);
  border-radius: 12px;
  box-shadow: var(--pl-shadow-xs);
}
.node-copy {
  display: grid;
  min-width: 0;
  text-align: left;
}
.node-copy strong,
.node-copy small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.node-copy strong {
  font-size: 0.85rem;
}
.node-copy small {
  color: var(--p-text-muted-color);
  font-size: 0.72rem;
}
.node.kind-source {
  border-style: dashed;
}
.kind-build {
  --node-accent: var(--pl-info);
}
.kind-automatic {
  --node-accent: var(--pl-warn);
}
.kind-destination {
  --node-accent: var(--pl-ok);
}
/* Inside a frame the card stays light, so the frame carries the colour. */
.node.kind-destination {
  background: var(--pl-card);
  border-width: 1.5px;
  border-color: color-mix(in srgb, var(--pl-ok) 55%, var(--pl-border));
}
/* A deployment that is configured but not run: faded, with a dashed outline. */
.node.is-hidden {
  background: transparent;
  border-style: dashed;
  border-color: color-mix(in srgb, var(--p-text-muted-color) 55%, transparent);
  opacity: 0.62;
  box-shadow: none;
}
.node.is-hidden :deep(.output-icon) {
  filter: grayscale(1);
}
.viewport :deep(.vue-flow__edge.is-hidden .vue-flow__edge-path),
.viewport :deep(.is-hidden.vue-flow__edge-path) {
  stroke-dasharray: 6 6;
  opacity: 0.45;
}
.legend .kind-hidden {
  --node-accent: var(--p-text-muted-color);
  opacity: 0.7;
}
.legend .kind-hidden::before {
  border-style: dashed;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--p-text-color);
  font-size: 0.8125rem;
}
.legend .kind-source {
  --node-accent: var(--p-text-muted-color);
}
.legend li::before {
  content: "";
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 6px;
  background: color-mix(in srgb, var(--node-accent) 45%, transparent);
  border: 1.5px solid var(--node-accent);
  border-radius: 3px;
}
.legend .kind-source::before {
  border-style: dashed;
}
.state-copy {
  color: var(--p-text-muted-color);
}
</style>

<style>
/* The tooltip lives outside this component, so it needs unscoped rules: one hook per line. */
.p-tooltip.plan-hook-tooltip .p-tooltip-text {
  font-family: var(--pl-font-mono, monospace);
  font-size: 0.78rem;
  white-space: pre-line;
  word-break: break-word;
}
</style>
