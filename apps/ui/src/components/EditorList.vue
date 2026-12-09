<template>
  <section class="editor-list">
    <IconField class="editor-list-search">
      <InputIcon class="pi pi-search" />
      <InputText
        v-model="search"
        :aria-label="searchLabel"
        :placeholder="searchPlaceholder ?? searchLabel"
        size="small"
      />
    </IconField>
    <slot />
  </section>
</template>

<script setup lang="ts">
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";

defineProps<{ searchLabel: string; searchPlaceholder?: string }>();
const search = defineModel<string>({ required: true });
</script>

<style scoped>
.editor-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
  container: editor-list / inline-size;
}

.editor-list-search {
  width: min(230px, 100%);
}

@container editor-list (width < 560px) {
  .editor-list-search {
    width: 100%;
  }
}

.editor-list-search :deep(.p-inputtext) {
  width: 100%;
}

.editor-list-search :deep(.p-inputtext:focus-visible) {
  outline: 2px solid var(--pl-focus);
  outline-offset: 2px;
}

.editor-list :deep(.editor-list-items) {
  display: grid;
  align-content: start;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.editor-list :deep(.editor-list-empty) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 64px 24px;
  border: 1px dashed var(--pl-border-strong);
  border-radius: var(--pl-radius);
  background: var(--pl-sunken);
  color: var(--p-text-muted-color);
  text-align: center;
}

.editor-list :deep(.editor-list-empty-icon) {
  font-size: 2rem;
  opacity: 0.6;
}

.editor-list :deep(.editor-list-empty-title) {
  font-size: 1.1rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.editor-list :deep(.editor-list-empty-hint) {
  max-width: 420px;
  margin: -8px 0 4px;
  font-size: 0.875rem;
  line-height: 1.5;
}
</style>
