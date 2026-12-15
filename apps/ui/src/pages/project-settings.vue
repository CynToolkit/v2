<template>
  <PageShell
    :title="$t('home.project-settings')"
    :eyebrow="project?.name"
    :description="$t('project-settings.description')"
  >
    <p v-if="!project" class="project-settings-empty">
      {{ $t("project-integrations.no-project") }}
    </p>
    <Tabs v-else value="integrations" class="project-settings-tabs">
      <TabList :pt="{ content: { 'aria-label': $t('project-settings.sections') } }">
        <Tab value="integrations">
          <i class="mdi mdi-puzzle-outline" aria-hidden="true" />
          {{ $t("project-integrations.title") }}
          <span
            v-if="needs.missing.value.length"
            class="tab-attention-dot"
            role="img"
            :aria-label="$t('project-integrations.attention')"
          />
        </Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="integrations">
          <IntegrationsPanel />
        </TabPanel>
      </TabPanels>
    </Tabs>
  </PageShell>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import Tabs from "primevue/tabs";
import TabList from "primevue/tablist";
import Tab from "primevue/tab";
import TabPanels from "primevue/tabpanels";
import TabPanel from "primevue/tabpanel";
import PageShell from "../components/PageShell.vue";
import IntegrationsPanel from "../components/IntegrationsPanel.vue";
import { useFiles } from "../store/files";
import { useProjectIntegrationNeeds } from "../composables/project-integration-needs";

// Settings of the project being edited. The app's own settings stay in the Settings dialog.
const fileStore = useFiles();
const { files, selectedProjectId } = storeToRefs(fileStore);
const needs = useProjectIntegrationNeeds();
const project = computed(() =>
  files.value.projects.find((candidate) => candidate.id === selectedProjectId.value),
);
</script>

<style scoped>
.project-settings-empty {
  color: var(--pl-muted);
}
/* Same tab look as the workflow pages. */
.project-settings-tabs {
  --p-tabs-tablist-background: var(--pl-page);
  --p-tabs-tablist-border-color: var(--pl-border);
  --p-tabs-tablist-border-width: 0 0 1px;
  --p-tabs-tabpanel-background: transparent;
  --p-tabs-tabpanel-padding: 20px 0 0;
  --p-tabs-tab-padding: 10px 14px;
  --p-tabs-tab-gap: 8px;
  --p-tabs-tab-font-size: 0.86rem;
  --p-tabs-tab-border-width: 0;
  --p-tabs-tab-margin: 0;
  --p-tabs-tab-background: transparent;
  --p-tabs-tab-color: var(--pl-muted);
  --p-tabs-tab-hover-background: var(--pl-hover);
  --p-tabs-tab-hover-color: var(--p-text-color);
  --p-tabs-tab-active-background: transparent;
  --p-tabs-tab-active-color: var(--p-text-color);
  --p-tabs-tab-focus-ring-color: var(--pl-focus);
  --p-tabs-tab-focus-ring-offset: -2px;
  --p-tabs-active-bar-background: var(--pl-accent);
  --p-tabs-active-bar-bottom: 0;
  --p-tabs-active-bar-height: 2px;
}
.project-settings-tabs :deep(.p-tab) {
  display: inline-flex;
  align-items: center;
  border-radius: var(--pl-radius-sm) var(--pl-radius-sm) 0 0;
  white-space: nowrap;
}
.tab-attention-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--p-orange-500, #f97316);
}
</style>
