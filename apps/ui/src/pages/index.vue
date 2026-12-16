<template>
  <PageShell :title="activeProject?.name || $t('home.choose-project')">
    <template #actions>
      <Button
        :label="$t('home.new-workflow')"
        icon="mdi mdi-plus"
        severity="secondary"
        outlined
        :disabled="!isBrowser && (!filesReady || !agent.isReady.value || !activeProject)"
        @click="startWorkflowCreation"
      />
      <Button
        :label="$t('home.ship')"
        icon="mdi mdi-rocket-launch-outline"
        :disabled="!workflowShortcuts.length"
        aria-haspopup="menu"
        @click="onShipClick"
      />
    </template>

    <Message
      v-if="filesReady && appStore.runtimeStatus === 'error'"
      severity="warn"
      :closable="false"
      role="alert"
      class="dashboard-message"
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
      class="dashboard-message"
    >
      {{ $t("home.projects-unavailable") }}
      <Button
        :label="$t('home.retry')"
        text
        size="small"
        @click="fileStore.load(true).catch(notifyPersistenceError)"
      />
    </Message>

    <div class="overview-grid">
      <LoadingIndicator
        v-if="!filesReady && agent.isReady.value"
        :aria-label="$t('home.executions-waiting-project')"
      />
      <p v-else-if="!filesReady" class="empty-copy" role="status">
        {{ $t("home.project-overview-disconnected") }}
      </p>
      <Message
        v-else-if="!agent.isReady.value"
        severity="warn"
        :closable="false"
        role="status"
        class="dashboard-message"
      >
        {{ $t("home.executions-disconnected") }}
        <Button
          :label="$t('home.reconnect-engine')"
          text
          size="small"
          @click="agent.reconnect().catch(notifyPersistenceError)"
        />
      </Message>
      <div v-else-if="historyLoading" class="activity-state">
        <LoadingIndicator :aria-label="$t('home.loading-executions')" />
      </div>
      <div v-else-if="historyError" class="activity-state activity-error" role="alert">
        {{ $t("home.executions-unavailable") }}
        <Button :label="$t('home.retry')" text size="small" @click="loadRecentExecutions" />
      </div>
      <p v-else-if="!workflowCount" class="empty-copy">
        {{ $t("home.no-workflows-in-project") }}
      </p>
      <template v-else>
        <section
          v-tour="'dashboard-attention'"
          class="overview-card attention-card"
          :class="{ 'attention-clear': !attentionItems.length }"
          aria-labelledby="attention-title"
        >
          <h2 id="attention-title">
            {{ $t("home.needs-attention") }}
            <span v-if="attentionItems.length" class="count-badge">{{
              attentionItems.length
            }}</span>
          </h2>
          <p v-if="!attentionItems.length" class="all-good">
            <i class="mdi mdi-check-circle-outline" aria-hidden="true" />
            {{ $t("home.all-good") }}
          </p>
          <ul v-else class="attention-list">
            <li
              v-for="item in attentionItems"
              :key="item.key"
              class="attention-row"
              :class="`attention-${item.kind}`"
            >
              <i :class="attentionIcon(item.kind)" aria-hidden="true" />
              <div class="attention-text">
                <span class="attention-name">{{
                  item.kind === "broken" ? $t("home.attention-broken-name") : item.workflowName
                }}</span>
                <span class="attention-detail">
                  {{ attentionLabel(item) }}
                  <template v-if="item.detail">
                    ·
                    {{
                      item.kind === "partial"
                        ? $t("home.destinations-failed", { names: item.detail })
                        : item.detail
                    }}
                  </template>
                </span>
              </div>
              <div class="attention-actions">
                <Button
                  v-if="item.run"
                  :label="$t('home.retry')"
                  icon="mdi mdi-refresh"
                  size="small"
                  severity="secondary"
                  outlined
                  :aria-label="$t('home.ship-workflow-named', { name: item.workflowName })"
                  @click="
                    shipWorkflow({
                      id: item.workflowId,
                      projectId: selectedProjectId!,
                      name: item.workflowName,
                    })
                  "
                />
                <RouterLink v-if="item.run" class="text-link" :to="executionPath(item.run)">
                  {{ $t("home.view-run") }}
                </RouterLink>
                <RouterLink v-else class="text-link" to="/workflows">
                  {{ $t("home.view-workflows") }}
                </RouterLink>
              </div>
            </li>
          </ul>
        </section>

        <div class="stats-period">
          <Select
            v-model="statsPeriod"
            :options="statsPeriodOptions"
            option-label="label"
            option-value="value"
            size="small"
            :aria-label="$t('home.period-label')"
          />
        </div>
        <section
          v-tour="'dashboard-stats'"
          class="stat-grid"
          :aria-label="
            stats.allTime
              ? $t('home.stats-label-all')
              : $t('home.stats-label', { days: stats.periodDays })
          "
        >
          <article class="stat-tile">
            <h3>{{ $t("home.stat-success-rate") }}</h3>
            <p class="stat-value">
              {{ stats.successRate ? `${Math.round(stats.successRate.value)}%` : "—" }}
            </p>
            <p
              v-if="stats.successRate?.delta !== undefined"
              class="stat-delta"
              :class="deltaClass(stats.successRate.delta)"
            >
              {{ deltaArrow(stats.successRate.delta) }}
              {{ $t("home.stat-points", { value: Math.abs(Math.round(stats.successRate.delta)) }) }}
            </p>
            <p v-else class="stat-delta">{{ periodCaption }}</p>
          </article>
          <article class="stat-tile">
            <h3>{{ $t("home.stat-median-build") }}</h3>
            <p class="stat-value">
              {{ stats.medianDuration ? formatDuration(stats.medianDuration.value) : "—" }}
            </p>
            <p
              v-if="stats.medianDuration?.delta !== undefined"
              class="stat-delta"
              :class="deltaClass(-stats.medianDuration.delta)"
            >
              {{ deltaArrow(stats.medianDuration.delta) }}
              {{ formatDuration(Math.abs(stats.medianDuration.delta)) }}
            </p>
            <p v-else class="stat-delta">{{ periodCaption }}</p>
          </article>
          <article class="stat-tile">
            <h3>{{ $t("home.stat-runs") }}</h3>
            <p class="stat-value">{{ stats.totalRuns }}</p>
            <svg class="sparkline" viewBox="0 0 140 28" role="img" :aria-label="runsChartLabel">
              <rect
                v-for="(count, index) in stats.runsPerDay"
                :key="index"
                :x="index * barStep"
                :y="28 - barHeight(count)"
                :width="barStep * 0.7"
                :height="barHeight(count)"
                rx="1.5"
              />
            </svg>
          </article>
          <article class="stat-tile">
            <h3>{{ $t("home.stat-deliveries") }}</h3>
            <p class="stat-value">{{ stats.deliveries.completed }}</p>
            <p class="stat-delta" :class="{ 'delta-bad': stats.deliveries.failed }">
              {{ $t("home.stat-deliveries-failed", { count: stats.deliveries.failed }) }}
            </p>
          </article>
        </section>

        <section v-if="deployments.length" class="overview-card" aria-labelledby="live-title">
          <h2 id="live-title">{{ $t("home.live-title") }}</h2>
          <div class="live-groups">
            <div v-for="group in deploymentGroups" :key="group.workflowId" class="live-group">
              <RouterLink
                class="live-workflow"
                :to="`/workflows/${group.workflowId}/${selectedProjectId}`"
              >
                {{ group.workflowName }}
              </RouterLink>
              <div role="list">
                <div
                  v-for="row in group.rows"
                  :key="row.destinationId"
                  class="live-row"
                  role="listitem"
                >
                  <span class="live-destination">
                    <ServiceIcon
                      :icon="destinationIconFor(row.destinationId)"
                      fallback="mdi mdi-folder-upload-outline"
                      size="sm"
                    />
                    {{ row.destinationName }}
                  </span>
                  <span class="health-meta">
                    <template v-if="row.deployedAt">
                      <span v-if="row.version">{{ versionLabel(row.version) }} · </span>
                      <time :datetime="new Date(row.deployedAt).toISOString()">
                        {{ formatRelative(row.deployedAt) }}
                      </time>
                    </template>
                    <template v-else>{{ $t("home.live-never") }}</template>
                  </span>
                  <span v-if="row.lastAttemptFailed" class="live-warning">
                    <i class="mdi mdi-alert-outline" aria-hidden="true" />
                    {{ $t("home.live-failed-since") }}
                  </span>
                  <span v-else />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          v-tour="'dashboard-workflows'"
          class="overview-card"
          aria-labelledby="health-title"
        >
          <h2 id="health-title">{{ $t("home.workflows") }}</h2>
          <div class="health-list" role="list">
            <div v-for="row in health" :key="row.workflow.id" class="health-row" role="listitem">
              <RouterLink
                class="health-name"
                :to="`/workflows/${row.workflow.id}/${selectedProjectId}`"
                :aria-label="$t('home.open-workflow', { name: row.workflow.name })"
              >
                {{ row.workflow.name }}
              </RouterLink>
              <template v-if="row.lastRun">
                <span class="execution-status" :class="`status-${row.lastRun.status}`">
                  {{ statusLabel(row.lastRun.status) }}
                </span>
                <span class="health-meta">
                  <span v-if="row.lastRun.version">{{ versionLabel(row.lastRun.version) }} · </span>
                  <time :datetime="new Date(row.lastRun.startTime).toISOString()">
                    {{ formatRelative(row.lastRun.startTime) }}
                  </time>
                </span>
                <span
                  class="run-strip"
                  role="img"
                  :aria-label="$t('home.last-runs', { count: row.recent.length })"
                >
                  <span
                    v-for="(status, index) in row.recent"
                    :key="index"
                    class="run-pip"
                    :class="`status-${status}`"
                    :title="statusLabel(status)"
                  />
                </span>
                <RouterLink class="text-link" :to="executionPath(row.lastRun)">
                  {{ $t("home.view-run") }}
                </RouterLink>
              </template>
              <template v-else>
                <span class="health-meta never-run">{{ $t("home.never-run") }}</span>
                <Button
                  class="first-run-button"
                  :label="$t('home.run-first-time')"
                  size="small"
                  severity="secondary"
                  outlined
                  @click="
                    shipWorkflow({
                      id: row.workflow.id,
                      projectId: selectedProjectId!,
                      name: row.workflow.name,
                    })
                  "
                />
              </template>
            </div>
          </div>
        </section>
      </template>
    </div>
    <Menu ref="shipMenu" :model="shipMenuItems" popup />
    <ReleaseFlow
      v-if="dashboardShipWorkflow"
      :dashboard-mode="true"
      :dashboard-flow-id="dashboardShipWorkflow.id"
      :dashboard-project-id="dashboardShipWorkflow.projectId"
      @close-dashboard="dashboardShipWorkflow = undefined"
    />
  </PageShell>
</template>

<script setup lang="ts">
import LoadingIndicator from "../components/LoadingIndicator.vue";
import { vTour } from "@renderer/tour";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import { computed, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRouter, RouterLink } from "vue-router";
import { useI18n } from "vue-i18n";
import { useToast } from "primevue/usetoast";
import type Menu from "primevue/menu";
import type { BuildHistoryEntry, DashboardRun } from "@pipelab/shared";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { useAPI } from "@renderer/composables/api";
import { uiEnvironment } from "@renderer/composables/ui-runtime";
import ServiceIcon from "@renderer/components/ServiceIcon.vue";
import { useDestinationIcon } from "@renderer/composables/useDestinationIcon";
import { useAppStore } from "@renderer/store/app";
import { useFiles } from "@renderer/store/files";
import { partitionWorkflowLoads } from "./workflow-load-state";
import type { DashboardWorkflow } from "./index.types";
import Button from "primevue/button";
import Message from "primevue/message";
import Select from "primevue/select";
import ReleaseFlow from "./release-flow.vue";
import PageShell from "@renderer/components/PageShell.vue";
import {
  getAttentionItems,
  getDeployments,
  getOverviewStats,
  type OverviewPeriod,
  getWorkflowHealth,
} from "./dashboard-overview";
import type { AttentionItem, OverviewBrokenWorkflow } from "./dashboard-overview.types";

const router = useRouter();
const api = useAPI();
const toast = useToast();
const { t, locale } = useI18n();
const appStore = useAppStore();
const fileStore = useFiles();
const agent = useAgentAvailability();
const isBrowser = uiEnvironment === "browser";
const { files, selectedProjectId, error: projectLoadError } = storeToRefs(fileStore);
const filesReady = computed(() => fileStore.status === "ready");
const activeProject = computed(() =>
  files.value.projects.find((project) => project.id === selectedProjectId.value),
);
const projectWorkflows = computed(() =>
  (files.value.workflows ?? []).filter((workflow) => workflow.project === selectedProjectId.value),
);
const workflowCount = computed(() => projectWorkflows.value.length);
const workflowEntryVersion = computed(() =>
  projectWorkflows.value.map((workflow) => `${workflow.id}:${workflow.lastModified}`).join("|"),
);
const workflowShortcuts = ref<Array<DashboardWorkflow>>([]);
const dashboardShipWorkflow = ref<DashboardWorkflow>();
const workflowShortcutsLoading = ref(false);
let workflowShortcutRequest = 0;

// The dashboard reads its own record of runs, which deleting history does not shrink.
const projectRuns = ref<DashboardRun[]>([]);
const brokenWorkflows = ref<OverviewBrokenWorkflow[]>([]);
const statsNow = ref(Date.now());
const historyLoading = ref(false);
const historyError = ref("");
let historyRequest = 0;

// Dashboard data is ready once the run history and workflow shortcuts finished loading
// (including empty and error outcomes). Local data does not depend on the plan.
useRouteReadiness(
  computed(
    () => !agent.isReady.value || (!historyLoading.value && !workflowShortcutsLoading.value),
  ),
);

const notifyPersistenceError = (error: unknown) =>
  toast.add({
    severity: "error",
    summary: t("base.error"),
    detail: error instanceof Error ? error.message : String(error),
    life: 5000,
  });

const loadRecentExecutions = async () => {
  const request = ++historyRequest;
  const projectId = selectedProjectId.value;
  projectRuns.value = [];
  historyError.value = "";
  if (!projectId || !filesReady.value || !agent.isReady.value) {
    historyLoading.value = false;
    return;
  }

  historyLoading.value = true;
  try {
    const result = await api.execute("dashboard:get-runs", { projectId });
    if (request !== historyRequest) return;
    if (result.type === "error") throw new Error(result.ipcError);
    statsNow.value = Date.now();
    projectRuns.value = result.result.runs
      .filter((run) => run.projectId === projectId)
      .toSorted((a, b) => b.startTime - a.startTime);
  } catch (error) {
    if (request === historyRequest) historyError.value = String(error);
  } finally {
    if (request === historyRequest) historyLoading.value = false;
  }
};

watch([selectedProjectId, filesReady, agent.isReady], () => void loadRecentExecutions(), {
  immediate: true,
});

const deployments = computed(() => getDeployments(projectRuns.value, workflowShortcuts.value));
const deploymentGroups = computed(() => {
  const groups = new Map<
    string,
    { workflowId: string; workflowName: string; rows: typeof deployments.value }
  >();
  for (const row of deployments.value) {
    const group = groups.get(row.workflowId) ?? {
      workflowId: row.workflowId,
      workflowName: row.workflowName,
      rows: [],
    };
    group.rows.push(row);
    groups.set(row.workflowId, group);
  }
  return [...groups.values()];
});
const destinationIconFor = useDestinationIcon();
const attentionItems = computed(() =>
  getAttentionItems(projectRuns.value, workflowShortcuts.value, brokenWorkflows.value),
);
const statsPeriod = ref<OverviewPeriod>(14);
const statsPeriodOptions = computed(() => [
  ...[14, 30, 90, 365].map((days) => ({
    value: days,
    label: t("home.period-days", { days }),
  })),
  { value: "all" as const, label: t("home.period-all") },
]);
const stats = computed(() =>
  getOverviewStats(projectRuns.value, statsNow.value, statsPeriod.value),
);
const periodCaption = computed(() =>
  stats.value.allTime
    ? t("home.stat-all-time")
    : t("home.stat-days", { days: stats.value.periodDays }),
);
const runsChartLabel = computed(() =>
  stats.value.bucketDays > 1
    ? t("home.stat-runs-over-time", {
        days: stats.value.periodDays,
        bucket: stats.value.bucketDays,
      })
    : t("home.stat-runs-per-day", { days: stats.value.periodDays }),
);
/** Horizontal room for each bar in the 140-wide chart; 10 for the usual 14 bars. */
const barStep = computed(() => 140 / Math.max(14, stats.value.runsPerDay.length));
const health = computed(() => getWorkflowHealth(projectRuns.value, workflowShortcuts.value));
const attentionIcon = (kind: AttentionItem["kind"]) =>
  kind === "failed"
    ? "mdi mdi-close-circle-outline"
    : kind === "partial"
      ? "mdi mdi-alert-circle-outline"
      : "mdi mdi-file-alert-outline";
const attentionLabel = (item: AttentionItem) =>
  item.kind === "broken" ? t("home.attention-broken-hint") : t(`home.attention-${item.kind}`);
const versionLabel = (version: string) => (/^\d/.test(version) ? `v${version}` : version);
const deltaArrow = (delta: number) => (delta > 0 ? "▲" : delta < 0 ? "▼" : "•");
/** Positive means better, so callers pass a negated delta for "lower is better" metrics. */
const deltaClass = (better: number) => ({ "delta-good": better > 0, "delta-bad": better < 0 });
const barHeight = (count: number) => {
  const max = Math.max(1, ...stats.value.runsPerDay);
  return count ? Math.max(4, Math.round((count / max) * 28)) : 2;
};
const formatDuration = (ms: number) => {
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  return minutes ? `${minutes}m ${total % 60}s` : `${total}s`;
};
const shipMenu = ref<InstanceType<typeof Menu>>();
const shipMenuItems = computed(() =>
  workflowShortcuts.value.map((workflow) => ({
    label: workflow.name,
    command: () => shipWorkflow(workflow),
  })),
);
const onShipClick = (event: Event) => {
  const [only] = workflowShortcuts.value;
  if (workflowShortcuts.value.length === 1 && only) shipWorkflow(only);
  else shipMenu.value?.toggle(event);
};

const startWorkflowCreation = () => router.push({ path: "/workflows", query: { create: "new" } });
const shipWorkflow = (workflow: DashboardWorkflow) => {
  if (workflow.projectId !== selectedProjectId.value) return;
  if (!agent.isReady.value) {
    toast.add({
      severity: "warn",
      summary: t("home.ship-engine-required"),
      life: 5000,
    });
    return;
  }
  dashboardShipWorkflow.value = workflow;
};
watch(selectedProjectId, () => (dashboardShipWorkflow.value = undefined));
const executionPath = (run: DashboardRun) =>
  `/workflows/${run.workflowId}/${run.projectId}/runs/${run.id}`;
const statusLabel = (status: BuildHistoryEntry["status"]) => t(`home.run-status-${status}`);
const formatRelative = (timestamp: number) => {
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(locale.value, { numeric: "auto" });
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units)
    if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  return formatter.format(seconds, "second");
};

const loadWorkflowShortcuts = async () => {
  const request = ++workflowShortcutRequest;
  const projectId = selectedProjectId.value;
  if (!projectId) {
    workflowShortcuts.value = [];
    brokenWorkflows.value = [];
    workflowShortcutsLoading.value = false;
    return;
  }
  if (!filesReady.value || !agent.isReady.value) {
    if (workflowShortcuts.value.some((workflow) => workflow.projectId !== projectId))
      workflowShortcuts.value = [];
    workflowShortcutsLoading.value = false;
    return;
  }

  const entries = projectWorkflows.value;
  if (!entries.length) {
    workflowShortcuts.value = [];
    brokenWorkflows.value = [];
    workflowShortcutsLoading.value = false;
    return;
  }

  workflowShortcutsLoading.value = true;
  try {
    const results = await Promise.all(
      entries.map(async (workflow) => {
        try {
          return await api.execute("workflow:load", {
            workflowId: workflow.id,
            projectId: workflow.project,
          });
        } catch (error) {
          return {
            type: "error" as const,
            ipcError: error instanceof Error ? error.message : String(error),
          };
        }
      }),
    );
    if (
      request !== workflowShortcutRequest ||
      projectId !== selectedProjectId.value ||
      !filesReady.value ||
      !agent.isReady.value
    )
      return;

    const { loaded, broken } = partitionWorkflowLoads(entries, results);
    brokenWorkflows.value = broken;
    workflowShortcuts.value = loaded.map((workflow) => ({
      id: workflow.id,
      name: workflow.content.name,
      projectId: workflow.project,
    }));
  } finally {
    if (request === workflowShortcutRequest) workflowShortcutsLoading.value = false;
  }
};

watch(
  [selectedProjectId, filesReady, agent.isReady, workflowEntryVersion],
  () => void loadWorkflowShortcuts(),
  { immediate: true },
);
</script>

<style lang="scss" scoped>
.text-link {
  align-self: center;
  color: var(--pl-accent);
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
}

.dashboard-message {
  margin: -12px 0 0;
}

.overview-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}

.overview-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: 20px 22px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-card);
  box-shadow: var(--pl-shadow-xs);

  h2 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: 1rem;
    font-weight: 650;
  }
}

.empty-copy,
.activity-state {
  margin: 0;
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
  line-height: 1.5;
}

.activity-state {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 18px 0 4px;
}

.activity-error {
  color: var(--pl-danger);
}

/* ─── Needs attention ───────────────────────────────────── */
.attention-card:not(.attention-clear) {
  border-color: color-mix(in srgb, var(--pl-danger) 35%, var(--pl-border));
}

.count-badge {
  min-width: 20px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--pl-danger);
  color: #fff;
  font-size: 0.7rem;
  font-weight: 700;
  text-align: center;
}

.all-good {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--pl-ok);
  font-size: 0.875rem;
  font-weight: 600;
}

.attention-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.attention-row {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--pl-border);

  &:first-child {
    border-top: 0;
    padding-top: 4px;
  }

  > i {
    font-size: 18px;
  }
}

.attention-failed > i {
  color: var(--pl-danger);
}
.attention-partial > i {
  color: var(--pl-warn);
}
.attention-broken > i {
  color: var(--pl-muted);
}

.attention-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 2px;
}

.attention-name {
  font-size: 0.875rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.attention-detail {
  color: var(--p-text-muted-color);
  font-size: 0.78rem;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.attention-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* ─── Stat tiles ────────────────────────────────────────── */
.stats-period {
  display: flex;
  justify-content: flex-end;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.stat-tile {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 16px 18px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-card);
  box-shadow: var(--pl-shadow-xs);

  h3 {
    margin: 0;
    color: var(--p-text-muted-color);
    font-size: 0.75rem;
    font-weight: 600;
  }
}

.stat-value {
  margin: 0;
  font-size: 1.6rem;
  font-weight: 650;
  letter-spacing: -0.03em;
  line-height: 1.2;
}

.stat-delta {
  margin: 0;
  color: var(--p-text-muted-color);
  font-size: 0.75rem;
}

.delta-good {
  color: var(--pl-ok);
}
.delta-bad {
  color: var(--pl-danger);
}

.sparkline {
  width: 100%;
  height: 28px;
  margin-top: 2px;
  fill: var(--pl-accent);
  opacity: 0.85;
}

/* ─── Workflow health ───────────────────────────────────── */
.health-list {
  display: flex;
  flex-direction: column;
}

.health-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px 170px 96px 76px;
  align-items: center;
  gap: 14px;
  min-height: 52px;
  border-top: 1px solid var(--pl-border);
}

.health-name {
  min-width: 0;
  overflow: hidden;
  color: var(--p-text-color);
  font-size: 0.875rem;
  font-weight: 600;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;

  &:hover {
    color: var(--pl-accent);
  }

  &:focus-visible {
    outline: 2px solid var(--pl-focus);
    outline-offset: 2px;
  }
}

.health-meta {
  color: var(--p-text-muted-color);
  font-size: 0.78rem;
  white-space: nowrap;
}

.never-run {
  grid-column: 2 / 4;
}

.live-groups {
  display: grid;
  gap: 12px;
  margin-top: 8px;
}

.live-group {
  padding: 4px 16px 0;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-card);
}

.live-group .live-row:first-child {
  border-top: 0;
}

.live-group .live-row:last-child {
  min-height: 44px;
}

.live-workflow {
  padding-top: 8px;
  display: inline-block;
  margin-bottom: 4px;
  color: var(--p-text-color);
  font-weight: 700;
  text-decoration: none;
}

.live-workflow:hover {
  text-decoration: underline;
}

.live-row {
  display: grid;
  grid-template-columns: 200px 200px minmax(0, 1fr);
  align-items: center;
  gap: 14px;
  min-height: 48px;
  border-top: 1px solid var(--pl-border);
}

.live-destination {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.live-warning {
  color: var(--p-red-500);
  font-size: 0.8125rem;
}

@media (max-width: 1000px) {
  .live-row {
    grid-template-columns: 1fr 1fr;
    padding: 8px 0;
  }
}

.health-row > :last-child {
  justify-self: end;
}

.first-run-button {
  grid-column: 4 / 6;
  white-space: nowrap;
}

.run-strip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.run-pip {
  width: 8px;
  height: 18px;
  border-radius: 2px;
  background: var(--pl-status-color, var(--pl-muted));
}

.execution-status {
  justify-self: start;
  padding: 4px 8px;
  border: 1px solid color-mix(in srgb, currentColor 33%, transparent);
  border-radius: 999px;
  color: var(--pl-status-color, var(--pl-muted));
  background: color-mix(in srgb, currentColor 7%, transparent);
  font-size: 0.7rem;
  font-weight: 650;
  white-space: nowrap;
}

.page-shell :deep(.p-button:focus-visible) {
  outline: 2px solid var(--pl-focus);
  outline-offset: 2px;
}

@media (max-width: 1000px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .health-row {
    grid-template-columns: minmax(0, 1fr) auto auto;
    row-gap: 6px;
    padding: 10px 0;
  }
  .health-meta,
  .run-strip {
    grid-column: 1;
  }
  .never-run {
    grid-column: 1;
  }
}

@media (max-width: 640px) {
  .overview-card {
    padding: 16px;
  }
  .attention-row {
    grid-template-columns: 20px minmax(0, 1fr);
  }
  .attention-actions {
    grid-column: 2;
  }
}
</style>
