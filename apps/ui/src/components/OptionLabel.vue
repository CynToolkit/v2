<template>
  <span class="option-label">
    <ServiceIcon v-if="option?.icon" :icon="option.icon" size="sm" />
    <span class="option-label-text">{{ option?.label ?? fallback }}</span>
  </span>
</template>

<script setup lang="ts">
import type { ReleaseFieldOption } from "@pipelab/shared";
import ServiceIcon from "./ServiceIcon.vue";

/** A picker option's label, with its icon in front when it has one. */
defineProps<{
  option?: Pick<ReleaseFieldOption, "label" | "icon">;
  /** Shown when there is no option, such as a saved value the list no longer offers. */
  fallback?: string;
}>();
</script>

<style scoped>
.option-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.option-label-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
