<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";

const props = defineProps<{ overview?: HTMLElement }>();
const emit = defineEmits<{ ship: [] }>();
const rocket = ref<SVGSVGElement>();
const trail = ref<SVGPathElement>();

function reset() {
  rocket.value?.getAnimations().forEach((animation) => animation.cancel());
  rocket.value?.style.removeProperty("offset-path");
  trail.value?.getAnimations().forEach((animation) => animation.cancel());
  trail.value?.removeAttribute("d");
}
defineExpose({ reset });
onBeforeUnmount(reset);

function launch(event: Event) {
  const ship = rocket.value;
  const line = trail.value;
  const tab = props.overview?.querySelector("input:checked");
  if (!ship || !line || !tab || ship.getAnimations().length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    if (event.type === "click") emit("ship");
    return;
  }

  // The trail and ship share a path in button-local coordinates.
  const button = line.ownerSVGElement!.getBoundingClientRect();
  const destination = tab.getBoundingClientRect();
  const cx = button.width / 2;
  const cy = button.height / 2;
  const x = destination.left + destination.width / 2 - button.left;
  const y = destination.top - button.top;
  const right = Math.min(cx + 96, document.documentElement.clientWidth - button.left - 18);
  const r = Math.min(20, (right - x) / 3, y / 9);
  const route = `M${cx} ${cy} Q${right} ${cy - 38} ${right} ${cy + 12}
    V${y - 3 * r} Q${right} ${y - 2 * r} ${right - r} ${y - 2 * r}
    H${x + r} Q${x} ${y - 2 * r} ${x} ${y - r} V${y}`.replace(/\n/g, " ");
  line.setAttribute("d", route);
  ship.style.offsetPath = `path("${route}")`;
  const timing = { duration: 1050, easing: "cubic-bezier(.45,0,.4,1)" };
  line.animate(
    [
      { strokeDasharray: "0 120", opacity: 0 },
      { offset: 0.18, strokeDasharray: "0 120", opacity: 1 },
      { offset: 0.9, strokeDasharray: "100 120", opacity: 1 },
      { strokeDasharray: "100 120", opacity: 0 },
    ],
    timing,
  );
  const flight = ship.animate(
    [
      { offsetDistance: "0%", transform: "rotate(90deg)", opacity: 1 },
      {
        offset: 0.12,
        offsetDistance: "0%",
        transform: "rotate(90deg) translateY(5px) scale(1.14,.74)",
      },
      {
        offset: 0.18,
        offsetDistance: "0%",
        transform: "rotate(90deg) scale(.96,1.18)",
        filter: "drop-shadow(0 0 7px #ffbd52)",
      },
      {
        offset: 0.75,
        offsetDistance: "79%",
        transform: "rotate(90deg) scale(.62)",
        opacity: 1,
        filter: "drop-shadow(0 0 6px #b397ff)",
      },
      { offset: 0.9, offsetDistance: "100%", transform: "rotate(90deg) scale(.32)", opacity: 1 },
      { offsetDistance: "100%", transform: "rotate(90deg) scale(0)", opacity: 0 },
    ],
    timing,
  );
  flight.onfinish = () => {
    reset();
    emit("ship");
    tab.parentElement?.animate([{ boxShadow: "0 0 22px 4px #b68bff" }, { boxShadow: "none" }], 420);
    ship.animate([{ opacity: 0 }, { opacity: 1 }], 300);
  };
}
</script>
<template>
  <div class="sky" aria-hidden="true" />
  <div class="title">
    <slot />
    <button
      type="button"
      aria-label="Ship the selected example"
      @pointerenter="$event.pointerType === 'mouse' && launch($event)"
      @click="launch"
    >
      <svg class="trail" aria-hidden="true"><path ref="trail" pathLength="100" /></svg>
      <svg
        ref="rocket"
        class="ship"
        viewBox="0 0 20 24"
        aria-hidden="true"
        shape-rendering="crispEdges"
      >
        <path fill="#f88545" d="M7 17h6v4h-2v3H9v-2H7z" />
        <path fill="#ffe58c" d="M9 17h2v4H9z" />
        <path fill="#b68bff" d="M6 10v6H4v2H1v-5h2v-3zm8 0h3v3h2v5h-3v-2h-2z" />
        <path fill="#eae6ff" d="M9 0h2v2h2v3h2v11H5V5h2V2h2z" />
        <path fill="#9580d8" d="M13 5h2v11h-2zM7 16h6v2H7z" />
        <path fill="#ff695d" d="M9 0h2v2h2v3H7V2h2z" />
        <path fill="#392f75" d="M7 7h6v6H7z" />
        <path fill="#76dcff" d="M8 8h4v4H8z" />
        <path fill="white" d="M8 8h2v2H8z" />
      </svg>
    </button>
  </div>
</template>
<style scoped>
.sky {
  position: absolute;
  inset: auto 0 0;
  height: clamp(625px, 53vw, 100%);
  z-index: -1;
  pointer-events: none;
}
.sky::before {
  content: "";
  position: absolute;
  inset: 0;
  background: url("/valley.webp") center bottom/100% 100% no-repeat;
  mask-image: linear-gradient(transparent, #000 14%, #000 93%, transparent);
}
.title {
  position: relative;
  font-size: clamp(68px, 7vw, 114px);
}
button {
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  position: absolute;
  z-index: 1;
  left: calc(50% + 2.42em);
  bottom: 0.285em;
  transform: translateY(50%);
  font-size: inherit;
  width: max(44px, 0.6em);
  height: max(44px, 0.6em);
  display: grid;
  place-items: center;
  border-radius: 8px;
}
button:focus-visible {
  outline: 2px solid #c3aaff;
}
.trail {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
  fill: none;
  stroke: #c5a5ff;
  stroke-width: 3;
  stroke-linecap: round;
  filter: drop-shadow(0 0 5px #8e52ff);
}
.trail:has(path[d]) + .ship {
  position: absolute;
  inset: 0;
}
.ship {
  width: 0.39em;
  height: 0.47em;
  transform: rotate(30deg);
  pointer-events: none;
}
@media (max-width: 800px) {
  .title {
    font-size: clamp(36px, 11.4vw, 74px);
  }
  .sky {
    height: 100%;
  }
  .sky::before {
    top: 56%;
    background-size: auto 100%;
    background-position: 8% bottom;
    mask-image: linear-gradient(transparent, #000 32%, #000 93%, transparent);
  }
  button {
    left: calc(50% + 2.72em);
    bottom: 0.335em;
  }
  .ship {
    width: max(22px, 0.48em);
    height: max(26px, 0.58em);
  }
}
</style>
