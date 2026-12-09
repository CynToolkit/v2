<template>
  <div class="workflow-page">
    <Teleport v-if="actionsTarget" :to="actionsTarget">
      <LoadingIndicator
        v-if="flow && saveState === 'saving'"
        :aria-label="$t('workflow-settings.saving')"
      />
      <span v-else-if="flow" class="autosave-state" :class="`state-${saveState}`">
        <i
          :class="saveState === 'error' ? 'pi pi-exclamation-circle' : 'pi pi-check-circle'"
          aria-hidden="true"
        />
        {{
          $t(saveState === "error" ? "workflow-settings.save-failed" : "workflow-settings.saved")
        }}
      </span>
      <Button
        v-if="saveState === 'error'"
        :label="$t('workflow-settings.retry-save')"
        text
        size="small"
        @click="workflowDoc.save().catch(() => {})"
      />
    </Teleport>

    <main class="settings-page" :aria-busy="!flow && !loadError && agent.isReady.value">
      <Message v-if="loadError" severity="error" role="alert">
        <div class="state-copy">
          <strong>{{ $t("workflow-settings.load-title") }}</strong>
          <span>{{ loadError }}</span>
          <Button :label="$t('home.retry')" text size="small" @click="workflowDoc.load()" />
        </div>
      </Message>
      <p v-else-if="agent.status.value === 'offline'" class="inline-state" role="status">
        {{ $t("release-flow.engine-disconnected") }}
      </p>
      <LoadingIndicator v-else-if="!flow" :aria-label="$t('workflow-settings.loading')" />
      <Message v-if="saveError" severity="error" role="alert">{{ saveError }}</Message>

      <div v-if="flow" class="settings-layout">
        <nav class="settings-tabs" role="tablist" aria-orientation="vertical">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            :id="`settings-tab-${tab.id}`"
            type="button"
            role="tab"
            class="settings-tab"
            :aria-selected="activeTab === tab.id"
            :aria-controls="`settings-panel-${tab.id}`"
            :tabindex="activeTab === tab.id ? 0 : -1"
            @click="activeTab = tab.id"
            @keydown="onTabKeydown"
          >
            <i :class="tab.icon" aria-hidden="true" />{{ tab.label }}
          </button>
        </nav>

        <section
          :id="`settings-panel-${activeTab}`"
          class="settings-panel"
          role="tabpanel"
          :aria-labelledby="`settings-tab-${activeTab}`"
        >
          <template v-if="activeTab === 'general'">
            <h2>{{ $t("settings.tabs.general") }}</h2>
            <label class="check-row">
              <Checkbox
                binary
                :model-value="flow.continueOnError === false"
                input-id="stop-on-first-failure"
                @update:model-value="flow.continueOnError = !$event"
              />
              <span>{{ $t("workflow-settings.stop-on-first-failure") }}</span>
            </label>
            <label class="check-row">
              <Checkbox
                binary
                :model-value="flow.settings?.holdUploadsForHooks === true"
                input-id="hold-uploads-for-hooks"
                @update:model-value="setSetting('holdUploadsForHooks', $event)"
              />
              <span>{{ $t("workflow-settings.hold-uploads-for-hooks") }}</span>
            </label>
            <label class="check-row">
              <Checkbox
                binary
                :model-value="flow.settings?.checkDestinations !== false"
                input-id="check-destinations"
                @update:model-value="setSetting('checkDestinations', $event)"
              />
              <span>{{ $t("workflow-settings.check-destinations") }}</span>
            </label>
            <label class="check-row">
              <Checkbox
                binary
                :model-value="flow.settings?.keepFailedArtifacts !== false"
                input-id="keep-failed-artifacts"
                @update:model-value="setSetting('keepFailedArtifacts', $event)"
              />
              <span>{{ $t("workflow-settings.keep-failed-artifacts") }}</span>
            </label>
            <label class="check-row">
              <Checkbox
                binary
                :model-value="flow.settings?.prefillVersionFromSource !== false"
                input-id="prefill-version-from-source"
                @update:model-value="setSetting('prefillVersionFromSource', $event)"
              />
              <span>Prefill the release version from the project source</span>
            </label>
          </template>

          <template v-else-if="activeTab === 'retention'">
            <h2>{{ $t("workflow-settings.retention") }}</h2>
            <fieldset v-for="group in retentionGroups" :key="group.title" class="rule-group">
              <legend>{{ group.title }}</legend>
              <div v-for="rule in group.rules" :key="rule.id" class="rule-row">
                <Checkbox
                  binary
                  :model-value="rule.get() !== undefined"
                  :input-id="`retention-${rule.id}`"
                  @update:model-value="rule.set($event ? rule.default : undefined)"
                />
                <label :for="`retention-${rule.id}`">{{ rule.before }}</label>
                <InputNumber
                  class="rule-number"
                  :model-value="rule.get() ?? null"
                  :disabled="rule.get() === undefined"
                  :min="1"
                  :use-grouping="false"
                  show-buttons
                  button-layout="horizontal"
                  :aria-label="
                    $t('workflow-settings.rule-input', { rule: `${rule.before} ${rule.unit}` })
                  "
                  @update:model-value="rule.set($event ?? undefined)"
                />
                <span class="rule-unit">{{ rule.unit }}</span>
              </div>
            </fieldset>
            <fieldset class="rule-group">
              <legend>{{ $t("workflow-settings.protection") }}</legend>
              <label class="check-row">
                <Checkbox
                  binary
                  :model-value="flow.settings?.retention?.keepLatestSuccessful !== false"
                  input-id="retention-keep-latest"
                  @update:model-value="setKeepLatestSuccessful($event)"
                />
                <span>{{ $t("workflow-settings.always-keep-latest") }}</span>
              </label>
            </fieldset>
            <section
              class="retention-preview"
              aria-live="polite"
              :aria-label="$t('workflow-settings.retention-preview')"
            >
              <div class="preview-heading">
                <h3>{{ $t("workflow-settings.preview") }}</h3>
                <Button
                  :label="$t('workflow-settings.apply-now')"
                  icon="pi pi-trash"
                  size="small"
                  severity="danger"
                  outlined
                  :disabled="!canApplyRetention"
                  :loading="applying"
                  @click="confirmApplyRetention"
                />
              </div>
              <Message v-if="applyResult" severity="success" role="status" :closable="false">{{
                applyResult
              }}</Message>
              <Message v-if="applyError" severity="error" role="alert">{{ applyError }}</Message>
              <LoadingIndicator
                v-if="!historyLoaded"
                :aria-label="$t('workflow-settings.loading-runs')"
              />
              <template v-else>
                <p class="preview-summary">{{ previewSummary }}</p>
                <ul v-if="preview.rows.length" class="preview-list">
                  <li v-for="row in shownPreviewRows" :key="row.entry.id" class="preview-row">
                    <i :class="previewIcon(row.action)" aria-hidden="true" />
                    <span class="preview-run">{{ runLabel(row.entry) }}</span>
                    <span class="preview-meta">{{ runDate(row.entry) }}</span>
                    <span class="preview-tag" :class="`tag-${row.action}`">{{
                      previewAction(row.action)
                    }}</span>
                  </li>
                  <li v-if="hiddenPreviewRows" class="preview-more">
                    {{ $t("workflow-settings.more", { count: hiddenPreviewRows }) }}
                  </li>
                </ul>
              </template>
            </section>
          </template>

          <template v-else>
            <h2>{{ $t("workflow-settings.notifications") }}</h2>
            <label class="check-row">
              <Checkbox
                binary
                :model-value="flow.settings?.notifications?.onSuccess !== false"
                input-id="notify-success"
                @update:model-value="setNotification('onSuccess', $event)"
              />
              <span>{{ $t("workflow-settings.notification-success") }}</span>
            </label>
            <label class="check-row">
              <Checkbox
                binary
                :model-value="flow.settings?.notifications?.onFailure !== false"
                input-id="notify-failure"
                @update:model-value="setNotification('onFailure', $event)"
              />
              <span>{{ $t("workflow-settings.notification-failure") }}</span>
            </label>
            <Message v-if="notificationsBlocked" severity="warn" role="status">
              {{ $t("workflow-settings.notifications-blocked") }}
            </Message>
          </template>
        </section>
      </div>
    </main>
  </div>
  <ConfirmDialog group="retention-apply" />
</template>

<script setup lang="ts">
import LoadingIndicator from "../components/LoadingIndicator.vue";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useConfirm } from "primevue/useconfirm";
import type { BuildHistoryEntry, ReleaseWorkflowSettings } from "@pipelab/shared";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { useAPI } from "../composables/api";
import { useWorkflowTab } from "../composables/workflow-header-state";
import { useWorkflowDocument } from "../composables/useWorkflowDocument";
import { requestNotificationPermission } from "../utils/run-notifications";
import { retentionPreview, type RetentionPreviewRow } from "./workflow-retention-preview";
import type { RetentionGroup } from "./workflow-settings.types";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import ConfirmDialog from "primevue/confirmdialog";
import InputNumber from "primevue/inputnumber";
import Message from "primevue/message";
import type { ReleaseRetentionLimits } from "@pipelab/shared";

const route = useRoute();
const { t, locale } = useI18n();
const actionsTarget = useWorkflowTab(() => {
  void workflowDoc.sync();
  void loadHistory();
});
const api = useAPI();
const agent = useAgentAvailability();
const confirm = useConfirm();
const flowId = computed(() => String(route.params.flowId));
const projectId = computed(() => String(route.params.projectId));

const tabs = computed(
  () =>
    [
      { id: "general", label: t("settings.tabs.general"), icon: "mdi mdi-tune" },
      {
        id: "retention",
        label: t("workflow-settings.retention"),
        icon: "mdi mdi-database-clock-outline",
      },
      {
        id: "notifications",
        label: t("workflow-settings.notifications"),
        icon: "mdi mdi-bell-outline",
      },
    ] as const,
);
type TabId = (typeof tabs.value)[number]["id"];
const activeTab = ref<TabId>("general");
const onTabKeydown = (event: KeyboardEvent) => {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const index = tabs.value.findIndex((tab) => tab.id === activeTab.value);
  activeTab.value = tabs.value[(index + step + tabs.value.length) % tabs.value.length]!.id;
  void nextTick(() => document.getElementById(`settings-tab-${activeTab.value}`)?.focus());
};

// The workflow is shared with every tab; this page only edits it.
const workflowDoc = useWorkflowDocument({ flowId, projectId });
const { flow, loadError, saveError, saveState } = workflowDoc;
const notificationsBlocked = ref(false);

useRouteReadiness(computed(() => !agent.isReady.value || !!flow.value || !!loadError.value));

const settings = (): ReleaseWorkflowSettings => (flow.value!.settings ??= {});
const setSetting = (
  key:
    | "checkDestinations"
    | "keepFailedArtifacts"
    | "prefillVersionFromSource"
    | "holdUploadsForHooks",
  value: boolean,
) => {
  settings()[key] = value;
};
type RuleGroup = "history" | "artifacts";
const retention = () => flow.value?.settings?.retention;
const setGroupRule = (group: RuleGroup, key: "maxRuns" | "maxAgeDays", value?: number) => {
  const policy = { ...settings().retention };
  const rules: ReleaseRetentionLimits = { ...policy[group] };
  if (value === undefined) delete rules[key];
  else rules[key] = value;
  if (Object.keys(rules).length) policy[group] = rules;
  else delete policy[group];
  commitRetention(policy);
};
const setFailedMaxAgeDays = (value?: number) => {
  const policy = { ...settings().retention };
  if (value === undefined) delete policy.failedMaxAgeDays;
  else policy.failedMaxAgeDays = value;
  commitRetention(policy);
};
const setKeepLatestSuccessful = (value: boolean) => {
  // Absent means on, so only the opt-out is stored.
  const policy = { ...settings().retention };
  if (value) delete policy.keepLatestSuccessful;
  else policy.keepLatestSuccessful = false;
  commitRetention(policy);
};
const commitRetention = (policy: NonNullable<ReleaseWorkflowSettings["retention"]>) => {
  if (Object.keys(policy).length) settings().retention = policy;
  else delete settings().retention;
};
const retentionGroups = computed<RetentionGroup[]>(() => [
  {
    title: t("workflow-settings.run-history"),
    rules: [
      {
        id: "history-runs",
        before: t("workflow-settings.history-runs-before"),
        unit: t("workflow-settings.runs"),
        default: 20,
        get: () => retention()?.history?.maxRuns,
        set: (value) => setGroupRule("history", "maxRuns", value),
      },
      {
        id: "history-age",
        before: t("workflow-settings.history-age-before"),
        unit: t("workflow-settings.days"),
        default: 90,
        get: () => retention()?.history?.maxAgeDays,
        set: (value) => setGroupRule("history", "maxAgeDays", value),
      },
    ],
  },
  {
    title: t("workflow-settings.artifact-files"),
    rules: [
      {
        id: "artifacts-runs",
        before: t("workflow-settings.artifacts-runs-before"),
        unit: t("workflow-settings.runs"),
        default: 3,
        get: () => retention()?.artifacts?.maxRuns,
        set: (value) => setGroupRule("artifacts", "maxRuns", value),
      },
      {
        id: "artifacts-age",
        before: t("workflow-settings.artifacts-age-before"),
        unit: t("workflow-settings.days"),
        default: 30,
        get: () => retention()?.artifacts?.maxAgeDays,
        set: (value) => setGroupRule("artifacts", "maxAgeDays", value),
      },
    ],
  },
  {
    title: t("workflow-settings.failed-runs"),
    rules: [
      {
        id: "failed-age",
        before: t("workflow-settings.failed-age-before"),
        unit: t("workflow-settings.days"),
        default: 7,
        get: () => retention()?.failedMaxAgeDays,
        set: setFailedMaxAgeDays,
      },
    ],
  },
]);
const setNotification = async (key: "onSuccess" | "onFailure", value: boolean) => {
  // Ask while the user is looking at the switch, not in the middle of a run.
  notificationsBlocked.value = value ? !(await requestNotificationPermission()) : false;
  settings().notifications = { ...settings().notifications, [key]: value };
};

const historyEntries = ref<BuildHistoryEntry[]>([]);
const historyLoaded = ref(false);
const loadHistory = async () => {
  if (!agent.isReady.value) return;
  const requestedFlowId = flowId.value;
  const result = await api.execute("build-history:get-all", {
    query: { workflowId: requestedFlowId, projectId: projectId.value },
  });
  if (requestedFlowId !== flowId.value) return;
  historyEntries.value = result.type === "success" ? result.result.entries : [];
  historyLoaded.value = true;
};
const preview = computed(() =>
  retentionPreview(historyEntries.value, flowId.value, flow.value?.settings?.retention),
);
const PREVIEW_LIMIT = 8;
const shownPreviewRows = computed(() => preview.value.rows.slice(0, PREVIEW_LIMIT));
const hiddenPreviewRows = computed(() => Math.max(0, preview.value.rows.length - PREVIEW_LIMIT));
const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
};
const previewSummary = computed(() => {
  const { runCount, fileCount, bytes, total } = preview.value;
  if (!total) return t("workflow-settings.preview-no-finished-runs");
  if (!runCount && !fileCount) return t("workflow-settings.preview-nothing-removed", { total });
  const key =
    runCount && fileCount
      ? "workflow-settings.preview-runs-and-files"
      : runCount
        ? "workflow-settings.preview-runs-only"
        : "workflow-settings.preview-files-only";
  return t(key, {
    runs: runCount,
    files: fileCount,
    kept: total - runCount,
    bytes: formatBytes(bytes),
  });
});
const runLabel = (entry: BuildHistoryEntry) =>
  entry.version ? `v${entry.version}` : t("workflow-settings.run-id", { id: entry.id.slice(0, 8) });
const runDate = (entry: BuildHistoryEntry) =>
  new Date(entry.createdAt).toLocaleDateString(locale.value, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const previewAction = (action: RetentionPreviewRow["action"]) =>
  action === "delete-run"
    ? t("workflow-settings.delete-run")
    : action === "delete-files"
      ? t("workflow-settings.remove-files")
      : t("workflow-settings.protected");
const previewIcon = (action: RetentionPreviewRow["action"]) =>
  action === "delete-run"
    ? "mdi mdi-delete-outline"
    : action === "delete-files"
      ? "mdi mdi-file-remove-outline"
      : "mdi mdi-shield-check-outline";

const applying = ref(false);
const applyResult = ref("");
const applyError = ref("");
const canApplyRetention = computed(
  () => historyLoaded.value && (preview.value.runCount > 0 || preview.value.fileCount > 0),
);
const applyRetentionNow = async () => {
  applying.value = true;
  applyResult.value = "";
  applyError.value = "";
  try {
    // The server applies the saved policy, so make sure the edits on screen are saved first.
    await workflowDoc.flush();
    const result = await api.execute("workflow:retention:apply", {
      workflowId: flowId.value,
      projectId: projectId.value,
    });
    if (result.type === "error") throw new Error(result.ipcError);
    applyResult.value = t("workflow-settings.apply-result", {
      runs: result.result.runs,
      files: result.result.files,
    });
    await loadHistory();
  } catch (cause) {
    applyError.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    applying.value = false;
  }
};
const confirmApplyRetention = () =>
  confirm.require({
    group: "retention-apply",
    header: t("workflow-settings.confirm-header"),
    message: t("workflow-settings.confirm-message", { summary: previewSummary.value }),
    icon: "pi pi-exclamation-triangle",
    rejectProps: { label: t("base.cancel"), severity: "secondary", outlined: true },
    acceptProps: { label: t("workflow-settings.apply-now"), severity: "danger" },
    defaultFocus: "reject",
    accept: () => void applyRetentionNow(),
  });

watch(
  [flowId, projectId, () => agent.isReady.value],
  () => {
    void loadHistory();
    if (!workflowDoc.flow.value && !workflowDoc.loading.value) void workflowDoc.load();
  },
  { immediate: true },
);
</script>

<style scoped>
.settings-page {
  display: grid;
  gap: 16px;
}
.autosave-state {
  color: var(--p-text-muted-color, var(--text-color-secondary));
  font-size: 0.75rem;
}
.autosave-state i {
  margin-right: 4px;
}
.state-saved i {
  color: var(--green-500, #22c55e);
}
.state-error i {
  color: var(--red-500, #ef4444);
}
.inline-state {
  margin: 0;
  color: var(--pl-muted);
  font-size: 0.85rem;
}
.state-copy {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}
.settings-layout {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  gap: 28px;
  align-items: start;
}
.settings-tabs {
  display: grid;
  gap: 2px;
}
.settings-tab {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--pl-muted);
  font: inherit;
  font-size: 0.88rem;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition:
    color 0.15s var(--pl-ease),
    background 0.15s var(--pl-ease);
}
.settings-tab:hover {
  color: var(--p-text-color);
  background: var(--pl-hover);
}
.settings-tab[aria-selected="true"] {
  color: var(--p-text-color);
  background: var(--pl-sunken);
  font-weight: 600;
}
.settings-tab:focus-visible {
  outline: none;
  box-shadow: var(--pl-ring);
}
.settings-panel {
  display: grid;
  gap: 14px;
  padding: 20px 24px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius, 14px);
  background: var(--pl-card);
}
.settings-panel h2 {
  margin: 0 0 4px;
  font-size: 1rem;
  font-weight: 600;
}
.check-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.9rem;
  cursor: pointer;
}
.rule-group {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
}
.rule-group legend {
  padding: 0;
  margin-bottom: 8px;
  color: var(--pl-muted);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.rule-row {
  display: grid;
  grid-template-columns: auto minmax(0, 15rem) 9rem auto;
  align-items: center;
  gap: 10px;
  font-size: 0.9rem;
}
.rule-row label {
  cursor: pointer;
}
.rule-number {
  width: 100%;
}
.rule-number :deep(input) {
  width: 100%;
  min-width: 0;
  text-align: center;
}
.retention-preview {
  display: grid;
  gap: 8px;
  padding: 14px 16px;
  border: 1px solid var(--pl-border);
  border-radius: 12px;
  background: var(--pl-sunken);
}
.preview-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.retention-preview h3 {
  margin: 0;
  color: var(--pl-muted);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.preview-summary {
  margin: 0;
  font-size: 0.88rem;
  font-weight: 500;
}
.preview-list {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.preview-row {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 10px;
  padding: 4px 0;
  font-size: 0.82rem;
}
.preview-run {
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.preview-meta,
.preview-more {
  color: var(--pl-muted);
  font-size: 0.78rem;
}
.preview-tag {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
}
.tag-delete-run {
  color: var(--red-600, #dc2626);
  background: color-mix(in srgb, var(--red-500, #ef4444) 12%, transparent);
}
.tag-delete-files {
  color: var(--orange-600, #ea580c);
  background: color-mix(in srgb, var(--orange-500, #f97316) 12%, transparent);
}
.tag-protected {
  color: var(--green-700, #15803d);
  background: color-mix(in srgb, var(--green-500, #22c55e) 12%, transparent);
}
.rule-unit {
  color: var(--pl-muted);
  font-size: 0.85rem;
}
@media (max-width: 720px) {
  .settings-layout {
    grid-template-columns: 1fr;
  }
  .settings-tabs {
    grid-auto-flow: column;
    overflow-x: auto;
  }
}
</style>
