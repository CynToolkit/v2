<template>
  <div class="index">
    <PageShell :title="$t('home.workflows')">
      <template #actions>
        <Button
          v-tour="'new-workflow'"
          :label="$t('home.new-workflow')"
          icon="mdi mdi-plus"
          :disabled="!isBrowser && (!filesReady || !agent.isReady.value || !activeProjectId)"
          @click="openWorkflowWizard"
        />
      </template>
      <Message
        v-if="filesReady && appStore.runtimeStatus === 'error'"
        severity="warn"
        :closable="false"
        role="alert"
        class="workspace-message"
      >
        {{ $t("home.runtime-unavailable", { error: appStore.runtimeError || "" }) }}
        <Button
          :label="$t('home.retry-runtime')"
          text
          size="small"
          @click="appStore.loadRuntimeInfo().catch(notifyPersistenceError)"
        />
      </Message>
      <Message
        v-if="agent.isReady.value && !filesReady && projectLoadError"
        severity="error"
        :closable="false"
        role="alert"
        class="workspace-message"
      >
        {{ projectLoadError }}
        <Button
          :label="$t('home.retry')"
          text
          size="small"
          @click="reloadFiles(true).catch(notifyPersistenceError)"
        />
      </Message>

      <EditorList
        v-model="searchQuery"
        :aria-label="$t('home.your-workflows')"
        :search-label="$t('home.search-workflows')"
      >
        <!-- Loading State -->
        <div v-if="!filesReady && !agent.isReady.value" class="inline-state" role="status">
          {{ $t("home.workflows-disconnected") }}
        </div>
        <div v-else-if="!filesReady && projectLoadError" class="inline-state" role="status">
          {{ $t("home.projects-unavailable") }}
        </div>
        <div v-else-if="showInlineLoading" class="loading-state" aria-busy="true">
          <span class="visually-hidden" role="status">{{ $t("home.loading-workflows") }}</span>
          <div v-for="n in 3" :key="n" class="skeleton-row" aria-hidden="true">
            <Skeleton shape="circle" size="32px" class="mr-3" />
            <div class="flex-grow-1 mr-4">
              <Skeleton width="40%" class="mb-2" />
              <Skeleton width="60%" />
            </div>
            <Skeleton width="80px" class="mr-4" />
            <Skeleton shape="circle" size="32px" />
          </div>
        </div>

        <!-- Empty State (No Workflows) -->
        <div v-else-if="dashboardState === 'empty'" class="editor-list-empty">
          <i class="mdi mdi-folder-open-outline editor-list-empty-icon" aria-hidden="true"></i>
          <div class="editor-list-empty-title">
            {{ $t("home.no-workflows-in-project") }}
          </div>
          <p class="editor-list-empty-hint">{{ $t("home.no-workflows-hint") }}</p>
          <Button
            :label="$t('home.new-workflow')"
            icon="mdi mdi-rocket-launch-outline"
            :disabled="!isBrowser && (!filesReady || !agent.isReady.value || !activeProjectId)"
            @click="openWorkflowWizard"
          />
        </div>

        <!-- No Search Results -->
        <div v-else-if="dashboardState === 'search-empty'" class="editor-list-empty">
          <i class="mdi mdi-magnify-close editor-list-empty-icon" aria-hidden="true"></i>
          <div class="editor-list-empty-title">
            {{ $t("home.no-workflows-found", { query: searchQuery }) }}
          </div>
          <Button text severity="secondary" @click="searchQuery = ''">
            {{ $t("home.clear-search") }}
          </Button>
        </div>

        <div v-else class="editor-list-items" :aria-busy="isLoading">
          <EditorListItem
            v-for="flow in filteredWorkflowsEnhanced"
            :key="flow.id"
            class="workflow-row"
            :data-workflow-id="flow.id"
            :name="flow.content.name"
            :description="workflowRouteDescription(flow)"
            :to="workflowPath(flow.id)"
            :link-label="$t('home.open-workflow', { name: flow.content.name })"
            :edit-label="$t('home.edit-workflow-named', { name: flow.content.name })"
            :menu-label="$t('home.workflow-actions', { name: flow.content.name })"
            @edit="openWorkflow(flow.id)"
            @menu="toggleWorkflowMenu($event, flow)"
          >
            <template #icon>
              <img
                v-if="sourceIconImage(flow.content.source.provider)"
                :src="sourceIconImage(flow.content.source.provider)"
                alt=""
              />
              <i v-else :class="sourceIconClass(flow.content.source.provider)" />
            </template>
            <template #description>
              <span class="workflow-route" role="img" :aria-label="workflowRouteDescription(flow)">
                <span
                  class="workflow-route-icon"
                  v-tooltip.top="sourceLabel(flow.content.source.provider)"
                >
                  <ServiceIcon
                    :icon="sourceIcon(flow.content.source.provider)"
                    fallback="mdi mdi-rocket-launch-outline"
                    size="sm"
                  />
                </span>
                <i class="mdi mdi-arrow-right workflow-route-arrow" aria-hidden="true" />
                <span v-if="!workflowDestinations(flow).length" class="workflow-route-none">{{
                  $t("release-flow.no-destinations")
                }}</span>
                <span v-else class="workflow-route-stack">
                  <span
                    v-for="destination in workflowDestinations(flow)"
                    :key="destination.id"
                    class="workflow-route-icon"
                    v-tooltip.top="destination.tooltip"
                  >
                    <ServiceIcon
                      :icon="destinationIconFor(destination.id)"
                      fallback="mdi mdi-puzzle-outline"
                      size="sm"
                    />
                    <span v-if="destination.count > 1" class="workflow-route-count">{{
                      destination.count
                    }}</span>
                  </span>
                </span>
                <span v-if="workflowNotifications(flow).length" class="workflow-route-notify">
                  <i class="mdi mdi-bell-outline" aria-hidden="true" />
                  <span class="workflow-route-stack">
                    <span
                      v-for="notification in workflowNotifications(flow)"
                      :key="notification.id"
                      class="workflow-route-icon"
                      v-tooltip.top="notification.tooltip"
                    >
                      <ServiceIcon
                        :icon="destinationIconFor(notification.id, notification.icon)"
                        fallback="mdi mdi-bell-outline"
                        size="sm"
                      />
                      <span v-if="notification.count > 1" class="workflow-route-count">{{
                        notification.count
                      }}</span>
                    </span>
                  </span>
                </span>
              </span>
            </template>
            <template #metadata>
              <span v-if="flow.lastModified" class="workflow-updated">{{
                $t("home.updated", { date: formatLastModified(flow.lastModified) })
              }}</span>
            </template>
            <template #actions>
              <RouterLink
                class="workflow-runs-link p-button p-component p-button-text p-button-secondary p-button-sm"
                :to="workflowPath(flow.id, 'runs')"
                :aria-label="$t('home.view-workflow-runs', { name: flow.content.name })"
                v-tooltip.top="$t('home.view-workflow-runs', { name: flow.content.name })"
              >
                <i class="mdi mdi-history p-button-icon p-button-icon-left" aria-hidden="true" />
                <span class="p-button-label">{{ $t("home.runs") }}</span>
              </RouterLink>
            </template>
          </EditorListItem>
          <div
            v-for="broken in brokenWorkflows"
            :key="broken.id"
            class="workflow-row-error"
            role="alert"
          >
            <div class="workflow-error-copy">
              <strong>{{ $t("home.broken-workflow", { id: broken.id }) }}</strong>
              <span>{{ broken.error }}</span>
            </div>
            <Button
              :label="$t('home.retry')"
              text
              severity="secondary"
              :aria-label="$t('home.retry-loading-workflow', { id: broken.id })"
              @click="retryWorkflowLoad(broken.id)"
            />
          </div>
        </div>
      </EditorList>
    </PageShell>
    <Menu ref="workflowMenu" :model="workflowMenuItems" :popup="true" />
    <Dialog
      v-model:visible="isRenameVisible"
      modal
      :header="$t('home.rename-workflow')"
      :style="{ width: 'min(420px, 92vw)' }"
    >
      <form class="rename-form" @submit.prevent="submitRename">
        <label for="rename-workflow-input">{{ $t("home.workflow-name") }}</label>
        <InputText id="rename-workflow-input" v-model="renameValue" autofocus fluid />
        <div class="rename-actions">
          <Button
            type="button"
            :label="$t('base.cancel')"
            text
            severity="secondary"
            @click="isRenameVisible = false"
          />
          <Button
            type="submit"
            :label="$t('base.save')"
            :disabled="!canRename"
            :loading="isRenaming"
          />
        </div>
      </form>
    </Dialog>
    <ReleaseFlowWizard
      v-if="isWorkflowWizardVisible"
      v-model:visible="isWorkflowWizardVisible"
      :project-id="activeProjectId || ''"
      @create="createWorkflow"
    />
  </div>
</template>

<script setup lang="ts">
import { vTour } from "@renderer/tour";
import { computed, ref, watch, defineAsyncComponent } from "vue";
import { useToast } from "primevue/usetoast";
import { storeToRefs } from "pinia";
import type { IconType, ReleaseCatalog, ReleaseConfig } from "@pipelab/shared";
import { useRoute, useRouter, RouterLink } from "vue-router";
import { useAPI } from "@renderer/composables/api";
import { useFiles } from "@renderer/store/files";

import { useAppStore } from "@renderer/store/app";
import { useI18n } from "vue-i18n";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import { useConfirm } from "primevue/useconfirm";
import { loadWorkflowEntries, mergeWorkflowLoadState } from "./workflow-load-state";
import { readableProviderId } from "./workflow-presentation";
import { getDashboardDisplayState } from "./dashboard-state";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { uiEnvironment } from "@renderer/composables/ui-runtime";
import type { WorkflowsEnhanced } from "./workflows.types";
import Menu from "primevue/menu";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Skeleton from "primevue/skeleton";
import Message from "primevue/message";
import EditorList from "@renderer/components/EditorList.vue";
import EditorListItem from "@renderer/components/EditorListItem.vue";
import ServiceIcon from "@renderer/components/ServiceIcon.vue";
import { useDestinationIcon } from "@renderer/composables/useDestinationIcon";
import PageShell from "@renderer/components/PageShell.vue";
import type { BrokenWorkflow } from "./workflow-load-state.types";
import { formatDate } from "../utils/format-date";

const ReleaseFlowWizard = defineAsyncComponent(
  () => import("@renderer/components/ReleaseFlowWizard.vue"),
);

const router = useRouter();
const route = useRoute();
const api = useAPI();
const confirm = useConfirm();
const toast = useToast();
const appStore = useAppStore();
const agent = useAgentAvailability();
const isBrowser = uiEnvironment === "browser";

// Table data
const fileStore = useFiles();
const { files, selectedProjectId, error: projectLoadError } = storeToRefs(fileStore);
const { removeWorkflow, load: reloadFiles } = fileStore;
const catalog = ref<ReleaseCatalog>({
  buildTypes: [],
  sources: [],
  producers: [],
  destinations: [],
});

const workflowsEnhanced = ref<Array<WorkflowsEnhanced>>([]);
const brokenWorkflows = ref<Array<BrokenWorkflow>>([]);
let workflowLoadRevision = 0;
const isWorkflowWizardVisible = ref(false);

const searchQuery = ref("");

const formatLastModified = (dateStr?: string) => {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return t("home.just-now");
  if (diffMins < 60) return t("home.minutes-ago", { count: diffMins });
  if (diffHours < 24) return t("home.hours-ago", { count: diffHours });
  if (diffDays < 7) return t("home.days-ago", { count: diffDays });

  return formatDate(date);
};

const { t } = useI18n();
const notifyPersistenceError = (error: unknown) =>
  toast.add({
    severity: "error",
    summary: t("base.error"),
    detail: error instanceof Error ? error.message : String(error),
    life: 5000,
  });

const isLoading = ref(true);
// True once the first load attempt has settled; later refreshes only toggle isLoading.
const initialLoadSettled = ref(false);
let loadedProjectId: string | undefined;
const filesReady = computed(() => fileStore.status === "ready");
const showInlineLoading = computed(
  () =>
    agent.isReady.value &&
    !projectLoadError.value &&
    (!filesReady.value ||
      (isLoading.value && !workflowsEnhanced.value.length && !brokenWorkflows.value.length)),
);
// The startup screen waits for the first workflow load, but never for an offline or failed route.
useRouteReadiness(
  computed(
    () =>
      initialLoadSettled.value ||
      !agent.isReady.value ||
      fileStore.status === "error" ||
      !!projectLoadError.value,
  ),
);

const activeProjectId = computed(() => selectedProjectId.value);
const activeProject = computed(() =>
  activeProjectId.value
    ? files.value.projects.find((project) => project.id === activeProjectId.value)
    : undefined,
);

const workflows = computed(() =>
  activeProjectId.value
    ? (files.value.workflows || []).filter((flow) => flow.project === activeProjectId.value)
    : [],
);
const filteredWorkflowsEnhanced = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return !q
    ? workflowsEnhanced.value
    : workflowsEnhanced.value.filter(
        (flow) =>
          flow.content.name.toLowerCase().includes(q) ||
          (flow.content.description || "").toLowerCase().includes(q),
      );
});

const dashboardState = computed(() =>
  getDashboardDisplayState({
    workflows: workflowsEnhanced.value.length,
    brokenWorkflows: brokenWorkflows.value.length,
    filteredWorkflows: filteredWorkflowsEnhanced.value.length,
  }),
);

watch(
  [workflows, filesReady, agent.isReady],
  async ([entries, ready, connected]) => {
    if (!ready || !connected) {
      workflowLoadRevision++;
      isLoading.value = workflowsEnhanced.value.length === 0;
      return;
    }
    const revision = ++workflowLoadRevision;
    const requestedProjectId = activeProjectId.value;
    if (loadedProjectId !== requestedProjectId) {
      // Never show another project's workflows while this one loads.
      workflowsEnhanced.value = [];
      brokenWorkflows.value = [];
    }
    isLoading.value = true;
    const requestedEntries = entries.map((flow) => ({ ...flow }));
    try {
      const partitioned = await loadWorkflowEntries(
        requestedEntries,
        (flow) =>
          api.execute("workflow:load", {
            workflowId: flow.id,
            projectId: flow.project,
          }),
        () => revision === workflowLoadRevision && activeProjectId.value === requestedProjectId,
      );
      if (!partitioned) return;
      workflowsEnhanced.value = partitioned.loaded;
      brokenWorkflows.value = partitioned.broken;
      loadedProjectId = requestedProjectId;
    } catch (error) {
      if (revision !== workflowLoadRevision) return;
      workflowsEnhanced.value = [];
      brokenWorkflows.value = requestedEntries.map((flow) => ({
        id: flow.id,
        error: error instanceof Error ? error.message : String(error),
      }));
    } finally {
      if (revision === workflowLoadRevision) {
        isLoading.value = false;
        initialLoadSettled.value = true;
      }
    }
  },
  { immediate: true },
);

watch(
  agent.isReady,
  async (connected) => {
    if (!connected) return;
    try {
      const result = await api.execute("release:catalog:get");
      if (result.type === "success") catalog.value = result.result;
    } catch {
      // Provider IDs are rendered as readable names until catalog metadata loads.
    }
  },
  { immediate: true },
);

const openWorkflowWizard = () => {
  isWorkflowWizardVisible.value = true;
};
const createWorkflow = async (flow: ReleaseConfig) => {
  await fileStore.saveWorkflow(flow);
  await router.push(`/workflows/${flow.id}/${flow.project}`);
};
const openWorkflow = (id: string) => router.push(`/workflows/${id}/${activeProjectId.value}`);
const workflowPath = (id: string, suffix = "") =>
  `/workflows/${id}/${activeProjectId.value}${suffix ? `/${suffix}` : ""}`;
const retryWorkflowLoad = async (id: string) => {
  const projectId = activeProjectId.value;
  const revision = workflowLoadRevision;
  const entry = workflows.value.find((flow) => flow.id === id);
  if (!projectId || !entry || entry.project !== projectId) return;

  const update = await loadWorkflowEntries(
    [entry],
    (flow) => api.execute("workflow:load", { workflowId: flow.id, projectId }),
    () => activeProjectId.value === projectId && workflowLoadRevision === revision,
  );
  if (!update) return;
  const merged = mergeWorkflowLoadState(
    { loaded: workflowsEnhanced.value, broken: brokenWorkflows.value },
    update,
  );
  workflowsEnhanced.value = merged.loaded;
  brokenWorkflows.value = merged.broken;
};
const destinationIconFor = useDestinationIcon();
const sourceDefinition = (id: string) => catalog.value.sources.find((source) => source.id === id);
const sourceLabel = (id: string) => sourceDefinition(id)?.label || readableProviderId(id);
const destinationLabel = (destination: ReleaseConfig["destinations"][number]) =>
  catalog.value.destinations.find((item) => item.id === destination.provider)?.label ||
  readableProviderId(destination.provider);
// "Construct project → Folder ×2, Steam": repeated providers are counted, not repeated.
const workflowDestinations = (flow: (typeof workflowsEnhanced.value)[number]) => {
  const grouped = new Map<string, { id: string; label: string; count: number }>();
  for (const destination of flow.content.destinations) {
    const entry = grouped.get(destination.provider) ?? {
      id: destination.provider,
      label: destinationLabel(destination),
      count: 0,
    };
    entry.count += 1;
    grouped.set(destination.provider, entry);
  }
  return [...grouped.values()].map((entry) => ({
    ...entry,
    tooltip: entry.count > 1 ? `${entry.label} ×${entry.count}` : entry.label,
  }));
};
// Enabled notification channels, grouped by provider like destinations.
const workflowNotifications = (flow: (typeof workflowsEnhanced.value)[number]) => {
  const grouped = new Map<string, { id: string; label: string; icon?: IconType; count: number }>();
  for (const notification of flow.content.notifications ?? []) {
    if (!notification.enabled) continue;
    const definition = catalog.value.notifications?.find(
      (item) => item.id === notification.provider,
    );
    const entry = grouped.get(notification.provider) ?? {
      id: notification.provider,
      label: definition?.label || readableProviderId(notification.provider),
      icon: definition?.icon,
      count: 0,
    };
    entry.count += 1;
    grouped.set(notification.provider, entry);
  }
  return [...grouped.values()].map((entry) => ({
    ...entry,
    tooltip: entry.count > 1 ? `${entry.label} ×${entry.count}` : entry.label,
  }));
};
// The same route as text, for the accessible name: the row shows it as icons.
const notificationText = (flow: (typeof workflowsEnhanced.value)[number]) => {
  const notifications = workflowNotifications(flow);
  return notifications.length
    ? `; notifies ${notifications.map((notification) => notification.tooltip).join(", ")}`
    : "";
};
const workflowRouteDescription = (flow: (typeof workflowsEnhanced.value)[number]) =>
  `${sourceLabel(flow.content.source.provider)} → ${
    workflowDestinations(flow)
      .map((destination) => destination.tooltip)
      .join(", ") || "no destinations"
  }${notificationText(flow)}`;
const sourceIcon = (id: string) => {
  const catalogIcon = sourceDefinition(id)?.icon;
  if (catalogIcon?.type === "image") return catalogIcon;
  const providerIcon = appStore.providerDefinitions.find(
    (provider) => id === provider.packageName || id.startsWith(`${provider.packageName}/`),
  )?.icon;
  return providerIcon || catalogIcon;
};
const sourceIconImage = (id: string) => {
  const icon = sourceIcon(id);
  return icon?.type === "image" ? icon.image : undefined;
};
const sourceIconClass = (id: string) => {
  const icon = sourceIcon(id);
  if (icon?.type !== "icon") return "mdi mdi-rocket-launch-outline";
  if (icon.icon.includes("mdi ") || icon.icon.includes("pi ")) return icon.icon;
  if (icon.icon.startsWith("pi-")) return `pi ${icon.icon}`;
  return `mdi ${icon.icon}`;
};
const workflowMenu = ref();
const selectedWorkflowForMenu = ref<(typeof workflowsEnhanced.value)[number] | null>(null);

const toggleWorkflowMenu = (event: Event, flow: (typeof workflowsEnhanced.value)[number]) => {
  selectedWorkflowForMenu.value = flow;
  workflowMenu.value.toggle(event);
};

const deleteWorkflow = (id: string) => {
  const workflow = workflowsEnhanced.value.find((flow) => flow.id === id);
  if (!workflow) return;

  confirm.require({
    message: t("home.delete-workflow-confirmation"),
    header: t("home.delete-workflow"),
    icon: "pi pi-exclamation-triangle",
    rejectClass: "p-button-secondary p-button-outlined",
    acceptClass: "p-button-danger",
    accept: async () => {
      try {
        await removeWorkflow(id);
        workflowsEnhanced.value = workflowsEnhanced.value.filter((flow) => flow.id !== id);
      } catch (error) {
        notifyPersistenceError(error);
      }
    },
  });
};

const isRenameVisible = ref(false);
const isRenaming = ref(false);
const renameValue = ref("");
const renameTarget = ref<(typeof workflowsEnhanced.value)[number] | null>(null);
const canRename = computed(() => {
  const next = renameValue.value.trim();
  return !!next && next !== renameTarget.value?.content.name;
});
const openRename = (flow: (typeof workflowsEnhanced.value)[number]) => {
  renameTarget.value = flow;
  renameValue.value = flow.content.name;
  isRenameVisible.value = true;
};
const submitRename = async () => {
  const target = renameTarget.value;
  if (!target || !canRename.value || isRenaming.value) return;
  isRenaming.value = true;
  try {
    const name = renameValue.value.trim();
    await fileStore.saveWorkflow({ ...target.content, name });
    workflowsEnhanced.value = workflowsEnhanced.value.map((flow) =>
      flow.id === target.id ? { ...flow, content: { ...flow.content, name } } : flow,
    );
    isRenameVisible.value = false;
  } catch (error) {
    notifyPersistenceError(error);
  } finally {
    isRenaming.value = false;
  }
};

const workflowMenuItems = computed(() => [
  {
    label: t("home.rename-workflow"),
    icon: "mdi mdi-pencil-outline",
    command: () => {
      if (selectedWorkflowForMenu.value) openRename(selectedWorkflowForMenu.value);
    },
  },
  {
    label: t("base.delete"),
    icon: "mdi mdi-delete",
    class: "text-red-500",
    command: () => {
      if (selectedWorkflowForMenu.value) deleteWorkflow(selectedWorkflowForMenu.value.id);
    },
  },
]);

watch(
  [() => route.query.create, filesReady, agent.isReady, activeProjectId],
  ([create, ready, connected, projectId]) => {
    if (create !== "new" || (!isBrowser && (!ready || !connected || !projectId))) return;
    isWorkflowWizardVisible.value = true;
    void router.replace({ path: "/workflows" });
  },
  { immediate: true },
);
</script>

<style lang="scss" scoped>
/* ─── Release workspace shell ───────────────────────────── */
.index {
  width: 100%;
  height: 100%;
  overflow: auto;
}

.workspace-message {
  margin: -12px 0 0;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.rename-form {
  display: grid;
  gap: 8px;
}

.rename-form label {
  font-size: 0.8125rem;
  font-weight: 600;
}

.rename-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}

.workflow-route {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

/* Above the row link's overlay so the icons can be hovered; a click still reaches the link. */
.workflow-route-icon {
  position: relative;
  z-index: 2;
  display: inline-grid;
  place-items: center;
  width: 1.6rem;
  height: 1.6rem;
  border: 1px solid var(--pl-border);
  border-radius: 50%;
  background: var(--pl-card);
}

.workflow-route-arrow {
  color: var(--p-text-muted-color);
  font-size: 0.9rem;
}

.workflow-route-stack {
  display: inline-flex;
  align-items: center;
}

.workflow-route-stack .workflow-route-icon {
  box-shadow: 0 0 0 2px var(--pl-card);
}

.workflow-route-stack .workflow-route-icon + .workflow-route-icon {
  margin-inline-start: -8px;
}

.workflow-route-count {
  position: absolute;
  inset-block-end: -4px;
  inset-inline-end: -4px;
  min-width: 14px;
  padding: 0 3px;
  border-radius: 999px;
  color: var(--p-primary-contrast-color, #fff);
  background: var(--pl-accent);
  font-size: 0.625rem;
  font-weight: 700;
  line-height: 14px;
  text-align: center;
}

/* Notifications are a separate group: a divider, then the bell tight against its channels. */
.workflow-route-notify {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-inline-start: 4px;
  padding-inline-start: 10px;
  border-inline-start: 1px solid var(--pl-border);
  color: var(--p-text-muted-color);
  font-size: 0.9rem;
}

.workflow-route-none {
  font-style: italic;
}

.workflow-updated {
  font-size: 0.725rem;
  color: var(--p-text-muted-color);
  font-weight: 500;
  white-space: nowrap;
}

.workflow-row-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  color: var(--p-text-color);
  background: color-mix(in srgb, var(--p-red-500, #ef4444) 7%, var(--p-surface-0));
  border: 1px solid color-mix(in srgb, var(--p-red-500, #ef4444) 35%, var(--p-surface-200));
  border-radius: 8px;

  :root.dark & {
    background: color-mix(in srgb, var(--p-red-400, #f87171) 9%, var(--p-surface-900));
    border-color: color-mix(in srgb, var(--p-red-400, #f87171) 35%, var(--p-surface-800));
  }

  :deep(.p-button) {
    min-width: 44px;
    min-height: 44px;
    flex-shrink: 0;
  }
}

.workflow-error-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  font-size: 0.8rem;

  strong {
    font-weight: 600;
  }

  span {
    color: var(--p-text-muted-color);
    overflow-wrap: anywhere;
  }
}

.loading-state {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
}

.skeleton-row {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  background: var(--p-surface-0);
  border: 1px solid var(--p-surface-200);
  border-radius: 8px;

  :root.dark & {
    background: var(--p-surface-900);
    border-color: var(--p-surface-800);
  }
}

/* ─── Project Dialog ────────────────────────────────────── */
.project-dialog {
  :deep(.p-dialog-header) {
    padding: 16px 20px 8px;
    border-bottom: none;
  }

  :deep(.p-dialog-content) {
    padding: 8px 20px 20px;
  }
}

.dialog-title {
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  text-align: center;
  margin: 0;
  color: var(--p-text-color);
}

.new-project {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--p-text-color);
  letter-spacing: -0.01em;

  .optional {
    font-weight: 400;
    color: var(--p-text-muted-color);
    margin-left: 2px;
  }
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;

  :deep(.p-button) {
    padding: 6px 14px;
    font-size: 0.825rem;
  }
}

/* ─── Misc ──────────────────────────────────────────────── */
.icon-container {
  position: relative;
  display: inline-block;
}

.crown-icon {
  position: absolute;
  top: 0.1em;
  right: 0.1em;
  font-size: 0.6em;
  background-color: gold;
  border-radius: 50%;
  padding: 2px;
}

.header {
  font-size: 1.5rem;
  line-height: 2rem;
  margin: 16px 16px 32px 16px;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;

  .title {
    margin-left: 8px;
  }

  .button {
    display: flex;
    gap: 8px;
    flex-direction: row;
    height: 40px;
    font-weight: 500 !important;
  }
}

/* ─── Responsive workspace ─────────────────────────────── */
@media (max-width: 720px) {
  .workflow-row-error {
    align-items: flex-start;
    gap: 8px;
    padding: 10px;
  }
}
</style>
