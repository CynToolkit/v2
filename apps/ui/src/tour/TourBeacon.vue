<template>
  <Teleport to="body">
    <template v-for="spot in spots" :key="spot.key">
      <button
        v-if="spot.interactive"
        type="button"
        class="tour-beacon"
        :style="{ top: `${spot.top}px`, right: `${spot.right}px` }"
        :title="labelFor(spot.tour)"
        :aria-label="labelFor(spot.tour)"
        @click="spot.tour.start()"
      >
        <span class="tour-beacon-dot" aria-hidden="true" />
      </button>
      <!-- On a navigation entry: only a hint that its page has a walkthrough. -->
      <span
        v-else
        class="tour-beacon is-hint"
        :style="{ top: `${spot.top}px`, right: `${spot.right}px` }"
        aria-hidden="true"
      >
        <span class="tour-beacon-dot" />
      </span>
    </template>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { anchorsSignature, findAnchor, hasAnchor } from "./anchors";
import { isAnyTourRunning, type Tour } from "./engine";
import { areTipsEnabled, isTourSeen, settingsLoaded } from "./seen";

/**
 * Small coloured dots for page walkthroughs that are new to the person. They never open anything
 * by themselves:
 *  - on the control a walkthrough is about (its `beacon` anchor), a dot that pings now and then
 *    and starts the walkthrough on click;
 *  - on the navigation entries leading to such a page (its `nav` anchors), a plain hint.
 * They are gone once the walkthrough was seen (Help & Support replays it), and hidden while a
 * tour is on screen or when their control is not visible.
 */
const props = defineProps<{ tours: readonly Tour[] }>();
const route = useRoute();
const { t } = useI18n();

const OVERHANG = 5; // how far the 16px hit area sticks out past the control's top right corner

interface Marker {
  key: string;
  tour: Tour;
  el: Element;
  interactive: boolean;
}
interface Spot extends Omit<Marker, "el"> {
  top: number;
  right: number;
}

const markers = computed<Marker[]>(() => {
  anchorsSignature(); // re-evaluate when what is on screen changes
  if (isAnyTourRunning() || !settingsLoaded() || !areTipsEnabled()) return [];
  const ctx = { path: route.path, has: hasAnchor };
  const found: Marker[] = [];
  for (const tour of props.tours) {
    const { appliesTo, beacon, nav, id } = tour.definition;
    if (isTourSeen(id)) continue;
    if (appliesTo?.(ctx)) {
      const el = beacon && findAnchor(beacon);
      if (el && !found.some((marker) => marker.interactive))
        found.push({ key: id, tour, el, interactive: true });
    } else {
      const el = nav && findAnchor(nav);
      if (el) found.push({ key: `${id}:nav`, tour, el, interactive: false });
    }
  }
  return found;
});

// Follow the controls as the page scrolls, resizes or animates.
const spots = shallowRef<Spot[]>([]);
let frame = 0;
const track = () => {
  const next: Spot[] = [];
  for (const { el, ...marker } of markers.value) {
    // The entry for the page you are already on needs no hint.
    if (!marker.interactive && el.getAttribute("aria-current") === "page") continue;
    const rect = el.getBoundingClientRect();
    const visible =
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth;
    if (!visible) continue;
    next.push({
      ...marker,
      top: Math.max(2, Math.round(rect.top - OVERHANG)),
      right: Math.max(2, Math.round(window.innerWidth - rect.right - OVERHANG)),
    });
  }
  const same =
    next.length === spots.value.length &&
    next.every((spot, i) => {
      const old = spots.value[i]!;
      return old.key === spot.key && old.top === spot.top && old.right === spot.right;
    });
  if (!same) spots.value = next;
  frame = requestAnimationFrame(track);
};
onMounted(track);
onBeforeUnmount(() => cancelAnimationFrame(frame));

/** What the walkthrough teaches, e.g. "How to add a connection", not a generic "tour this page". */
const labelFor = (tour: Tour) => t(`onboarding.beacon-${tour.definition.id}`);
</script>

<style lang="scss">
// A coloured dot on the corner of the control it is about, under PrimeVue's modal masks so a
// dialog covers it. The button is a larger hit area around the visible dot.
.tour-beacon {
  position: fixed;
  z-index: 900;
  display: grid;
  place-items: center;
  width: 1rem;
  height: 1rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  cursor: pointer;
  animation: tour-beacon-in 0.4s cubic-bezier(0.22, 1, 0.36, 1);

  .tour-beacon-dot {
    position: relative;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--pl-info);
    // A ring in the page colour keeps it readable on any button, light or dark.
    box-shadow:
      0 0 0 1.5px var(--pl-card),
      0 1px 3px rgb(0 0 0 / 30%);
    animation: tour-beacon-nudge 12s ease-in-out infinite;
    transition: transform 0.15s;

    // The ping: a ring that spreads and fades, then rests until the next one.
    &::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: 50%;
      border: 1.5px solid var(--pl-info);
      opacity: 0;
      pointer-events: none;
      animation: tour-beacon-ping 12s ease-out infinite;
    }
  }
  &.is-hint {
    pointer-events: none;
  }
  &:hover .tour-beacon-dot,
  &:focus-visible .tour-beacon-dot {
    transform: scale(1.3);
  }
  &:focus-visible {
    outline: 2px solid var(--pl-focus);
    outline-offset: 0;
  }
}

@keyframes tour-beacon-in {
  from {
    opacity: 0;
    transform: scale(0.4);
  }
}
// Mostly still: a faint ring spreads once every twelve seconds, nothing more.
@keyframes tour-beacon-nudge {
  0%,
  100% {
    transform: scale(1);
  }
}
@keyframes tour-beacon-ping {
  0% {
    opacity: 0.45;
    transform: scale(1);
  }
  10%,
  100% {
    opacity: 0;
    transform: scale(2.4);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tour-beacon,
  .tour-beacon .tour-beacon-dot,
  .tour-beacon .tour-beacon-dot::after {
    animation: none;
  }
}
</style>
