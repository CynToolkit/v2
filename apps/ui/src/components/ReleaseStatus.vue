<template>
  <span
    v-if="kind === 'problem'"
    v-tooltip.top="detail || translatedLabel"
    class="release-status-dot"
    role="img"
    :aria-label="detail ? `${translatedLabel}: ${detail}` : translatedLabel"
  />
  <LoadingIndicator v-else-if="kind === 'checking'" :aria-label="translatedLabel" />
  <span v-else-if="kind === 'ready'" class="release-status-ready">{{ translatedLabel }}</span>
  <span v-else class="release-status-note">{{ translatedLabel }}</span>
</template>

<script setup lang="ts">
import LoadingIndicator from "./LoadingIndicator.vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { ReleaseStatusProps } from "./ReleaseStatus.types";

/**
 * Quiet readiness indicator: a dot for things that need work, nothing visible for "Ready", and
 * muted text for neutral states such as "Disabled". The label stays available to assistive tech.
 */
const props = defineProps<ReleaseStatusProps>();
const { t } = useI18n();
const kind = computed(() =>
  props.label === "Ready"
    ? "ready"
    : props.label === "Checking"
      ? "checking"
      : props.label === "Needs attention" || props.label === "Output required"
        ? "problem"
        : "neutral",
);
const translatedLabel = computed(() => {
  const keyByLabel: Record<string, string> = {
    Ready: "app.ready",
    "Needs attention": "app.needs-attention",
    "Output required": "app.output-required",
    Disabled: "app.disabled",
    Unavailable: "app.unavailable",
    "Not configured": "app.not-configured",
    Checking: "app.checking",
    "Not used": "app.not-used",
    "Ready to ship": "app.ready-to-ship",
  };
  const key = keyByLabel[props.label];
  return key ? t(key) : props.label;
});
</script>

<style scoped>
.release-status-dot {
  display: inline-block;
  flex: 0 0 auto;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--p-orange-500, #f97316);
}
.release-status-ready {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
.release-status-note {
  flex: 0 0 auto;
  color: var(--p-text-muted-color, var(--text-color-secondary));
  font-size: 0.7rem;
}
</style>
