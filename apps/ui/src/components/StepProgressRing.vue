<template>
  <svg
    class="step-progress-ring"
    viewBox="0 0 20 20"
    role="progressbar"
    :aria-label="progress.message"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent"
  >
    <circle class="ring-track" cx="10" cy="10" r="8" pathLength="100" />
    <circle
      class="ring-fill"
      cx="10"
      cy="10"
      r="8"
      pathLength="100"
      :stroke-dasharray="`${percent} 100`"
    />
  </svg>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { StepProgressRingProps } from "./StepProgressRing.types";

const props = defineProps<StepProgressRingProps>();

const percent = computed(() => props.progress.percent);
</script>

<style scoped>
.step-progress-ring {
  display: block;
  width: 16px;
  height: 16px;
  transform: rotate(-90deg);
}
.step-progress-ring circle {
  fill: none;
  stroke-width: 2.2;
}
.ring-track {
  stroke: var(--pl-sunken);
}
.ring-fill {
  stroke: var(--pl-info);
  stroke-linecap: round;
  transition: stroke-dasharray 0.3s ease;
}
@media (prefers-reduced-motion: reduce) {
  .ring-fill {
    transition: none;
  }
}
</style>
