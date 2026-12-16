<template>
  <div class="workflow-page">
    <main v-if="entry" class="run-page">
      <Message v-if="error" severity="error" :closable="false" role="alert" class="run-error">{{
        error
      }}</Message>
      <Message v-if="entry.dataDeleted" severity="secondary" :closable="false" class="run-error">{{
        $t("run-detail.data-deleted")
      }}</Message>
      <Message v-if="cancelFeedback" severity="info" :closable="false" class="run-error">{{
        cancelFeedback
      }}</Message>
      <header class="run-header">
        <div class="run-heading">
          <div class="run-status">
            <Tag :value="statusLabel(entry.status)" :severity="statusSeverity(entry.status)" />
            <span v-if="entry.status === 'running'" class="live-indicator"
              ><i aria-hidden="true" />{{ $t("run-detail.live") }}</span
            >
          </div>
          <div class="run-meta">
            <span
              ><i class="mdi mdi-calendar-blank-outline" aria-hidden="true" />{{
                formatDateTime(entry.startTime)
              }}</span
            >
            <span><i class="mdi mdi-timer-outline" aria-hidden="true" />{{ duration }}</span>
            <span v-if="entry.steps.length"
              ><i class="mdi mdi-format-list-checks" aria-hidden="true" />{{
                $t("run-detail.progress", { done: finishedSteps, total: entry.steps.length })
              }}</span
            >
            <button
              type="button"
              class="run-id-copy"
              :title="
                runIdCopied
                  ? $t('run-detail.copied')
                  : $t('run-detail.copy-run-id', { id: fullRunId })
              "
              :aria-label="$t('run-detail.copy-run-id', { id: fullRunId })"
              @click="copyRunId"
            >
              <code>#{{ shortId }}</code><i :class="runIdCopied ? 'pi pi-check' : 'pi pi-copy'" />
            </button>
          </div>
        </div>
        <div class="run-actions">
          <Button
            v-if="playwrightVideoPath"
            :label="videoCopied ? $t('run-detail.copied') : $t('run-detail.copy-video-path')"
            :icon="videoCopied ? 'pi pi-check' : 'mdi mdi-video-outline'"
            text
            size="small"
            :title="playwrightVideoPath"
            @click="copyVideoPath"
          />
          <Button
            v-if="entry.status !== 'running' && flowId && projectId"
            v-tooltip.bottom="$t('run-detail.run-again-tooltip')"
            :label="$t('run-detail.run-again')"
            icon="pi pi-replay"
            outlined
            size="small"
            @click="runAgain"
          />
          <Button
            v-if="entry.status === 'running'"
            :label="$t('run-detail.cancel-run')"
            icon="pi pi-stop-circle"
            severity="danger"
            outlined
            size="small"
            :loading="cancelling"
            @click="cancel"
          />
        </div>
        <div
          v-if="entry.status === 'running' && entry.steps.length"
          class="run-progress"
          role="progressbar"
          :aria-label="
            $t('run-detail.progress', { done: finishedSteps, total: entry.steps.length })
          "
          aria-valuemin="0"
          :aria-valuemax="entry.steps.length"
          :aria-valuenow="finishedSteps"
        >
          <i :style="{ width: `${(finishedSteps / entry.steps.length) * 100}%` }" />
        </div>
      </header>
      <nav class="detail-tabs" :aria-label="$t('run-detail.sections')">
        <button
          v-if="!entry.dataDeleted"
          :class="{ active: shownPanel === 'logs' }"
          :aria-current="shownPanel === 'logs' ? 'page' : undefined"
          @click="activePanel = 'logs'"
        >
          <i class="mdi mdi-console-line" />{{ $t("base.logs") }}
        </button>
        <button
          :class="{ active: shownPanel === 'artifacts' }"
          :aria-current="shownPanel === 'artifacts' ? 'page' : undefined"
          @click="activePanel = 'artifacts'"
        >
          <i class="mdi mdi-package-variant-closed" />{{ $t("cloud.artifacts") }}
          <span>{{ entry.artifacts?.length || 0 }}</span>
        </button>
        <button
          :class="{ active: shownPanel === 'deliveries' }"
          :aria-current="shownPanel === 'deliveries' ? 'page' : undefined"
          @click="activePanel = 'deliveries'"
        >
          <i class="mdi mdi-cloud-upload-outline" />{{ $t("run-detail.deliveries") }}
          <span>{{ entry.deliveries?.length || 0 }}</span>
        </button>
      </nav>
      <section
        v-if="failureDiagnostics.length && !entry.dataDeleted"
        class="failure-panel"
        :aria-label="$t('run-detail.failure-diagnosis')"
      >
        <header class="failure-panel-heading">
          <i class="mdi mdi-alert-circle-outline failure-icon" aria-hidden="true" />
          <strong>{{
            $t("run-detail.failures-count", { count: failureDiagnostics.length })
          }}</strong>
          <Button
            :label="failuresOpen ? $t('run-detail.hide-failures') : $t('run-detail.show-failures')"
            :icon="failuresOpen ? 'mdi mdi-chevron-up' : 'mdi mdi-chevron-down'"
            text
            size="small"
            severity="secondary"
            :aria-expanded="failuresOpen"
            @click="failuresOpen = !failuresOpen"
          />
        </header>
        <ul v-if="failuresOpen" class="failure-list">
          <li v-for="diagnostic in failureDiagnostics" :key="diagnostic.id" class="failure-row">
            <div class="failure-line">
              <button
                type="button"
                class="failure-toggle"
                :aria-expanded="failureExpanded(diagnostic.id)"
                @click="toggleFailure(diagnostic.id)"
              >
                <i
                  class="mdi"
                  :class="failureExpanded(diagnostic.id) ? 'mdi-chevron-down' : 'mdi-chevron-right'"
                  aria-hidden="true"
                />
                <strong>{{ diagnosticTitle(diagnostic) }}</strong>
                <span v-if="!failureExpanded(diagnostic.id)" class="failure-brief">{{
                  diagnostic.summary
                }}</span>
              </button>
              <div class="failure-buttons">
                <Button
                  v-if="diagnostic.fix"
                  :label="diagnostic.fix.label"
                  icon="mdi mdi-wrench-outline"
                  size="small"
                  @click="applyFailureFix(diagnostic.fix)"
                />
                <Button
                  v-tooltip.top="
                    $t(diagnostic.stepId ? 'run-detail.view-logs' : 'run-detail.view-run-logs')
                  "
                  icon="mdi mdi-console-line"
                  text
                  size="small"
                  :aria-label="
                    $t(diagnostic.stepId ? 'run-detail.view-logs' : 'run-detail.view-run-logs')
                  "
                  @click="viewFailureLogs(diagnostic)"
                />
              </div>
            </div>
            <div v-if="failureExpanded(diagnostic.id)" class="failure-body">
              <p>{{ diagnostic.summary }} {{ diagnostic.nextAction }}</p>
              <p v-if="diagnostic.destination" class="failure-context">
                {{ diagnostic.destination
                }}<template v-if="diagnostic.slotId"> · {{ diagnostic.slotId }}</template>
              </p>
              <details v-if="diagnostic.rawMessage" class="failure-raw">
                <summary>{{ $t("run-detail.technical-details") }}</summary>
                <code v-if="diagnostic.errorCode">{{ diagnostic.errorCode }}</code>
                <pre>{{ diagnostic.rawMessage }}</pre>
                <pre v-if="diagnostic.rawStack">{{ diagnostic.rawStack }}</pre>
              </details>
            </div>
          </li>
        </ul>
      </section>

      <section
        v-if="shownPanel === 'logs'"
        class="execution-layout"
        :aria-label="$t('run-detail.execution-logs')"
      >
        <aside class="step-sidebar" :aria-label="$t('run-detail.execution-steps')">
          <div class="sidebar-heading">
            {{ $t("run-detail.steps")
            }}<span v-if="entry.steps.length">{{ finishedSteps }} / {{ entry.steps.length }}</span>
          </div>
          <button
            class="step-item all-logs"
            :class="{ selected: selectedStep === null }"
            :aria-pressed="selectedStep === null"
            @click="selectStep(null)"
          >
            <i class="mdi mdi-text-box-multiple-outline" aria-hidden="true" /><span>{{
              $t("run-detail.all-logs")
            }}</span>
          </button>
          <div v-if="!entry.steps.length" class="step-empty">
            {{ $t("run-detail.waiting-for-steps") }}
          </div>
          <div v-for="(step, index) in entry.steps" :key="step.id" class="step-group">
            <button
              class="step-item"
              :class="[{ selected: selectedStep === step.id }, `step-${step.status}`]"
              :aria-pressed="selectedStep === step.id"
              @click="onStepClick(step.id)"
            >
              <span class="step-icon" :class="`status-${step.status}`"
                ><StepProgressRing
                  v-if="step.status === 'running' && step.progress?.percent !== undefined"
                  :progress="{
                    message: step.progress.message,
                    percent: step.progress.percent,
                  }" /><i v-else :class="statusIcon(step.status)" aria-hidden="true"
              /></span>
              <span class="step-label"
                ><span class="step-title-row"
                  ><strong :title="step.id"
                    ><img
                      v-if="providerIconImage(stepIcon(step))"
                      class="step-provider-icon"
                      :src="providerIconImage(stepIcon(step))"
                      alt=""
                    /><i
                      v-else-if="stepIcon(step)"
                      class="step-provider-icon"
                      :class="providerIconClass(stepIcon(step))"
                      aria-hidden="true"
                    />{{ stepTitle(step) }}</strong
                  ><small
                    v-if="stepTrailing(step)"
                    class="step-trailing"
                    :title="runningPercent(step) === undefined ? undefined : step.progress?.message"
                    >{{ stepTrailing(step) }}</small
                  ></span
                ><small v-if="skipReason(step)">{{ skipReason(step) }}</small
                ><StepProgress
                  v-else-if="
                    step.status === 'running' && step.progress && runningPercent(step) === undefined
                  "
                  :progress="step.progress"
              /></span>
              <i
                v-if="step.phases?.length"
                class="mdi step-chevron"
                :class="phasesOpen(step) ? 'mdi-chevron-up' : 'mdi-chevron-down'"
                aria-hidden="true"
              />
              <span class="sr-only">{{
                $t("run-detail.step-status", { index: index + 1, status: statusLabel(step.status) })
              }}</span>
            </button>
            <ol
              v-if="step.phases?.length && phasesOpen(step)"
              class="phase-checklist"
              :aria-label="$t('run-detail.phases', { name: stepTitle(step) })"
            >
              <li v-for="phase in step.phases" :key="phase.id" :class="`phase-${phase.status}`">
                <span class="phase-status" :aria-label="phaseStatusLabel(phase.status)">
                  <i :class="statusIcon(phase.status)" aria-hidden="true" />
                </span>
                <span
                  class="phase-detail"
                  :title="phase.status === 'completed' ? phase.message : undefined"
                >
                  <span class="phase-heading">
                    <strong>{{ phase.title }}</strong>
                    <small v-if="phase.duration !== undefined">{{
                      formatDurationMs(phase.duration)
                    }}</small>
                  </span>
                  <small
                    v-if="phase.message && phase.status !== 'completed'"
                    class="phase-message"
                    >{{ phase.message }}</small
                  >
                  <small v-if="phase.error" class="phase-message phase-error">
                    {{ phase.error.message }}
                  </small>
                  <small
                    v-for="(warning, warningIndex) in phase.warnings"
                    :key="`${phase.id}-warning-${warningIndex}`"
                    class="phase-message phase-warning"
                  >
                    {{ warning }}
                  </small>
                </span>
              </li>
            </ol>
            <small
              v-for="(diagnostic, diagnosticIndex) in step.diagnostics"
              :key="`${step.id}-diagnostic-${diagnosticIndex}`"
              class="phase-message phase-warning step-diagnostic"
            >
              {{ diagnostic }}
            </small>
          </div>
        </aside>
        <div class="log-panel">
          <header class="log-heading">
            <div class="log-title">
              <h3>
                {{ selectedStepEntry ? stepTitle(selectedStepEntry) : $t("run-detail.all-logs") }}
              </h3>
              <small
                v-if="selectedStepEntry"
                class="log-subtitle"
                :class="`status-${selectedStepEntry.status}`"
                ><i :class="statusIcon(selectedStepEntry.status)" aria-hidden="true" />{{
                  statusLabel(selectedStepEntry.status)
                }}<template
                  v-if="stepDuration(selectedStepEntry) && selectedStepEntry.status !== 'running'"
                >
                  · {{ stepDuration(selectedStepEntry) }}</template
                ></small
              >
            </div>
            <span v-if="liveSelection" class="streaming"
              ><i aria-hidden="true" />{{ $t("run-detail.streaming") }}</span
            >
          </header>
          <div v-if="selectedStepEntry?.error && !failureDiagnostics.length" class="step-error">
            <i class="mdi mdi-alert-circle-outline" />{{ selectedStepEntry.error.message }}
          </div>
          <div
            ref="logViewport"
            class="terminal"
            @scroll.passive="onTerminalScroll"
            role="log"
            aria-live="polite"
            aria-relevant="additions text"
            :aria-label="
              $t('run-detail.execution-logs-for', {
                name: selectedStepEntry ? stepTitle(selectedStepEntry) : $t('run-detail.all'),
              })
            "
          >
            <div v-if="!visibleLogs.length" class="terminal-empty">
              <i
                v-if="liveSelection"
                class="mdi mdi-loading terminal-spinner"
                role="img"
                :aria-label="$t('run-detail.waiting-for-log-output')"
              />
              <template v-else>{{ emptyLogMessage }}</template>
            </div>
            <div
              v-for="(log, index) in visibleLogs"
              :key="log.id || `${log.timestamp}-${index}`"
              class="log-line"
              :class="[`log-${log.level}`, { 'no-source': selectedStep !== null }]"
            >
              <time :datetime="new Date(log.timestamp).toISOString()">{{
                formatLogTime(log.timestamp)
              }}</time>
              <span class="log-level">{{ log.level.toUpperCase() }}</span>
              <span v-if="log.source && selectedStep === null" class="log-source">{{
                log.source
              }}</span>
              <pre>{{ log.message }}</pre>
            </div>
            <span v-if="liveSelection && visibleLogs.length" class="cursor" aria-hidden="true" />
          </div>
          <Button
            v-if="!followTail && visibleLogs.length"
            class="jump-latest"
            :label="$t('run-detail.latest')"
            icon="mdi mdi-arrow-down"
            size="small"
            rounded
            @click="jumpToLatest"
          />
        </div>
      </section>

      <section
        v-else-if="shownPanel === 'artifacts'"
        class="output-panel"
        :aria-label="$t('run-detail.run-artifacts')"
      >
        <div v-if="!entry.artifacts?.length" class="output-empty">
          <i class="mdi mdi-package-variant-closed" /><strong>{{
            $t("run-detail.no-artifacts")
          }}</strong
          ><span>{{ $t("run-detail.artifacts-description") }}</span>
        </div>
        <div v-else class="artifact-list">
          <article v-for="artifact in entry.artifacts" :key="artifact.id" class="artifact-row">
            <i class="mdi mdi-package-variant" aria-hidden="true" />
            <div class="artifact-name">
              <strong>{{ artifactTitle(artifact) }}</strong
              ><small>{{ artifactDescription(artifact) }}</small>
            </div>
            <span>{{ artifactKind(artifact) }}</span>
            <span v-if="artifact.size !== undefined && artifact.size > 0">
              {{ formatSize(artifact.size) }}
            </span>
            <span class="artifact-locations">
              <Tag
                v-if="'path' in artifact && artifact.path"
                :value="$t('home.local')"
                severity="secondary"
              />
              <Tag v-if="artifactCloud(artifact)" :value="$t('home.cloud')" severity="info" />
            </span>
            <ArtifactActions
              :name="artifactTitle(artifact)"
              :path="artifact.path"
              :hosted-artifact-id="artifactCloud(artifact)?.hostedArtifactId"
              @error="error = $event"
            >
              <Button
                v-if="artifactCloud(artifact)?.shareUrl"
                :label="
                  copiedShareArtifactId === artifact.id
                    ? $t('run-detail.copied')
                    : $t('cloud.copy-link')
                "
                icon="mdi mdi-link-variant"
                text
                size="small"
                :aria-label="$t('run-detail.copy-share-link', { name: artifactTitle(artifact) })"
                @click="copyShareLink(artifact)"
              />
            </ArtifactActions>
          </article>
        </div>
      </section>

      <section v-else class="output-panel" :aria-label="$t('run-detail.run-deliveries')">
        <div v-if="!entry.deliveries?.length" class="output-empty">
          <i class="mdi mdi-cloud-upload-outline" /><strong>{{
            $t("run-detail.no-deliveries")
          }}</strong
          ><span>{{ $t("run-detail.deliveries-description") }}</span>
        </div>
        <div v-else class="delivery-list">
          <article v-for="group in deliveryGroups" :key="group.id" class="delivery-group">
            <header>
              <div class="destination-icon">
                <ServiceIcon
                  :icon="destinationIconFor(group.items[0]!.destinationId)"
                  fallback="mdi mdi-folder-upload-outline"
                />
              </div>
              <div>
                <strong>{{ deliveryGroupName(group) }}</strong
                ><small
                  >{{ group.items.length }}
                  {{
                    $t(
                      group.items.length === 1
                        ? "run-detail.delivery"
                        : "run-detail.deliveries-count",
                    )
                  }}</small
                >
              </div>
            </header>
            <div v-for="delivery in group.items" :key="delivery.id" class="delivery-row">
              <span class="delivery-status" :class="`status-${delivery.status}`"
                ><i
                  :class="
                    delivery.status === 'completed'
                      ? 'mdi mdi-check-circle'
                      : 'mdi mdi-close-circle'
                  "
                />{{
                  $t(delivery.status === "completed" ? "run-detail.succeeded" : "run-detail.failed")
                }}</span
              >
              <span v-if="deliveredArtifact(delivery)" class="delivery-artifact">
                <strong>{{ artifactTitle(deliveredArtifact(delivery)!) }}</strong>
                <small>{{ artifactDescription(deliveredArtifact(delivery)!) }}</small>
              </span>
              <span class="delivery-duration">{{ formatDurationMs(delivery.duration) }}</span>
              <span v-if="delivery.error" class="delivery-error">{{ delivery.error }}</span>
            </div>
          </article>
        </div>
      </section>
    </main>
    <main v-else class="load-state">
      <Message v-if="error" severity="error" :closable="false" role="alert"
        >{{ error }} <Button :label="$t('run-detail.back-to-runs')" text @click="backToRuns"
      /></Message>
      <div v-else class="loading-state">
        <LoadingIndicator
          v-if="agent.status.value !== 'offline'"
          :aria-label="$t('run-detail.loading-run')"
        />
        <span v-else role="status">{{ $t("run-detail.disconnected") }}</span>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import LoadingIndicator from "../components/LoadingIndicator.vue";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import { computed, nextTick, onUnmounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import Button from "primevue/button";
import Tag from "primevue/tag";
import Message from "primevue/message";
import { useAPI } from "@renderer/composables/api";
import type { BuildHistoryEntry, ExecutionStep } from "@pipelab/shared";
import { loadRunEntryWithRetry } from "./run-detail-loader";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import {
  artifactDisplayDescription,
  autoSelectInitialRunStep,
  buildRunFailureDiagnostics,
  createRunStepSelectionState,
  deliveryDisplayMetadata,
  isRunContextValid,
  resetRunStepSelectionState,
  runFailureArtifactSummary,
  reconcileRunEntry,
  workflowCancellationFeedback,
  selectRunStep,
  stepErrorLogs,
  applyWorkflowEventToRunEntry,
  type RunFailureDiagnostic,
  type RunFailureFix,
} from "./run-detail-state";
import { subscribeToRunEvents } from "./run-events";
import { runStepLabel } from "../utils/run-step-label";
import ServiceIcon from "../components/ServiceIcon.vue";
import StepProgress from "../components/StepProgress.vue";
import StepProgressRing from "../components/StepProgressRing.vue";
import ArtifactActions from "../components/ArtifactActions.vue";
import { artifactDisplayName } from "../utils/artifact-display";
import { formatSize } from "../utils/format-size";
import { useDestinationIcon } from "../composables/useDestinationIcon";
import { useAppStore } from "../store/app";
import { useConnectionsStore } from "../store/connections";
import { useWorkflowDocument } from "../composables/useWorkflowDocument";
import { releaseDestinationConnectionPreviews } from "../utils/release-connection-bindings";
import {
  coreTaskIcon,
  providerIconClass,
  providerIconImage,
  providerMetadataIcon,
} from "../utils/provider-icons";
import type {
  FailureDiagnosticRef,
  SkippableStep,
  PhaseToggleStep,
  DeliveryGroup,
} from "./run-detail.types";
import { formatDateTime } from "../utils/format-date";
import { writeClipboard } from "../utils/clipboard";

type Panel = "logs" | "artifacts" | "deliveries";
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const api = useAPI();
const agent = useAgentAvailability();
const appStore = useAppStore();
const connectionsStore = useConnectionsStore();
// Destination steps are named and iconed like the destination cards in the editor.
const stepDestination = (step: ExecutionStep) =>
  step.destinationId
    ? appStore.releaseCatalog.destinations.find((item) => item.id === step.destinationId)
    : undefined;
const baseStepTitle = (step: ExecutionStep): string => {
  const definition = stepDestination(step);
  if (!definition) return runStepLabel(step);
  return step.destinationName ? `${definition.label} — ${step.destinationName}` : definition.label;
};
// Steps that would read the same are numbered, so each one can be told apart in the list.
const stepTitle = (step: ExecutionStep): string => {
  const base = baseStepTitle(step);
  const siblings = entry.value?.steps.filter((item) => baseStepTitle(item) === base) ?? [];
  return siblings.length > 1
    ? `${base} · ${siblings.findIndex((item) => item.id === step.id) + 1}`
    : base;
};
const stepIcon = (step: ExecutionStep) => {
  const definition = stepDestination(step);
  if (definition) return destinationIconFor(definition.id, definition.icon);
  return (
    (step.uses ? providerMetadataIcon(appStore.providerDefinitions, step.uses) : undefined) ??
    coreTaskIcon(step.uses)
  );
};
const entry = ref<BuildHistoryEntry>();
const error = ref("");
useRouteReadiness(computed(() => !agent.isReady.value || !!entry.value || !!error.value));
const cancelFeedback = ref("");
const stepSelection = reactive(createRunStepSelectionState());
const selectedStep = computed({
  get: () => stepSelection.selectedStepId,
  set: (stepId: string | null) => selectRunStep(stepSelection, stepId),
});
const activePanel = ref<Panel>("logs");
// A run whose data was deleted has no logs or steps to show: it opens on its deliveries.
const shownPanel = computed<Panel>(() =>
  entry.value?.dataDeleted && activePanel.value === "logs" ? "deliveries" : activePanel.value,
);
const failureDiagnostics = computed(() =>
  entry.value ? buildRunFailureDiagnostics(entry.value, t) : [],
);
// Many failures would push the logs off the screen: they list on one line each, and open on demand.
// A single failure opens by itself, since there is nothing else to read.
const failuresOpen = ref(true);
const failureToggled = reactive<Record<string, boolean>>({});
const failureExpanded = (id: string) => failureToggled[id] ?? failureDiagnostics.value.length === 1;
const toggleFailure = (id: string) => {
  failureToggled[id] = !failureExpanded(id);
};
const diagnosticTitle = (diagnostic: FailureDiagnosticRef) => {
  const step = entry.value?.steps.find((candidate) => candidate.id === diagnostic.stepId);
  return step ? t("run-detail.failed-step", { name: stepTitle(step) }) : diagnostic.title;
};
// Why a step did not run: the step whose failure (or skip) it was waiting on.
const skipReason = (step: SkippableStep) => {
  if (step.status !== "skipped" || !step.blockedBy?.length) return "";
  const blocker = entry.value?.steps.find((candidate) => candidate.id === step.blockedBy![0]);
  return blocker
    ? t("run-detail.skipped-step", {
        name: stepTitle(blocker),
        reason: t(blocker.status === "skipped" ? "run-detail.was-skipped" : "run-detail.failed"),
      })
    : t("run-detail.skipped");
};
const expandedSteps = reactive(new Set<string>());
const phasesOpen = (step: PhaseToggleStep) =>
  expandedSteps.has(step.id) || step.status === "running" || step.status === "failed";
const onStepClick = (stepId: string) => {
  selectStep(stepId);
  if (expandedSteps.has(stepId)) expandedSteps.delete(stepId);
  else expandedSteps.add(stepId);
};
const cancelling = ref(false);
const logViewport = ref<HTMLElement>();
let loadGeneration = 0;
let stopRunEvents: (() => void) | undefined;
let historyRefreshTimer: ReturnType<typeof setTimeout> | undefined;
const shortId = computed(() =>
  entry.value?.id ? entry.value.id.slice(0, 8) : String(route.params.runId).slice(0, 8),
);
const flowId = computed(() => String(route.params.flowId || entry.value?.workflowId || ""));
const projectId = computed(() => String(route.params.projectId || entry.value?.projectId || ""));
const workflowDoc = useWorkflowDocument({ flowId, projectId });
const playwrightVideoPath = computed(() => {
  const messages = [
    entry.value?.error?.message,
    ...(entry.value?.steps || []).map((step) => step.error?.message),
  ];
  for (const message of messages) {
    const match = message?.match(/PLAYWRIGHT_VIDEO:\s*([^\r\n]+)/i);
    if (match?.[1]) return match[1].trim();
  }
  return "";
});
const videoCopied = ref(false);
const copyVideoFeedback = ref("");
const duration = computed(() =>
  entry.value
    ? formatDurationMs(
        entry.value.duration ??
          (entry.value.status === "running"
            ? Date.now() - entry.value.startTime
            : (entry.value.endTime || Date.now()) - entry.value.startTime),
      )
    : "—",
);
const selectedStepEntry = computed(() =>
  entry.value?.steps.find((step) => step.id === selectedStep.value),
);
const finishedSteps = computed(
  () => entry.value?.steps.filter((step) => step.status === "completed").length ?? 0,
);
// The output is still arriving for what is on screen: the whole run, or a step that is running.
const liveSelection = computed(
  () =>
    entry.value?.status === "running" &&
    (selectedStep.value === null || selectedStepEntry.value?.status === "running"),
);
const emptyLogMessage = computed(() => {
  const step = selectedStepEntry.value;
  if (!step) return t("run-detail.no-logs");
  if (step.status === "skipped") return skipReason(step) || t("run-detail.skipped");
  if (step.status === "pending") return t("run-detail.step-not-started");
  return t("run-detail.no-logs");
});
const allLogs = computed(() => {
  const logs = entry.value?.logs?.length
    ? entry.value.logs
    : entry.value?.steps.flatMap((step) => step.logs) || [];
  const errors = entry.value?.steps.flatMap(stepErrorLogs) ?? [];
  return [...logs, ...errors].toSorted((a, b) => a.timestamp - b.timestamp);
});
const visibleLogs = computed(() => {
  const step = selectedStepEntry.value;
  if (selectedStep.value === null) return allLogs.value;
  return step ? [...step.logs, ...stepErrorLogs(step)] : [];
});
// Follow new output while the reader is at the bottom; stop as soon as they
// scroll up, and resume when they return to the bottom or press "Latest".
const followTail = ref(true);
const scrollToLatest = () => {
  if (logViewport.value) logViewport.value.scrollTop = logViewport.value.scrollHeight;
};
const onTerminalScroll = () => {
  const el = logViewport.value;
  if (!el) return;
  followTail.value = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
};
const jumpToLatest = () => {
  followTail.value = true;
  scrollToLatest();
};
watch(
  () => visibleLogs.value.length,
  () => {
    if (followTail.value) scrollToLatest();
  },
  { flush: "post" },
);
watch(
  [selectedStep, activePanel],
  () => {
    followTail.value = true;
    scrollToLatest();
  },
  { flush: "post" },
);
const deliveryGroups = computed(() => {
  const groups = new Map<string, DeliveryGroup>();
  for (const delivery of entry.value?.deliveries || []) {
    const metadata = deliveryDisplayMetadata(delivery);
    const group = groups.get(metadata.id) || { ...metadata, items: [] };
    group.items.push(delivery);
    groups.set(metadata.id, group);
  }
  return [...groups.values()];
});
const formatDurationMs = (milliseconds: number) => {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return seconds % 60 ? `${minutes}m ${seconds % 60}s` : `${minutes}m`;
};
const formatLogTime = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
  });
const artifactTitle = (artifact: NonNullable<BuildHistoryEntry["artifacts"]>[number]) =>
  artifactDisplayName(artifact);
const artifactCloud = (artifact: NonNullable<BuildHistoryEntry["artifacts"]>[number]) =>
  artifact.cloud;
/** Which step made the artifact, named as the step list names it. */
const artifactDescription = (artifact: NonNullable<BuildHistoryEntry["artifacts"]>[number]) => {
  const step = entry.value?.steps.find((candidate) => candidate.id === artifact.stepId);
  return step ? stepTitle(step) : artifactDisplayDescription(artifact, [], t);
};
const copiedShareArtifactId = ref<string>();
const copyShareLink = async (artifact: NonNullable<BuildHistoryEntry["artifacts"]>[number]) => {
  const shareUrl = artifactCloud(artifact)?.shareUrl;
  if (!shareUrl) return;
  try {
    await writeClipboard(shareUrl);
    copiedShareArtifactId.value = artifact.id;
    window.setTimeout(() => (copiedShareArtifactId.value = undefined), 2000);
  } catch {
    error.value = t("cloud.clipboard-unavailable");
  }
};
const artifactKind = (artifact: NonNullable<BuildHistoryEntry["artifacts"]>[number]) =>
  artifact.descriptor.technology || artifact.descriptor.format || artifact.descriptor.kind;
const deliveredArtifact = (delivery: NonNullable<BuildHistoryEntry["deliveries"]>[number]) =>
  entry.value?.artifacts?.find((artifact) => artifact.id === delivery.artifactId);
const deliveryGroupName = (group: DeliveryGroup) =>
  group.items.find((delivery) => delivery.destinationName)?.destinationName ||
  appStore.releaseCatalog.destinations.find((item) => item.id === group.id)?.label ||
  group.name;
/** A running step's percentage, shown on its title line so the step keeps a single line. */
const runningPercent = (step: ExecutionStep) =>
  step.status === "running" ? step.progress?.percent : undefined;
/** The right end of a step's title line: its percentage while it reports one, else its time. */
const stepTrailing = (step: ExecutionStep) => {
  const percent = runningPercent(step);
  return percent === undefined ? stepDuration(step) : `${percent}%`;
};
const stepDuration = (step: ExecutionStep) =>
  step.duration != null
    ? step.duration >= 1000
      ? formatDurationMs(step.duration)
      : ""
    : step.status === "running"
      ? t("home.run-status-running")
      : "";
const phaseStatusLabel = (status: string) =>
  ({
    pending: t("run-detail.pending"),
    running: t("home.run-status-running"),
    completed: t("home.run-status-completed"),
    skipped: t("run-detail.skipped"),
    failed: t("home.run-status-failed"),
    "not-reached": t("run-detail.not-reached"),
    "not-reported": t("run-detail.not-reported"),
  })[status] || status;
const statusIcon = (status: string) =>
  ({
    pending: "mdi mdi-circle-outline",
    running: "mdi mdi-loading",
    completed: "mdi mdi-check-circle",
    "completed-with-errors": "mdi mdi-alert-circle",
    failed: "mdi mdi-close-circle",
    cancelled: "mdi mdi-cancel",
    skipped: "mdi mdi-skip-next-circle",
    "not-reached": "mdi mdi-arrow-down-circle-outline",
    "not-reported": "mdi mdi-help-circle-outline",
  })[status] || "mdi mdi-circle-outline";
const statusLabel = (status: string) =>
  ({
    pending: t("run-detail.pending"),
    running: t("home.run-status-running"),
    completed: t("home.run-status-completed"),
    "completed-with-errors": t("home.run-status-completed-with-errors"),
    failed: t("home.run-status-failed"),
    cancelled: t("home.run-status-cancelled"),
    skipped: t("run-detail.skipped"),
    "not-reached": t("run-detail.not-reached"),
    "not-reported": t("run-detail.not-reported"),
  })[status] || status.replaceAll("-", " ");
const statusSeverity = (status: string) =>
  status === "completed"
    ? "success"
    : status === "failed"
      ? "danger"
      : status === "completed-with-errors"
        ? "warn"
        : status === "running"
          ? "info"
          : "secondary";
const destinationIconFor = useDestinationIcon();
// The editor owns validation, connections and the release dialog: the run opens it with this version.
const runAgain = () =>
  router.push({
    path: `/workflows/${flowId.value}/${projectId.value}`,
    query: { rerun: entry.value?.version ?? "" },
  });
const backToRuns = () => router.push(`/workflows/${flowId.value}/${projectId.value}/runs`);
const copyVideoPath = async () => {
  if (!playwrightVideoPath.value) return;
  try {
    await writeClipboard(playwrightVideoPath.value);
    videoCopied.value = true;
    copyVideoFeedback.value = t("run-detail.video-path-copied");
    window.setTimeout(() => (videoCopied.value = false), 2000);
  } catch {
    videoCopied.value = false;
    copyVideoFeedback.value = t("run-detail.video-copy-failed");
  }
};
const runIdCopied = ref(false);
const fullRunId = computed(() => entry.value?.id || String(route.params.runId));
const copyRunId = async () => {
  try {
    await writeClipboard(fullRunId.value);
    runIdCopied.value = true;
    window.setTimeout(() => (runIdCopied.value = false), 2000);
  } catch {
    runIdCopied.value = false;
  }
};
const cancel = async () => {
  cancelling.value = true;
  cancelFeedback.value = "";
  try {
    const result = await api.execute("workflow:cancel", {
      runId: entry.value?.id || String(route.params.runId),
    });
    if (result.type === "error") error.value = result.ipcError;
    else cancelFeedback.value = workflowCancellationFeedback(result, t);
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    cancelling.value = false;
  }
};
const selectStep = (stepId: string | null) => selectRunStep(stepSelection, stepId);
const applyFailureFix = async (fix: RunFailureFix) => {
  const params = { flowId: flowId.value, projectId: projectId.value };
  if (fix.kind === "connections") {
    // Open the very connection the failing destination uses, when it can be found.
    if (fix.destinationId) await workflowDoc.ensure();
    const flow = workflowDoc.flow.value;
    const connectionId =
      flow && fix.destinationId && connectionsStore.connections
        ? releaseDestinationConnectionPreviews(
            flow,
            appStore.releaseCatalog,
            connectionsStore.connections,
          ).find((preview) => preview.destinationId === fix.destinationId)?.connectionId
        : undefined;
    void router.push({
      name: "Connections",
      ...(connectionId ? { params: { connectionId } } : {}),
    });
  } else if (fix.kind === "builds") void router.push({ name: "WorkflowBuilds", params });
  else if (fix.kind === "deployment" && fix.destinationId)
    void router.push(
      fix.slotId
        ? {
            name: "WorkflowDeployment",
            params: { ...params, destinationId: fix.destinationId, slotId: fix.slotId },
          }
        : { name: "WorkflowDestination", params: { ...params, destinationId: fix.destinationId } },
    );
  else void router.push({ name: "Workflow", params });
};
const viewFailureLogs = (diagnostic: RunFailureDiagnostic) => {
  selectStep(diagnostic.stepId || null);
  activePanel.value = "logs";
};
const stopHistoryRefresh = () => {
  if (historyRefreshTimer) clearTimeout(historyRefreshTimer);
  historyRefreshTimer = undefined;
};
watch(
  () => entry.value?.status,
  (status) => {
    if (status && status !== "running") stopHistoryRefresh();
  },
);
// Until a step is picked by hand, the log follows the step that is running.
watch(
  () => entry.value?.steps.map((step) => `${step.id}:${step.status}`).join(),
  () => {
    if (entry.value && activePanel.value === "logs")
      autoSelectInitialRunStep(stepSelection, entry.value.steps);
  },
);
const load = async () => {
  if (!agent.isReady.value) return;
  const generation = ++loadGeneration;
  const runId = String(route.params.runId);
  const projectId = String(route.params.projectId || "");
  const workflowId = String(route.params.flowId || "");
  const isCurrentRun = () =>
    generation === loadGeneration &&
    String(route.params.runId) === runId &&
    String(route.params.projectId || "") === projectId &&
    String(route.params.flowId || "") === workflowId;
  stopHistoryRefresh();
  const refreshHistory = async () => {
    try {
      const response = await api.execute("build-history:get", {
        id: runId,
        ...(projectId ? { projectId } : {}),
      });
      if (!isCurrentRun() || !entry.value) return;
      if (response.type === "success" && response.result.entry) {
        entry.value = reconcileRunEntry(entry.value, response.result.entry);
      }
    } catch {
      // Keep the last visible state and retry while this run remains active.
    }
    if (isCurrentRun() && entry.value?.status === "running") {
      historyRefreshTimer = setTimeout(() => void refreshHistory(), 1000);
    }
  };
  try {
    const loadedEntry = await loadRunEntryWithRetry(
      async () => {
        const response = await api.execute("build-history:get", {
          id: runId,
          ...(projectId ? { projectId } : {}),
        });
        if (response.type === "error") throw new Error(response.ipcError);
        return response.result.entry;
      },
      4,
      250,
      isCurrentRun,
    );
    if (!isCurrentRun()) return;
    if (loadedEntry) {
      if (!isRunContextValid(loadedEntry, workflowId, projectId)) {
        entry.value = undefined;
        await router.replace(`/workflows/${workflowId}/${projectId}/runs`);
        return;
      }
      entry.value = loadedEntry;
      error.value = "";
      stopRunEvents?.();
      stopRunEvents = subscribeToRunEvents(runId, (event) => {
        if (entry.value) applyWorkflowEventToRunEntry(entry.value, event);
      });
      if (entry.value.status === "running") {
        historyRefreshTimer = setTimeout(() => void refreshHistory(), 1000);
      }
      if (activePanel.value === "logs") autoSelectInitialRunStep(stepSelection, entry.value.steps);
      await nextTick();
      if (followTail.value) scrollToLatest();
    } else error.value = t("run-detail.not-found");
  } catch (cause) {
    if (!isCurrentRun()) return;
    error.value = cause instanceof Error ? cause.message : String(cause);
  }
};
watch(
  () => [route.params.flowId, route.params.projectId, route.params.runId],
  () => {
    stopHistoryRefresh();
    stopRunEvents?.();
    stopRunEvents = undefined;
    entry.value = undefined;
    error.value = "";
    resetRunStepSelectionState(stepSelection);
    activePanel.value = "logs";
    if (agent.isReady.value) void load();
  },
);
watch(
  agent.isReady,
  (ready) => {
    if (ready) void load();
    else {
      loadGeneration++;
      stopHistoryRefresh();
      stopRunEvents?.();
      stopRunEvents = undefined;
    }
  },
  { immediate: true },
);
onUnmounted(() => {
  loadGeneration++;
  stopHistoryRefresh();
  stopRunEvents?.();
});
</script>

<style scoped>
.workflow-page {
  container: run-detail / inline-size;
}
.run-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: calc(100vh - 225px);
  min-height: 480px;
  color: var(--p-text-color);
}
.run-page > .execution-layout,
.run-page > .output-panel {
  flex: 1;
  min-height: 0;
}

/* Header: what the run is, then what can be done to it */
.run-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}
.run-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  min-width: 0;
}
.run-status {
  display: flex;
  align-items: center;
  gap: 10px;
}
.run-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
  color: var(--pl-muted);
  font-size: 0.8rem;
}
.run-meta > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-variant-numeric: tabular-nums;
}
.run-meta > span > i {
  font-size: 15px;
}
.run-meta code {
  color: var(--p-text-color);
  font-family: var(--pl-font-mono);
}
.run-id-copy {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.run-id-copy:hover i,
.run-id-copy:focus-visible i {
  color: var(--p-text-color);
}
.run-id-copy:focus-visible {
  outline: 2px solid var(--pl-focus);
  outline-offset: 2px;
  border-radius: 4px;
}
.run-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.run-progress {
  flex-basis: 100%;
  height: 3px;
  border-radius: 3px;
  background: var(--pl-sunken);
  overflow: hidden;
}
.run-progress i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--pl-info);
  transition: width 0.3s ease;
}
.live-indicator,
.streaming {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 0.78rem;
}
.live-indicator {
  color: var(--pl-ok);
  font-weight: 600;
}
.streaming {
  color: var(--pl-muted);
}
.live-indicator i,
.streaming i {
  display: inline-block;
  flex: 0 0 auto;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--pl-ok);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--pl-ok) 18%, transparent);
  animation: pulse 1.8s ease-in-out infinite;
}

/* Sections */
.detail-tabs {
  display: inline-flex;
  align-self: flex-start;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--pl-sunken);
}
.detail-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 14px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--pl-muted);
  font: inherit;
  font-size: 0.84rem;
  cursor: pointer;
}
.detail-tabs button:hover {
  color: var(--p-text-color);
}
.detail-tabs button:focus-visible {
  outline: 2px solid var(--pl-focus);
  outline-offset: -2px;
}
.detail-tabs button.active {
  background: var(--pl-card);
  color: var(--p-text-color);
  font-weight: 600;
  box-shadow: 0 1px 2px rgb(15 23 42 / 0.08);
}
.detail-tabs button span {
  color: var(--pl-muted);
  font-size: 0.72rem;
  font-variant-numeric: tabular-nums;
}

/* Steps and logs */
.execution-layout {
  display: grid;
  grid-template-columns: minmax(230px, 280px) minmax(0, 1fr);
  border: 1px solid var(--pl-border);
  border-radius: 14px;
  box-shadow: 0 1px 3px rgb(15 23 42 / 0.05);
  overflow: hidden;
}
.step-sidebar {
  min-height: 0;
  padding: 10px;
  border-right: 1px solid var(--pl-border);
  background: var(--pl-card);
  overflow-y: auto;
}
.sidebar-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 4px 8px 8px;
  color: var(--pl-muted);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.66rem;
  font-weight: 650;
}
.sidebar-heading span {
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
}
.step-group + .step-group {
  margin-top: 2px;
}
.step-item {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 38px;
  padding: 6px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--p-text-color);
  text-align: left;
  cursor: pointer;
}
.step-item:hover {
  background: var(--pl-hover);
}
.step-item:focus-visible {
  outline: 2px solid var(--pl-focus);
  outline-offset: -2px;
}
.step-item.selected {
  background: var(--pl-selected);
  box-shadow: inset 2px 0 0 var(--pl-accent);
}
.step-item.all-logs {
  grid-template-columns: 20px minmax(0, 1fr);
  margin-bottom: 6px;
  color: var(--pl-muted);
  font-size: 0.78rem;
}
.step-item.all-logs.selected {
  color: var(--p-text-color);
}
.step-item > i {
  text-align: center;
  font-size: 16px;
}
.step-icon {
  display: grid;
  place-items: center;
  color: var(--pl-status-color, var(--pl-muted));
  font-size: 16px;
}
.step-icon .mdi-loading,
.terminal-spinner,
.log-subtitle .mdi-loading,
.phase-status .mdi-loading {
  animation: spin 1.3s linear infinite;
}
.step-pending .step-label strong {
  color: var(--pl-muted);
}
.step-provider-icon {
  width: 14px;
  height: 14px;
  margin-right: 6px;
  font-size: 14px;
  vertical-align: -2px;
  object-fit: contain;
}
.step-chevron {
  grid-column: 3;
  color: var(--pl-muted);
}
.step-label {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.step-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
.step-label .step-trailing {
  flex: none;
}
.step-label strong {
  min-width: 0;
  font-size: 0.78rem;
  font-weight: 550;
  line-height: 1.25;
}
.step-label small {
  color: var(--pl-muted);
  font-size: 0.69rem;
  font-variant-numeric: tabular-nums;
}
.step-empty {
  padding: 14px 8px;
  color: var(--pl-muted);
  font-size: 0.78rem;
}
.phase-checklist {
  display: grid;
  gap: 4px;
  margin: 2px 0 8px 18px;
  padding: 0 0 0 10px;
  border-left: 1px solid var(--pl-border-strong);
  list-style: none;
}
.phase-checklist li {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr);
  gap: 6px;
  padding: 4px 3px;
  color: var(--pl-muted);
  font-size: 0.68rem;
}
.phase-status {
  display: grid;
  place-items: start center;
  padding-top: 1px;
  color: var(--pl-status-color, var(--pl-muted));
}
.phase-detail {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.phase-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.phase-heading small {
  flex: none;
}
.phase-detail strong {
  color: var(--p-text-color);
  font-size: 0.68rem;
  font-weight: 550;
}
.phase-detail small {
  font-size: 0.63rem;
}
.phase-message {
  overflow-wrap: anywhere;
  white-space: pre-line;
  color: var(--pl-muted);
}
.phase-error {
  color: var(--pl-danger) !important;
}
.phase-warning {
  color: var(--pl-warn) !important;
}
.step-diagnostic {
  display: block;
  margin: 0 8px 7px 34px;
}
.log-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--pl-card);
}
.log-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 48px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--pl-border);
}
.log-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 12px;
  min-width: 0;
}
.log-heading h3 {
  margin: 0;
  font-size: 0.88rem;
  font-weight: 600;
}
.log-subtitle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--pl-status-color, var(--pl-muted));
  font-size: 0.74rem;
}
.terminal {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 13px 0;
  background: #0b1220;
  color: var(--p-surface-100, #e5e7eb);
  font-family: var(--pl-font-mono);
  font-size: 0.78rem;
  line-height: 1.55;
  scrollbar-color: var(--p-surface-600, #4b5563) transparent;
}
.log-line {
  display: grid;
  grid-template-columns: 106px 48px minmax(0, 220px) minmax(0, 1fr);
  align-items: start;
  gap: 10px;
  padding: 2px 14px;
}
.log-line.no-source {
  grid-template-columns: 106px 48px minmax(0, 1fr);
}
.log-line:hover {
  background: color-mix(in srgb, white 4%, transparent);
}
.log-line time {
  white-space: nowrap;
  color: #8b98a9;
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
}
.log-level {
  color: #9ca3af;
  font-size: 0.65rem;
}
.log-info .log-level {
  color: #60a5fa;
}
.log-warn .log-level {
  color: #fbbf24;
}
.log-error .log-level {
  color: #f87171;
}
.log-source {
  overflow: hidden;
  color: #a78bfa;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.72rem;
}
.log-line pre {
  min-width: 0;
  margin: 0;
  color: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: inherit;
}
.terminal-empty {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px;
  color: #9ca3af;
}
.terminal-spinner {
  font-size: 18px;
}
.cursor {
  display: block;
  width: 7px;
  height: 14px;
  margin: 8px 14px;
  background: #60a5fa;
  animation: blink 1.1s steps(2, start) infinite;
}
.jump-latest {
  position: absolute;
  right: 22px;
  bottom: 16px;
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.3);
}
.step-error {
  display: flex;
  gap: 7px;
  padding: 9px 14px;
  background: color-mix(in srgb, var(--pl-danger) 10%, transparent);
  color: var(--pl-danger);
  font-size: 0.8rem;
}

/* Artifacts and deliveries */
.output-panel {
  min-height: 350px;
  border: 1px solid var(--pl-border);
  border-radius: 14px;
  overflow: auto;
}
.artifact-list,
.delivery-list {
  display: grid;
}
.artifact-row {
  display: grid;
  grid-template-columns: 24px minmax(130px, 1fr) 100px 80px minmax(140px, auto) auto;
  align-items: center;
  gap: 12px;
  min-height: 58px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--pl-border);
  font-size: 0.8rem;
}
.artifact-row > i {
  color: var(--pl-accent);
  font-size: 18px;
}
.artifact-name {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.artifact-name strong,
.artifact-name small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.artifact-name strong {
  font-weight: 600;
}
.artifact-name small {
  color: var(--pl-muted);
}
.artifact-row > span {
  color: var(--pl-muted);
}
.artifact-locations,
.artifact-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.artifact-locations small {
  color: var(--pl-muted);
}
.delivery-group {
  border-bottom: 1px solid var(--pl-border);
}
.delivery-group > header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
}
.destination-icon {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 6px;
  background: var(--pl-sunken);
  color: var(--pl-accent);
}
.delivery-group > header > div:last-child {
  display: grid;
  gap: 2px;
}
.delivery-group > header strong {
  font-size: 0.86rem;
}
.delivery-group > header small {
  color: var(--pl-muted);
  font-size: 0.73rem;
}
.delivery-row {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 42px;
  padding: 7px 14px 7px 54px;
  border-top: 1px solid var(--pl-border);
  font-size: 0.8rem;
}
.delivery-artifact {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
}
.delivery-artifact small {
  overflow: hidden;
  color: var(--pl-muted);
  font-size: 0.72rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.delivery-duration {
  margin-left: auto;
  color: var(--pl-muted);
  font-variant-numeric: tabular-nums;
}
.delivery-status {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 85px;
  color: var(--pl-status-color, var(--pl-muted));
}
.delivery-error {
  color: var(--pl-danger);
}
.output-empty {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 60px 16px;
  color: var(--pl-muted);
  text-align: center;
}
.output-empty > i {
  color: var(--pl-accent);
  font-size: 25px;
}
.output-empty strong {
  color: var(--p-text-color);
  font-size: 0.9rem;
}
.output-empty span {
  font-size: 0.8rem;
}
.loading-state {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 70px;
  color: var(--pl-muted);
}
.run-error {
  margin-top: 12px;
}

/* Failure summary */
.failure-panel {
  border: 1px solid color-mix(in srgb, var(--pl-danger) 35%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--pl-danger) 5%, var(--pl-card));
  font-size: 0.85rem;
}
.failure-panel-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px 4px 14px;
}
.failure-panel-heading strong {
  flex: 1;
}
.failure-icon {
  color: var(--pl-danger);
  font-size: 1.1rem;
}
.failure-list {
  display: grid;
  margin: 0;
  padding: 0 8px 6px;
  list-style: none;
}
.failure-row {
  border-top: 1px solid color-mix(in srgb, var(--pl-danger) 18%, transparent);
}
.failure-line {
  display: flex;
  align-items: center;
  gap: 8px;
}
.failure-toggle {
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  padding: 6px 4px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.failure-toggle strong {
  flex: none;
}
.failure-brief {
  overflow: hidden;
  color: var(--pl-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.failure-body {
  min-width: 0;
  padding: 0 4px 8px 22px;
}
.failure-buttons {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
}
.failure-body p {
  margin: 0;
}
.failure-context {
  margin-top: 2px;
  color: var(--pl-muted);
  font-size: 0.8rem;
}
.failure-raw {
  margin-top: 4px;
  font-size: 0.78rem;
}
.failure-raw summary {
  cursor: pointer;
}
.failure-raw code,
.failure-raw pre {
  display: block;
  margin: 8px 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.failure-raw code {
  color: var(--pl-muted);
}
.sr-only {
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
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes blink {
  to {
    visibility: hidden;
  }
}
@keyframes pulse {
  50% {
    box-shadow: 0 0 0 5px color-mix(in srgb, var(--pl-ok) 6%, transparent);
  }
}
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}

/* Narrow content: the step list moves above the log */
@container run-detail (width < 720px) {
  .run-page {
    height: auto;
    min-height: 0;
  }
  .execution-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .step-sidebar {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-content: start;
    max-height: 230px;
    gap: 4px;
    border-right: 0;
    border-bottom: 1px solid var(--pl-border);
  }
  .sidebar-heading {
    grid-column: 1 / -1;
  }
  .step-item.all-logs {
    margin: 0;
    border: 1px solid transparent;
    border-radius: 6px;
  }
  .terminal {
    min-height: 300px;
    max-height: 56vh;
  }
  .log-line,
  .log-line.no-source {
    grid-template-columns: 100px 42px minmax(0, 1fr);
    gap: 7px;
  }
  .log-source {
    display: none;
  }
  .log-line pre {
    grid-column: 1 / -1;
    padding-left: 0;
  }
  .artifact-row {
    grid-template-columns: 22px minmax(0, 1fr) 70px;
  }
  .artifact-row > span:first-of-type {
    grid-column: 2;
  }
  .artifact-row > span:nth-of-type(2) {
    grid-column: 3;
  }
  .artifact-locations,
  .artifact-actions {
    grid-column: 2 / -1;
    flex-wrap: wrap;
  }
  .delivery-row {
    flex-wrap: wrap;
    padding-left: 20px;
  }
}
@container run-detail (width < 450px) {
  .run-header {
    align-items: flex-start;
  }
  .run-summary {
    gap: 8px 12px;
    padding: 8px 0;
  }
  .detail-tabs button {
    gap: 4px;
    padding-inline: 8px;
    font-size: 0.78rem;
  }
  .step-sidebar {
    grid-template-columns: 1fr;
  }
  .log-line,
  .log-line.no-source {
    grid-template-columns: 100px minmax(0, 1fr);
  }
  .log-level {
    grid-column: 2;
  }
}
</style>
