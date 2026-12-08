<template>
  <span class="output-icon" aria-hidden="true">
    <img v-if="providerIconImage(icon)" :src="providerIconImage(icon)" alt="" />
    <i v-else :class="providerIconClass(icon, fallback ?? 'mdi mdi-package-variant-closed')" />
    <i v-if="badge" class="output-icon-os" :class="badge" />
  </span>
</template>

<script setup lang="ts">
import { providerIconClass, providerIconImage } from "../utils/provider-icons";
import type { OutputIconProps } from "./OutputIcon.types";

defineProps<OutputIconProps>();
</script>

<style scoped>
.output-icon {
  position: relative;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 38px;
  height: 38px;
  border: 1px solid var(--pl-border);
  border-radius: 11px;
  color: var(--pl-muted);
  background: var(--pl-card);
  font-size: 22px;
}

.output-icon > img {
  width: 24px;
  height: 24px;
  object-fit: contain;
}

.output-icon-os {
  position: absolute;
  right: -6px;
  bottom: -6px;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border: 1px solid var(--pl-border);
  border-radius: 50%;
  color: var(--p-text-color);
  background: var(--pl-card);
  box-shadow: var(--pl-shadow-xs);
  font-size: 13px;
}
</style>
