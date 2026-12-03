<template>
  <Teleport to="body">
    <!-- A dark scrim with a hole around the target; the hole's edge is the ring. -->
    <div
      v-if="hole"
      class="tour-ring"
      :class="{ 'has-ring': hole.ring }"
      aria-hidden="true"
      :style="hole.style"
    />
    <div v-else-if="backdrop === 'full'" class="tour-scrim" aria-hidden="true" />
    <aside
      v-if="isActive && step"
      :key="placement"
      class="tour-bar"
      :class="`is-${placement}`"
      role="region"
      :aria-label="$t('tour.label')"
    >
      <span v-if="tour.total > 1" class="tour-progress">
        {{ $t("tour.progress", { current: tour.index.value + 1, total: tour.total }) }}
      </span>
      <!-- A step that waits for you, as opposed to one that only explains. -->
      <span
        v-if="!confirming && isActionStep(step)"
        class="tour-action"
        role="img"
        :aria-label="$t('tour.action')"
        v-tooltip.top="$t('tour.action')"
      >
        <i class="mdi mdi-cursor-default-click-outline" aria-hidden="true" />
      </span>
      <div class="tour-copy" aria-live="polite">
        <template v-if="confirming">
          <strong>{{ $t("tour.exit-title") }}</strong>
          <span>{{ $t("tour.exit-body") }}</span>
        </template>
        <template v-else>
          <strong>{{ $t(`${prefix}.step-${step.id}-title`) }}</strong>
          <span>{{ $t(`${prefix}.step-${step.id}-body`) }}</span>
        </template>
      </div>
      <div class="tour-actions">
        <template v-if="confirming">
          <Button text :label="$t('tour.exit-cancel')" @click="confirming = false" />
          <Button severity="secondary" :label="$t('tour.exit-confirm')" @click="tour.stop()" />
        </template>
        <template v-else>
          <Button
            v-if="showsNext(step)"
            size="large"
            :label="isLast ? $t('tour.done') : $t('tour.next')"
            @click="tour.next()"
          />
          <button
            type="button"
            class="tour-close"
            :aria-label="$t('tour.skip')"
            v-tooltip.top="$t('tour.skip')"
            @click="confirming = true"
          >
            <i class="mdi mdi-close" aria-hidden="true" />
          </button>
        </template>
      </div>
    </aside>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import Button from "primevue/button";
import { anchorsSignature, hasAnchor } from "./anchors";
import { isActionStep, placementOf, showsNext, type Tour } from "./engine";
import { spotlight } from "./spotlight";

const props = defineProps<{ tour: Tour }>();

const route = useRoute();
const isActive = computed(() => props.tour.isActive.value);
const step = computed(() => props.tour.step.value);
const prefix = computed(() => props.tour.definition.i18n);
const isLast = computed(() => props.tour.index.value === props.tour.total - 1);
const confirming = ref(false);
const placement = computed(() => {
  const wanted = step.value ? placementOf(step.value) : "bottom";
  return wanted === "bottom" && crowded.value ? "top" : wanted;
});

watch(
  () => props.tour.index.value,
  () => (confirming.value = false),
);

// Follow the person: they may be on a later step already, or have undone an earlier one.
// Also when the tour moves on by itself: the next step may already be done (already on its page).
watch(
  () => [isActive.value, props.tour.index.value, route.path, anchorsSignature()],
  () => props.tour.sync({ path: route.path, has: hasAnchor }),
  { immediate: true, flush: "post" },
);

// The highlight is an overlay that follows the target, not an outline on it: nothing can clip it
// (a scrolling tab strip, a card), it takes the target's corner radius, and it glides between steps.
const RING_GAP = 5;
const RING_INSET = 4;
// Room the docked card needs at the bottom of the window.
const DOCK_HEIGHT = 120;
const DOCK_WIDTH = 800;
interface Hole {
  style: Record<string, string>;
  ring: boolean;
}
const hole = ref<Hole | null>(null);
// 'hole': the scrim has a cut-out around the target. 'full': nothing to point at (a welcome, or
// the target is not on screen yet). 'none': the target is in a dialog, which has its own mask.
const backdrop = ref<"hole" | "full" | "none">("none");
// Is the highlighted control where the docked card would be?
const crowded = ref(false);
let frame = 0;
const trackTarget = () => {
  const target = props.tour.target.value;
  const current = step.value;
  if (!isActive.value || !current) {
    hole.value = null;
    backdrop.value = "none";
    crowded.value = false;
    return;
  }
  if (!target) {
    hole.value = null;
    backdrop.value = "full";
    crowded.value = false;
    return;
  }
  const rect = target.getBoundingClientRect();
  // Only small targets are worth dodging; a whole page is under the card whichever side it takes.
  crowded.value =
    rect.height < window.innerHeight / 2 &&
    rect.bottom > window.innerHeight - DOCK_HEIGHT &&
    rect.right > window.innerWidth / 2 - DOCK_WIDTH / 2 &&
    rect.left < window.innerWidth / 2 + DOCK_WIDTH / 2;
  // A modal on top of the page has its own mask; a hole in ours would point at what it covers.
  if (target.closest(".p-dialog, [role='dialog']") || document.querySelector(".p-dialog-mask")) {
    hole.value = null;
    backdrop.value = "none";
  } else {
    backdrop.value = "hole";
    const radius = Number.parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
    // Stay inside the window: a target against an edge (the sidebar) must not lose its ring.
    const left = Math.max(rect.left - RING_GAP, RING_INSET);
    const top = Math.max(rect.top - RING_GAP, RING_INSET);
    const right = Math.min(rect.right + RING_GAP, window.innerWidth - RING_INSET);
    const bottom = Math.min(rect.bottom + RING_GAP, window.innerHeight - RING_INSET);
    const style = {
      left: `${left}px`,
      top: `${top}px`,
      width: `${right - left}px`,
      height: `${bottom - top}px`,
      borderRadius: `${radius + RING_GAP}px`,
    };
    const ring = current.ring !== false;
    const prev = hole.value;
    if (
      !prev ||
      prev.ring !== ring ||
      Object.keys(style).some((key) => prev.style[key] !== style[key as keyof typeof style])
    )
      hole.value = { style, ring };
  }
  frame = requestAnimationFrame(trackTarget);
};
const startTracking = () => {
  cancelAnimationFrame(frame);
  trackTarget();
};

let release: (() => void) | undefined;
const stopSpotlight = () => {
  release?.();
  release = undefined;
};
watch(
  () => [isActive.value, step.value, props.tour.target.value] as const,
  ([active, current, target]) => {
    stopSpotlight();
    if (active && current)
      release = spotlight(target, {
        interactive: isActionStep(current),
        ring: current.ring !== false,
      });
    startTracking();
  },
  { immediate: true, flush: "post" },
);
onBeforeUnmount(() => {
  stopSpotlight();
  cancelAnimationFrame(frame);
});
</script>

<style scoped lang="scss">
@keyframes tour-enter {
  from {
    opacity: 0;
    transform: var(--tour-base) translateY(10px) scale(0.98);
  }
}

.tour-bar {
  --tour-base: translateX(-50%);
  position: fixed;
  left: 50%;
  transform: var(--tour-base);
  animation: tour-enter 0.35s cubic-bezier(0.22, 1, 0.36, 1);
  // Above PrimeVue's modal masks, so the bar stays readable while a dialog is open.
  z-index: 3000;
  display: flex;
  align-items: center;
  gap: 1.25rem;
  width: min(880px, calc(100vw - 2rem));
  padding: 0.875rem 1rem 0.875rem 1.5rem;
  background: var(--pl-card);
  color: var(--p-text-color);
  border: 1px solid var(--pl-border);
  border-radius: calc(var(--pl-radius) + 4px);
  // An accent edge makes it the first thing the eye lands on, without a colour of its own.
  box-shadow:
    inset 5px 0 0 var(--pl-accent),
    0 18px 48px rgb(0 0 0 / 28%);
  font-size: 1.0625rem;
  line-height: 1.4;

  &.is-bottom {
    bottom: 0.625rem;
  }

  // The card hops up when the control it points at is under it.
  &.is-top {
    top: 0.625rem;
  }

  // A moment of its own: the welcome and the finale, big and in the middle of the window.
  &.is-center {
    --tour-base: translate(-50%, -50%);
    top: 50%;
    flex-direction: column;
    gap: 0.75rem;
    width: min(540px, calc(100vw - 2rem));
    padding: 2.25rem 2.5rem 2rem;
    text-align: center;
    font-size: 1rem;
    line-height: 1.55;
    box-shadow: 0 24px 64px rgb(0 0 0 / 28%);

    .tour-action {
      order: -1;
    }

    .tour-progress {
      font-size: 0.75rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .tour-copy strong {
      margin-bottom: 0.5rem;
      font-size: 1.625rem;
      line-height: 1.2;
      letter-spacing: -0.01em;
    }

    .tour-copy span {
      color: var(--pl-muted);
    }

    .tour-actions {
      margin-top: 0.75rem;
    }

    .tour-actions :deep(.p-button) {
      min-width: 8rem;
      padding: 0.7rem 1.5rem;
      font-size: 1rem;
    }

    .tour-close {
      position: absolute;
      top: 0.75rem;
      right: 0.75rem;
    }
  }
}

@keyframes tour-breathe {
  50% {
    opacity: 0.3;
  }
}

@keyframes tour-fade {
  from {
    opacity: 0;
  }
}

// Same dim everywhere the app is covered: no hole (welcome), or a hole around the target.
.tour-scrim {
  position: fixed;
  inset: 0;
  z-index: 950;
  pointer-events: none;
  background: var(--tour-scrim);
  animation: tour-fade 0.3s ease;
}

.tour-ring {
  position: fixed;
  // Over the page (whose own layers stay under 100) but under PrimeVue's popups (1000+) and
  // modal masks (1100+), so a dropdown opened from the highlighted control is never dimmed.
  // Never intercepts clicks (the app is inert, see spotlight.ts).
  z-index: 950;
  pointer-events: none;
  // The scrim is this box's own shadow, so the hole is exactly the target and follows it.
  box-shadow: 0 0 0 100vmax var(--tour-scrim);
  animation: tour-fade 0.3s ease;
  transition:
    left 0.35s cubic-bezier(0.22, 1, 0.36, 1),
    top 0.35s cubic-bezier(0.22, 1, 0.36, 1),
    width 0.35s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.35s cubic-bezier(0.22, 1, 0.36, 1),
    border-radius 0.35s cubic-bezier(0.22, 1, 0.36, 1);

  // A thin accent line, separated from the control by a paper-coloured gap, then a soft halo.
  &.has-ring {
    box-shadow:
      0 0 0 2px var(--pl-card),
      0 0 0 4px var(--pl-accent),
      0 0 0 100vmax var(--tour-scrim);
  }

  &.has-ring::after {
    content: "";
    position: absolute;
    inset: -4px;
    border-radius: inherit;
    box-shadow:
      0 0 0 6px color-mix(in srgb, var(--pl-accent) 8%, transparent),
      0 12px 32px color-mix(in srgb, var(--pl-accent) 18%, transparent);
    animation: tour-breathe 2.6s ease-in-out infinite;
  }
}

.tour-progress {
  flex: none;
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  background: var(--pl-sunken);
  color: var(--pl-muted);
  font-size: 0.8125rem;
  font-weight: 600;
  white-space: nowrap;
}

.tour-action {
  flex: none;
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
  background: var(--pl-accent);
  // The accent is the button colour: its text colour is the readable one on it.
  color: var(--p-primary-contrast-color, #fff);
  font-size: 1.25rem;
}

.tour-copy {
  flex: 1;
  min-width: 0;

  strong {
    display: block;
    font-size: 1.1875rem;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
}

.tour-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

@media (prefers-reduced-motion: reduce) {
  .tour-bar,
  .tour-scrim,
  .tour-ring,
  .tour-ring::after {
    transition: none;
    animation: none;
  }
}

.tour-close {
  border: 0;
  background: none;
  color: var(--pl-muted);
  cursor: pointer;
  padding: 0.5rem;
  font-size: 1.125rem;
  border-radius: var(--pl-radius-sm);

  &:hover {
    background: var(--pl-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--pl-focus);
  }
}
</style>

<style lang="scss">
// PrimeVue gives tooltips an inline z-index below the card's; they must always be on top.
.p-tooltip {
  z-index: 3100 !important;
}

// Everything but the spotlighted control is inert (see spotlight.ts) and sits under this scrim.
:root {
  --tour-scrim: rgb(15 23 42 / 55%);
}

:root.dark {
  --tour-scrim: rgb(0 0 0 / 62%);
}
</style>
