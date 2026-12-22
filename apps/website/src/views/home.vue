<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import ShipRocket from "@/components/ShipRocket.vue";
import PlanSources from "@/components/PlanSources.vue";
import PlanIcon from "@/components/PlanIcon.vue";
import ReleasePlan from "@/components/ReleasePlan.vue";
import { releasePlans } from "@/data/releasePlans";

const features = ref<HTMLElement>();
const launcher = ref<InstanceType<typeof ShipRocket>>();
const selected = ref(0);
const plan = computed(() => releasePlans[selected.value]!);
const overview = computed(() => plan.value.overview);
const edges = computed(() => overview.value.stages.flat());
const fullPlan = ref<InstanceType<typeof ReleasePlan>>();
const stage = ref(-1);
const running = computed(() => stage.value >= 0);
const replay = ref(0);
let timer: number;
function run() {
  launcher.value?.reset();
  window.clearInterval(timer);
  replay.value++;
  stage.value = 0;
  timer = window.setInterval(() => {
    if (stage.value + 1 < overview.value.stages.length) stage.value++;
    else {
      stage.value = -1;
      window.clearInterval(timer);
    }
  }, 760);
}
function openPlan() {
  launcher.value?.reset();
  window.clearInterval(timer);
  stage.value = -1;
  fullPlan.value?.open();
}
function arrived(id: string) {
  return (
    !running.value ||
    overview.value.stages
      .slice(0, stage.value)
      .some((group) => group.some((edge) => edge.to === id))
  );
}
onMounted(() => {
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) run();
});
onUnmounted(() => window.clearInterval(timer));
</script>
<template>
  <section class="scene" aria-labelledby="headline">
    <ShipRocket ref="launcher" :overview="features" @ship="run">
      <h1 id="headline">
        Make the <img src="/game.svg" alt="game." width="390" height="100" />
        <span>We do the <strong>shipping.</strong></span>
      </h1>
    </ShipRocket>
    <RouterLink class="download" to="/download"
      ><i class="pi pi-download" />Download the beta</RouterLink
    >
    <div
      ref="features"
      id="features"
      class="overview"
      role="group"
      aria-label="Example game release"
    >
      <PlanSources v-model="selected" @update:model-value="run" />
      <div class="graph" :key="selected">
        <svg
          v-for="layout in ['wide', 'phone'] as const"
          :key="layout"
          :class="layout"
          :viewBox="layout === 'wide' ? '0 0 1000 180' : '0 0 360 236'"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            v-for="edge in edges"
            :key="edge.from + edge.to"
            :data-from="edge.from"
            :data-to="edge.to"
            :d="edge[layout]"
          />
          <g v-if="layout === 'wide' && overview.bridge">
            <path :d="overview.bridge" stroke="#29194b" stroke-width="5" />
            <path :d="overview.bridge" />
          </g>
          <circle
            v-for="[x, y] in overview.junctions?.[layout]"
            :key="x + '-' + y"
            :cx="x"
            :cy="y"
            r="3.3"
            fill="#e0d1ff"
            stroke="#48306e"
            stroke-width="1"
          />
          <g v-if="running" :key="replay + '-' + stage" class="pulses">
            <path
              v-for="edge in overview.stages[stage]"
              :key="edge.from + edge.to"
              :d="edge[layout]"
              pathLength="100"
            />
          </g>
        </svg>
        <div
          v-for="(node, id) in overview.nodes"
          :key="id"
          class="node"
          :class="[
            id,
            {
              delivery: node.delivery,
              active: overview.stages[stage]?.some((edge) => edge.from === id),
            },
          ]"
          :style="{
            '--x': node.wide[0] / 10 + '%',
            '--y': node.wide[1] + 'px',
            '--mx': node.phone[0] / 3.6 + '%',
            '--my': node.phone[1] + 'px',
          }"
        >
          <PlanIcon :icon="node.icon" class="icon" />
          <span>{{ node.title }}<small v-if="node.detail">{{ node.detail }}</small></span>
          <i v-if="node.delivery && arrived(id)" class="pi pi-check-circle" aria-hidden="true" />
        </div>
      </div>
      <div class="actions">
        <button type="button" aria-label="Replay example" @click="run" :disabled="running">
          <i :class="running ? 'pi pi-spin pi-spinner' : 'pi pi-replay'" aria-hidden="true" />Replay
        </button>
        <button type="button" aria-haspopup="dialog" @click="openPlan">
          <i class="pi pi-window-maximize" aria-hidden="true" />Full plan
        </button>
      </div>
      <span class="sr-only" role="status">{{
        running
          ? "Running example release. " + plan.name
          : "Example complete. " + (overview.summary ?? plan.summary)
      }}</span>
    </div>
    <ReleasePlan ref="fullPlan" v-model="selected" />
  </section>
  <p class="closing">Build it. Ship it. Don’t babysit it.</p>
</template>
<style scoped>
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.scene {
  font-family: "Public Sans", Arial, sans-serif;
  color: #fafaff;
  position: relative;
  isolation: isolate;
  text-align: center;
  padding: clamp(56px, 5vw, 100px) 5% 0;
  min-height: clamp(708px, max(55vw, 100svh - 77px), 965px);
  background: #07081a;
}
h1 {
  font-size: inherit;
  line-height: 1;
  font-weight: 720;
  letter-spacing: -0.068em;
  margin: 0;
}
h1 img {
  width: 2.99em;
  height: auto;
  vertical-align: -0.22em;
  filter: drop-shadow(0 0.05em #6344ad);
  margin-left: 0.06em;
}
h1 span {
  display: block;
  font-size: 0.57em;
  margin-top: 0.32em;
  font-weight: 400;
  letter-spacing: -0.05em;
  color: white;
}
.closing {
  margin: 0;
  padding: 12px 16px 24px;
  background: #07081a;
  color: #d0cfe4;
  text-align: center;
  font:
    500 16px/1.5 "Public Sans",
    Arial,
    sans-serif;
  letter-spacing: -0.02em;
}
.download {
  margin-top: 42px;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 0 26px;
  color: white;
  height: 52px;
  font-weight: 600;
  letter-spacing: -0.02em;
  border: 1px solid #ffffff45;
  border-radius: 9px;
  text-decoration: none;
  background: #684def;
  box-shadow:
    inset 0 1px #ffffff38,
    0 5px 24px #4831e155;
}
.download:hover {
  background: #785fff;
}

@media (max-width: 800px) {
  .scene {
    padding: 52px 4% 142px;
    min-height: clamp(680px, 100svh - 67px, 840px);
  }
  h1 span {
    font-size: 0.67em;
    margin-top: 0.55em;
  }
  .download {
    margin-top: 36px;
    height: 48px;
    font-size: 15px;
  }
}
h1 strong {
  color: #c3aaff;
  letter-spacing: -0.06em;
  font-weight: 745;
  position: relative;
}
h1 strong::after {
  content: "";
  position: absolute;
  left: 2%;
  right: 2%;
  bottom: -0.115em;
  height: max(2px, 0.05em);
  background: #b999ff;
}
.overview {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 18px 12px;
  width: min(71vw, 970px);
  margin: clamp(54px, calc(26svh - 120px), 132px) auto 0;
}
.sources {
  width: 380px;
}
.actions {
  display: flex;
  gap: 8px;
}
.actions button {
  font:
    500 14px "Public Sans",
    Arial,
    sans-serif;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 44px;
  background: #100f26ed;
  color: #efeaff;
  border: 1px solid #8277a9;
  border-radius: 9px;
  padding: 0 14px;
  cursor: pointer;
  white-space: nowrap;
}
.actions button:disabled {
  cursor: default;
}
.actions button:hover:enabled {
  background: #29254a;
}
.actions i {
  font-size: 13px;
}
button:focus-visible {
  outline: 2px solid white;
  outline-offset: 3px;
}
.graph {
  position: relative;
  width: 100%;
  order: 1;
  height: 180px;
  text-align: left;
}
.graph > svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  fill: none;
  stroke: #d9caff;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
  filter: drop-shadow(0 1px 2px #100d25);
}
.phone {
  display: none;
}
.node {
  position: absolute;
  top: var(--y);
  left: var(--x);
  transform: translate(-50%, -50%);
  width: 19.5%;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 50px;
  padding: 0 13px;
  background: #100f26fa;
  color: white;
  border: 1px solid #776799;
  border-radius: 9px;
  box-shadow: 0 4px 14px #06032066;
  font-size: 15px;
  line-height: 1.12;
  letter-spacing: -0.02em;
  font-weight: 600;
  white-space: nowrap;
}
.node.active {
  border-color: #d6beff;
  box-shadow: 0 0 15px #8e67fb80;
}
.icon {
  display: grid;
  place-items: center;
  object-fit: contain;
  flex-shrink: 0;
  width: 25px;
  height: 25px;
  color: #dacfff;
  font-size: 21px;
}
.node small {
  font-size: 12px;
  display: block;
  margin-top: 3px;
  color: #c7c1e0;
  font-weight: 450;
}
.node .pi-check-circle {
  font-size: 13px;
  margin-left: auto;
  color: #71e6c6;
}
@media (prefers-reduced-motion: no-preference) {
  .node .pi-check-circle {
    animation: delivered 420ms ease-out;
  }
}
@keyframes delivered {
  0% {
    transform: scale(0.3);
    opacity: 0;
  }
  45% {
    transform: scale(1.4);
    filter: drop-shadow(0 0 5px #71e6c6);
  }
  100% {
    transform: scale(1);
  }
}
.pulses {
  stroke: white;
  stroke-width: 3;
  filter: drop-shadow(0 0 5px #a270ff);
}
.pulses path {
  stroke-dasharray: 20 120;
  animation: pulse 0.72s linear both;
}
@keyframes pulse {
  from {
    stroke-dashoffset: 20;
  }
  to {
    stroke-dashoffset: -100;
  }
}
@media (max-width: 1160px) {
  .overview {
    width: 80vw;
  }
  .node {
    padding: 0 8px;
    gap: 7px;
    font-size: 14px;
  }
  .icon {
    width: 21px;
    height: 21px;
  }
  .node small {
    font-size: 11px;
  }
}
@media (min-width: 801px) and (max-width: 1060px) {
  .overview {
    width: 90vw;
  }
}
@media (max-width: 800px) {
  .overview {
    width: 100%;
    max-width: 400px;
    flex-direction: column;
    gap: 14px;
    margin-top: clamp(32px, calc(28svh - 142px), 108px);
  }
  .sources {
    width: 100%;
  }
  .graph {
    order: 0;
    height: 236px;
  }
  .wide {
    display: none;
  }
  .phone {
    display: block;
  }
  .node {
    top: var(--my);
    left: var(--mx);
    width: 44%;
    height: 44px;
    font-size: 14px;
    padding: 0 9px;
  }
  .scene:before {
    height: 44%;
  }
}
@media (max-width: 375px) {
  .node {
    gap: 5px;
    font-size: 13px;
    padding: 0 5px;
  }
  .node small {
    font-size: 10.5px;
  }
  .icon {
    width: 18px;
    height: 18px;
  }
  .node .pi-check-circle {
    font-size: 11px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pulses {
    display: none;
  }
  .pi-spin {
    animation: none;
  }
}
</style>
