<template>
  <div class="workflow-page">
    <Teleport v-if="actionsTarget" :to="actionsTarget">
      <LoadingIndicator
        v-if="flow && saveState === 'saving'"
        :aria-label="$t('workflow-builds.saving')"
      />
      <span v-else-if="flow" class="autosave-state" :class="`state-${saveState}`">
        <i
          :class="saveState === 'error' ? 'pi pi-exclamation-circle' : 'pi pi-check-circle'"
          aria-hidden="true"
        />
        {{ $t(saveState === "error" ? "workflow-builds.save-failed" : "workflow-builds.saved") }}
      </span>
      <Button
        v-if="saveState === 'error'"
        :label="$t('workflow-builds.retry-save')"
        text
        size="small"
        @click="save().catch(() => {})"
      />
      <Button
        v-tour="'builds-add'"
        :label="$t('workflow-builds.add-build')"
        icon="pi pi-plus"
        @click="openAddBuild"
      />
    </Teleport>

    <main class="builds-page" :aria-busy="!flow && !loadError && agent.isReady.value">
      <Message v-if="loadError" severity="error" role="alert">
        <div class="state-copy">
          <strong>{{ $t("workflow-builds.load-failed-title") }}</strong>
          <span>{{ loadError }}</span>
          <Button :label="$t('home.retry')" text size="small" @click="loadWorkflow" />
        </div>
      </Message>
      <LoadingIndicator
        v-else-if="!flow && agent.status.value !== 'offline'"
        :aria-label="$t('workflow-builds.loading')"
      />
      <p v-else-if="!flow" class="inline-state" role="status">
        {{ $t("workflow-builds.disconnected") }}
      </p>
      <template v-else-if="flow">
        <Message v-if="plannerError" severity="error" role="alert">
          <div class="state-copy">
            <strong>{{ $t("workflow-builds.readiness-unavailable") }}</strong>
            <span>{{ plannerError }}</span>
            <Button
              :label="$t('workflow-builds.retry-planning')"
              text
              size="small"
              @click="refreshPlan"
            />
          </div>
        </Message>
        <Message v-if="saveError" severity="error" role="alert">
          <div class="state-copy">
            <strong>{{ $t("workflow-builds.save-failed-title") }}</strong>
            <span>{{ saveError }}</span>
            <Button
              :label="$t('workflow-builds.retry-save')"
              text
              size="small"
              @click="save().catch(() => {})"
            />
          </div>
        </Message>
        <Message v-if="requestedBuildUnavailable" severity="warn" role="status">
          <div class="state-copy">
            <span>
              {{ $t("workflow-builds.requested-build-unavailable", { id: requestedBuildId }) }}
            </span>
            <Button
              :label="$t('workflow-builds.dismiss')"
              text
              size="small"
              @click="dismissBuildIssueRequest"
            />
          </div>
        </Message>

        <section v-if="compatibleRouteRequested" class="compatible-section">
          <div class="section-heading">
            <div>
              <span class="eyebrow">{{ $t("workflow-builds.configuration-shortcut") }}</span>
              <h2>{{ $t("workflow-builds.create-compatible") }}</h2>
              <p v-if="compatibleSlot">
                {{
                  $t("workflow-builds.choices-checked-against", {
                    destination: compatibleDestinationLabel,
                    slot: deploymentSlotLabel(compatibleSlot, compatibleSlotIndex),
                  })
                }}
              </p>
              <p v-else>{{ $t("workflow-builds.slot-unavailable") }}</p>
            </div>
            <Button
              :label="$t('workflow-builds.clear')"
              text
              size="small"
              @click="clearCompatibleRoute"
            />
          </div>
          <Message v-if="compatibleError" severity="error" role="alert">
            <div class="state-copy">
              <span>{{ compatibleError }}</span>
              <Button
                :label="$t('workflow-builds.retry-choices')"
                text
                size="small"
                @click="refreshCompatibleBuilds"
              />
            </div>
          </Message>
          <LoadingIndicator
            v-else-if="compatibleChecking"
            :aria-label="$t('workflow-builds.checking-choices')"
          />
          <div v-else-if="compatibleSlot && compatibleCandidates.length" class="choice-list">
            <article
              v-for="choice in compatibleCandidates"
              :key="`${choice.type}:${choice.engine}:${choice.target}`"
              class="compatible-choice"
            >
              <div class="choice-copy">
                <strong>{{ choice.typeLabel }} · {{ choice.engineLabel }}</strong>
                <span>{{ choice.targetLabel }}</span>
              </div>
              <Button
                :label="$t('workflow-builds.create-build')"
                icon="pi pi-plus"
                text
                size="small"
                @click="createCompatibleBuild(choice)"
              />
            </article>
          </div>
          <p v-else-if="compatibleSlot" class="inline-state" role="status">
            {{ $t("workflow-builds.no-compatible-choice") }}
          </p>
        </section>

        <section class="build-section">
          <header class="section-heading">
            <div>
              <h2>{{ $t("workflow-builds.build-profiles") }}</h2>
            </div>
            <span v-if="!planning && plan" class="build-count">
              {{ $t("workflow-builds.build-count", { count: flow.builds.length }) }}
            </span>
          </header>

          <div v-if="!flow.builds.length" class="empty-state" role="status">
            <i class="mdi mdi-hammer-wrench" aria-hidden="true" />
            <strong>{{ $t("workflow-builds.no-build-profiles") }}</strong>
            <span>{{ $t("workflow-builds.no-build-profiles-hint") }}</span>
            <Button
              :label="$t('workflow-builds.add-build')"
              icon="pi pi-plus"
              text
              @click="openAddBuild"
            />
          </div>

          <div
            v-else
            class="build-list"
            role="list"
            :aria-label="$t('workflow-builds.build-profiles')"
          >
            <article
              v-for="(build, index) in flow.builds"
              :key="build.id"
              v-tour="build.id === lastAddedBuildId ? 'builds-new' : undefined"
              class="build-row"
              :class="{
                'build-invalid': buildIssues(index).length,
              }"
              role="listitem"
            >
              <div class="build-header">
                <div v-tour="index === 0 ? 'builds-first' : undefined" class="build-summary">
                  <div class="build-icon" aria-hidden="true">
                    <img
                      v-if="providerIconImage(engineIcon(build.engine))"
                      :src="providerIconImage(engineIcon(build.engine))"
                      alt=""
                    />
                    <i
                      v-else
                      :class="providerIconClass(engineIcon(build.engine), 'mdi mdi-hammer-wrench')"
                    />
                  </div>
                  <div class="build-copy">
                    <strong>{{ buildLabel(build) }}</strong>
                    <span
                      >{{ buildTypeLabel(build.type) }} · {{ engineLabel(build.engine) }} ·
                      {{
                        usedTargetLabels(build).join(", ") || $t("workflow-builds.not-used")
                      }}</span
                    >
                    <small>
                      {{
                        isManyInputEngine(catalog, build.engine)
                          ? $t("workflow-builds.inputs-label")
                          : $t("workflow-builds.input-label")
                      }}
                      {{
                        plannedBuildInputLabel(flow, plan, catalog, build.id) ||
                        (isManyInputEngine(catalog, build.engine)
                          ? $t("workflow-builds.none-selected")
                          : $t("workflow-builds.no-compatible-input"))
                      }}
                      {{
                        buildUsesExplicitInput(build) ||
                        !plannedBuildInputLabel(flow, plan, catalog, build.id)
                          ? ""
                          : $t("workflow-builds.automatic-parenthetical")
                      }}
                    </small>
                  </div>
                </div>
                <ReleaseStatus
                  :label="buildReadiness(build, index)"
                  :detail="buildIssueDetail(index)"
                />
                <Button
                  text
                  rounded
                  severity="secondary"
                  size="small"
                  icon="pi pi-copy"
                  v-tooltip.top="$t('workflow-builds.duplicate-build')"
                  :aria-label="$t('workflow-builds.duplicate-named', { name: buildLabel(build) })"
                  @click="duplicateBuild(build)"
                />
                <Button
                  text
                  rounded
                  severity="secondary"
                  size="small"
                  icon="pi pi-pencil"
                  :loading="requestedSettings?.buildId === build.id"
                  v-tooltip.top="$t('workflow-builds.edit-build-settings')"
                  :aria-label="$t('workflow-builds.configure-named', { name: buildLabel(build) })"
                  @click="openBuildSettings(build)"
                />
              </div>
            </article>
          </div>
        </section>
      </template>
    </main>
  </div>

  <Dialog
    class="pl-dialog"
    v-model:visible="addVisible"
    modal
    :header="$t('workflow-builds.add-build')"
    :style="dialogStyle"
  >
    <div v-tour="'add-build-dialog'" class="settings-grid">
      <div class="release-field">
        <label for="new-build-type">{{ $t("workflow-builds.type") }}</label>
        <Select
          id="new-build-type"
          v-model="newBuildType"
          :options="catalog.buildTypes"
          optionLabel="label"
          optionValue="id"
          :placeholder="$t('workflow-builds.choose-build-type')"
          @update:model-value="onNewBuildTypeChange"
        />
      </div>
      <div class="release-field">
        <label for="new-build-engine">{{ $t("workflow-builds.engine") }}</label>
        <Select
          id="new-build-engine"
          v-model="newBuildEngine"
          :options="newBuildEngines"
          optionLabel="label"
          optionValue="id"
          :placeholder="$t('workflow-builds.choose-engine')"
          :disabled="!newBuildType"
        />
      </div>
      <small
        v-if="newBuildEngine && !newBuildTargets.some(buildTargetIsAvailable)"
        class="field-note"
      >
        {{ $t("workflow-builds.no-target-for-type") }}
      </small>
    </div>
    <template #footer>
      <Button :label="$t('base.cancel')" text @click="addVisible = false" />
      <Button
        :label="$t('workflow-builds.add-build')"
        icon="pi pi-plus"
        :disabled="!canCreateBuild"
        @click="addBuild"
      />
    </template>
  </Dialog>

  <Dialog
    class="pl-dialog"
    v-model:visible="settingsVisible"
    modal
    :closable="!hasUnappliedBuildChanges"
    :close-on-escape="!hasUnappliedBuildChanges"
    :header="$t('workflow-builds.build-settings')"
    :style="buildSettingsDialogStyle"
    @show="focusSettingsIssue"
    @hide="discardBuildSettings"
  >
    <div
      v-if="draftBuild"
      v-tour="'build-settings-dialog'"
      class="settings-grid"
      :aria-busy="producerInspectionChecking"
    >
      <div v-if="settingsIssuePath" class="build-issue-context" role="status">
        <strong>{{ $t("workflow-builds.configuration-needs-setting") }}</strong>
        <span>{{ settingsIssueMessage }}</span>
        <code>{{ settingsIssuePath }}</code>
      </div>
      <div class="build-engine">
        <div class="build-icon" aria-hidden="true">
          <img
            v-if="providerIconImage(engineIcon(draftBuild.engine))"
            :src="providerIconImage(engineIcon(draftBuild.engine))"
            alt=""
          />
          <i
            v-else
            :class="providerIconClass(engineIcon(draftBuild.engine), 'mdi mdi-hammer-wrench')"
          />
        </div>
        <div class="build-copy">
          <span class="field-label">{{ $t("workflow-builds.engine") }}</span>
          <strong>{{ engineLabel(draftBuild.engine) }}</strong>
          <small v-if="!isManyInputDraft && !showDraftInputControl" class="field-note">
            {{
              $t(
                draftBuild.input
                  ? "workflow-builds.input-selected"
                  : "workflow-builds.input-automatic",
                {
                  input: draftBuildInputLabel || $t("workflow-builds.compatible-input"),
                },
              )
            }}
          </small>
        </div>
      </div>

      <div v-if="isManyInputDraft" class="release-field wide">
        <label :for="`settings-inputs-${draftBuild.id}`">{{ $t("workflow-builds.inputs") }}</label>
        <MultiSelect
          :id="`settings-inputs-${draftBuild.id}`"
          :class="{
            'issue-focus': isSettingsIssueControl(`settings-inputs-${draftBuild.id}`),
          }"
          :model-value="draftBuildInputValues"
          :options="draftBundleInputOptions"
          optionLabel="label"
          optionValue="value"
          :placeholder="
            draftBundleInputOptions.length
              ? $t('workflow-builds.select-inputs')
              : $t('workflow-builds.no-compatible-outputs')
          "
          :disabled="!draftBundleInputOptions.length"
          @update:model-value="setDraftBuildInputs"
        />
        <small
          v-for="issue in draftBundleInputIssues"
          :key="`${issue.code}:${issue.path}`"
          class="field-issue field-issue-error"
          >{{ issueText(issue) }}</small
        >
      </div>
      <div v-if="isManyInputDraft && draftBundleSelectedInputs.length" class="release-field wide">
        <span class="field-label">{{ $t("workflow-builds.input-folders") }}</span>
        <small class="field-note">{{ $t("workflow-builds.input-folders-hint") }}</small>
        <div
          v-for="option in draftBundleSelectedInputs"
          :key="option.value"
          class="bundle-folder-row"
        >
          <span class="bundle-folder-name">{{ option.label }}</span>
          <InputText
            :model-value="bundleInputPath(draftBuild, option.value)"
            :placeholder="$t('workflow-builds.input-folder-placeholder')"
            :aria-label="$t('workflow-builds.input-folder-label', { input: option.label })"
            @update:model-value="setDraftBundleInputPath(option.value, $event)"
          />
        </div>
        <small
          v-for="issue in draftBundleFolderIssues"
          :key="`${issue.code}:${issue.path}`"
          class="field-issue field-issue-error"
          >{{ issueText(issue) }}</small
        >
      </div>
      <div v-if="showDraftInputControl && !isManyInputDraft" class="release-field wide">
        <label :for="`settings-input-${draftBuild.id}`">{{ $t("workflow-builds.input") }}</label>
        <Select
          :id="`settings-input-${draftBuild.id}`"
          :class="{
            'issue-focus': isSettingsIssueControl(`settings-input-${draftBuild.id}`),
          }"
          :model-value="releaseOutputRefValue(draftBuild.input)"
          :options="draftBuildInputOptions"
          optionLabel="label"
          optionValue="value"
          :placeholder="$t('workflow-builds.select-compatible-input')"
          :disabled="!draftBuildInputOptions.length"
          @update:model-value="setDraftBuildInput"
        />
        <small v-if="buildInputError" class="field-issue field-issue-error">{{
          buildInputError
        }}</small>
        <small v-else-if="draftBuildInputOptions.length === 0" class="field-note">
          {{ $t("workflow-builds.no-compatible-output") }}
        </small>
      </div>

      <template
        v-for="field in producerDefinition(draftBuild.engine)?.fields || []"
        :key="field.key"
      >
        <ReleaseFieldControl
          :field="field"
          :class="{
            'issue-focus': isSettingsIssueControl(`build-${draftBuild.id}-${field.key}`),
          }"
          :value="fieldValue(draftBuild.config, field.key)"
          :options="fieldOptions(field)"
          :input-id="`build-${draftBuild.id}-${field.key}`"
          :connection-binding="connectionBindingFor(fieldValue(draftBuild.config, field.key))"
          :connection-binding-suggestion="
            connectionBindingSuggestionFor(fieldValue(draftBuild.config, field.key), field)
          "
          :issues="producerFieldIssues(draftBuild, field.key)"
          @update:value="
            field.type === 'connection'
              ? setConnectionFieldAlias(draftBuild.config, field, $event)
              : setField(draftBuild.config, field.key, $event)
          "
          @update:connection-binding="bindConnectionField(draftBuild.config, field, $event)"
          @add-connection="openConnection($event, draftBuild.config, field)"
        />
      </template>
      <template
        v-for="target in draftBuild.targets.filter((item) => draftTargetUsed(item.id))"
        :key="target.id"
      >
        <template
          v-for="field in targetDefinition(draftBuild.engine, draftBuild.type, target.id)?.fields ||
          []"
          :key="`${target.id}-${field.key}`"
        >
          <ReleaseFieldControl
            :field="field"
            :class="{
              'issue-focus': isSettingsIssueControl(
                `target-${draftBuild.id}-${target.id}-${field.key}`,
              ),
            }"
            :value="fieldValue(target.config, field.key)"
            :options="fieldOptions(field)"
            :input-id="`target-${draftBuild.id}-${target.id}-${field.key}`"
            :connection-binding="connectionBindingFor(fieldValue(target.config, field.key))"
            :connection-binding-suggestion="
              connectionBindingSuggestionFor(fieldValue(target.config, field.key), field)
            "
            :issues="producerTargetFieldIssues(draftBuild, target.id, field.key)"
            @update:value="
              field.type === 'connection'
                ? setConnectionFieldAlias(target.config, field, $event)
                : setField(target.config, field.key, $event)
            "
            @update:connection-binding="bindConnectionField(target.config, field, $event)"
            @add-connection="openConnection($event, target.config, field)"
          />
        </template>
      </template>
      <ReleaseHooks
        v-if="
          producerDefinition(draftBuild.engine)?.supportsBeforeBuildHooks ||
          draftBuild.beforeBuild?.length
        "
        v-model="draftBuild.beforeBuild"
        stage="beforeBuild"
        :supported="Boolean(producerDefinition(draftBuild.engine)?.supportsBeforeBuildHooks)"
      />
      <ReleaseHooks
        v-model="draftBuild.afterBuild"
        stage="afterBuild"
        :exporter="producerDefinition(draftBuild.engine)?.outputStage === 'export'"
      />
    </div>
    <template #footer>
      <div class="settings-footer">
        <Button
          v-if="draftBuild"
          :label="$t('workflow-builds.remove-build')"
          icon="pi pi-trash"
          text
          severity="danger"
          @click="removeBuild(draftBuild)"
        />
        <div class="settings-footer-actions">
          <Button
            :label="
              hasUnappliedBuildChanges ? $t('workflow-builds.discard-changes') : $t('base.cancel')
            "
            text
            severity="secondary"
            @click="requestDiscardBuildSettings"
          />
          <Button
            :label="$t('workflow-builds.apply-changes')"
            :disabled="!canApplyBuildSettings"
            @click="applyBuildSettings"
          />
        </div>
      </div>
    </template>
  </Dialog>

  <Dialog
    class="pl-dialog"
    v-model:visible="connectionVisible"
    modal
    :header="$t('workflow-builds.add-connection-title')"
    :style="dialogStyle"
  >
    <div class="settings-grid">
      <div class="release-field">
        <label for="build-connection-name">{{ $t("workflow-builds.name") }}</label>
        <InputText
          id="build-connection-name"
          v-model="connectionDraft.name"
          :placeholder="$t('workflow-builds.my-account')"
        />
      </div>
      <div v-for="field in connectionFields" :key="field.key" class="release-field">
        <label :for="`build-connection-${field.key}`">{{ field.label }}</label>
        <InputText
          :id="`build-connection-${field.key}`"
          v-model="connectionDraft.values[field.key]"
          :type="field.type === 'password' ? 'password' : 'text'"
          :placeholder="field.placeholder || $t('workflow-builds.stored-securely')"
        />
      </div>
    </div>
    <template #footer>
      <Button :label="$t('base.cancel')" text @click="connectionVisible = false" />
      <Button
        :label="$t('workflow-builds.add-connection')"
        :loading="connectionSaving"
        :disabled="!connectionDraft.name.trim() || !connectionHasValue"
        @click="createConnection"
      />
    </template>
  </Dialog>
  <ConfirmDialog />
</template>

<script setup lang="ts">
import LoadingIndicator from "../components/LoadingIndicator.vue";
import { vTour } from "@renderer/tour";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import {
  computed,
  nextTick,
  onDeactivated,
  onScopeDispose,
  onUnmounted,
  ref,
  toRaw,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useValidationIssueText } from "../composables/useValidationIssueText";
import { nanoid } from "nanoid";
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from "vue-router";
import { useConfirm } from "primevue/useconfirm";
import type {
  ProducerInspection,
  ReleaseBuildProfileConfig,
  ReleaseConfig,
  ReleaseFieldDefinition,
  ReleaseFieldOption,
  ReleasePlan,
  ValidationIssue,
} from "@pipelab/shared";
import { RELEASE_CONFIG_VERSION, plannedUsedTargetKeys, usedTargetKeys } from "@pipelab/shared";
import { useAPI } from "../composables/api";
import { useWorkflowTab } from "../composables/workflow-header-state";
import { useWorkflowDocument } from "../composables/useWorkflowDocument";
import { useAppStore } from "../store/app";
import { useConnectionsStore } from "../store/connections";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import {
  addCompatibleBuild,
  applyProducerInspection,
  bundleCandidateOutputs,
  bundleInputPath,
  unavailableOutput,
  setBundleInputPath,
  createBundleBuild,
  isManyInputEngine,
  setBuildInputs,
  buildEnginesFor,
  buildProfileSummary,
  buildTargetAvailabilityReason,
  buildTargetIsAvailable,
  buildTargetsFor,
  createBuildProfile,
  duplicateBuildProfile,
  deduplicateValidationIssues,
  invalidEnvironmentBindingPaths,
  issuesForPath,
  outputReferenceChangeImpact,
  outputReferenceConsumers,
  planBuildInputOptions,
  probeCompatibleBuildCandidates,
  releaseOutputRefValue,
  removeBuildProfile,
  selectBuildInput,
  shouldInspectReleaseProviderConfig,
  type CompatibleBuildCandidate,
  type ReleaseOutputOption,
  buildInputControlVisible,
  buildUsesExplicitInput,
  compatibleBuildInputLabel,
  deploymentSlotLabel,
  plannedBuildInputLabel,
} from "./release-flow-model";
import {
  buildIssueControlId,
  buildInspectionSignature,
  hasUnsavedReleaseWorkflowState,
  preventBeforeUnloadIfUnsaved,
  producerInspectionResponseIsCurrent,
  resolveUnappliedBuildNavigation,
  resolveBuildIssueRequest,
} from "./workflow-builds-state";
import {
  connectionDraftForIntegration,
  connectionFieldsForIntegration,
  connectionOptionsForIntegration,
  persistWorkflowConnectionAliasRename,
  releaseWorkflowConnectionAliases,
  resolveFieldConnectionAlias,
  suggestWorkflowConnectionAlias,
  connectionDraftMatchesIntegration,
  renameWorkflowConnectionAliasWithDraft,
  setWorkflowConnectionBinding,
  suggestUniqueConnectionBinding,
  workflowConnectionBindingValue,
} from "../utils/release-connection-bindings";
import {
  providerIconClass,
  providerIconImage,
  providerMetadataIcon,
} from "../utils/provider-icons";

import Button from "primevue/button";
import ConfirmDialog from "primevue/confirmdialog";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import ReleaseStatus from "../components/ReleaseStatus.vue";
import ReleaseFieldControl from "../components/ReleaseFieldControl.vue";
import ReleaseHooks from "../components/ReleaseHooks.vue";
import type { ConnectionDraft } from "../utils/release-connection-bindings.types";
import type { PendingFieldConnection } from "../utils/release-connection-bindings.types";
import { targetDisplayLabel } from "../utils/target-display";

const route = useRoute();
const { t } = useI18n();
const issueText = useValidationIssueText();
const actionsTarget = useWorkflowTab(() => void workflowDoc.sync().then(loadWorkflow));
const router = useRouter();
const api = useAPI();
const confirm = useConfirm();
const appStore = useAppStore();
const connectionsStore = useConnectionsStore();
const agent = useAgentAvailability();
const flowId = computed(() => String(route.params.flowId));
const projectId = computed(() => String(route.params.projectId));
const basePath = computed(() => `/workflows/${flowId.value}/${projectId.value}`);
const queryString = (value: unknown) => (typeof value === "string" ? value : "");
const requestedBuildId = computed(() => queryString(route.query.buildId));
const requestedIssuePath = computed(() => queryString(route.query.issuePath));
const requestedBuildIssueKey = computed(() =>
  requestedBuildId.value || requestedIssuePath.value
    ? `${flowId.value}/${projectId.value}/${requestedBuildId.value}/${requestedIssuePath.value}`
    : "",
);
const compatibleDestinationId = computed(() => queryString(route.query.destinationId));
const compatibleSlotId = computed(() => queryString(route.query.slotId));
const compatibleRouteRequested = computed(() =>
  Boolean(compatibleDestinationId.value || compatibleSlotId.value),
);
const catalog = computed(() => appStore.releaseCatalog);
// The workflow, its plan and the save queue are shared with every tab; this page edits them.
const workflowDoc = useWorkflowDocument({ flowId, projectId });
const {
  flow,
  plan,
  planning,
  plannerError,
  saveError,
  saveState,
  changeRevision,
  persistedRevision,
  refreshPlan,
  save,
} = workflowDoc;
const invalidEnvironmentPaths = computed(() =>
  flow.value ? invalidEnvironmentBindingPaths(flow.value) : [],
);
// Problems loading this page's own data (catalog, connections, providers) or the workflow.
const loadError = ref("");
useRouteReadiness(computed(() => !agent.isReady.value || !!flow.value || !!loadError.value));
const producerInspectionIssues = ref<ValidationIssue[]>([]);
const producerInspectionOptions = ref<Record<string, ReleaseFieldOption[]>>({});
const compatibleCandidates = ref<CompatibleBuildCandidate[]>([]);
const compatibleChecking = ref(false);
const compatibleError = ref("");
const draftBuildInputOptions = ref<ReleaseOutputOption[]>([]);
const requestedSettings = ref<{ buildId: string; issuePath: string }>();
const draftUsedTargets = ref(new Set<string>());
const draftSettingsPlan = ref<ReleasePlan>();
const buildInputError = ref("");
const producerInspectionChecking = ref(false);
const requestedBuildUnavailable = ref(false);
const settingsIssuePath = ref("");
const settingsIssueControlId = ref("");
const addVisible = ref(false);
const settingsVisible = ref(false);
const connectionVisible = ref(false);
const connectionSaving = ref(false);
const draftBuild = ref<ReleaseBuildProfileConfig>();
const newBuildType = ref<string>();
const newBuildEngine = ref<string>();
const connectionDraft = ref<ConnectionDraft>({
  name: "",
  integration: "",
  integrationName: "",
  values: {},
});
const dialogStyle = { width: "560px", maxWidth: "94vw" };
const buildSettingsDialogStyle = { width: "640px", maxWidth: "94vw" };
const settingsIssueMessage = computed(
  () =>
    [...(draftSettingsPlan.value?.issues || []), ...producerInspectionIssues.value].find(
      (issue) => issue.path === settingsIssuePath.value,
    )?.message || t("workflow-builds.review-configuration"),
);
const connections = computed(() => connectionsStore.connections?.connections || []);
const localConnectionsConfig = computed(
  () =>
    connectionsStore.connections || {
      version: "1.0.0" as const,
      connections: [],
    },
);
const connectionBindingFor = (alias: string) =>
  workflowConnectionBindingValue(
    localConnectionsConfig.value,
    flow.value?.id || flowId.value,
    alias,
  );
const connectionBindingSuggestionFor = (alias: string, field: ReleaseFieldDefinition) =>
  alias
    ? suggestUniqueConnectionBinding(
        connections.value,
        field.integration,
        connectionBindingFor(alias),
      )
    : undefined;
const setConnectionBinding = async (alias: string, connectionId: string) => {
  if (!flow.value || connectionsStore.status !== "ready") return;
  try {
    const workflowBindings = setWorkflowConnectionBinding(
      localConnectionsConfig.value.workflowBindings,
      flow.value.id,
      alias,
      connectionId,
    );
    await connectionsStore.updateConnections({
      ...localConnectionsConfig.value,
      workflowBindings,
    });
  } catch (cause) {
    buildInputError.value =
      cause instanceof Error ? cause.message : t("workflow-builds.unable-remember-connection");
  }
};
const bindConnectionField = async (
  values: Record<string, unknown>,
  field: ReleaseFieldDefinition,
  connectionId: string,
) => {
  if (!flow.value) return;
  let alias = fieldValue(values, field.key);
  if (!alias && connectionId) {
    // Picking an account first gives the field a workflow alias, so the user never has to name one.
    alias = suggestWorkflowConnectionAlias(
      field.label || field.key,
      releaseWorkflowConnectionAliases(flow.value, catalog.value),
    );
    setField(values, field.key, alias);
  }
  if (alias) await setConnectionBinding(alias, connectionId);
};
const setConnectionFieldAlias = async (
  values: Record<string, unknown>,
  field: ReleaseFieldDefinition,
  value: unknown,
) => {
  if (!flow.value) return;
  const previous = fieldValue(values, field.key);
  const next = typeof value === "string" ? value : "";
  if (previous === next) return;
  if (!previous) {
    setField(values, field.key, next);
    return;
  }

  try {
    const workflowBindings = localConnectionsConfig.value.workflowBindings || [];
    const renamed = renameWorkflowConnectionAliasWithDraft(
      toRaw(flow.value),
      draftBuild.value ? toRaw(draftBuild.value) : undefined,
      catalog.value,
      workflowBindings,
      previous,
      next,
    );
    const previousConnectionId = workflowConnectionBindingValue(
      localConnectionsConfig.value,
      flow.value.id,
      previous,
    );
    const nextBindings = previousConnectionId
      ? setWorkflowConnectionBinding(
          renamed.workflowBindings,
          flow.value.id,
          next,
          previousConnectionId,
        )
      : renamed.workflowBindings;
    const workflowChanged = JSON.stringify(renamed.config) !== JSON.stringify(flow.value);
    await persistWorkflowConnectionAliasRename({
      workflowId: flow.value.id,
      previousAlias: previous,
      previousBindings: workflowBindings,
      nextBindings,
      saveConnections: async (nextWorkflowBindings) => {
        await connectionsStore.updateConnections({
          ...localConnectionsConfig.value,
          workflowBindings: nextWorkflowBindings,
        });
      },
      saveWorkflow: async () => {
        if (renamed.draftBuild) draftBuild.value = renamed.draftBuild;
        if (!workflowChanged) return;
        flow.value = renamed.config;
        await workflowDoc.flush();
      },
    });
  } catch (cause) {
    buildInputError.value =
      cause instanceof Error ? cause.message : t("workflow-builds.unable-rename-connection");
  }
};
const connectionHasValue = computed(
  () =>
    connectionFields.value.length > 0 &&
    connectionFields.value.some((field) => connectionDraft.value.values[field.key]?.trim()),
);
const connectionFields = computed(() => {
  try {
    return connectionFieldsForIntegration(
      connectionDraft.value.integrationName || connectionDraft.value.integration,
      appStore.providerDefinitions,
    );
  } catch {
    return [];
  }
});
const compatibleDestination = computed(() =>
  flow.value?.destinations.find((destination) => destination.id === compatibleDestinationId.value),
);
const compatibleSlotIndex = computed(
  () =>
    compatibleDestination.value?.slots.findIndex((slot) => slot.id === compatibleSlotId.value) ??
    -1,
);
const compatibleSlot = computed(() =>
  compatibleDestinationIndex.value >= 0 && compatibleSlotIndex.value >= 0
    ? flow.value?.destinations[compatibleDestinationIndex.value].slots[compatibleSlotIndex.value]
    : undefined,
);
const compatibleDestinationIndex = computed(
  () =>
    flow.value?.destinations.findIndex(
      (destination) => destination.id === compatibleDestinationId.value,
    ) ?? -1,
);
const compatibleDestinationLabel = computed(
  () =>
    catalog.value.destinations.find(
      (destination) => destination.id === compatibleDestination.value?.provider,
    )?.label ||
    compatibleDestination.value?.provider ||
    t("workflow-builds.destination"),
);
const newBuildEngines = computed(() =>
  newBuildType.value ? buildEnginesFor(catalog.value, newBuildType.value) : [],
);
const newBuildTargets = computed(() =>
  newBuildType.value && newBuildEngine.value
    ? buildTargetsFor(catalog.value, newBuildEngine.value, newBuildType.value)
    : [],
);
const canCreateBuild = computed(() =>
  Boolean(
    flow.value &&
    newBuildType.value &&
    newBuildEngine.value &&
    newBuildTargets.value.some(buildTargetIsAvailable),
  ),
);
const producerInspectionSignature = computed(() => buildInspectionSignature(draftBuild.value));
const canApplyBuildSettings = computed(() => Boolean(draftBuild.value));
const draftBuildInputLabel = computed(() => {
  const build = draftBuild.value;
  if (!build || !flow.value) return undefined;
  return (
    compatibleBuildInputLabel(draftBuildInputOptions.value, build.input) ||
    plannedBuildInputLabel(flow.value, draftSettingsPlan.value, catalog.value, build.id)
  );
});
const isManyInputDraft = computed(() =>
  Boolean(draftBuild.value && isManyInputEngine(catalog.value, draftBuild.value.engine)),
);
const showDraftInputControl = computed(() => {
  const build = draftBuild.value;
  if (!build) return false;
  if (buildInputError.value || settingsIssueControlId.value === `settings-input-${build.id}`)
    return true;
  return buildInputControlVisible(draftBuildInputOptions.value, [], build.input);
});
// Copy of the workflow with the staged draft in place of the saved build, for planner checks.
const configWithDraftBuild = (): ReleaseConfig | undefined => {
  if (!flow.value || !draftBuild.value) return undefined;
  const config = structuredClone(toRaw(flow.value));
  const index = config.builds.findIndex((build) => build.id === draftBuild.value?.id);
  if (index >= 0) config.builds[index] = structuredClone(toRaw(draftBuild.value));
  return config;
};
// Only the draft's engine decides which outputs it accepts; its own outputs are never offered.
const draftBundleInputOptions = computed(() => {
  const draft = draftBuild.value;
  if (!draft || !isManyInputEngine(catalog.value, draft.engine)) return [];
  const config = configWithDraftBuild();
  return config ? bundleCandidateOutputs(config, catalog.value, draft.id) : [];
});
const draftBuildInputValues = computed(() =>
  (draftBuild.value?.inputs ?? []).map((ref) => releaseOutputRefValue(ref)),
);
const draftBundleSelectedInputs = computed(() =>
  draftBuildInputValues.value.flatMap((value) => {
    const option = draftBundleInputOptions.value.find((candidate) => candidate.value === value);
    return option ? [option] : [];
  }),
);
const draftBundleFolderIssues = computed(() => {
  const index = flow.value?.builds.findIndex((build) => build.id === draftBuild.value?.id) ?? -1;
  return index < 0 || !draftSettingsPlan.value
    ? []
    : issuesForPath(draftSettingsPlan.value.issues, `builds.${index}.config.paths`);
});
const draftBundleInputIssues = computed(() => {
  const index = flow.value?.builds.findIndex((build) => build.id === draftBuild.value?.id) ?? -1;
  return index < 0 || !draftSettingsPlan.value
    ? []
    : issuesForPath(draftSettingsPlan.value.issues, `builds.${index}.inputs`).filter(
        (issue) =>
          issue.code !== "release.build.inputs.required" || !draftBuild.value?.inputs?.length,
      );
});
const buildTypeLabel = (id: string) =>
  catalog.value.buildTypes.find((type) => type.id === id)?.label || id;
const engineDefinition = (id: string) =>
  catalog.value.producers.find((producer) => producer.id === id);
const producerDefinition = (id: string) => engineDefinition(id);
const engineLabel = (id: string) => engineDefinition(id)?.label || id;
const engineIcon = (id: string) =>
  engineDefinition(id)?.icon ?? providerMetadataIcon(appStore.providerDefinitions, id);
const targetDefinition = (engine: string, type: string, targetId: string) =>
  buildTargetsFor(catalog.value, engine, type).find((target) => target.id === targetId);
// A target is "used" when a deployment or another build reads it; nothing else turns it on.
// The plan is authoritative because it also wires builds that name no input; the configuration
// is only a fallback while there is no plan yet.
const usedKeys = () =>
  new Set([
    ...(plan.value ? plannedUsedTargetKeys(plan.value) : []),
    // What the configuration reads counts too: the plan leaves out what this host cannot build.
    ...(flow.value ? usedTargetKeys(flow.value) : []),
  ]);
const draftTargetUsed = (targetId: string) =>
  Boolean(draftBuild.value && draftUsedTargets.value.has(`${draftBuild.value.id}:${targetId}`));
const usedTargetLabels = (build: ReleaseBuildProfileConfig) => {
  const used = usedKeys();
  return buildTargetsFor(catalog.value, build.engine, build.type)
    .filter((target) => used.has(`${build.id}:${target.id}`))
    .map(targetDisplayLabel);
};
const buildIssues = (index: number) =>
  deduplicateValidationIssues([
    ...(plan.value ? issuesForPath(plan.value.issues, `builds.${index}`) : []),
    ...producerInspectionIssues.value.filter(
      (issue) => issue.path === `builds.${index}` || issue.path?.startsWith(`builds.${index}.`),
    ),
  ]);
const buildIssueDetail = (index: number) => {
  const issues = buildIssues(index);
  const first = issues.find((issue) => issue.severity === "error") ?? issues[0];
  return first ? issueText(first) : undefined;
};
// Used, but every output that is read needs something this host does not have (a macOS build on Linux).
const buildUnavailableHere = (build: ReleaseBuildProfileConfig) => {
  const used = usedKeys();
  const targets = build.targets.filter((target) => used.has(`${build.id}:${target.id}`));
  return (
    flow.value !== undefined &&
    targets.length > 0 &&
    targets.every((target) => unavailableOutput(flow.value!, catalog.value, build.id, target.id))
  );
};
const buildReadiness = (build: ReleaseBuildProfileConfig, index: number) => {
  if (!plan.value || planning.value) return "Checking";
  if (buildIssues(index).length) return "Needs attention";
  if (!usedTargetLabels(build).length) return "Not used";
  if (buildUnavailableHere(build)) return "Unavailable";
  return "Ready";
};
const sourceFieldOptions = (field: ReleaseFieldDefinition) =>
  field.type === "connection"
    ? connectionOptionsForIntegration(connections.value, field.integration)
    : producerInspectionOptions.value[field.key] || field.options || [];
const fieldOptions = (field: ReleaseFieldDefinition) => sourceFieldOptions(field);
const producerFieldIssues = (build: ReleaseBuildProfileConfig, key: string) => {
  const index = flow.value?.builds.findIndex((item) => item.id === build.id) ?? -1;
  return index < 0
    ? []
    : producerInspectionIssues.value.filter(
        (issue) => issue.path === `builds.${index}.config.${key}`,
      );
};
const producerTargetFieldIssues = (
  build: ReleaseBuildProfileConfig,
  targetId: string,
  key: string,
) => {
  const index = flow.value?.builds.findIndex((item) => item.id === build.id) ?? -1;
  const targetIndex = build.targets.findIndex((target) => target.id === targetId);
  return index < 0 || targetIndex < 0
    ? []
    : producerInspectionIssues.value.filter(
        (issue) => issue.path === `builds.${index}.targets.${targetIndex}.config.${key}`,
      );
};
const fieldValue = (config: Record<string, unknown>, key: string) => String(config[key] ?? "");
const setField = (config: Record<string, unknown>, key: string, value: unknown) => {
  config[key] = String(value ?? "");
};

let loadGeneration = 0;
let latestCompatibleRequest = 0;
let latestProducerInspectRequest = 0;
let producerInspectTimer: ReturnType<typeof setTimeout> | undefined;
let handledBuildIssueKey = "";
const persistedDraftBuild = computed(() =>
  draftBuild.value
    ? flow.value?.builds.find((build) => build.id === draftBuild.value?.id)
    : undefined,
);
const hasUnappliedBuildChanges = computed(() =>
  hasUnsavedReleaseWorkflowState({
    changeRevision: 0,
    persistedRevision: 0,
    saveState: "saved",
    buildSettingsOpen: settingsVisible.value,
    draftBuild: draftBuild.value,
    currentBuild: persistedDraftBuild.value,
  }),
);
const hasUnsavedState = computed(() =>
  hasUnsavedReleaseWorkflowState({
    changeRevision: changeRevision.value,
    persistedRevision: persistedRevision.value,
    saveState: saveState.value,
    buildSettingsOpen: settingsVisible.value,
    draftBuild: draftBuild.value,
    currentBuild: persistedDraftBuild.value,
  }),
);
const hasUnsavedWorkflowChanges = () =>
  hasUnsavedReleaseWorkflowState({
    changeRevision: changeRevision.value,
    persistedRevision: persistedRevision.value,
    saveState: saveState.value,
  });
const beforeUnloadHandler = (event: BeforeUnloadEvent) =>
  preventBeforeUnloadIfUnsaved(event, hasUnsavedState.value);
let beforeUnloadRegistered = false;
watch(
  hasUnsavedState,
  (dirty) => {
    if (typeof window === "undefined") return;
    if (dirty && !beforeUnloadRegistered) {
      window.addEventListener("beforeunload", beforeUnloadHandler);
      beforeUnloadRegistered = true;
    } else if (!dirty && beforeUnloadRegistered) {
      window.removeEventListener("beforeunload", beforeUnloadHandler);
      beforeUnloadRegistered = false;
    }
  },
  { flush: "sync", immediate: true },
);
const confirmDiscardStagedBuild = (leavingBuilds = false) =>
  new Promise<boolean>((resolve) => {
    let settled = false;
    const settle = (discard: boolean) => {
      if (settled) return;
      settled = true;
      resolve(discard);
    };
    confirm.require({
      header: t("workflow-builds.unapplied-build-settings"),
      message: leavingBuilds
        ? t("workflow-builds.discard-to-leave")
        : t("workflow-builds.discard-changes-question"),
      icon: "pi pi-exclamation-triangle",
      rejectProps: {
        label: t("workflow-builds.keep-editing"),
        severity: "secondary",
        outlined: true,
      },
      acceptProps: { label: t("workflow-builds.discard-changes"), severity: "danger" },
      defaultFocus: "reject",
      accept: () => settle(true),
      reject: () => settle(false),
      onHide: () => settle(false),
    });
  });
// Pending edits are saved by the shared document, so switching tabs needs no flush here;
// the layout flushes when the workflow itself is left.
const prepareToLeaveBuilds = () =>
  resolveUnappliedBuildNavigation(
    hasUnappliedBuildChanges.value,
    () => confirmDiscardStagedBuild(true),
    discardBuildSettings,
  );
onBeforeRouteLeave(() => prepareToLeaveBuilds());
onBeforeRouteUpdate((to, from) => {
  if (to.params.flowId === from.params.flowId && to.params.projectId === from.params.projectId)
    return true;
  return prepareToLeaveBuilds();
});
const loadWorkflow = async () => {
  if (!agent.isReady.value) return;
  const generation = ++loadGeneration;
  latestCompatibleRequest += 1;
  loadError.value = "";
  try {
    const [, , , loaded] = await Promise.all([
      appStore.loadReleaseCatalog(),
      connectionsStore.init(),
      appStore.loadProviderDefinitions(),
      workflowDoc.ensure(),
    ]);
    if (generation !== loadGeneration) return;
    if (!loaded)
      throw new Error(workflowDoc.loadError.value || t("workflow-builds.unable-load-workflow"));
    if (connectionsStore.status === "error")
      throw new Error(connectionsStore.error || t("workflow-builds.unable-load-connections"));
    if (appStore.providerStatus === "error")
      throw new Error(appStore.providerError || t("workflow-builds.unable-load-providers"));
    if (!plan.value && !planning.value) await refreshPlan();
    if (generation === loadGeneration) openRequestedBuildIssue();
    if (generation === loadGeneration && compatibleRouteRequested.value)
      await refreshCompatibleBuilds();
  } catch (cause) {
    if (generation === loadGeneration)
      loadError.value = cause instanceof Error ? cause.message : String(cause);
  }
};

// Edits and plans can come from any tab; this page only reacts to the ones that matter to it.
const stopWatchingEdits = workflowDoc.onEdit(() => {
  latestCompatibleRequest += 1;
  if (compatibleRouteRequested.value) {
    compatibleCandidates.value = [];
    compatibleChecking.value = true;
  }
});
const stopWatchingPlans = workflowDoc.onPlanned(() => {
  if (compatibleRouteRequested.value) void refreshCompatibleBuilds();
});
onScopeDispose(() => {
  stopWatchingEdits();
  stopWatchingPlans();
});

const refreshCompatibleBuilds = async () => {
  const requestId = ++latestCompatibleRequest;
  const destinationId = compatibleDestinationId.value;
  const slotId = compatibleSlotId.value;
  if (!flow.value || !destinationId || !slotId) {
    compatibleCandidates.value = [];
    compatibleError.value = "";
    compatibleChecking.value = false;
    return;
  }
  if (!compatibleSlot.value) {
    compatibleCandidates.value = [];
    compatibleError.value = t("workflow-builds.destination-slot-gone");
    return;
  }
  const snapshot = structuredClone(toRaw(flow.value));
  compatibleChecking.value = true;
  compatibleError.value = "";
  try {
    const choices = await probeCompatibleBuildCandidates(
      snapshot,
      catalog.value,
      destinationId,
      slotId,
      async (candidateConfig) => {
        const result = await api.execute("release:plan", {
          config: candidateConfig,
        });
        if (result.type === "error") throw new Error(result.ipcError);
        return result.result;
      },
      () => requestId === latestCompatibleRequest,
    );
    if (requestId === latestCompatibleRequest) compatibleCandidates.value = choices;
  } catch (cause) {
    if (requestId === latestCompatibleRequest)
      compatibleError.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    if (requestId === latestCompatibleRequest) compatibleChecking.value = false;
  }
};

const inspectBuild = async (
  build: ReleaseBuildProfileConfig,
  sourceConfig: ReleaseConfig["source"]["config"],
): Promise<ProducerInspection> => {
  const config = {
    id: build.id,
    provider: build.engine,
    enabled: true,
    config: build.config,
    targets: build.targets.map((target) => ({ ...target, enabled: true })),
  };
  if (!shouldInspectReleaseProviderConfig({ sourceConfig, config })) return { issues: [] };

  try {
    const result = await api.execute("release:producer:inspect", {
      provider: build.engine,
      sourceConfig,
      config,
    });
    if (result.type === "error") throw new Error(result.ipcError);
    return result.result;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return {
      issues: [
        { code: "release.producer.inspect", message, params: { message }, severity: "error" },
      ],
    };
  }
};

const applyDraftInspection = (
  build: ReleaseBuildProfileConfig,
  buildIndex: number,
  inspection: ProducerInspection,
) => {
  const applied = applyProducerInspection(build, buildIndex, inspection, {
    applyFieldValues: false,
  });
  producerInspectionOptions.value = applied.options;
  producerInspectionIssues.value = applied.issues;
};

let initialInspection: ProducerInspection = { issues: [] };
watch(producerInspectionSignature, (signature) => {
  const requestId = ++latestProducerInspectRequest;
  clearTimeout(producerInspectTimer);
  producerInspectionChecking.value = false;
  const build = draftBuild.value;
  const workflow = flow.value;
  if (!settingsVisible.value || !build || !workflow) return;
  const buildIndex = workflow.builds.findIndex((candidate) => candidate.id === build.id);
  if (signature === buildInspectionSignature(workflow.builds[buildIndex])) {
    applyDraftInspection(build, buildIndex, initialInspection);
    return;
  }
  if (!producerDefinition(build.engine)?.requiresAgentInspection) return;

  const sourceConfig = structuredClone(toRaw(workflow.source.config));
  const snapshot = structuredClone(toRaw(build));
  producerInspectionChecking.value = true;
  producerInspectTimer = setTimeout(async () => {
    const inspection = await inspectBuild(snapshot, sourceConfig);
    if (
      !producerInspectionResponseIsCurrent(
        requestId,
        latestProducerInspectRequest,
        settingsVisible.value,
        build.id,
        draftBuild.value?.id,
      )
    )
      return;
    applyDraftInspection(snapshot, buildIndex, inspection);
    producerInspectionChecking.value = false;
  }, 250);
});

// The build the person just added, so a tour can point at it.
const lastAddedBuildId = ref<string>();
const openAddBuild = () => {
  lastAddedBuildId.value = undefined;
  newBuildType.value = undefined;
  newBuildEngine.value = undefined;
  addVisible.value = true;
};
const onNewBuildTypeChange = () => {
  newBuildEngine.value = undefined;
};
const addBuild = () => {
  if (!flow.value || !canCreateBuild.value || !newBuildType.value || !newBuildEngine.value) return;
  const multiInput = isManyInputEngine(catalog.value, newBuildEngine.value);
  const create = multiInput ? createBundleBuild : createBuildProfile;
  const build = create(
    catalog.value,
    newBuildType.value,
    newBuildEngine.value,
    nanoid(),
    [],
    releaseWorkflowConnectionAliases(flow.value, catalog.value),
  );
  if (!build) return;
  flow.value.builds.push(build);
  lastAddedBuildId.value = build.id;
  addVisible.value = false;
  // A multi-input build starts with no inputs, so its configuration opens to choose them.
  if (multiInput) openBuildSettings(build);
};
const createCompatibleBuild = (choice: CompatibleBuildCandidate) => {
  if (!flow.value || !compatibleDestinationId.value || !compatibleSlotId.value) return;
  if (
    !addCompatibleBuild(
      flow.value,
      catalog.value,
      compatibleDestinationId.value,
      compatibleSlotId.value,
      choice,
      nanoid,
    )
  )
    return;
  compatibleCandidates.value = compatibleCandidates.value.filter(
    (candidate) =>
      !(
        candidate.type === choice.type &&
        candidate.engine === choice.engine &&
        candidate.target === choice.target
      ),
  );
};
const clearCompatibleRoute = () => router.replace({ path: `${basePath.value}/builds` });
const openRequestedBuildIssue = () => {
  const routeKey = requestedBuildIssueKey.value;
  if (
    !routeKey ||
    !flow.value ||
    flow.value.id !== flowId.value ||
    flow.value.project !== projectId.value ||
    routeKey === handledBuildIssueKey
  )
    return;
  handledBuildIssueKey = routeKey;
  const build = resolveBuildIssueRequest(
    flow.value.builds,
    requestedBuildId.value,
    requestedIssuePath.value,
  );
  if (!build) {
    requestedBuildUnavailable.value = true;
    return;
  }
  requestedBuildUnavailable.value = false;
  openBuildSettings(build, requestedIssuePath.value);
};
const dismissBuildIssueRequest = () => {
  requestedBuildUnavailable.value = false;
  handledBuildIssueKey = "";
  void router.replace({
    path: `${basePath.value}/builds`,
    query: { ...route.query, buildId: undefined, issuePath: undefined },
  });
};

const buildTargetControlId = (buildId: string, targetId: string) =>
  `build-target-${buildId}-${targetId}`;
const isSettingsIssueControl = (controlId: string) =>
  Boolean(controlId && settingsIssueControlId.value === controlId);
const focusSettingsIssue = () => {
  const controlId = settingsIssueControlId.value;
  if (!controlId) return;
  requestAnimationFrame(() => {
    if (settingsIssueControlId.value !== controlId) return;
    const direct = document.getElementById(controlId);
    const wrapper = [...document.querySelectorAll<HTMLElement>("[data-control-id]")].find(
      (element) => element.dataset.controlId === controlId,
    );
    const target =
      direct || wrapper?.querySelector<HTMLElement>("input, button, [tabindex]") || wrapper;
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.focus({ preventScroll: true });
  });
};
const showBuildSettings = (build: ReleaseBuildProfileConfig, issuePath: string) => {
  if (!flow.value) return;
  const buildIndex = flow.value.builds.findIndex((candidate) => candidate.id === build.id);
  if (buildIndex < 0) return;
  const settingsPlan = plan.value;
  const inspections = settingsPlan?.buildInspections;
  initialInspection =
    inspections && Object.hasOwn(inspections, build.id) ? inspections[build.id] : { issues: [] };
  applyDraftInspection(build, buildIndex, initialInspection);
  draftBuildInputOptions.value = planBuildInputOptions(
    flow.value,
    settingsPlan,
    catalog.value,
    build.id,
  );
  buildInputError.value = "";
  draftSettingsPlan.value = settingsPlan;
  draftUsedTargets.value = usedKeys();
  draftBuild.value = structuredClone(toRaw(build));
  settingsIssuePath.value = issuePath;
  settingsIssueControlId.value = issuePath
    ? buildIssueControlId(build, buildIndex, issuePath) || ""
    : "";
  settingsVisible.value = true;
  void nextTick().then(focusSettingsIssue);
};
const openBuildSettings = (build: ReleaseBuildProfileConfig, issuePath = "") => {
  if (
    !agent.isReady.value ||
    isManyInputEngine(catalog.value, build.engine) ||
    (!planning.value && (plan.value || plannerError.value))
  ) {
    requestedSettings.value = undefined;
    showBuildSettings(build, issuePath);
    return;
  }
  requestedSettings.value = { buildId: build.id, issuePath };
};

watch([plan, planning, plannerError], () => {
  const request = requestedSettings.value;
  if (!request || planning.value || (!plan.value && !plannerError.value)) return;
  requestedSettings.value = undefined;
  const build = flow.value?.builds.find((candidate) => candidate.id === request.buildId);
  if (build) showBuildSettings(build, request.issuePath);
});

onDeactivated(() => {
  requestedSettings.value = undefined;
});

function discardBuildSettings() {
  settingsVisible.value = false;
  draftBuild.value = undefined;
  settingsIssuePath.value = "";
  settingsIssueControlId.value = "";
  latestProducerInspectRequest += 1;
  clearTimeout(producerInspectTimer);
  producerInspectTimer = undefined;
  producerInspectionChecking.value = false;
  producerInspectionOptions.value = {};
  producerInspectionIssues.value = [];
}
const requestDiscardBuildSettings = async () => {
  if (!hasUnappliedBuildChanges.value || (await confirmDiscardStagedBuild()))
    discardBuildSettings();
};
const setDraftBuildInput = (value: string) => {
  if (draftBuild.value) selectBuildInput(draftBuild.value, draftBuildInputOptions.value, value);
};
const setDraftBuildInputs = (values: string[]) => {
  const draft = draftBuild.value;
  const config = configWithDraftBuild();
  if (!draft || !config) return;
  const refs = values.flatMap((value) => {
    const ref = draftBundleInputOptions.value.find((option) => option.value === value)?.ref;
    return ref ? [ref] : [];
  });
  if (!setBuildInputs(config, draft.id, refs)) return;
  draft.inputs = config.builds.find((build) => build.id === draft.id)?.inputs ?? [];
};
const setDraftBundleInputPath = (key: string, value: string | undefined) => {
  if (draftBuild.value) setBundleInputPath(draftBuild.value, key, value ?? "");
};
const applyBuildSettings = () => {
  if (!flow.value || !draftBuild.value || !canApplyBuildSettings.value) return;
  const currentBuild = flow.value.builds.find((build) => build.id === draftBuild.value?.id);
  if (!currentBuild) return;
  const nextBuild = structuredClone(toRaw(draftBuild.value));
  const commit = () => {
    const index = flow.value?.builds.findIndex((build) => build.id === nextBuild.id) ?? -1;
    if (index < 0 || !flow.value) return;
    if (nextBuild.beforeBuild?.length) flow.value.version = RELEASE_CONFIG_VERSION;
    flow.value.builds[index] = nextBuild;
    settingsVisible.value = false;
    draftBuild.value = undefined;
  };
  commit();
};
const buildLabel = (build: ReleaseBuildProfileConfig) =>
  build.name?.trim() || buildTypeLabel(build.type);
const buildConsumerList = (build: ReleaseBuildProfileConfig) =>
  flow.value ? outputReferenceConsumers(flow.value, { buildId: build.id }, catalog.value) : [];
const duplicateBuild = (build: ReleaseBuildProfileConfig) => {
  if (!flow.value) return;
  duplicateBuildProfile(flow.value, build.id, nanoid(), buildLabel(build), nanoid);
};
const removeBuild = (build: ReleaseBuildProfileConfig) => {
  if (!flow.value) return;
  const impact = outputReferenceChangeImpact(
    { kind: "build-remove", buildName: buildLabel(build) },
    buildConsumerList(build),
  );
  confirm.require({
    header: t("workflow-builds.remove-build-confirm-header", { name: buildLabel(build) }),
    message:
      impact.message ||
      t("workflow-builds.remove-build-confirm-message", { name: buildLabel(build) }),
    icon: "pi pi-exclamation-triangle",
    rejectProps: { label: t("workflow-builds.keep-build"), severity: "secondary", outlined: true },
    acceptProps: { label: t("workflow-builds.remove-build"), severity: "danger" },
    accept: () => {
      if (settingsVisible.value && draftBuild.value?.id === build.id) discardBuildSettings();
      if (flow.value) removeBuildProfile(flow.value, build.id);
    },
  });
};

// The field an inline "Add" was opened from, so the new Connection can be selected for it.
let pendingFieldConnection: PendingFieldConnection | undefined;
const openConnection = (
  integration: string,
  config?: Record<string, unknown>,
  field?: ReleaseFieldDefinition,
) => {
  pendingFieldConnection = config && field ? { config, field } : undefined;
  try {
    connectionDraft.value = {
      name: "",
      ...connectionDraftForIntegration(integration, appStore.providerDefinitions),
    };
    buildInputError.value = "";
    connectionVisible.value = true;
  } catch (cause) {
    connectionVisible.value = false;
    buildInputError.value =
      cause instanceof Error ? cause.message : t("workflow-builds.provider-schema-unavailable");
  }
};
const createConnection = async () => {
  if (!connectionFields.value.length || !connectionHasValue.value) return;
  if (
    !agent.isReady.value ||
    connectionsStore.status !== "ready" ||
    appStore.providerStatus !== "ready"
  )
    return;
  const fieldAtStart = pendingFieldConnection;
  connectionSaving.value = true;
  try {
    const integration = connectionDraft.value.integration;
    const record = {
      id: nanoid(),
      pluginName: integration,
      integrationName: connectionDraft.value.integrationName || undefined,
      name: connectionDraft.value.name.trim(),
      ...Object.fromEntries(
        Object.entries(connectionDraft.value.values).map(([key, value]) => [key, value.trim()]),
      ),
      createdAt: new Date().toISOString(),
      isDefault: false,
    };
    let workflowBindings = localConnectionsConfig.value.workflowBindings || [];
    let fieldAlias: string | undefined;
    if (
      fieldAtStart &&
      flow.value &&
      fieldAtStart.field.integration &&
      connectionDraftMatchesIntegration(fieldAtStart.field.integration, connectionDraft.value)
    ) {
      fieldAlias = resolveFieldConnectionAlias(
        fieldValue(fieldAtStart.config, fieldAtStart.field.key),
        fieldAtStart.field.label || fieldAtStart.field.key,
        connections.value.map((connection) => connection.id),
        releaseWorkflowConnectionAliases(flow.value, catalog.value),
      );
      workflowBindings = setWorkflowConnectionBinding(
        workflowBindings,
        flow.value.id,
        fieldAlias,
        record.id,
      );
    }
    const result = await api.execute("connections:save", {
      data: {
        ...localConnectionsConfig.value,
        connections: [...connections.value, record],
        workflowBindings,
      },
    });
    if (result.type === "error") {
      buildInputError.value = result.ipcError;
      return;
    }
    await connectionsStore.load(true);
    if (fieldAtStart && fieldAlias)
      setField(fieldAtStart.config, fieldAtStart.field.key, fieldAlias);
    if (fieldAtStart === pendingFieldConnection) pendingFieldConnection = undefined;
    connectionVisible.value = false;
  } catch (cause) {
    buildInputError.value =
      cause instanceof Error ? cause.message : t("workflow-builds.unable-save-connection");
  } finally {
    connectionSaving.value = false;
  }
};

watch(
  agent.isReady,
  (ready) => {
    if (!ready) {
      loadGeneration += 1;
      latestCompatibleRequest += 1;
      if (!flow.value) loadError.value = "";
      return;
    }
    void loadWorkflow();
  },
  { immediate: true },
);
watch([flowId, projectId], () => {
  requestedSettings.value = undefined;
  loadGeneration++;
  loadError.value = "";
  if (agent.isReady.value) void loadWorkflow();
});
watch(requestedBuildIssueKey, () => {
  if (flow.value) void openRequestedBuildIssue();
});
watch([compatibleDestinationId, compatibleSlotId], () => {
  if (flow.value) void refreshCompatibleBuilds();
});
onUnmounted(() => {
  if (beforeUnloadRegistered && typeof window !== "undefined") {
    window.removeEventListener("beforeunload", beforeUnloadHandler);
    beforeUnloadRegistered = false;
  }
  requestedSettings.value = undefined;
  loadGeneration += 1;
  latestCompatibleRequest += 1;
  latestProducerInspectRequest += 1;
  clearTimeout(producerInspectTimer);
});
</script>

<style scoped>
.builds-page {
  max-width: 1040px;
  margin: 0 auto;
  padding-bottom: 48px;
}
.autosave-state {
  color: var(--pl-muted);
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
.section-heading {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}
.eyebrow {
  color: var(--pl-muted);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.section-heading h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
  letter-spacing: -0.015em;
}
.compatible-section .section-heading h2 {
  font-size: 0.95rem;
}
.section-heading p {
  margin: 3px 0 0;
  color: var(--pl-muted);
  font-size: 0.82rem;
}
.build-count {
  color: var(--pl-muted);
  font-size: 0.8rem;
  white-space: nowrap;
}
.build-section,
.compatible-section {
  margin-bottom: 28px;
}
.build-list,
.choice-list {
  display: grid;
  gap: 8px;
}
.build-row {
  display: grid;
  gap: 0;
  padding: 12px 14px 12px 16px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-card);
  box-shadow: var(--pl-shadow-xs);
  transition:
    border-color 0.15s var(--pl-ease),
    box-shadow 0.2s var(--pl-ease);
}
.build-row:hover {
  border-color: var(--pl-border-strong);
  box-shadow: var(--pl-shadow-sm);
}
.build-row.build-invalid {
  border-color: color-mix(in srgb, var(--p-orange-500, #f97316) 40%, var(--pl-border));
}
.build-header,
.build-summary {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}
.build-summary {
  flex: 1;
}
.build-icon {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  place-items: center;
  color: var(--pl-accent);
  background: linear-gradient(
    145deg,
    var(--pl-card),
    color-mix(in srgb, var(--p-text-color) 5%, var(--pl-card))
  );
  border: 1px solid var(--pl-border);
  border-radius: 11px;
  box-shadow: var(--pl-shadow-xs);
  font-size: 18px;
}
.build-icon img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}
.build-copy {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
}
.build-copy strong {
  overflow-wrap: anywhere;
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.build-copy span {
  color: var(--pl-muted);
  font-size: 0.78rem;
}
.build-copy small {
  color: var(--pl-muted);
  font-size: 0.72rem;
  overflow-wrap: anywhere;
}
.compatible-section {
  padding: 18px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-sunken);
}
.compatible-choice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--pl-border);
  border-radius: 12px;
  background: var(--pl-card);
}
.choice-copy {
  display: grid;
  gap: 3px;
}
.choice-copy strong {
  font-size: 0.8rem;
}
.choice-copy span,
.inline-state {
  color: var(--pl-muted);
  font-size: 0.75rem;
}
.empty-state {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 44px 20px;
  border: 1px dashed var(--pl-border-strong);
  border-radius: var(--pl-radius);
  text-align: center;
}
.empty-state > i {
  color: var(--pl-muted);
  font-size: 1.6rem;
}
.empty-state strong {
  font-size: 0.9rem;
}
.empty-state span {
  max-width: 340px;
  color: var(--pl-muted);
  font-size: 0.78rem;
}
.state-copy {
  display: grid;
  justify-items: start;
  gap: 6px;
}
.state-copy span {
  font-size: 0.8rem;
}
.build-issue-context {
  display: grid;
  grid-column: 1 / -1;
  gap: 5px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--pl-accent) 35%, var(--pl-border));
  border-radius: 7px;
  background: var(--pl-sunken);
  font-size: 0.75rem;
}
.build-issue-context span {
  color: var(--pl-muted);
}
.build-issue-context code {
  overflow-wrap: anywhere;
  color: var(--pl-muted);
  font-size: 0.68rem;
}
.issue-focus {
  outline: 2px solid var(--pl-focus);
  outline-offset: 3px;
}
.settings-footer,
.settings-footer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.settings-footer {
  width: 100%;
}
.settings-footer-actions {
  justify-content: flex-end;
  margin-inline-start: auto;
}
.settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px 16px;
}
.release-field {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.release-field.wide {
  grid-column: 1 / -1;
}
.release-field > label,
.field-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--p-text-color);
}
.target-list {
  display: grid;
  gap: 6px;
}
.target-row {
  display: grid;
  grid-template-columns: 18px minmax(0, auto) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-height: 38px;
  padding: 7px 9px;
  border: 1px solid var(--pl-border);
  border-radius: 6px;
  background: var(--pl-card);
  color: var(--p-text-color);
  text-align: left;
  cursor: pointer;
}
.target-row.selected {
  border-color: var(--pl-accent);
  background: var(--p-primary-50, var(--pl-sunken));
}
.target-row:disabled {
  cursor: not-allowed;
  opacity: 0.62;
}
.target-row small {
  justify-self: end;
  color: var(--pl-muted);
  font-size: 0.68rem;
  text-align: right;
}
.build-engine {
  display: flex;
  grid-column: 1 / -1;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 12px 14px;
  background: var(--pl-sunken);
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);
}
.build-engine .field-label {
  font-size: 0.72rem;
  color: var(--pl-muted);
}
.build-engine .field-note {
  overflow-wrap: anywhere;
}
.field-note,
.inline-state {
  color: var(--pl-muted);
  font-size: 0.72rem;
}
.bundle-folder-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 0.5rem;
}
.bundle-folder-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.82rem;
}
.field-issue-error {
  color: var(--p-red-500, #ef4444);
}
:root.dark .build-row,
:root.dark .compatible-choice,
:root.dark .target-row {
  border-color: var(--p-surface-700, #3f3f46);
  background: var(--p-surface-900, #18181b);
}
:root.dark .compatible-section {
  border-color: var(--p-surface-700, #3f3f46);
  background: var(--p-surface-900, #18181b);
}
:root.dark .build-icon {
  background: var(--p-surface-800, #27272a);
}
:root.dark .target-row.selected {
  border-color: var(--pl-accent);
  background: var(--p-surface-800, #27272a);
}
:root.dark .build-issue-context {
  border-color: var(--p-surface-700, #3f3f46);
  background: var(--p-surface-900, #18181b);
}
@media (max-width: 720px) {
  .section-heading {
    align-items: flex-start;
  }
  .settings-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .release-field.wide {
    grid-column: 1;
  }
  .compatible-choice {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
