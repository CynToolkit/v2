<template>
  <button type="button" class="editor-picker-row pl-row-card">
    <EditorIconTile>
      <ServiceIcon :icon="icon" :fallback="fallbackIcon" />
    </EditorIconTile>
    <span class="editor-picker-copy">
      <strong>{{ label }}</strong>
      <small v-if="description">{{ description }}</small>
    </span>
    <i class="pi pi-chevron-right editor-picker-chevron" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import type { IconType } from "@pipelab/shared";
import ServiceIcon from "./ServiceIcon.vue";
import EditorIconTile from "./EditorIconTile.vue";

defineProps<{
  label: string;
  description?: string;
  icon?: IconType;
  fallbackIcon?: string;
}>();
</script>

<style scoped>
.editor-picker-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-width: 0;
  padding: 10px 12px;
  color: var(--p-text-color);
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.editor-picker-row:hover {
  background: color-mix(in srgb, var(--pl-hover), var(--pl-card));
}

.editor-picker-row:focus-visible {
  outline: 2px solid var(--pl-focus);
  outline-offset: -2px;
}

.editor-picker-copy {
  display: grid;
  gap: 3px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.editor-picker-copy strong {
  font-size: 0.875rem;
  font-weight: 600;
}

.editor-picker-copy small,
.editor-picker-chevron {
  color: var(--pl-muted);
  font-size: 0.75rem;
}
</style>
