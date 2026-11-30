<template>
  <div class="page-shell">
    <main class="page-shell-body" :class="{ 'page-shell-fill': fill, 'page-shell-wide': wide }">
      <header class="page-shell-header">
        <div class="page-shell-heading">
          <p v-if="eyebrow" class="page-shell-eyebrow">{{ eyebrow }}</p>
          <h1>{{ title }}</h1>
          <p v-if="description" class="page-shell-description">{{ description }}</p>
        </div>
        <div v-if="$slots.actions" class="page-shell-actions">
          <slot name="actions" />
        </div>
      </header>
      <slot />
    </main>
  </div>
</template>

<script lang="ts" setup>
defineProps<{
  title: string;
  eyebrow?: string;
  description?: string;
  /** Let the content fill the remaining height (master-detail pages). */
  fill?: boolean;
  /** Use the full content width instead of the reading-width column. */
  wide?: boolean;
}>();
</script>

<style scoped>
.page-shell {
  width: 100%;
  height: 100%;
  overflow: auto;
}
.page-shell-body {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: min(100%, 1080px);
  min-height: 100%;
  margin: 0 auto;
  padding: 36px clamp(16px, 3vw, 40px) 64px;
}
.page-shell-wide {
  width: 100%;
}
.page-shell-fill {
  height: 100%;
  min-height: 0;
}
.page-shell-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  padding-bottom: 4px;
}
.page-shell-heading {
  min-width: 0;
}
.page-shell-heading h1 {
  margin: 0;
  color: var(--p-text-color);
  font-size: 1.6rem;
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
}
.page-shell-eyebrow {
  margin: 0 0 8px;
  color: var(--pl-accent);
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.page-shell-description {
  margin: 8px 0 0;
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
  line-height: 1.5;
}
.page-shell-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  flex: 0 0 auto;
}
@media (max-width: 640px) {
  .page-shell-body {
    gap: 20px;
    padding: 24px 16px 32px;
  }
  .page-shell-header {
    flex-direction: column;
    gap: 18px;
  }
  .page-shell-actions {
    width: 100%;
    justify-content: flex-start;
  }
}
</style>
