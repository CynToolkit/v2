<template>
  <nav
    v-tour="'runs-switch'"
    class="runs-switch"
    :aria-label="$t('workflow-layout.runs-and-artifacts')"
  >
    <RouterLink :to="base" :aria-current="active === 'runs' ? 'page' : undefined">{{
      $t("workflow-layout.runs")
    }}</RouterLink>
    <RouterLink
      :to="`/workflows/${flowId}/${projectId}/artifacts`"
      :aria-current="active === 'artifacts' ? 'page' : undefined"
    >
      {{ $t("workflow-layout.artifacts") }}
    </RouterLink>
  </nav>
</template>

<script setup lang="ts">
import { vTour } from "@renderer/tour";
import { computed } from "vue";
import type { WorkflowRunsSwitchProps } from "./WorkflowRunsSwitch.types";
import { RouterLink } from "vue-router";
import { useI18n } from "vue-i18n";

const props = defineProps<WorkflowRunsSwitchProps>();
const { t: $t } = useI18n();
const base = computed(() => `/workflows/${props.flowId}/${props.projectId}/runs`);
</script>

<style scoped>
.runs-switch {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  background: var(--pl-sunken);
  border-radius: 10px;
}
.runs-switch a {
  padding: 5px 14px;
  color: var(--pl-muted);
  border-radius: 8px;
  font-size: 0.85rem;
  font-weight: 500;
  text-decoration: none;
  transition:
    color 0.15s var(--pl-ease),
    background 0.15s var(--pl-ease);
}
.runs-switch a:hover {
  color: var(--p-text-color);
}
.runs-switch a[aria-current="page"] {
  color: var(--p-text-color);
  background: var(--p-content-background);
  box-shadow: var(--pl-shadow-xs);
  font-weight: 600;
}
.runs-switch a:focus-visible {
  outline: none;
  box-shadow: var(--pl-ring);
}
</style>
