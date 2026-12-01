<template>
  <div class="workflow-page">
    <main class="artifacts-page" :aria-busy="loading">
      <header class="list-heading">
        <WorkflowRunsSwitch :flow-id="flowId" :project-id="projectId" active="artifacts" />
        <span v-if="!loading && !loadError" class="artifact-count">
          {{ artifacts.length }}
          {{
            $t(
              artifacts.length === 1
                ? "workflow-artifacts.artifact"
                : "workflow-artifacts.artifacts",
            )
          }}
        </span>
      </header>

      <Message v-if="loadError" severity="error" :closable="false" role="alert">
        <div class="state-copy">
          <strong>{{ $t("workflow-artifacts.load-error") }}</strong>
          <span>{{ loadError }}</span>
          <Button
            :label="$t('workflow-artifacts.retry')"
            text
            size="small"
            @click="loadArtifacts"
          />
        </div>
      </Message>
      <Message v-if="actionError" severity="error" :closable="false" role="alert">
        {{ actionError }}
      </Message>

      <p v-if="!agent.isReady.value && !artifacts.length" class="state-copy" role="status">
        {{ $t("workflow-artifacts.disconnected") }}
      </p>
      <div
        v-else-if="loading && !artifacts.length"
        class="artifact-skeleton"
        aria-busy="true"
        :aria-label="$t('workflow-artifacts.loading')"
      >
        <div v-for="n in 4" :key="n" class="skeleton-row"><span /><span /><span /></div>
      </div>
      <div
        v-else-if="!loading && !loadError && !artifacts.length"
        class="empty-state"
        role="status"
      >
        <i class="mdi mdi-package-variant-closed" aria-hidden="true" />
        <strong>{{ $t("workflow-artifacts.empty-title") }}</strong>
        <span>{{ $t("workflow-artifacts.empty-description") }}</span>
        <Button
          :label="$t('workflow-artifacts.view-runs')"
          icon="pi pi-arrow-right"
          text
          @click="viewRuns"
        />
      </div>
      <ul
        v-else-if="artifacts.length"
        class="artifact-list"
        :aria-label="$t('workflow-artifacts.aria-label')"
      >
        <li v-for="artifact in artifacts" :key="artifact.id" class="artifact-row">
          <div class="artifact-main">
            <i class="mdi mdi-package-variant artifact-icon" aria-hidden="true" />
            <div class="artifact-content">
              <strong class="artifact-name">{{ artifact.displayName }}</strong>
              <div class="artifact-metadata" :aria-label="$t('workflow-artifacts.details')">
                <span v-if="artifact.releaseVersion"
                  >{{ $t("workflow-artifacts.release") }} {{ artifact.releaseVersion }}</span
                >
                <span v-if="artifact.platform"
                  >{{ $t("workflow-artifacts.platform") }}: {{ artifact.platform }}</span
                >
                <span v-if="artifact.architecture"
                  >{{ $t("workflow-artifacts.architecture") }}: {{ artifact.architecture }}</span
                >
                <span v-if="artifact.format"
                  >{{ $t("workflow-artifacts.format") }}: {{ artifact.format }}</span
                >
                <span v-if="artifact.kind"
                  >{{ $t("workflow-artifacts.kind") }}: {{ artifact.kind }}</span
                >
                <span v-if="artifact.size !== undefined && artifact.size > 0">
                  {{ formatSize(artifact.size) }}
                </span>
              </div>
              <div class="artifact-provenance">
                <span>{{ formatDate(artifact.runDate) }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ artifact.runLabel }} · #{{ shortId(artifact.runId) }}</span>
                <Tag v-if="artifact.localPath" :value="$t('home.local')" severity="secondary" />
                <Tag v-if="artifact.hostedArtifactId" :value="$t('home.cloud')" severity="info" />
                <span v-if="!artifact.localPath && !artifact.hostedArtifactId">{{
                  $t("workflow-artifacts.unavailable")
                }}</span>
              </div>
            </div>
          </div>
          <div class="artifact-actions">
            <Button
              v-if="artifact.localPath"
              :label="$t('home.open')"
              icon="mdi mdi-folder-open-outline"
              text
              size="small"
              :aria-label="$t('workflow-artifacts.open', { name: artifact.displayName })"
              @click="openArtifact(artifact.localPath)"
            />
            <Button
              v-if="artifact.hostedArtifactId"
              :label="$t('cloud.download')"
              icon="mdi mdi-download"
              text
              size="small"
              :aria-label="$t('workflow-artifacts.download', { name: artifact.displayName })"
              @click="downloadArtifact(artifact.hostedArtifactId)"
            />
            <Button
              :label="$t('workflow-artifacts.view-run')"
              icon="mdi mdi-open-in-new"
              text
              size="small"
              :aria-label="
                $t('workflow-artifacts.view-run-label', {
                  id: shortId(artifact.runId),
                  name: artifact.displayName,
                })
              "
              @click="viewRun(artifact.runId)"
            />
          </div>
        </li>
      </ul>
    </main>
  </div>
</template>

<script setup lang="ts">
import { useWorkflowTab } from "../composables/workflow-header-state";
import WorkflowRunsSwitch from "@renderer/components/WorkflowRunsSwitch.vue";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import { computed, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Button from "primevue/button";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { useAPI } from "@renderer/composables/api";
import { aggregateWorkflowArtifacts } from "./workflow-artifacts-state";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { useI18n } from "vue-i18n";

const route = useRoute();
const { t } = useI18n();
useWorkflowTab(() => void loadArtifacts());
const router = useRouter();
const api = useAPI();
const agent = useAgentAvailability();
const flowId = computed(() => String(route.params.flowId || ""));
const projectId = computed(() => String(route.params.projectId || ""));
const basePath = computed(() => `/workflows/${flowId.value}/${projectId.value}`);
const artifacts = ref<ReturnType<typeof aggregateWorkflowArtifacts>>([]);
const loading = ref(true);
const loadError = ref("");
useRouteReadiness(computed(() => !agent.isReady.value || !loading.value));
const actionError = ref("");
const workflowName = ref("");
const workflowTitle = computed(
  () => workflowName.value || artifacts.value[0]?.workflowName || t("workflow-artifacts.workflow"),
);
let loadGeneration = 0;

const loadArtifacts = async () => {
  if (!agent.isReady.value) return;
  const generation = ++loadGeneration;
  const workflowId = flowId.value;
  const requestedProjectId = projectId.value;
  const isCurrentRequest = () =>
    generation === loadGeneration &&
    flowId.value === workflowId &&
    projectId.value === requestedProjectId;

  if (!artifacts.value.length) loading.value = true;
  loadError.value = "";
  actionError.value = "";
  void api
    .execute("workflow:load", { workflowId, projectId: requestedProjectId })
    .then((response) => {
      if (
        isCurrentRequest() &&
        response.type === "success" &&
        response.result.id === workflowId &&
        response.result.project === requestedProjectId
      )
        workflowName.value = response.result.name;
    })
    .catch(() => {});
  try {
    const response = await api.execute("build-history:get-all", {
      query: { workflowId, projectId: requestedProjectId },
    });
    if (!isCurrentRequest()) return;
    if (response.type === "error") throw new Error(response.ipcError);
    artifacts.value = aggregateWorkflowArtifacts(
      response.result.entries,
      workflowId,
      requestedProjectId,
    );
  } catch (cause) {
    if (isCurrentRequest())
      loadError.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    if (isCurrentRequest()) loading.value = false;
  }
};

const formatDate = (timestamp: number) =>
  new Date(timestamp).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const formatSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unit]}`;
};
const shortId = (id: string) => (id.length > 12 ? id.slice(0, 8) : id);
const viewRuns = () => router.push(`${basePath.value}/runs`);
const viewRun = (runId: string) => router.push(`${basePath.value}/runs/${runId}`);

const openArtifact = async (path: string) => {
  try {
    const response = await api.openPath(path);
    if (response.type === "error") actionError.value = response.ipcError;
  } catch (cause) {
    actionError.value = cause instanceof Error ? cause.message : String(cause);
  }
};

const downloadArtifact = async (hostedArtifactId: string) => {
  if (!agent.isReady.value) return;
  try {
    const response = await api.execute("pipelab-cloud:artifact-download-url", {
      hostedArtifactId,
    });
    if (response.type === "error") {
      actionError.value = response.ipcError;
      return;
    }
    const link = document.createElement("a");
    link.href = response.result.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
  } catch (cause) {
    actionError.value = cause instanceof Error ? cause.message : String(cause);
  }
};

watch([flowId, projectId], () => {
  artifacts.value = [];
  workflowName.value = "";
  if (agent.isReady.value) void loadArtifacts();
  else loading.value = true;
});
watch(
  agent.isReady,
  (ready) => {
    if (ready) void loadArtifacts();
    else {
      loadGeneration++;
      if (!artifacts.value.length) loading.value = true;
    }
  },
  { immediate: true },
);
onUnmounted(() => {
  loadGeneration++;
});
</script>

<style scoped>
.artifacts-page {
  container: artifact-history / inline-size;
  color: var(--p-text-color);
}
.list-heading {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}
.list-heading h2 {
  margin: 0;
  font-size: 1.15rem;
}
.list-heading p {
  margin: 4px 0 0;
  color: var(--pl-muted);
  font-size: 0.8rem;
}
.artifact-count {
  color: var(--pl-muted);
  font-size: 0.8rem;
}
.state-copy {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
}
.state-copy span {
  flex-basis: 100%;
}
.artifact-list {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.artifact-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-width: 0;
  padding: 14px 16px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);
  background: var(--pl-card);
}
.artifact-main {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}
.artifact-icon {
  flex: 0 0 auto;
  margin-top: 2px;
  color: var(--pl-muted);
  font-size: 1.15rem;
}
.artifact-content {
  display: grid;
  gap: 7px;
  min-width: 0;
}
.artifact-name {
  overflow-wrap: anywhere;
}
.artifact-metadata,
.artifact-provenance {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  color: var(--pl-muted);
  font-size: 0.78rem;
}
.artifact-provenance :deep(.p-tag) {
  font-size: 0.68rem;
}
.artifact-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: 0 0 auto;
  flex-wrap: wrap;
  gap: 2px;
}
.artifact-skeleton {
  display: grid;
  gap: 8px;
}
.skeleton-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 24%) minmax(0, 16%);
  align-items: center;
  gap: 16px;
  height: 66px;
  padding: 12px 16px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);
}
.skeleton-row span {
  height: 10px;
  border-radius: 4px;
  background: var(--pl-skeleton);
}
.skeleton-row span:first-child {
  max-width: 320px;
}
.empty-state {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 56px 16px;
  border: 1px dashed var(--pl-border-strong);
  border-radius: var(--pl-radius);
  background: var(--pl-sunken);
  color: var(--pl-muted);
  text-align: center;
}
.empty-state > i {
  font-size: 1.75rem;
}
.empty-state strong {
  color: var(--p-text-color);
}
@container artifact-history (width < 600px) {
  .artifact-row {
    align-items: flex-start;
    flex-direction: column;
  }
  .artifact-actions {
    justify-content: flex-start;
    padding-left: 28px;
  }
}
@container artifact-history (width < 380px) {
  .list-heading {
    align-items: flex-start;
    flex-direction: column;
  }
  .artifact-row {
    padding: 12px;
  }
  .artifact-actions {
    padding-left: 0;
  }
}
</style>
