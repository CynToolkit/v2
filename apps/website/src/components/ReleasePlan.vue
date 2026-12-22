<script setup lang="ts">
import PlanSources from "@/components/PlanSources.vue";
import PlanIcon from "./PlanIcon.vue";
import { computed, onUnmounted, ref } from "vue";
import { releasePlans } from "@/data/releasePlans";

const selected = defineModel<number>({ required: true });
const modal = ref<HTMLDialogElement>();
const plan = computed(() => releasePlans[selected.value]!);
const launch = computed(() => plan.value.launch);
const viewBoxes = computed(() =>
  launch.value
    ? { wide: "0 0 1000 411", phone: "0 0 360 540" }
    : { wide: "0 0 1000 314", phone: "0 0 360 314" },
);
const stage = ref(-1);
const replay = ref(0);
const edges = computed(() => plan.value.stages.flat());
const running = computed(() => stage.value >= 0);
let timer: number;
function run() {
  window.clearInterval(timer);
  replay.value++;
  stage.value = 0;
  timer = window.setInterval(
    () => {
      if (stage.value + 1 < plan.value.stages.length) stage.value++;
      else {
        stage.value = -1;
        window.clearInterval(timer);
      }
    },
    launch.value ? 750 : 950,
  );
}
function arrived(id: string) {
  // A shared destination is ready only after its last incoming stage.
  return (
    !running.value ||
    !plan.value.stages.slice(stage.value).some((group) => group.some((edge) => edge.to === id))
  );
}
function stop() {
  window.clearInterval(timer);
  stage.value = -1;
}
function open() {
  modal.value?.showModal();
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) run();
}
defineExpose({ open });
onUnmounted(stop);
</script>
<template>
  <dialog ref="modal" aria-labelledby="plan-title" @close="stop" @click.self="modal?.close()">
    <div class="content">
      <header>
        <h2 id="plan-title">Full plan</h2>
        <PlanSources v-model="selected" @update:model-value="run" />
        <button
          type="button"
          aria-label="Replay example"
          title="Replay example"
          :disabled="running"
          @click="run"
        >
          <i :class="running ? 'pi pi-spin pi-spinner' : 'pi pi-replay'" />
        </button>
        <button type="button" aria-label="Close plan" title="Close plan" @click="modal?.close()">
          <i class="pi pi-times" />
        </button>
      </header>
      <div class="canvas">
        <div
          class="pipeline"
          :class="{ launch }"
          role="group"
          aria-label="Example game release"
          aria-describedby="plan-description"
        >
          <span class="sr-only" id="plan-description">{{ plan.summary }}</span>
          <template v-if="launch">
            <div
              v-for="group in ['Steam prod', 'Steam Demo']"
              :key="group"
              class="bank"
              :class="{ demo: group === 'Steam Demo' }"
            >
              <img src="/providers/steam.webp" alt="" />{{ group }}
            </div>
          </template>
          <svg
            v-for="layout in ['wide', 'phone'] as const"
            :key="layout"
            :class="layout"
            aria-hidden="true"
            :viewBox="viewBoxes[layout]"
            preserveAspectRatio="none"
          >
            <path
              v-for="edge in edges"
              :key="edge.to + edge.from"
              :d="edge[layout]"
              :data-from="edge.from"
              :data-to="edge.to"
            />
            <circle
              v-for="[x, y] in plan.junctions?.[layout]"
              :key="x + '-' + y"
              :cx="x"
              :cy="y"
              r="2.6"
              fill="#c6b5ff"
              stroke="none"
            />
            <g v-if="running" :key="replay + '-' + stage" class="pulse">
              <path
                v-for="edge in plan.stages[stage]"
                :key="edge.to + edge.from"
                :d="edge[layout]"
                pathLength="100"
              />
            </g>
          </svg>
          <div
            v-for="(node, id) in plan.nodes"
            :key="id"
            class="node"
            :class="[
              id,
              {
                depot: node.group,
                delivery: node.delivery,
                active: running && plan.stages[stage]?.some((edge) => edge.from === id),
              },
            ]"
            :style="{
              '--x': node.wide[0] / 10 + '%',
              '--y': node.wide[1] + 'px',
              '--mobile-x': node.phone[0] / 3.6 + '%',
              '--mobile-y': node.phone[1] + 'px',
            }"
          >
            <PlanIcon :icon="node.icon" class="icon" />
            <span
              ><span class="sr-only" v-if="node.group">{{ node.group }} </span>{{ node.title
              }}<small v-if="node.detail">{{ node.detail }}</small></span
            >
            <i
              v-if="
                (node.delivery || (!launch && id !== 'source' && id !== 'build')) && arrived(id)
              "
              aria-hidden="true"
              class="pi pi-check"
            />
          </div>
        </div>
        <span role="status" class="sr-only">{{
          running ? "Running example release. " + plan.name : "Example complete. " + plan.summary
        }}</span>
      </div>
    </div>
  </dialog>
</template>
<style scoped>
dialog {
  /* Keep the selector in place when the plan below it changes height. */
  inset-block: max(3dvh, 50dvh - 277px) auto;
  margin-block: 0;
  width: min(97vw, 1220px);
  max-width: none;
  max-height: 94dvh;
  padding: 0;
  overscroll-behavior: contain;
  background: #0b0b21;
  color: white;
  border: 1px solid #625991;
  border-radius: 16px;
}
dialog::backdrop {
  background: #030317c9;
  backdrop-filter: blur(6px);
}
:global(body:has(dialog[open])) {
  overflow: hidden;
}
header {
  position: sticky;
  top: 0;
  z-index: 2;
  background: #11112b;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid #363455;
}
h2 {
  font-size: 19px;
  margin: 0 auto 0 0;
  letter-spacing: -0.03em;
}
button {
  background: #211e40;
  color: white;
  font:
    500 14px "Public Sans",
    Arial,
    sans-serif;
  border: 1px solid #605684;
  border-radius: 8px;
  cursor: pointer;
  height: 44px;
  padding: 0 12px;
}
button {
  width: 44px;
  display: grid;
  place-items: center;
}
button:hover:enabled {
  background: #37305c;
}
button:disabled {
  cursor: default;
}
.canvas {
  padding: 10px 24px 24px;
}
@media (max-width: 990px) {
  dialog {
    inset-block-start: max(3dvh, 50dvh - 365px);
    width: min(97vw, 520px);
  }
  header {
    flex-wrap: wrap;
  }
  .sources {
    order: 1;
    margin: auto;
    flex-basis: 100%;
  }
}
@media (max-width: 580px) {
  header {
    padding: 8px;
    gap: 6px;
  }
  h2 {
    font-size: 15px;
  }

  .canvas {
    padding: 0 8px 18px;
  }
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.pipeline {
  position: relative;
  max-width: 1000px;
  height: 314px;
  margin: clamp(16px, 1.8vw, 32px) auto 0;
  text-align: left;
}
.pipeline > svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #c6b5ff;
  stroke-width: 1.5;
  filter: drop-shadow(0 1px 2px #100d25);
}
.phone {
  display: none;
}

.pulse {
  stroke: #e4d5ff;
  stroke-width: 3.5;
  filter: drop-shadow(0 0 4px #9f59ff) drop-shadow(0 0 2px #783aff);
}
.pulse path {
  stroke-dasharray: 18 120;
  animation: travel 0.9s linear forwards;
}
@keyframes travel {
  from {
    stroke-dashoffset: 18;
  }
  to {
    stroke-dashoffset: -100;
  }
}
.node {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 11px;
  transform: translate(-50%, -50%);
  top: var(--y);
  left: var(--x);
  width: 19%;
  height: 50px;
  padding: 0 12px;
  border: 1px solid #736596;
  border-radius: 9px;
  background: #111029;
  color: #fafaff;
  box-shadow: 0 4px 14px #06032066;
  font:
    600 16px/1.1 "Public Sans",
    Arial,
    sans-serif;
  letter-spacing: -0.025em;
  white-space: nowrap;
}

.source {
  width: 21%;
}
.build,
.desktop {
  width: 20%;
}
.node.active {
  border-color: #d6beff;
  box-shadow: 0 0 15px #8e67fb80;
}
.icon {
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  object-fit: contain;
  font-size: 21px;
  color: #ded6ff;
}
.node small {
  display: block;
  color: #c6c1dc;
  font-weight: 450;
  font-size: 12px;
  margin-top: 3px;
  letter-spacing: 0;
}
.pi-check {
  margin-left: auto;
  font-size: 12px;
  color: #70edc7;
}
@media (max-width: 1090px) {
  .node {
    padding: 0 8px;
    gap: 6px;
    font-size: 14px;
  }
  .icon {
    width: 22px;
    height: 22px;
  }
  .node small {
    font-size: 11px;
  }
}
@media (max-width: 990px) {
  .wide {
    display: none;
  }
  .phone {
    display: block;
  }
  .pipeline {
    max-width: 440px;
    margin-top: 26px;
  }
  .node {
    width: 44%;
    left: var(--mobile-x);
    top: var(--mobile-y);
  }
}
@media (max-width: 380px), (min-width: 801px) and (max-width: 910px) {
  .node {
    padding: 0 5px;
    gap: 4px;
    font-size: 13px;
  }
  .icon {
    width: 18px;
    height: 18px;
  }
  .node small {
    font-size: 10.5px;
  }
  .pi-check {
    font-size: 10px;
  }
}

.launch {
  max-width: 1160px;
  height: 411px;
  margin-top: 14px;
  margin-bottom: 22px;
}
.launch .source {
  border-color: #bfa6ff;
}
.launch .pulse path {
  animation-duration: 0.7s;
}
.launch .node {
  width: 14%;
  height: 40px;
  padding: 0 9px;
  gap: 7px;
  font-size: 14px;
  border-radius: 7px;
}
.launch .source,
.launch .build,
.launch .electron {
  width: 15%;
}
.launch .icon {
  width: 21px;
  height: 21px;
  font-size: 18px;
}
.launch .node small {
  font-size: 11px;
  margin-top: 1px;
}
.launch .delivery {
  width: 17.5%;
}
.launch .depot,
.launch .local {
  height: 31px;
}
.launch .depot .icon {
  width: 17px;
  height: 17px;
}
.launch .pi-check {
  font-size: 11px;
}
.bank {
  position: absolute;
  left: 80.6%;
  width: 19.4%;
  top: 47px;
  height: 139px;
  padding: 5px 10px;
  background: #0b0b22ed;
  box-shadow: 0 4px 12px #08052070;
  border: 1px solid #625991;
  border-radius: 11px;
  color: #e5dcff;
  font-size: 13px;
  font-weight: 650;
  display: flex;
  align-items: flex-start;
  gap: 7px;
}
.bank img {
  height: 18px;
  width: 18px;
}
.bank.demo {
  top: 189px;
}
@media (min-width: 991px) and (max-width: 1160px) {
  .launch .node {
    padding: 0 5px;
    gap: 5px;
    font-size: 13px;
  }
  .launch .icon {
    width: 18px;
    height: 18px;
  }
}
@media (max-width: 990px) {
  .launch {
    max-width: 460px;
    height: 540px;
    margin-top: 24px;
    margin-bottom: 0;
  }
  .launch .wide {
    display: none;
  }
  .launch .phone {
    display: block;
  }
  .launch .node {
    width: 38%;
    left: var(--mobile-x);
    top: var(--mobile-y);
  }
  .launch .source,
  .launch .build,
  .launch .electron,
  .launch .poki {
    width: 44%;
  }
  .launch .delivery:not(.poki) {
    width: 41%;
  }
  .bank {
    left: 55.5%;
    width: 44.5%;
    top: 141px;
    height: 141px;
    padding: 5px 8px;
  }
  .bank.demo {
    top: 286px;
  }
  .launch .icon {
    width: 18px;
    height: 18px;
  }
  .launch .node {
    font-size: 13px;
    gap: 5px;
    padding: 0 6px;
  }
  .launch .depot .icon {
    width: 15px;
    height: 15px;
  }
  .launch .pi-check {
    font-size: 10px;
  }
}
@media (max-width: 380px) {
  .launch .node {
    font-size: 12px;
    padding: 0 4px;
    gap: 4px;
  }
  .launch .node small {
    font-size: 11px;
  }
  .launch .pi-check {
    position: static;
    font-size: 9px;
  }
  .launch .depot .icon {
    width: 14px;
    height: 14px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pulse,
  .pi-spin {
    animation: none;
    display: none;
  }
}
</style>
