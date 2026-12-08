<template>
  <span class="editor-icon-tile" aria-hidden="true">
    <slot />
  </span>
</template>

<style scoped>
.editor-icon-tile {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
  border: 1px solid var(--pl-border);
  border-radius: 12px;
  color: var(--pl-accent);
  background: linear-gradient(
    145deg,
    var(--pl-card),
    color-mix(in srgb, var(--p-text-color) 5%, var(--pl-card))
  );
  box-shadow: var(--pl-shadow-xs);
  font-size: 20px;
}

.editor-icon-tile :slotted(img) {
  width: 24px;
  height: 24px;
  object-fit: contain;
}
</style>
