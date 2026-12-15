<template>
  <article class="editor-list-item pl-row-card">
    <EditorIconTile class="editor-list-item-icon">
      <slot name="icon" />
    </EditorIconTile>
    <component
      :is="actionsDisabled ? 'div' : RouterLink"
      class="editor-list-item-copy"
      :to="actionsDisabled ? undefined : to"
      :replace="actionsDisabled ? undefined : replace"
      :aria-label="actionsDisabled ? undefined : linkLabel"
    >
      <span class="editor-list-item-name" :title="name">{{ name }}</span>
      <span
        v-if="description || $slots.description"
        class="editor-list-item-description"
        :title="$slots.description ? undefined : description"
      >
        <slot name="description">{{ description }}</slot>
      </span>
    </component>
    <div class="editor-list-item-end">
      <slot name="metadata" />
      <div class="editor-list-item-actions">
        <slot name="actions" />
        <Button
          :label="$t('home.edit-short')"
          :aria-label="editLabel"
          v-tooltip.top="editLabel"
          icon="mdi mdi-pencil"
          text
          severity="secondary"
          size="small"
          :disabled="actionsDisabled"
          @click="$emit('edit')"
        />
        <Button
          :aria-label="menuLabel"
          aria-haspopup="menu"
          v-tooltip.top="menuLabel"
          icon="mdi mdi-dots-vertical"
          text
          severity="secondary"
          size="small"
          :disabled="actionsDisabled"
          @click="$emit('menu', $event)"
        />
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import Button from "primevue/button";
import EditorIconTile from "./EditorIconTile.vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";

defineProps<{
  name: string;
  description?: string;
  to: RouteLocationRaw;
  linkLabel: string;
  replace?: boolean;
  editLabel: string;
  menuLabel: string;
  actionsDisabled?: boolean;
}>();
defineEmits<{ edit: []; menu: [event: MouseEvent] }>();
</script>

<style scoped>
.editor-list-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px 12px 16px;
  transition:
    border-color 0.15s var(--pl-ease),
    box-shadow 0.2s var(--pl-ease);
}

.editor-list-item-icon {
  margin-inline-end: 14px;
}

.editor-list-item-copy {
  display: grid;
  flex: 1 1 0;
  gap: 4px;
  min-width: 0;
  margin-inline-end: 16px;
  color: inherit;
  text-decoration: none;
  border-radius: 6px;
  overflow-wrap: anywhere;
}

a.editor-list-item-copy::after {
  position: absolute;
  z-index: 1;
  inset: 0;
  border-radius: var(--pl-radius);
  content: "";
}

a.editor-list-item-copy:focus-visible {
  outline: none;
}

a.editor-list-item-copy:focus-visible::after {
  outline: 2px solid var(--pl-focus);
  outline-offset: 2px;
}

.editor-list-item-name {
  font-size: 0.92rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.35;
}

.editor-list-item-description {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  color: var(--p-text-muted-color);
  font-size: 0.8rem;
  line-height: 1.45;
}

.editor-list-item-end,
.editor-list-item-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.editor-list-item-end {
  max-width: 65%;
}

.editor-list-item-actions {
  flex-shrink: 0;
  gap: 4px;
}

.editor-list-item-actions > :deep(*) {
  position: relative;
  z-index: 2;
}

.editor-list-item-actions :deep(.p-button) {
  min-width: 44px;
  min-height: 44px;
}

.editor-list-item-actions :deep(a.p-button) {
  text-decoration: none;
}

@container editor-list (width < 560px) {
  .editor-list-item {
    flex-wrap: wrap;
    gap: 10px;
    padding: 12px;
  }

  .editor-list-item-icon,
  .editor-list-item-copy {
    margin-inline-end: 0;
  }

  .editor-list-item-end {
    flex-basis: 100%;
    max-width: 100%;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
  }

  .editor-list-item-actions {
    margin-inline-start: auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .editor-list-item {
    transition: none;
  }
}
</style>
