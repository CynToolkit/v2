<template>
  <small class="step-progress" :title="progress.message">{{ progress.message }}</small>
</template>

<script setup lang="ts">
import type { StepProgressProps } from "./StepProgress.types";

defineProps<StepProgressProps>();
</script>

<style scoped>
.step-progress {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
