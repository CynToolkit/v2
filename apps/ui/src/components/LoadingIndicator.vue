<template>
  <span class="loading-indicator" role="status">
    <i class="pi pi-spin pi-spinner" aria-hidden="true" />
  </span>
</template>

<style scoped>
.loading-indicator {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  color: var(--pl-muted);
  vertical-align: middle;
}

@media (prefers-reduced-motion: reduce) {
  .loading-indicator i {
    animation: none;
  }
}
</style>
