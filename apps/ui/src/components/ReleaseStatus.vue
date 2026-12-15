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
import type { ReleaseStatusKind, ReleaseStatusProps } from "./ReleaseStatus.types";

/**
 * Quiet readiness indicator: a dot for things that need work, nothing visible for "Ready", and
 * muted text for neutral states such as "Disabled". The text stays available to assistive tech.
 */
const props = defineProps<ReleaseStatusProps>();
const { t } = useI18n();

const LABEL_KEYS: Record<ReleaseStatusKind, string> = {
  ready: "app.ready",
  attention: "app.needs-attention",
  "output-required": "app.output-required",
  checking: "app.checking",
  disabled: "app.disabled",
  unavailable: "app.unavailable",
  "not-configured": "app.not-configured",
  "not-used": "app.not-used",
};

const kind = computed(() => {
  switch (props.status) {
    case "ready":
      return "ready";
    case "checking":
      return "checking";
    case "attention":
    case "output-required":
      return "problem";
    default:
      return "neutral";
  }
});
const translatedLabel = computed(() => props.label ?? t(LABEL_KEYS[props.status]));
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
