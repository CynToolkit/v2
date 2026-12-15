<template>
  <!-- One root element: the layout fades tabs with <Transition>, which cannot animate a fragment. -->
  <div class="release-flow-root">
    <div v-if="!dashboardMode" class="workflow-page">
      <Teleport v-if="actionsTarget" :to="actionsTarget">
        <span
          v-if="flow && workflowReadinessState !== 'ready' && !planErrorCount"
          class="workflow-readiness"
          :class="`state-${workflowReadinessState}`"
          role="status"
        >
          <LoadingIndicator
            v-if="workflowReadinessState === 'checking'"
            :aria-label="workflowReadinessLabel"
          />
          <template v-else>
            <i :class="workflowReadinessIcon" aria-hidden="true" />{{ workflowReadinessLabel }}
          </template>
        </span>
        <LoadingIndicator
          v-if="flow && saveState === 'saving'"
          :aria-label="t('release-flow.saving')"
        />
        <span v-else-if="flow && saveState === 'error'" class="autosave-state state-error">
          <i class="pi pi-exclamation-circle" aria-hidden="true" />
          {{ t("release-flow.error") }}
        </span>
        <SplitButton
          v-tour="'ship-button'"
          class="ship-button"
          :label="t('release-flow.ship')"
          icon="mdi mdi-rocket-launch-outline"
          :loading="running"
          :disabled="!canShip"
          :model="shipMenu"
          @click="ship()"
        />
      </Teleport>
      <main v-if="flow" class="release-page pl-workflow">
        <Message v-if="loadError" severity="error" role="alert">
          <div class="planner-error">
            <span>{{ loadError }}</span>
            <Button
              :label="t('release-flow.retry-load')"
              text
              size="small"
              :disabled="!agent.isReady.value"
              @click="loadWorkflow"
            />
          </div>
        </Message>
        <Message v-if="error" severity="error" role="alert">{{ error }}</Message>
        <Message v-if="plannerError" severity="error" role="alert">
          <div class="planner-error">
            <span>{{ t("release-flow.readiness-unavailable", { error: plannerError }) }}</span>
            <Button :label="t('release-flow.retry-plan')" text size="small" @click="refreshPlan" />
          </div>
        </Message>
        <Message v-if="knownFieldIssues.length" severity="warn" role="status">
          {{ t("release-flow.static-hints") }}
        </Message>
        <Message v-if="saveError" severity="error" role="alert">
          <div class="planner-error">
            <span>{{ saveError }}</span>
            <Button
              :label="t('release-flow.retry-save')"
              text
              size="small"
              @click="save().catch(() => {})"
            />
          </div>
        </Message>
        <section class="release-section">
          <div class="section-heading">
            <div>
              <h2>
                {{ t("release-flow.trigger")
                }}<span v-if="triggers.length" class="section-count">{{ triggers.length }}</span>
              </h2>
            </div>
            <div class="section-actions">
              <Button
                :label="t('release-flow.trigger-add')"
                icon="pi pi-plus"
                outlined
                size="small"
                severity="secondary"
                @click="openAddTrigger"
              />
            </div>
          </div>
          <article class="source-card">
            <div class="provider-icon">
              <i :class="MANUAL_TRIGGER_OPTION.icon" aria-hidden="true" />
            </div>
            <div class="source-copy">
              <strong>{{ t(MANUAL_TRIGGER_OPTION.label) }}</strong>
              <span>{{ t(MANUAL_TRIGGER_OPTION.detail) }}</span>
            </div>
          </article>
          <article
            v-for="(item, index) in triggers"
            :key="triggerKey(item)"
            class="source-card trigger-card"
          >
            <div class="provider-icon">
              <i :class="triggerSummary(item).icon" aria-hidden="true" />
            </div>
            <div class="source-copy">
              <strong>{{ t(triggerSummary(item).label) }}</strong>
              <span>{{ t(triggerSummary(item).detail, triggerSummary(item).params) }}</span>
            </div>
            <Button
              v-if="triggerHasOptions(item.kind)"
              text
              rounded
              size="small"
              severity="secondary"
              icon="pi pi-pencil"
              v-tooltip.top="t('release-flow.edit-trigger-settings')"
              :aria-label="t('release-flow.edit-trigger-settings')"
              @click="openEditTrigger(index)"
            />
            <Button
              text
              rounded
              size="small"
              severity="secondary"
              icon="pi pi-trash"
              v-tooltip.top="t('release-flow.trigger-remove')"
              :aria-label="t('release-flow.trigger-remove')"
              @click="removeTrigger(index)"
            />
          </article>
        </section>
        <section v-tour="'workflow-source'" class="release-section">
          <div class="section-heading">
            <div>
              <h2>{{ t("release-flow.source") }}</h2>
            </div>
          </div>
          <article class="source-card" :class="{ invalid: cardIssues('source').length }">
            <div class="provider-icon">
              <img
                v-if="providerIconImage(sourceIconFor(sourceDefinition))"
                :src="providerIconImage(sourceIconFor(sourceDefinition))"
                alt=""
              />
              <i
                v-else
                :class="providerIconClass(sourceIconFor(sourceDefinition))"
                aria-hidden="true"
              />
            </div>
            <div class="source-copy">
              <strong>{{ sourceDefinition?.label || flow.source.provider }}</strong>
              <span>{{ sourcePath || t("release-flow.no-source") }}</span>
            </div>
            <ReleaseStatus
              :status="
                cardIssues('source').length ? 'attention' : sourcePath ? 'ready' : 'not-configured'
              "
              :detail="firstIssueDetail(cardIssues('source'))"
            />
            <Button
              text
              rounded
              size="small"
              severity="secondary"
              icon="pi pi-pencil"
              v-tooltip.top="t('release-flow.edit-source-settings')"
              :aria-label="t('release-flow.edit-source-settings')"
              @click="sourceSettingsVisible = true"
            />
          </article>
        </section>
        <section v-tour="'workflow-destinations'" class="release-section">
          <div class="section-heading">
            <div>
              <h2>
                Destinations<span v-if="flow.destinations.length" class="section-count">{{
                  flow.destinations.length
                }}</span>
              </h2>
            </div>
            <div class="section-actions">
              <Button
                v-tour="'add-destination'"
                :label="t('release-flow.add-destination')"
                icon="pi pi-plus"
                outlined
                size="small"
                severity="secondary"
                @click="openAddDestination"
              />
            </div>
          </div>
          <div v-if="!flow.destinations.length" class="empty-card">
            <i class="mdi mdi-cloud-upload-outline" /><strong>{{
              t("release-flow.no-destinations")
            }}</strong>
            <span>{{ t("release-flow.add-destination-hint") }}</span>
          </div>
          <article
            v-for="(destination, index) in flow.destinations"
            :key="destination.id"
            v-tour="destination.id === lastAddedDestinationId ? 'destination-new' : undefined"
            class="job-card"
            :class="{
              disabled: !destination.enabled && !isDestinationUnavailable(destination),
              unavailable: isDestinationUnavailable(destination),
              invalid:
                !isDestinationUnavailable(destination) &&
                cardIssues(`destinations.${index}`).length,
            }"
          >
            <div class="job-header">
              <ToggleSwitch
                class="row-switch"
                :model-value="destination.enabled"
                v-tooltip.top="
                  destination.enabled
                    ? t('release-flow.skip-destination')
                    : t('release-flow.include-destination')
                "
                @update:model-value="destination.enabled = $event"
                :aria-label="
                  t('release-flow.include-in-release', {
                    label: destinationDisplayLabel(destination),
                  })
                "
              />
              <div class="provider-icon">
                <img
                  v-if="
                    providerIconImage(
                      destinationIconFor(
                        destination.provider,
                        destinationDefinition(destination.provider)?.icon,
                      ),
                    )
                  "
                  :src="
                    providerIconImage(
                      destinationIconFor(
                        destination.provider,
                        destinationDefinition(destination.provider)?.icon,
                      ),
                    )
                  "
                  alt=""
                />
                <i
                  v-else
                  :class="
                    providerIconClass(
                      destinationIconFor(
                        destination.provider,
                        destinationDefinition(destination.provider)?.icon,
                      ),
                    )
                  "
                  aria-hidden="true"
                />
              </div>
              <div class="job-title">
                <strong>{{ destinationDisplayLabel(destination) }}</strong
                ><span>{{ destinationSummary(destination) }}</span>
              </div>
              <ReleaseStatus
                :status="
                  isDestinationUnavailable(destination)
                    ? 'unavailable'
                    : destinationReadiness(destination, index)
                "
                :label="
                  isDestinationUnavailable(destination)
                    ? t('release-flow.cloud-unavailable')
                    : undefined
                "
                :detail="firstIssueDetail(cardIssues(`destinations.${index}`))"
              />
              <Button
                v-if="
                  shipScopeAvailable &&
                  destination.enabled &&
                  !isDestinationUnavailable(destination)
                "
                :disabled="!canShipTo(destination)"
                text
                rounded
                size="small"
                severity="secondary"
                icon="mdi mdi-rocket-launch-outline"
                v-tooltip.top="t('release-flow.ship-only-tooltip')"
                :aria-label="
                  t('release-flow.ship-only', { label: destinationDisplayLabel(destination) })
                "
                @click="shipTo(destination)"
              />
              <Button
                :disabled="isDestinationUnavailable(destination)"
                text
                rounded
                size="small"
                severity="secondary"
                icon="pi pi-pencil"
                v-tooltip.top="t('release-flow.edit-destination-settings')"
                :aria-label="
                  t('release-flow.edit-destination', {
                    label: destinationDisplayLabel(destination),
                  })
                "
                @click="openDestinationSettings(destination)"
              />
              <Button
                v-tour="
                  destination.id === lastAddedDestinationId ? 'destination-toggle' : undefined
                "
                :disabled="isDestinationUnavailable(destination)"
                class="destination-toggle"
                v-tooltip.top="
                  isDestinationExpanded(destination.id)
                    ? t('release-flow.hide-deployments')
                    : t('release-flow.show-deployments')
                "
                text
                rounded
                severity="secondary"
                size="small"
                :icon="
                  isDestinationExpanded(destination.id) ? 'pi pi-chevron-up' : 'pi pi-chevron-down'
                "
                :aria-expanded="isDestinationExpanded(destination.id)"
                :aria-controls="`destination-slots-${destination.id}`"
                :aria-label="
                  t('release-flow.deployments-for', {
                    action: isDestinationExpanded(destination.id)
                      ? t('release-flow.hide')
                      : t('release-flow.show'),
                    label: destinationDisplayLabel(destination),
                  })
                "
                @click="toggleDestinationExpanded(destination.id)"
              />
            </div>
            <div
              v-if="!isDestinationUnavailable(destination) && isDestinationExpanded(destination.id)"
              :id="`destination-slots-${destination.id}`"
              class="slot-list"
            >
              <div
                v-for="(slot, slotIndex) in destination.slots"
                :key="slot.id"
                class="slot-row"
                :class="{
                  unavailable: slotUnavailableReason(slot),
                  disabled: !destination.enabled || !slot.enabled,
                }"
              >
                <ToggleSwitch
                  class="row-switch"
                  :model-value="slot.enabled"
                  v-tooltip.top="
                    slot.enabled
                      ? t('release-flow.skip-deployment')
                      : t('release-flow.include-deployment')
                  "
                  @update:model-value="slot.enabled = $event"
                  :aria-label="
                    t('release-flow.include-deployment-release', {
                      label: deploymentSlotLabel(slot, slotIndex, destination),
                    })
                  "
                />
                <div class="deployment-main">
                  <OutputIcon
                    :icon="slotProducerIcon(slot)"
                    :badge="findOutputOption(slot.input)?.icon"
                    v-tooltip.top="findOutputOption(slot.input)?.label"
                  />
                  <span
                    ><strong>{{ deploymentSlotLabel(slot, slotIndex, destination) }}</strong
                    ><small
                      ><template v-for="(part, partIndex) in slotSubtitleParts(destination, slot)"
                        ><template v-if="partIndex"> · </template>{{ part }}</template
                      ><template
                        v-if="slot.name?.trim() && folderDeployment(destination, slot, slotIndex)"
                      >
                        <template v-if="slotSubtitleParts(destination, slot).length"> · </template
                        >{{ folderDeployment(destination, slot, slotIndex)?.base
                        }}<strong>{{
                          folderDeployment(destination, slot, slotIndex)?.name
                        }}</strong>
                      </template></small
                    ></span
                  >
                </div>
                <ReleaseStatus
                  :status="slotStatus(slot)"
                  :label="slotUnavailableReason(slot)"
                  :detail="firstIssueDetail(slotCardIssues(slot))"
                />
                <Select
                  v-if="!slot.input || slotIssues(slot).length"
                  :key="`${slot.id}:${outputPickerResets}`"
                  v-tour="
                    destination.id === lastAddedDestinationId && slotIndex === 0
                      ? 'slot-output'
                      : undefined
                  "
                  class="slot-output-select"
                  size="small"
                  :model-value="releaseOutputRefValue(slot.input)"
                  :options="slotOutputChoices(destination)"
                  optionLabel="label"
                  optionValue="value"
                  :placeholder="t('release-flow.choose-output')"
                  :aria-label="
                    t('release-flow.output-for', {
                      label: deploymentSlotLabel(slot, slotIndex, destination),
                    })
                  "
                  @update:model-value="chooseSlotOutput(destination, slot, $event)"
                />
                <Button
                  text
                  rounded
                  severity="secondary"
                  size="small"
                  icon="pi pi-pencil"
                  v-tooltip.top="t('release-flow.edit-deployment-settings')"
                  :aria-label="
                    t('release-flow.edit-deployment', {
                      label: deploymentSlotLabel(slot, slotIndex, destination),
                    })
                  "
                  @click="openSlotSettings(destination, slot)"
                />
              </div>
              <Button
                :label="t('release-flow.add-deployment')"
                icon="pi pi-plus"
                text
                severity="secondary"
                size="small"
                class="add-slot"
                @click="addSlot(destination)"
              />
            </div>
          </article>
        </section>
        <NotificationTargets
          :flow="flow"
          :catalog="appStore.releaseCatalog"
          :project-id="projectId"
        />
      </main>
      <main v-else class="release-page">
        <Message v-if="loadError" severity="error" role="alert">
          {{ loadError }}
          <Button
            :label="t('release-flow.retry')"
            text
            @click="loadWorkflow"
            :disabled="!agent.isReady.value"
          />
          <Button :label="t('home.back-to-workflows')" text @click="router.push('/workflows')" />
        </Message>
        <div
          v-else-if="agent.isReady.value"
          class="config-skeleton"
          role="status"
          aria-busy="true"
          :aria-label="t('release-flow.loading-workflow-label')"
        >
          <span class="sk sk-heading" />
          <span class="sk sk-card" />
          <span class="sk sk-heading" />
          <span v-for="n in 3" :key="n" class="sk sk-card" />
        </div>
        <p v-else role="status">
          {{ t("release-flow.engine-disconnected") }}
        </p>
      </main>
    </div>
    <Dialog
      class="pl-dialog"
      v-if="dashboardMode && dashboardRecoveryVisible"
      :visible="true"
      :modal="!(workflowLoading || sourceInspectionPending || planning || saveState === 'saving')"
      :header="
        loadError
          ? t('home.dashboard-ship-load-failed-title')
          : flow
            ? t('home.dashboard-ship-blocked')
            : t('home.ship')
      "
      :style="dialogStyle"
      @update:visible="(visible) => !visible && emit('closeDashboard')"
    >
      <LoadingIndicator
        v-if="workflowLoading || sourceInspectionPending || planning || saveState === 'saving'"
        :aria-label="
          workflowLoading ? t('home.dashboard-ship-loading') : t('home.dashboard-ship-checking')
        "
      />
      <Message v-else-if="loadError" severity="error" role="alert">
        <div class="planner-error">
          <span>{{ loadError }}</span>
          <Button
            :label="t('home.dashboard-ship-retry')"
            text
            size="small"
            :disabled="!agent.isReady.value"
            @click="loadWorkflow"
          />
          <Button
            v-if="!agent.isReady.value"
            :label="t('home.reconnect-engine')"
            text
            size="small"
            @click="
              agent.reconnect().catch((cause) => {
                error = String(cause);
              })
            "
          />
        </div>
      </Message>
      <template v-else>
        <p v-if="selectedBlocker">{{ t("home.dashboard-ship-resolve-blockers") }}</p>
        <ul v-if="blockingIssues.length" class="issue-summary">
          <li v-for="issue in blockingIssues" :key="`${issue.code}:${issue.path}:${issue.message}`">
            {{ issueText(issue) }}
          </li>
        </ul>
        <p v-else>{{ dashboardRecoveryMessage }}</p>
        <Button
          v-if="saveError"
          :label="t('home.dashboard-ship-retry-save')"
          text
          @click="save().catch(() => {})"
        />
        <Button
          v-if="plannerError"
          :label="t('home.dashboard-ship-retry-planning')"
          text
          @click="refreshPlan"
        />
        <Button
          v-if="dashboardMode && error && canShip"
          :label="t('home.dashboard-ship-review-release')"
          text
          @click="reviewDashboardRelease"
        />
        <Button
          v-if="!agent.isReady.value"
          :label="t('home.reconnect-engine')"
          text
          @click="
            agent.reconnect().catch((cause) => {
              error = String(cause);
            })
          "
        />
      </template>
      <template #footer>
        <Button :label="t('home.dashboard-ship-back')" text @click="emit('closeDashboard')" />
        <Button
          v-if="flow"
          :label="t('home.dashboard-ship-configuration')"
          icon="pi pi-arrow-right"
          @click="openDashboardWorkflow"
        />
      </template>
    </Dialog>
    <ConfirmDialog group="workflow-destructive" />
    <Dialog
      class="pl-dialog"
      v-model:visible="addDestinationVisible"
      modal
      :header="t('release-flow.add-destination-title')"
      :style="{ width: '500px', maxWidth: '94vw' }"
    >
      <div
        v-if="availableDestinations.length"
        v-tour="'add-destination-dialog'"
        class="destination-picker"
      >
        <button
          v-for="destination in availableDestinations"
          :key="destination.id"
          type="button"
          class="destination-choice"
          @click="addDestination(destination.id)"
        >
          <span class="provider-icon">
            <img
              v-if="providerIconImage(destinationIconFor(destination.id, destination.icon))"
              :src="providerIconImage(destinationIconFor(destination.id, destination.icon))"
              alt=""
            />
            <i
              v-else
              :class="providerIconClass(destinationIconFor(destination.id, destination.icon))"
              aria-hidden="true"
            />
          </span>
          <span><strong>{{ destination.label }}</strong></span>
          <i class="pi pi-plus" aria-hidden="true" />
        </button>
      </div>
      <p v-else class="empty-card">{{ t("release-flow.all-destinations-added") }}</p>
      <template #footer>
        <Button :label="t('release-flow.cancel')" text @click="addDestinationVisible = false" />
      </template>
    </Dialog>
    <Dialog
      class="pl-dialog"
      v-model:visible="attentionVisible"
      modal
      :header="t('release-flow.needs-attention')"
      :style="dialogStyle"
    >
      <p class="attention-copy">{{ t("release-flow.planner-authoritative") }}</p>
      <ul class="issue-summary">
        <li
          v-for="issue in attentionIssues"
          :key="`${issue.code}:${issue.path}:${issue.severity}:${issue.message}`"
        >
          <Tag :value="issue.severity" :severity="issue.severity === 'error' ? 'danger' : 'warn'" />
          <span>{{ issueText(issue) }}</span>
          <Button
            v-if="isBuildIssue(issue)"
            :label="t('release-flow.configure-build')"
            text
            size="small"
            @click="openBuildIssue(issue)"
          />
          <Button
            v-else-if="issue.path?.startsWith('source')"
            :label="t('release-flow.edit-source')"
            text
            size="small"
            @click="openIssueEditor(issue)"
          />
          <Button
            v-else-if="issue.path?.startsWith('destinations')"
            :label="t('release-flow.edit-destination-short')"
            text
            size="small"
            @click="openIssueEditor(issue)"
          />
        </li>
      </ul>
    </Dialog>
    <NewBuildDialog
      v-model:visible="newBuildVisible"
      :flow="flow"
      :catalog="catalog"
      :destination-id="newBuildTarget?.destinationId"
      :slot-id="newBuildTarget?.slotId"
      @create="createNewBuild"
    />
    <Dialog
      class="pl-dialog"
      v-model:visible="triggerDialogVisible"
      modal
      :header="
        t(editingTrigger === null ? 'release-flow.trigger-add' : 'release-flow.edit-trigger')
      "
      :style="dialogStyle"
    >
      <p v-if="editingTrigger === null" class="trigger-help">
        {{ t("release-flow.trigger-help") }}
      </p>
      <div v-if="editingTrigger === null" class="trigger-group">
        <label v-for="kind in addableTriggerKinds" :key="kind" class="trigger-option">
          <input
            type="radio"
            name="release-trigger"
            :value="kind"
            :checked="kind === draft.kind"
            @change="draft = defaultTrigger(kind)"
          />
          <i :class="TRIGGER_OPTIONS[kind].icon" aria-hidden="true" />
          <span class="trigger-option-copy">
            <strong>{{ t(TRIGGER_OPTIONS[kind].label) }}</strong>
            <small>{{ t(TRIGGER_OPTIONS[kind].detail) }}</small>
          </span>
        </label>
      </div>
      <div v-if="draft.kind === 'schedule'" class="settings-grid trigger-fields">
        <label class="trigger-field">
          <span class="field-label">{{ t("release-flow.trigger-preset") }}</span>
          <Select
            :model-value="presetFor(draft.cron)"
            :options="schedulePresets"
            option-label="label"
            option-value="value"
            @update:model-value="$event && (draft = { kind: 'schedule', cron: $event })"
          />
        </label>
        <label class="trigger-field">
          <span class="field-label">{{ t("release-flow.trigger-cron") }}</span>
          <InputText
            class="trigger-cron"
            :model-value="draft.cron"
            :invalid="!!draftProblem"
            spellcheck="false"
            @update:model-value="draft = { kind: 'schedule', cron: String($event ?? '') }"
          />
          <small v-if="draftProblem" class="trigger-error">{{
            t("release-flow.trigger-cron-invalid")
          }}</small>
          <small v-else>{{ t("release-flow.trigger-cron-help") }}</small>
        </label>
        <div v-if="!draftProblem && nextRuns.length" class="trigger-field trigger-field-wide">
          <span class="field-label">{{ t("release-flow.trigger-next-runs") }}</span>
          <ul class="trigger-runs">
            <li v-for="run in nextRuns" :key="run">{{ run }}</li>
          </ul>
        </div>
      </div>
      <div v-else-if="draft.kind === 'source-change'" class="settings-grid trigger-fields">
        <label class="trigger-field">
          <span class="field-label">{{ t("release-flow.trigger-settle") }}</span>
          <InputNumber
            :model-value="draft.settleSeconds ?? null"
            :min="MIN_SOURCE_SETTLE_SECONDS"
            :max="MAX_SOURCE_SETTLE_SECONDS"
            :use-grouping="false"
            show-buttons
            @update:model-value="
              typeof $event === 'number' &&
              (draft = { kind: 'source-change', settleSeconds: $event })
            "
          />
        </label>
      </div>
      <template #footer>
        <Button
          :label="t(editingTrigger === null ? 'release-flow.trigger-add' : 'release-flow.done')"
          :disabled="!!draftProblem"
          @click="saveTrigger"
        />
      </template>
    </Dialog>
    <Dialog
      class="pl-dialog"
      v-model:visible="sourceSettingsVisible"
      modal
      :header="t('release-flow.edit-source')"
      :style="dialogStyle"
      ><div v-if="flow && sourceDefinition" class="settings-grid">
        <template v-for="field in sourceDefinition.fields || []" :key="field.key">
          <ReleaseFieldControl
            :field="field"
            :value="fieldValue(flow.source.config, field.key)"
            :options="fieldOptions(field)"
            :input-id="`source-${field.key}`"
            :options-pending="sourceInspectionPending && !inspectionOptions[field.key]"
            :issues="fieldIssues(`source.${field.key}`)"
            :test="sourceFieldTests[field.key]"
            :connection-binding="connectionBindingFor(fieldValue(flow.source.config, field.key))"
            @update:value="
              field.type === 'connection'
                ? setConnectionFieldAlias(flow.source.config, field, $event)
                : setSourceField(field.key, $event)
            "
            @update:connection-binding="bindConnectionField(flow.source.config, field, $event)"
            @add-connection="openConnection($event, flow.source.config, field)"
            @test="testSourceField(field)"
            @reconnect="reconnectSourceField(field)"
          />
        </template>
      </div>
      <template #footer>
        <Button
          v-if="sourceDefinition?.requiresAgentInspection"
          :label="t('home.refresh')"
          icon="pi pi-refresh"
          severity="secondary"
          text
          :loading="sourceInspectionPending"
          :disabled="
            !agent.isReady.value || !flow || !shouldInspectReleaseProviderConfig(flow.source.config)
          "
          @click="inspectSource(true)"
        />
        <Button :label="t('release-flow.done')" @click="sourceSettingsVisible = false" />
      </template>
    </Dialog>
    <Dialog
      class="pl-dialog"
      v-model:visible="destinationSettingsVisible"
      modal
      :style="dialogStyle"
    >
      <template #header="{ headerId }">
        <div class="dialog-title-row">
          <span :id="headerId" class="p-dialog-title">{{
            t("release-flow.edit-destination-short")
          }}</span
          ><Tag
            v-if="settingsDestination && !settingsDestination.enabled"
            severity="secondary"
            :value="t('release-flow.state-disabled')"
          />
        </div>
      </template>
      <div v-if="settingsDestination" class="settings-grid">
        <div class="release-field wide">
          <label :for="`destination-name-${settingsDestination.id}`">{{
            t("release-flow.destination-name")
          }}</label>
          <InputText
            :id="`destination-name-${settingsDestination.id}`"
            v-model="settingsDestination.name"
            :placeholder="t('release-flow.optional-studio')"
            autocomplete="off"
          />
        </div>
        <template
          v-for="field in destinationDefinition(settingsDestination.provider)?.fields || []"
          :key="field.key"
          ><ReleaseFieldControl
            :field="field"
            :value="fieldValue(settingsDestination.config, field.key)"
            :options="fieldOptions(field)"
            :discovery="fieldDiscovery(field)"
            :input-id="`destination-${settingsDestination.id}-${field.key}`"
            :connection-binding="
              connectionBindingFor(fieldValue(settingsDestination.config, field.key))
            "
            :issues="
              fieldIssues(
                `destinations.${flow?.destinations.indexOf(settingsDestination)}.config.${field.key}`,
              )
            "
            @update:value="
              field.type === 'connection'
                ? setConnectionFieldAlias(settingsDestination.config, field, $event)
                : setField(settingsDestination.config, field.key, $event)
            "
            @update:connection-binding="
              bindConnectionField(settingsDestination.config, field, $event)
            "
            @add-connection="openConnection($event, settingsDestination.config, field)"
            @retry-discovery="discovery.reload()"
        /></template>
        <ReleaseHooks
          v-model="settingsDestination.beforeDeploy"
          stage="beforeDeploy"
          destination-defaults
          :values="{ PIPELAB_DESTINATION_ID: settingsDestination.id }"
        />
        <ReleaseHooks
          v-model="settingsDestination.afterDeploy"
          stage="afterDeploy"
          :values="{ PIPELAB_DESTINATION_ID: settingsDestination.id }"
        />
      </div>
      <template #footer>
        <div class="settings-footer">
          <Button
            :label="t('release-flow.remove-destination')"
            icon="pi pi-trash"
            text
            severity="danger"
            @click="settingsDestination && removeDestination(settingsDestination.id)"
          />
          <span class="settings-footer-spacer" />
          <Button :label="t('release-flow.done')" @click="destinationSettingsVisible = false" />
        </div>
      </template>
    </Dialog>
    <Dialog class="pl-dialog" v-model:visible="slotSettingsVisible" modal :style="dialogStyle">
      <template #header="{ headerId }">
        <div class="dialog-title-row">
          <span :id="headerId" class="p-dialog-title">{{
            t("release-flow.deployment-settings")
          }}</span
          ><Tag
            v-if="settingsSlot && !settingsSlot.enabled"
            severity="secondary"
            :value="t('release-flow.state-disabled')"
          />
        </div>
      </template>
      <div v-if="settingsDestination && settingsSlot" class="settings-grid">
        <div class="release-field wide">
          <label :for="`slot-${settingsSlot.id}-name`">{{
            t("release-flow.deployment-name")
          }}</label>
          <InputText
            :id="`slot-${settingsSlot.id}-name`"
            :model-value="settingsSlot.name ?? ''"
            :placeholder="
              deploymentSlotLabel(
                settingsSlot,
                settingsDestination.slots.indexOf(settingsSlot),
                settingsDestination,
              )
            "
            @update:model-value="settingsSlot.name = $event?.trim() ? $event : undefined"
          />
        </div>
        <div class="release-field wide">
          <label>{{ t("release-flow.output") }}</label
          ><Select
            :model-value="releaseOutputRefValue(settingsSlot.input)"
            :options="
              slotOutputOptionsFor(
                destinationDefinition(settingsDestination.provider),
                outputOptions,
              )
            "
            optionLabel="label"
            optionValue="value"
            @update:model-value="setSlotInput(settingsDestination, settingsSlot, $event)"
          />
          <small
            v-for="issue in slotIssues(settingsSlot)"
            :key="`${issue.code}:${issue.path}:${issue.severity}:${issue.message}`"
            class="field-issue"
            :class="issue.severity === 'error' ? 'field-issue-error' : 'field-issue-warning'"
            >{{ issueText(issue) }}</small
          >
        </div>
        <template
          v-for="field in destinationDefinition(settingsDestination.provider)?.slotFields || []"
          :key="field.key"
          ><ReleaseFieldControl
            :field="field"
            :value="fieldValue(settingsSlot.config, field.key)"
            :options="fieldOptions(field)"
            :discovery="fieldDiscovery(field)"
            :input-id="`slot-${settingsSlot.id}-${field.key}`"
            :connection-binding="connectionBindingFor(fieldValue(settingsSlot.config, field.key))"
            :issues="
              fieldIssues(
                `destinations.${flow?.destinations.indexOf(settingsDestination)}.slots.${settingsDestination?.slots.indexOf(settingsSlot)}.config.${field.key}`,
              )
            "
            @update:value="
              field.type === 'connection'
                ? setConnectionFieldAlias(settingsSlot.config, field, $event)
                : setField(settingsSlot.config, field.key, $event)
            "
            @update:connection-binding="bindConnectionField(settingsSlot.config, field, $event)"
            @add-connection="openConnection($event, settingsSlot.config, field)"
            @retry-discovery="discovery.reload()"
        /></template>
        <ReleaseHooks
          v-model="settingsSlot.beforeDeploy"
          v-model:before-deploy-mode="slotBeforeDeployMode"
          stage="beforeDeploy"
          :values="{
            PIPELAB_DESTINATION_ID: settingsDestination.id,
            PIPELAB_DEPLOYMENT_SLOT_ID: settingsSlot.id,
          }"
        />
      </div>
      <template #footer>
        <div class="settings-footer">
          <Button
            :label="t('release-flow.remove-deployment')"
            icon="pi pi-trash"
            text
            severity="danger"
            @click="
              settingsDestination &&
              settingsSlot &&
              removeSlot(settingsDestination, settingsSlot.id)
            "
          />
          <span class="settings-footer-spacer" />
          <Button :label="t('release-flow.done')" @click="slotSettingsVisible = false" />
        </div>
      </template>
    </Dialog>
    <AddConnectionDialog
      v-model:name="connectionDraft.name"
      v-model:values="connectionDraft.values"
      :visible="connectionVisible"
      :integration="connectionDraft.integration"
      :integration-name="connectionDraft.integrationName"
      :saving="connectionSaving"
      @cancel="cancelConnection"
      @save="createConnection"
    />
    <Dialog
      class="pl-dialog"
      v-if="!dashboardMode || releaseDetailsVisible"
      :visible="releaseDetailsVisible"
      modal
      :header="
        dashboardMode
          ? t('home.dashboard-ship-confirmation-title', { name: flow?.name || '' })
          : t('release-flow.release-details')
      "
      :style="dialogStyle"
      @update:visible="(visible) => !visible && cancelReleaseDetails()"
      ><div class="settings-grid">
        <p v-if="shipScope.length" class="ship-scope-note">
          {{ t("release-flow.ship-only-note", { names: shipScopeLabels }) }}
        </p>
        <ReleaseDestinationAccountPreview :previews="shippingConnectionPreviews" />
        <div class="release-field">
          <label for="release-version">{{ t("release-flow.version") }}</label
          ><InputText id="release-version" v-model="releaseVersion" placeholder="1.0.0" />
        </div>
        <div class="release-field wide">
          <label for="release-description">{{ t("release-flow.description") }}</label
          ><Textarea id="release-description" v-model="releaseDescription" rows="3" />
        </div>
      </div>
      <template #footer
        ><Button
          :label="dashboardMode ? t('home.dashboard-ship-back') : t('release-flow.cancel')"
          text
          @click="cancelReleaseDetails" /><Button
          :label="t('release-flow.ship-release')"
          icon="mdi mdi-rocket-launch-outline"
          :loading="running"
          :disabled="!releaseVersion.trim() || !readyToShip(shipScope)"
          @click="runShip" /></template
    ></Dialog>
  </div>
</template>

<script setup lang="ts">
import LoadingIndicator from "../components/LoadingIndicator.vue";
import { vTour } from "@renderer/tour";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import { computed, onUnmounted, ref, toRaw, watch } from "vue";
import { nanoid } from "nanoid";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { formatDateTime } from "../utils/format-date";
import { availabilityText } from "../utils/validation-issue-text";
import { useValidationIssueText } from "../composables/useValidationIssueText";
import { useConfirm } from "primevue/useconfirm";
import type {
  ReleaseBeforeDeployMode,
  ReleaseConfig,
  ReleaseDestinationConfig,
  ReleaseDestinationSlot,
  ReleaseFieldDefinition,
  ReleaseFieldOption,
  ReleaseOutputRef,
  ValidationIssue,
} from "@pipelab/shared";
import {
  deploymentFolderName,
  deploymentFolderPath,
  isRecord,
  MAX_SOURCE_SETTLE_SECONDS,
  MIN_SOURCE_SETTLE_SECONDS,
  cronProblem,
  type ReleaseTriggerConfig,
  releaseBeforeDeployMode,
} from "@pipelab/shared";
import { useAPI } from "../composables/api";
import { useConnectionDiscovery } from "../composables/connection-discovery";
import { useFiles } from "../store/files";
import type {
  ReleaseFieldDiscovery,
  ReleaseFieldTest,
} from "../components/ReleaseFieldControl.types";
import { useWorkflowTab } from "../composables/workflow-header-state";
import { useWorkflowDocument } from "../composables/useWorkflowDocument";
import { publishRunEvent } from "./run-events";
import {
  MANUAL_TRIGGER_OPTION,
  SCHEDULE_PRESETS,
  TRIGGER_OPTIONS,
  addableKinds,
  defaultTrigger,
  triggerHasOptions,
  triggerSummary,
  upcomingRuns,
} from "./release-trigger";
import {
  notifyRunFinished,
  requestNotificationPermission,
  runOutcome,
  shouldNotify,
} from "../utils/run-notifications";
import { useDestinationIcon } from "../composables/useDestinationIcon";
import { useAppStore } from "../store/app";
import { useConnectionsStore } from "../store/connections";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { uiEnvironment } from "../composables/ui-runtime";
import {
  addCompatibleBuild,
  appendReleaseDestinationInstance,
  connectionMatchesIntegration,
  dashboardShipIntentAction,
  blockerAtIndex,
  clampBlockerIndex,
  deploymentIdentity,
  deploymentSlotLabel as modelDeploymentSlotLabel,
  issuesForPath,
  deduplicateValidationIssues,
  invalidEnvironmentBindingPaths,
  missingRequiredFieldIssues,
  planOutputOptions,
  selectSlotOutput,
  readinessStatus,
  releaseCanRun,
  shouldInspectReleaseProviderConfig,
  releaseBlockerPresentation,
  releaseReadinessState,
  releaseRepairRoute,
  releaseOutputRefValue,
  runAfterSuccessfulSave,
  type CompatibleBuildCandidate,
  type ReleaseTranslate,
  slotOutputOptionsFor,
} from "./release-flow-model";
import {
  hasUnsavedReleaseWorkflowState,
  preventBeforeUnloadIfUnsaved,
} from "./workflow-builds-state";
import {
  connectionDraftForIntegration,
  connectionFieldsForIntegration,
  connectionDraftMatchesIntegration,
  connectionOptionsForIntegration,
  persistWorkflowConnectionAliasRename,
  releaseWorkflowConnectionAliases,
  releaseDestinationConnectionPreviews,
  releaseDestinationLabel,
  renameWorkflowConnectionAlias,
  resolveDesktopWorkflowConnectionValues,
  connectionValues as valuesOfConnection,
  integrationForReference,
  unchosenWorkflowConnectionAliases,
  setWorkflowConnectionBinding,
  resolveFieldConnectionAlias,
  suggestWorkflowConnectionAlias,
  workflowConnectionBindingValue,
} from "../utils/release-connection-bindings";
import { submitDesktopWorkflowExecution } from "../utils/workflow-execution-input";
import {
  sourceIcon,
  providerIconClass,
  providerOwning,
  providerIconImage,
  providerMetadataIcon,
} from "../utils/provider-icons";
import type {
  ReleaseFlowProps,
  ReleaseFlowEmits,
  PendingBlockerConnection,
  NewBuildTarget,
  ShipOptions,
} from "./release-flow.types";
import Button from "primevue/button";
import SplitButton from "primevue/splitbutton";
import ConfirmDialog from "primevue/confirmdialog";
import Dialog from "primevue/dialog";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import ReleaseHooks from "../components/ReleaseHooks.vue";
import AddConnectionDialog from "../components/AddConnectionDialog.vue";
import { watchDebounced } from "@vueuse/core";
import ReleaseFieldControl from "../components/ReleaseFieldControl.vue";
import ReleaseDestinationAccountPreview from "../components/ReleaseDestinationAccountPreview.vue";
import NewBuildDialog from "../components/NewBuildDialog.vue";
import NotificationTargets from "../components/NotificationTargets.vue";
import OutputIcon from "../components/OutputIcon.vue";
import ReleaseStatus from "../components/ReleaseStatus.vue";
import type { ReleaseStatusKind } from "../components/ReleaseStatus.types";
import type { ConnectionDraft } from "../utils/release-connection-bindings.types";
import type { PendingFieldConnection } from "../utils/release-connection-bindings.types";

const route = useRoute();
const actionsTarget = useWorkflowTab(() => void workflowDoc.sync());
const router = useRouter();
const props = withDefaults(defineProps<ReleaseFlowProps>(), { dashboardMode: false });
const emit = defineEmits<ReleaseFlowEmits>();
const { t, te } = useI18n();
const issueText = useValidationIssueText();
const translate: ReleaseTranslate = (key, params) =>
  (t as (key: string, params?: Record<string, unknown>) => string)(key, params);
const api = useAPI();
const confirm = useConfirm();
const appStore = useAppStore();
const fileStore = useFiles();
const connectionsStore = useConnectionsStore();
const agent = useAgentAvailability();
const flowId = computed(() =>
  props.dashboardMode ? props.dashboardFlowId || "" : String(route.params.flowId),
);
const projectId = computed(() =>
  props.dashboardMode ? props.dashboardProjectId || "" : String(route.params.projectId),
);
const catalog = computed(() => appStore.releaseCatalog);
// The workflow, its plan and the save queue are shared with every tab; this page edits them.
// On its own (the dashboard's Ship dialog) the page gets a document of its own.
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
const plannerIssues = computed<ValidationIssue[]>(() => plan.value?.issues ?? []);
const inspectionIssues = ref<ValidationIssue[]>([]);
const invalidEnvironmentPaths = computed(() =>
  flow.value ? invalidEnvironmentBindingPaths(flow.value) : [],
);
const knownFieldIssues = computed(() =>
  flow.value && !plan.value
    ? missingRequiredFieldIssues(flow.value, catalog.value, undefined, translate).map((issue) => ({
        ...issue,
        severity: "warning" as const,
      }))
    : [],
);
// Connections are resolved at run time; surface an unbound or missing one before Ship instead of after it.
/** Paths of the enabled destination fields (and their slots) that hold one of these aliases. */
const destinationConnectionPaths = (aliases: ReadonlySet<string>) => {
  const paths: string[] = [];
  flow.value?.destinations.forEach((destination, index) => {
    if (!destination.enabled) return;
    const definition = destinationDefinition(destination.provider);
    for (const field of definition?.fields ?? []) {
      if (field.type === "connection" && aliases.has(String(destination.config[field.key] ?? "")))
        paths.push(`destinations.${index}.config.${field.key}`);
    }
    destination.slots.forEach((slot, slotIndex) => {
      if (!slot.enabled) return;
      for (const field of definition?.slotFields ?? []) {
        if (field.type === "connection" && aliases.has(String(slot.config[field.key] ?? "")))
          paths.push(`destinations.${index}.slots.${slotIndex}.config.${field.key}`);
      }
    });
  });
  return paths;
};
const connectionBindingIssues = computed<ValidationIssue[]>(() => {
  if (
    !flow.value ||
    connectionsStore.status !== "ready" ||
    appStore.providerStatus !== "ready" ||
    !plan.value
  )
    return [];
  // Every field using an alias nobody chose a Connection for, not only the first one found:
  // two destinations can share an alias (two Steam apps on one account).
  const unchosen = new Set(
    unchosenWorkflowConnectionAliases(
      flow.value,
      catalog.value,
      localConnectionsConfig.value,
      plan.value,
    ),
  );
  const notChosen = destinationConnectionPaths(unchosen).map((path): ValidationIssue => {
    // Same sentence the provider's own "account required" check uses when the field is empty.
    const provider = blockerFieldContext({
      code: "connection.unresolved.not-chosen",
      message: "",
      severity: "error",
      path,
    }).connectionLabel;
    return provider
      ? {
          code: "connection.unresolved.not-chosen",
          message: `A ${provider} account connection is required.`,
          params: { provider },
          severity: "error",
          path,
        }
      : {
          code: "connection.unresolved",
          message: "A connection is required.",
          params: { message: "A connection is required." },
          severity: "error",
          path,
        };
  });
  try {
    resolveDesktopWorkflowConnectionValues(
      flow.value,
      catalog.value,
      localConnectionsConfig.value,
      appStore.providerDefinitions,
      plan.value,
    );
    return notChosen;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : t("release-flow.a-connection-error");
    // Already reported above, for every field that uses the alias.
    if (/has no remembered Connection/.test(message)) return notChosen;
    const alias = /alias '([^']+)'|Connection '([^']+)'/.exec(message);
    const reference = alias?.[1] ?? alias?.[2];
    const [path] = reference ? destinationConnectionPaths(new Set([reference])) : [];
    return [
      ...notChosen,
      {
        code: "connection.unresolved",
        message,
        params: { message },
        severity: "error",
        ...(path ? { path } : {}),
      },
    ];
  }
});
/**
 * A Folder deployment clears its own subfolder before filling it, and the run refuses to when it
 * holds files Pipelab did not create. Warn about it while editing rather than when the run stops.
 */
const folderClearIssues = ref<ValidationIssue[]>([]);
let folderClearCheck = 0;
const checkFolderClears = async () => {
  const check = ++folderClearCheck;
  const targets = (flow.value?.destinations ?? []).flatMap((destination, destinationIndex) =>
    destination.slots.flatMap((slot, slotIndex) => {
      const folder = folderDeployment(destination, slot, slotIndex);
      const outputDir = String(slot.config.outputDir ?? "");
      if (!slot.enabled || !folder || outputDir.includes("${{")) return [];
      return [
        {
          name: folder.name,
          path: `${folder.base}${folder.name}`,
          issuePath: `destinations.${destinationIndex}.slots.${slotIndex}.config.outputDir`,
        },
      ];
    }),
  );
  const found: ValidationIssue[] = [];
  for (const target of targets) {
    const result = await api.execute("fs:checkCleanup", { path: target.path });
    if (result.type === "success" && result.result.status === "not-pipelab") {
      found.push({
        code: "folder.output-dir.will-not-clear",
        message: `"${target.name}" already exists in this folder and holds files Pipelab did not create.`,
        params: { name: target.name },
        severity: "warning",
        path: target.issuePath,
      });
    }
  }
  if (check === folderClearCheck) folderClearIssues.value = found;
};
watchDebounced(
  () =>
    JSON.stringify(
      (flow.value?.destinations ?? []).map((destination) =>
        destination.slots.map((slot) => [slot.enabled, slot.name, slot.config.outputDir]),
      ),
    ),
  () => void checkFolderClears(),
  { debounce: 400 },
);
const issues = computed(() => [
  ...plannerIssues.value,
  ...inspectionIssues.value,
  ...knownFieldIssues.value,
  ...connectionBindingIssues.value,
  ...folderClearIssues.value,
]);
const summaryIssues = computed(() => deduplicateValidationIssues(issues.value));
const blockingIssues = computed(() =>
  summaryIssues.value.filter((issue) => issue.severity === "error"),
);
const blockerIndex = ref(0);
const activeBlockerIndex = computed(() =>
  clampBlockerIndex(blockerIndex.value, blockingIssues.value.length),
);
const selectedBlocker = computed(() =>
  blockerAtIndex(blockingIssues.value, activeBlockerIndex.value),
);
watch(
  blockingIssues,
  (current) => {
    blockerIndex.value = clampBlockerIndex(blockerIndex.value, current.length);
  },
  { deep: true },
);
const attentionVisible = ref(false);
const attentionIssues = ref<ValidationIssue[]>([]);
const error = ref("");
const loadError = ref("");
const running = ref(false);
const workflowLoading = ref(false);
// First workflow load (catalog, workflow, connections, source inspection and plan) has settled.
const initialLoadSettled = ref(false);
useRouteReadiness(computed(() => !agent.isReady.value || initialLoadSettled.value));
const sourceInspectionPending = ref(false);
const inspectionOptions = ref<Record<string, ReleaseFieldOption[]>>({});
const inspectionVersion = ref<string | undefined>();
const addDestinationVisible = ref(false);
const sourceSettingsVisible = ref(false);
const triggerDialogVisible = ref(false);
const triggers = computed<ReleaseTriggerConfig[]>(() => flow.value?.triggers ?? []);
/** The trigger being edited, or nothing while a new one is being added. */
const editingTrigger = ref<number | null>(null);
const draft = ref<ReleaseTriggerConfig>(defaultTrigger("schedule"));
const addableTriggerKinds = computed(() => addableKinds(triggers.value));
const draftProblem = computed(() =>
  draft.value.kind === "schedule" ? cronProblem(draft.value.cron) : undefined,
);
const schedulePresets = computed(() =>
  SCHEDULE_PRESETS.map((preset) => ({ value: preset.cron, label: t(preset.label) })),
);
const presetFor = (cron: string) =>
  SCHEDULE_PRESETS.find((preset) => preset.cron === cron.trim())?.cron ?? null;
const nextRuns = computed(() =>
  draft.value.kind === "schedule" ? upcomingRuns(draft.value.cron, 3).map(formatDateTime) : [],
);
const triggerKey = (trigger: ReleaseTriggerConfig) =>
  trigger.kind === "schedule" ? `schedule:${trigger.cron}` : trigger.kind;
const setTriggers = (next: ReleaseTriggerConfig[]) => {
  if (flow.value) flow.value.triggers = next.length ? next : undefined;
};
const openAddTrigger = () => {
  editingTrigger.value = null;
  draft.value = defaultTrigger(addableTriggerKinds.value[0] ?? "schedule");
  triggerDialogVisible.value = true;
};
const openEditTrigger = (index: number) => {
  const current = triggers.value[index];
  if (!current) return;
  editingTrigger.value = index;
  draft.value = structuredClone(toRaw(current));
  triggerDialogVisible.value = true;
};
const saveTrigger = () => {
  if (draftProblem.value) return;
  const next = [...triggers.value];
  if (editingTrigger.value === null) next.push(draft.value);
  else next[editingTrigger.value] = draft.value;
  setTriggers(next);
  triggerDialogVisible.value = false;
};
const removeTrigger = (index: number) =>
  setTriggers(triggers.value.filter((_, position) => position !== index));
const destinationSettingsVisible = ref(false);
const slotSettingsVisible = ref(false);
const releaseDetailsVisible = ref(false);
const dashboardRecoveryVisible = ref(true);
const dashboardShipIntentCancelled = ref(false);
const dashboardRecoveryMessage = computed(() =>
  dashboardShipIntentCancelled.value
    ? t("home.dashboard-ship-cancelled")
    : error.value || plannerError.value || saveError.value || t("home.ship-requirements-not-ready"),
);
const settingsDestination = ref<ReleaseDestinationConfig>();
const settingsSlot = ref<ReleaseDestinationSlot>();
const slotBeforeDeployMode = computed({
  get: () => (settingsSlot.value ? releaseBeforeDeployMode(settingsSlot.value) : "inherit"),
  set: (mode: ReleaseBeforeDeployMode | undefined) => {
    if (settingsSlot.value) settingsSlot.value.beforeDeployMode = mode;
  },
});
const LAST_RELEASE_VERSION_KEY = "pipelab:last-release-version";
const releaseVersion = ref("1.0.0");
const releaseDescription = ref("");
const connectionVisible = ref(false);
const connectionSaving = ref(false);
const pendingBlockerConnection = ref<PendingBlockerConnection | undefined>();
const connectionDraft = ref<ConnectionDraft>({
  name: "",
  integration: "",
  integrationName: "",
  values: {},
});
const dialogStyle = { width: "560px", maxWidth: "94vw" };
// The header already shows an issue chip for plan errors; this chip covers the other states.
const planErrorCount = computed(
  () => workflowDoc.plan.value?.issues.filter((issue) => issue.severity === "error").length ?? 0,
);
const workflowReadinessState = computed(() =>
  releaseReadinessState({
    loading: workflowLoading.value,
    inspectingSource: sourceInspectionPending.value,
    planning: planning.value,
    hasPlan: Boolean(plan.value),
    hasReadinessError: Boolean(plannerError.value || loadError.value),
    blockingIssueCount: blockingIssues.value.length,
    invalidFieldCount: invalidEnvironmentPaths.value.length,
  }),
);
const workflowReadinessLabel = computed(() =>
  workflowReadinessState.value === "error"
    ? t("release-flow.readiness-unavailable")
    : workflowReadinessState.value === "checking"
      ? t("release-flow.checking-readiness")
      : workflowReadinessState.value === "attention"
        ? t("release-flow.needs-attention")
        : t("release-flow.ready-to-ship"),
);
const workflowReadinessIcon = computed(() =>
  workflowReadinessState.value === "error"
    ? "pi pi-exclamation-circle"
    : workflowReadinessState.value === "attention"
      ? "pi pi-exclamation-triangle"
      : "pi pi-check-circle",
);
const canShip = computed(
  () =>
    agent.isReady.value &&
    connectionsStore.status === "ready" &&
    appStore.providerStatus === "ready" &&
    releaseCanRun(
      flow.value,
      plan.value,
      issues.value,
      running.value,
      planning.value,
      saveState.value,
      workflowLoading.value || sourceInspectionPending.value,
      Boolean(loadError.value || plannerError.value),
      invalidEnvironmentPaths.value.length > 0,
    ),
);
// Another destination's problems do not stop a run that skips it, so they are left out here.
const issuesFor = (ids: readonly string[]) =>
  ids.length
    ? issues.value.filter((issue) => {
        const index = issue.path?.match(/^destinations\.(\d+)(?:\.|$)/)?.[1];
        return (
          index === undefined || ids.includes(flow.value?.destinations[Number(index)]?.id ?? "")
        );
      })
    : issues.value;
const readyToShip = (ids: readonly string[]) =>
  agent.isReady.value &&
  connectionsStore.status === "ready" &&
  appStore.providerStatus === "ready" &&
  releaseCanRun(
    flow.value,
    plan.value,
    issuesFor(ids),
    running.value,
    planning.value,
    saveState.value,
    workflowLoading.value || sourceInspectionPending.value,
    Boolean(loadError.value || plannerError.value),
    invalidEnvironmentPaths.value.length > 0,
  );
// Shipping to one of several destinations only makes sense when there is another to leave out.
const shipScopeAvailable = computed(
  () =>
    (flow.value?.destinations ?? []).filter(
      (destination) => destination.enabled && !isDestinationUnavailable(destination),
    ).length > 1,
);
const canShipTo = (destination: ReleaseDestinationConfig) =>
  destination.enabled && !isDestinationUnavailable(destination) && readyToShip([destination.id]);
let dashboardShipIntentHandled = false;
watch(
  [
    () => props.dashboardMode || route.query.ship === "1",
    flow,
    flowId,
    projectId,
    workflowLoading,
    sourceInspectionPending,
    planning,
    workflowReadinessState,
    canShip,
    agent.isReady,
    loadError,
  ],
  ([intent, , , , , , , , , ready, failed]) => {
    if (!intent) {
      dashboardShipIntentHandled = false;
      return;
    }
    if (dashboardShipIntentHandled) return;

    if (failed) {
      dashboardShipIntentHandled = true;
      if (props.dashboardMode) {
        dashboardShipIntentCancelled.value = true;
        dashboardRecoveryVisible.value = true;
        return;
      }
      const query = { ...route.query };
      delete query.ship;
      void router.replace({ path: route.path, query, hash: route.hash }).catch(() => {});
      return;
    }

    if (!ready) {
      dashboardShipIntentHandled = true;
      if (props.dashboardMode) {
        dashboardShipIntentCancelled.value = true;
        dashboardRecoveryVisible.value = true;
        error.value = t("home.ship-engine-required");
        return;
      }
      const query = { ...route.query };
      delete query.ship;
      void router
        .replace({ path: route.path, query, hash: route.hash })
        .then(() => {
          error.value = t("home.ship-engine-required");
        })
        .catch(() => {
          dashboardShipIntentHandled = false;
        });
      return;
    }

    const action = dashboardShipIntentAction({
      intent: true,
      workflowMatchesRoute:
        flow.value?.id === flowId.value && flow.value?.project === projectId.value,
      loading: workflowLoading.value || sourceInspectionPending.value || planning.value,
      readiness: workflowReadinessState.value,
      canShip: canShip.value,
    });
    if (action === "wait") return;

    dashboardShipIntentHandled = true;
    const requestedFlowId = flowId.value;
    const requestedProjectId = projectId.value;
    if (props.dashboardMode) {
      if (
        action === "ship" &&
        requestedFlowId === flowId.value &&
        requestedProjectId === projectId.value &&
        canShip.value
      ) {
        void ship();
      } else {
        dashboardRecoveryVisible.value = true;
      }
      return;
    }
    const query = { ...route.query };
    delete query.ship;
    void router
      .replace({ path: route.path, query, hash: route.hash })
      .then(() => {
        if (
          action !== "ship" ||
          requestedFlowId !== flowId.value ||
          requestedProjectId !== projectId.value ||
          !canShip.value
        ) {
          if (action === "blocked" && workflowReadinessState.value === "ready")
            error.value = t("home.ship-requirements-not-ready");
          return;
        }
        if (props.dashboardMode) dashboardRecoveryVisible.value = false;
        void ship();
      })
      .catch(() => {
        dashboardShipIntentHandled = false;
      });
  },
  { immediate: true },
);
let latestSourceInspection = 0;
let workflowLoadGeneration = 0;
let connectionDialogGeneration = 0;
const hasUnsavedState = computed(() =>
  hasUnsavedReleaseWorkflowState({
    changeRevision: changeRevision.value,
    persistedRevision: persistedRevision.value,
    saveState: saveState.value,
  }),
);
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
const openAttention = (cardIssues: ValidationIssue[]) => {
  attentionIssues.value = cardIssues;
  attentionVisible.value = true;
};
const isBuildIssue = (issue: ValidationIssue) =>
  Boolean(
    issue.path?.startsWith("builds.") ||
    /^destinations\.\d+\.slots\.\d+\.input(?:\.|$)/.test(issue.path || ""),
  );
const openBuildIssue = (issue: ValidationIssue) => {
  if (!flow.value) return;
  attentionVisible.value = false;
  const slotMatch = issue.path?.match(/^destinations\.(\d+)\.slots\.(\d+)/);
  if (slotMatch) {
    const destination = flow.value.destinations[Number(slotMatch[1])];
    const slot = destination?.slots[Number(slotMatch[2])];
    if (destination && slot) void openBuildsForSlot(destination, slot);
    return;
  }
  const buildMatch = issue.path?.match(/^builds\.(\d+)/);
  const build = buildMatch ? flow.value.builds[Number(buildMatch[1])] : undefined;
  void router.push({
    name: "WorkflowBuilds",
    params: { flowId: flowId.value, projectId: projectId.value },
    query: { ...(build ? { buildId: build.id } : {}), issuePath: issue.path },
  });
};
const openIssueEditor = (issue: ValidationIssue) => {
  if (!flow.value) return;
  attentionVisible.value = false;
  if (issue.path?.startsWith("source")) {
    sourceSettingsVisible.value = true;
    return;
  }
  const match = issue.path?.match(/^destinations\.(\d+)(?:\.slots\.(\d+))?/);
  const destination = match ? flow.value.destinations[Number(match[1])] : undefined;
  const slot = match && match[2] ? destination?.slots[Number(match[2])] : undefined;
  if (destination && slot) openSlotSettings(destination, slot);
  else if (destination) openDestinationSettings(destination);
};
const moveBlocker = (delta: number) => {
  blockerIndex.value = clampBlockerIndex(
    activeBlockerIndex.value + delta,
    blockingIssues.value.length,
  );
};
const repairSelectedBlocker = () => {
  const issue = selectedBlocker.value;
  if (!issue || !blockingIssues.value.includes(issue)) return;
  const route = releaseRepairRoute(issue);
  const fieldContext = blockerFieldContext(issue);
  switch (route) {
    case "connections":
      attentionVisible.value = false;
      void router.push({ name: "Connections" });
      return;
    case "builds":
      openBuildIssue(issue);
      return;
    case "configuration":
      openIssueEditor(issue);
      if (
        fieldContext.field?.type === "connection" &&
        fieldContext.field.integration &&
        fieldContext.fieldConfig &&
        fieldContext.fieldKey &&
        issue.path &&
        !fieldContext.hasMatchingConnection
      ) {
        openConnection(fieldContext.field.integration);
        pendingBlockerConnection.value = {
          code: issue.code,
          message: issue.message,
          path: issue.path,
          flowId: flowId.value,
          projectId: projectId.value,
          integration: fieldContext.field.integration,
        };
      }
      return;
    default:
      openAttention(blockingIssues.value);
  }
};
const sourceDefinition = computed(() =>
  catalog.value.sources.find((item) => item.id === flow.value?.source.provider),
);
const producerDefinition = (id: string) => catalog.value.producers.find((item) => item.id === id);
const destinationDefinition = (id: string) =>
  catalog.value.destinations.find((item) => item.id === id);
const sourceIconFor = (source?: (typeof catalog.value.sources)[number]) =>
  sourceIcon(appStore.providerDefinitions, source);
const destinationIconFor = useDestinationIcon();
const fieldValue = (config: Record<string, unknown>, key: string) => String(config[key] ?? "");
const setField = (config: Record<string, unknown>, key: string, value: unknown) => {
  config[key] = String(value ?? "");
};
const connections = computed(() => connectionsStore.connections?.connections || []);
const localConnectionsConfig = computed(
  () => connectionsStore.connections || { version: "1.0.0" as const, connections: [] },
);
// The destinations this run is limited to; empty for a normal Ship to every enabled destination.
const shipScope = ref<string[]>([]);
const shipScopedFlow = (ids: readonly string[]): ReleaseConfig | undefined =>
  flow.value && ids.length
    ? {
        ...flow.value,
        destinations: flow.value.destinations.map((destination) =>
          ids.includes(destination.id) ? destination : { ...destination, enabled: false },
        ),
      }
    : flow.value;
const shipScopeLabels = computed(() =>
  (flow.value?.destinations ?? [])
    .filter((destination) => shipScope.value.includes(destination.id))
    .map(destinationDisplayLabel)
    .join(", "),
);
const shippingConnectionPreviews = computed(() => {
  const scoped = shipScopedFlow(shipScope.value);
  return scoped
    ? releaseDestinationConnectionPreviews(scoped, catalog.value, localConnectionsConfig.value)
    : [];
});
const destinationDisplayLabel = (destination: ReleaseConfig["destinations"][number]) =>
  releaseDestinationLabel(
    destinationDefinition(destination.provider)?.label || destination.provider,
    destination,
    flow.value?.destinations || [],
  );
const connectionOptions = (field: ReleaseFieldDefinition) =>
  connectionOptionsForIntegration(
    connections.value,
    field.integration,
    appStore.providerDefinitions,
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
const connectionHasValue = computed(() =>
  connectionFields.value.some((field) => connectionDraft.value.values[field.key]?.trim()),
);
const connectionBindingFor = (alias: string) =>
  workflowConnectionBindingValue(
    localConnectionsConfig.value,
    flow.value?.id || flowId.value,
    alias,
  );
// A destination's pickers (games, depots) come from the project's Integration for its provider, not
// from the workflow's own connections: the key only helps edit and is never part of a run.
const destinationIntegration = computed(() => {
  const destination = settingsDestination.value;
  const provider = destination
    ? providerOwning(appStore.providerDefinitions, destination.provider)
    : undefined;
  if (!destination || !provider) return undefined;
  const fields = destinationDefinition(destination.provider)?.fields ?? [];
  if (!fields.some((field) => field.discovered)) return undefined;
  const editorOnly = provider.integrations?.find((candidate) => candidate.editorOnly);
  if (editorOnly) {
    const chosen = fileStore.files.projects.find((item) => item.id === flow.value?.project)
      ?.integrations?.[provider.packageName];
    return {
      providerName: provider.name,
      integration: editorOnly,
      connection: connections.value.find(({ id }) => id === chosen),
    };
  }
  // Otherwise the choices come from the account connection the destination itself uses.
  const accountField = fields.find((field) => field.type === "connection");
  if (!accountField) return undefined;
  try {
    const integration = integrationForReference(
      accountField.integration,
      appStore.providerDefinitions,
    );
    const alias = fieldValue(destination.config, accountField.key).trim();
    const chosen = alias ? connectionBindingFor(alias) : "";
    return {
      providerName: provider.name,
      integration,
      connection: connections.value.find(({ id }) => id === chosen),
      ownAccount: true,
    };
  } catch {
    return undefined;
  }
});
const destinationDiscoveryRequest = computed(() => {
  const destination = settingsDestination.value;
  const target = destinationIntegration.value;
  if (!destination || !target?.connection) return undefined;
  const appId = fieldValue(destination.config, "appId").trim();
  const scope: Record<string, string> = /^\d+$/.test(appId) ? { appId } : {};
  return {
    pluginName: target.connection.pluginName,
    values: valuesOfConnection(target.connection, target.integration),
    scope,
  };
});
const discovery = useConnectionDiscovery(() => destinationDiscoveryRequest.value);
const fieldDiscovery = (field: ReleaseFieldDefinition): ReleaseFieldDiscovery | undefined => {
  const target = destinationIntegration.value;
  if (!field.discovered || !target) return undefined;
  const provider = target.providerName;
  if (!target.connection)
    return target.ownAccount
      ? { status: "unavailable", message: t("release-flow.discovery-choose-account-first") }
      : {
          status: "unavailable",
          message: t("release-flow.discovery-not-configured", { provider }),
          link: { to: "/project-settings", label: t("release-flow.discovery-open-integrations") },
        };
  if (discovery.loading.value) return { status: "loading" };
  const notice = discovery.notice.value;
  if (notice)
    return {
      status: "unavailable",
      message: t("release-flow.discovery-failed", { provider, reason: notice.reason }),
      retry: true,
    };
  if (!discovery.options.value[field.key])
    return { status: "unavailable", message: t("release-flow.discovery-choose-app-first") };
  return { status: "ready" };
};
const fieldOptions = (field: ReleaseFieldDefinition) =>
  field.type === "connection"
    ? connectionOptions(field)
    : field.discovered
      ? discovery.options.value[field.key] || field.options || []
      : inspectionOptions.value[field.key] || field.options || [];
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
    error.value =
      cause instanceof Error ? cause.message : t("release-flow.unable-remember-connection");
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
    const renamed = renameWorkflowConnectionAlias(
      toRaw(flow.value),
      catalog.value,
      localConnectionsConfig.value.workflowBindings,
      previous,
      next,
    );
    const previousBindings = localConnectionsConfig.value.workflowBindings || [];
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
      previousBindings,
      nextBindings,
      saveConnections: async (workflowBindings) => {
        await connectionsStore.updateConnections({
          ...localConnectionsConfig.value,
          workflowBindings,
        });
      },
      saveWorkflow: async () => {
        if (!workflowChanged) return;
        const destinationId = settingsDestination.value?.id;
        const slotId = settingsSlot.value?.id;
        flow.value = renamed.config;
        settingsDestination.value = flow.value.destinations.find(
          (destination) => destination.id === destinationId,
        );
        settingsSlot.value = settingsDestination.value?.slots.find((slot) => slot.id === slotId);
        await workflowDoc.flush();
      },
    });
  } catch (cause) {
    error.value =
      cause instanceof Error ? cause.message : t("release-flow.unable-rename-connection");
  }
};
const cardIssues = (prefix: string) => issuesForPath(summaryIssues.value, prefix);
// The first blocking problem of a card, as text: shown when hovering its status dot.
const firstIssueDetail = (cardIssueList: ValidationIssue[]) => {
  const first = cardIssueList.find((issue) => issue.severity === "error") ?? cardIssueList[0];
  return first ? issueText(first) : undefined;
};
const fieldIssues = (path: string) => issues.value.filter((issue) => issue.path === path);
const slotIssuePath = (slot: ReleaseDestinationSlot) => {
  const destinationIndex = flow.value?.destinations.findIndex((destination) =>
    destination.slots.includes(slot),
  );
  const slotIndex =
    destinationIndex === undefined || destinationIndex < 0
      ? -1
      : flow.value?.destinations[destinationIndex].slots.indexOf(slot);
  return destinationIndex !== undefined &&
    destinationIndex >= 0 &&
    slotIndex !== undefined &&
    slotIndex >= 0
    ? `destinations.${destinationIndex}.slots.${slotIndex}`
    : undefined;
};
const slotIssues = (slot: ReleaseDestinationSlot) => {
  const path = slotIssuePath(slot);
  return path ? fieldIssues(`${path}.input`) : [];
};
const slotCardIssues = (slot: ReleaseDestinationSlot) => {
  const path = slotIssuePath(slot);
  return path ? issuesForPath(summaryIssues.value, path) : [];
};
const blockerFieldContext = (issue: ValidationIssue) => {
  if (!flow.value || !issue.path) return {};
  let field: ReleaseFieldDefinition | undefined;
  let targetLabel: string | undefined;
  let destinationLabel: string | undefined;
  let fieldKey: string | undefined;
  let fieldConfig: Record<string, unknown> | undefined;

  const sourceMatch = issue.path.match(/^source\.config\.(.+)$/);
  const buildMatch = issue.path.match(/^builds\.(\d+)\.(?:(?:targets\.(\d+)\.)?config)\.(.+)$/);
  const destinationMatch = issue.path.match(
    /^destinations\.(\d+)\.(?:(?:slots\.(\d+)\.)?config)\.(.+)$/,
  );
  if (sourceMatch) {
    fieldKey = sourceMatch[1];
    fieldConfig = flow.value.source.config;
    field = sourceDefinition.value?.fields?.find((candidate) => candidate.key === fieldKey);
    targetLabel = sourceDefinition.value?.label || "source";
  } else if (buildMatch) {
    const build = flow.value.builds[Number(buildMatch[1])];
    const producer = build ? producerDefinition(build.engine) : undefined;
    const target = buildMatch[2] ? build?.targets[Number(buildMatch[2])] : undefined;
    fieldKey = buildMatch[3];
    fieldConfig = target?.config || build?.config;
    field = target
      ? producer?.targets
          .find((candidate) => candidate.id === target.id)
          ?.fields?.find((candidate) => candidate.key === fieldKey)
      : producer?.fields?.find((candidate) => candidate.key === fieldKey);
    targetLabel = build?.name?.trim() || producer?.label || "build";
  } else if (destinationMatch) {
    const destination = flow.value.destinations[Number(destinationMatch[1])];
    const definition = destination ? destinationDefinition(destination.provider) : undefined;
    const slot = destinationMatch[2] ? destination?.slots[Number(destinationMatch[2])] : undefined;
    fieldKey = destinationMatch[3];
    fieldConfig = slot?.config || destination?.config;
    field = slot
      ? definition?.slotFields?.find((candidate) => candidate.key === fieldKey)
      : definition?.fields?.find((candidate) => candidate.key === fieldKey);
    targetLabel = definition?.label || "destination";
    destinationLabel = releaseDestinationLabel(targetLabel, destination, flow.value.destinations);
  }

  if (field?.type !== "connection" || !field.integration)
    return { targetLabel, destinationLabel, field, fieldKey, fieldConfig };
  const integrationProvider = appStore.providerDefinitions.find(
    (provider) => provider.packageName === field?.integration || provider.id === field?.integration,
  );
  const fallbackConnectionLabel = field.label.replace(/\s+(account|connection)$/i, "");
  const connectionLabel = integrationProvider?.name || fallbackConnectionLabel || "provider";
  const connectionFieldLabel = field.label.toLowerCase().startsWith(connectionLabel.toLowerCase())
    ? field.label.slice(connectionLabel.length).trim().toLowerCase()
    : field.label.toLowerCase();
  return {
    targetLabel,
    destinationLabel,
    connectionLabel,
    connectionFieldLabel,
    field,
    fieldKey,
    fieldConfig,
    integration: field.integration,
    hasMatchingConnection: connections.value.some((connection) =>
      connectionMatchesIntegration(connection, field?.integration || ""),
    ),
  };
};
const blockerPresentation = computed(() => {
  const issue = selectedBlocker.value;
  return issue
    ? releaseBlockerPresentation(issue, blockerFieldContext(issue), translate)
    : { title: "", description: "", actionLabel: t("release-flow.review-issues") };
});
// Pipelab Cloud exists only where the deployment configures a Cloud Worker;
// the agent skips it at run time in the same situation.
const PIPELAB_CLOUD_DESTINATION = "@pipelab/pipelab-cloud/destination";
const isDestinationUnavailable = (destination: ReleaseDestinationConfig) =>
  destination.provider === PIPELAB_CLOUD_DESTINATION && !process.env.PIPELAB_CLOUD_WORKER_URL;
// A deployment whose build output this host cannot produce (macOS on Linux) is skipped by the
// agent at plan time, so it is shown disabled here, with the reason.
const slotUnavailableReason = (slot: ReleaseDestinationSlot): string | undefined => {
  const input = slot.input;
  if (!input || !("buildId" in input) || !flow.value) return undefined;
  const build = flow.value.builds.find((candidate) => candidate.id === input.buildId);
  const availability = producerDefinition(build?.engine ?? "")?.targets.find(
    (target) => target.id === input.targetId,
  )?.availability;
  return availability?.available === false
    ? availabilityText(availability, (key, params) => (te(key) ? t(key, params ?? {}) : key)) ||
        t("release-flow.this-host-output")
    : undefined;
};
const destinationReadiness = (destination: ReleaseDestinationConfig, index: number) => {
  const enabledSlots = destination.slots.filter(
    (slot) => slot.enabled && !slotUnavailableReason(slot),
  );
  const childrenReady =
    enabledSlots.length > 0 &&
    enabledSlots.every((slot) => Boolean(slot.input) && !slotCardIssues(slot).length);
  return readinessStatus(
    destination.enabled,
    childrenReady,
    Boolean(cardIssues(`destinations.${index}`).length),
  );
};
const slotStatus = (slot: ReleaseDestinationSlot): ReleaseStatusKind =>
  slotUnavailableReason(slot)
    ? "unavailable"
    : !slot.enabled
      ? "disabled"
      : slotCardIssues(slot).length
        ? "attention"
        : slot.input
          ? "ready"
          : "output-required";
const sourcePath = computed(() => {
  const field = sourceDefinition.value?.fields?.find(
    (item) => item.type === "file" || item.type === "directory",
  );
  return field && flow.value ? fieldValue(flow.value.source.config, field.key) : "";
});
const deploymentSlotLabel = (
  slot: ReleaseDestinationSlot,
  index: number,
  destination?: ReleaseDestinationConfig,
) =>
  modelDeploymentSlotLabel(
    slot,
    index,
    translate,
    (destination
      ? deploymentIdentity(slot, index, {
          folder: destination.provider === FOLDER_DESTINATION,
          slotFields: destinationDefinition(destination.provider)?.slotFields,
        })
      : undefined) ?? findOutputOption(slot.input)?.targetLabel,
  );
const outputOptions = computed(() =>
  flow.value && plan.value ? planOutputOptions(flow.value, plan.value, catalog.value) : [],
);
const findOutputOption = (ref?: ReleaseOutputRef) =>
  ref
    ? outputOptions.value.find((output) => output.value === releaseOutputRefValue(ref))
    : undefined;
const availableDestinations = computed(() => catalog.value.destinations);
// The destination the person just added, so a tour can point at it.
const lastAddedDestinationId = ref<string>();
const openAddDestination = () => {
  lastAddedDestinationId.value = undefined;
  addDestinationVisible.value = true;
};
const addDestination = (provider: string) => {
  if (!flow.value) return;
  const definition = destinationDefinition(provider);
  if (definition) {
    const before = new Set(flow.value.destinations.map(({ id }) => id));
    appendReleaseDestinationInstance(flow.value, definition, nanoid, catalog.value);
    lastAddedDestinationId.value = flow.value.destinations.find(({ id }) => !before.has(id))?.id;
  }
  addDestinationVisible.value = false;
};
const hasConfiguredValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.some(hasConfiguredValue);
  if (isRecord(value)) return Object.values(value).some(hasConfiguredValue);
  return true;
};
const confirmDestructiveChange = (
  header: string,
  message: string,
  acceptLabel: string,
  accept: () => void,
) =>
  confirm.require({
    group: "workflow-destructive",
    header,
    message,
    icon: "pi pi-exclamation-triangle",
    acceptLabel,
    rejectLabel: t("release-flow.keep-current"),
    accept,
  });
const removeDestination = (id: string) => {
  const destination = flow.value?.destinations.find((item) => item.id === id);
  if (!flow.value || !destination) return;
  const label = destinationDefinition(destination.provider)?.label || destination.provider;
  const remove = () => {
    flow.value!.destinations = flow.value!.destinations.filter((item) => item.id !== id);
    destinationSettingsVisible.value = false;
    settingsDestination.value = undefined;
  };
  if (hasConfiguredValue(destination.config) || destination.slots.length) {
    confirmDestructiveChange(
      t("release-flow.remove-destination-confirm", { label }),
      t("release-flow.remove-destination-message", { label, count: destination.slots.length }),
      t("release-flow.remove-destination"),
      remove,
    );
  } else remove();
};
const expandedDestinations = ref<ReadonlySet<string>>(new Set());
const isDestinationExpanded = (id: string) => expandedDestinations.value.has(id);
const toggleDestinationExpanded = (id: string) => {
  const next = new Set(expandedDestinations.value);
  if (!next.delete(id)) next.add(id);
  expandedDestinations.value = next;
};
const destinationTarget = (destination: ReleaseDestinationConfig) => {
  const field = destinationDefinition(destination.provider)?.fields?.[0];
  if (!field || field.type === "connection") return "";
  return String(destination.config[field.key] ?? "").trim();
};
const destinationSummary = (destination: ReleaseDestinationConfig) => {
  const slots = destination.slots.filter((slot) => slot.enabled);
  if (!slots.length) return t("release-flow.no-deployments");
  const summary =
    slots.length === 1
      ? t("release-flow.deployment-count-one")
      : t("release-flow.deployment-count", { count: slots.length });
  const target = destinationTarget(destination);
  return target ? `${summary} · ${target}` : summary;
};
const addSlot = (destination: ReleaseDestinationConfig) => {
  expandedDestinations.value = new Set(expandedDestinations.value).add(destination.id);
  destination.slots.push({
    id: nanoid(),
    enabled: true,
    config: {},
  });
};
const removeSlot = (destination: ReleaseDestinationConfig, id: string) => {
  const slot = destination.slots.find((item) => item.id === id);
  if (!slot) return;
  const remove = () => {
    destination.slots = destination.slots.filter((item) => item.id !== id);
    if (settingsSlot.value?.id === id) {
      slotSettingsVisible.value = false;
      settingsSlot.value = undefined;
    }
  };
  const index = destination.slots.indexOf(slot);
  const hasCustomName = Boolean(slot.name?.trim()) && slot.name !== `Deployment ${index + 1}`;
  const configured = Boolean(slot.input) || hasConfiguredValue(slot.config) || hasCustomName;
  if (configured) {
    const destinationLabel =
      destinationDefinition(destination.provider)?.label || destination.provider;
    const output = artifactLabel(slot.input);
    confirmDestructiveChange(
      t("release-flow.remove-deployment-confirm", {
        label: deploymentSlotLabel(slot, index, destination),
      }),
      slot.input
        ? t("release-flow.remove-deployment-message-output", {
            label: destinationLabel,
            output,
          })
        : t("release-flow.remove-deployment-message", { label: destinationLabel }),
      t("release-flow.remove-deployment"),
      remove,
    );
  } else remove();
};
const setSlotInput = (
  destination: ReleaseDestinationConfig,
  slot: ReleaseDestinationSlot,
  value: string,
) =>
  selectSlotOutput(slot, destinationDefinition(destination.provider), outputOptions.value, value);
const newBuildChoice = "__new-build__";
const newBuildVisible = ref(false);
// "New build…" is an action, not a value: remounting the select makes it show its placeholder again.
const outputPickerResets = ref(0);
const newBuildTarget = ref<NewBuildTarget>();
const createNewBuild = (choice: CompatibleBuildCandidate) => {
  const target = newBuildTarget.value;
  if (!flow.value || !target) return;
  addCompatibleBuild(
    flow.value,
    catalog.value,
    target.destinationId,
    target.slotId,
    choice,
    nanoid,
  );
};
// Existing outputs first, then a way to create the build this deployment is missing.
const slotOutputChoices = (destination: ReleaseDestinationConfig) => [
  ...slotOutputOptionsFor(destinationDefinition(destination.provider), outputOptions.value).map(
    (output) => ({ label: output.label, value: output.value }),
  ),
  { label: t("release-flow.new-build"), value: newBuildChoice },
];
const chooseSlotOutput = (
  destination: ReleaseDestinationConfig,
  slot: ReleaseDestinationSlot,
  value: string,
) => {
  if (value === newBuildChoice) {
    newBuildTarget.value = { destinationId: destination.id, slotId: slot.id };
    newBuildVisible.value = true;
    outputPickerResets.value++;
  } else setSlotInput(destination, slot, value);
};
const openBuildsForSlot = (destination: ReleaseDestinationConfig, slot: ReleaseDestinationSlot) =>
  router.push({
    name: "WorkflowBuilds",
    params: { flowId: flowId.value, projectId: projectId.value },
    query: { destinationId: destination.id, slotId: slot.id },
  });
const FOLDER_DESTINATION = "@pipelab/core/destination/folder";
/** A Folder deployment writes into a subfolder named after it; `base` ends with the separator. */
const folderDeployment = (
  destination: ReleaseDestinationConfig,
  slot: ReleaseDestinationSlot,
  index: number,
) => {
  if (destination.provider !== FOLDER_DESTINATION) return undefined;
  const outputDir = String(slot.config.outputDir ?? "").trim();
  if (!outputDir) return undefined;
  const name = deploymentFolderName(slot, index);
  const path = deploymentFolderPath(outputDir, name);
  return { base: path.slice(0, path.length - name.length), name };
};
const slotDetail = (destination: ReleaseDestinationConfig, slot: ReleaseDestinationSlot) => {
  const field = destinationDefinition(destination.provider)?.slotFields?.[0];
  if (!field) return "";
  const value = String(slot.config[field.key] ?? "").trim();
  const missing = field.required ? t("release-flow.field-missing", { label: field.label }) : "";
  // A folder's path is rendered next to the title, so only a missing one needs a message.
  if (destination.provider === FOLDER_DESTINATION) return value ? "" : missing;
  if (!value) return missing;
  // Without a typed name, a text field is already the title.
  const shownAsTitle = !slot.name?.trim() && (field.type === "text" || field.type === "number");
  return shownAsTitle ? "" : `${field.label}: ${value}`;
};
/**
 * Subtitle pieces for a deployment row. The engine and platform are in the icons and the folder
 * path is appended separately, so this is only what still needs saying: a missing or invalid
 * output, and the slot field when the title is not already showing it.
 */
const slotSubtitleParts = (destination: ReleaseDestinationConfig, slot: ReleaseDestinationSlot) =>
  [
    findOutputOption(slot.input) ? "" : artifactLabel(slot.input),
    slotDetail(destination, slot),
  ].filter(Boolean);
/** Icon of what produced the output: the build's engine, or the source. */
const slotProducerIcon = (slot: ReleaseDestinationSlot) => {
  const ref = slot.input;
  if (!ref) return undefined;
  if ("source" in ref) return sourceIconFor(sourceDefinition.value);
  const engine = flow.value?.builds.find((build) => build.id === ref.buildId)?.engine;
  if (!engine) return undefined;
  return (
    catalog.value.producers.find((producer) => producer.id === engine)?.icon ??
    providerMetadataIcon(appStore.providerDefinitions, engine)
  );
};
const artifactLabel = (ref?: ReleaseOutputRef) =>
  ref
    ? outputOptions.value.find((output) => output.value === releaseOutputRefValue(ref))?.label ||
      t("release-flow.invalid-output")
    : t("release-flow.select-output");
const openDestinationSettings = (destination: ReleaseDestinationConfig) => {
  settingsDestination.value = destination;
  destinationSettingsVisible.value = true;
};
const openSlotSettings = (destination: ReleaseDestinationConfig, slot: ReleaseDestinationSlot) => {
  settingsDestination.value = destination;
  settingsSlot.value = slot;
  slotSettingsVisible.value = true;
};
// /deployments/:destinationId[/:slotId] (a failed run's Fix) opens that deployment's settings.
watch(
  () => [flow.value?.id, route.params.destinationId, route.params.slotId],
  () => {
    const destinationId = route.params.destinationId;
    if (!destinationId || !flow.value || flow.value.id !== flowId.value) return;
    const destination = flow.value.destinations.find((item) => item.id === destinationId);
    const slot = destination?.slots.find((item) => item.id === route.params.slotId);
    if (destination && slot) openSlotSettings(destination, slot);
    else if (destination) openDestinationSettings(destination);
    void router
      .replace({
        name: "Workflow",
        params: { flowId: flowId.value, projectId: projectId.value },
        hash: route.hash,
      })
      .catch(() => {});
  },
  { immediate: true },
);
const setSourceField = (key: string, value: unknown) => {
  if (flow.value) {
    setField(flow.value.source.config, key, value);
    void inspectSource();
  }
};
// What each source field's Test button last reported. Any change to the source makes it stale.
const sourceFieldTests = ref<Record<string, ReleaseFieldTest>>({});
watch(
  () => JSON.stringify(flow.value?.source.config),
  () => {
    sourceFieldTests.value = {};
  },
);
const runSourceFieldCheck = async (
  field: ReleaseFieldDefinition,
  action: "release:source:test" | "release:source:reconnect",
) => {
  if (!flow.value) return;
  const { provider } = flow.value.source;
  const config = structuredClone(toRaw(flow.value.source.config));
  sourceFieldTests.value = { [field.key]: { status: "running", lines: [] } };
  const result = await api.execute(action, { provider, config });
  if (JSON.stringify(flow.value?.source.config) !== JSON.stringify(config)) return;
  const report: ReleaseFieldTest =
    result.type === "error"
      ? { status: "unverifiable", lines: [result.ipcError] }
      : result.result.status === "verified"
        ? { status: "verified", lines: result.result.details ?? [], facts: result.result.facts }
        : result.result.status === "failed"
          ? {
              status: "failed",
              lines: result.result.message.split("\n"),
              facts: result.result.facts,
            }
          : {
              status: "unverifiable",
              lines: result.result.reason.split("\n"),
              facts: result.result.facts,
            };
  sourceFieldTests.value = { [field.key]: report };
};
const testSourceField = (field: ReleaseFieldDefinition) =>
  runSourceFieldCheck(field, "release:source:test");
const reconnectSourceField = (field: ReleaseFieldDefinition) =>
  runSourceFieldCheck(field, "release:source:reconnect");
// The field an inline "Add" was opened from, so the new Connection can be selected for it.
let pendingFieldConnection: PendingFieldConnection | undefined;
const openConnection = (
  integration: string,
  config?: Record<string, unknown>,
  field?: ReleaseFieldDefinition,
) => {
  connectionDialogGeneration++;
  pendingBlockerConnection.value = undefined;
  pendingFieldConnection = config && field ? { config, field } : undefined;
  try {
    connectionDraft.value = {
      name: "",
      ...connectionDraftForIntegration(integration, appStore.providerDefinitions),
    };
    error.value = "";
    connectionVisible.value = true;
  } catch (cause) {
    connectionVisible.value = false;
    error.value = cause instanceof Error ? cause.message : t("release-flow.provider-schema-error");
  }
};
const cancelConnection = () => {
  connectionDialogGeneration++;
  pendingBlockerConnection.value = undefined;
  pendingFieldConnection = undefined;
  connectionVisible.value = false;
};
const createConnection = async () => {
  if (!connectionFields.value.length || !connectionHasValue.value) return;
  const dialogGeneration = connectionDialogGeneration;
  const pendingAtStart = pendingBlockerConnection.value;
  const fieldAtStart = pendingFieldConnection;
  connectionSaving.value = true;
  try {
    const integration = connectionDraft.value.integration;
    let pendingAlias: string | undefined;
    let fieldAlias: string | undefined;
    const record = await connectionsStore.addConnection(connectionDraft.value, (id, current) => {
      let workflowBindings = current;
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
          id,
        );
      }
      if (pendingAtStart && pendingAtStart.flowId === flow.value?.id) {
        const currentIssue = blockingIssues.value.find(
          (issue) =>
            issue.code === pendingAtStart.code &&
            issue.message === pendingAtStart.message &&
            issue.path === pendingAtStart.path,
        );
        const target = currentIssue ? blockerFieldContext(currentIssue) : undefined;
        if (
          target &&
          connectionDraftMatchesIntegration(target.integration, connectionDraft.value) &&
          target.fieldConfig &&
          target.fieldKey &&
          flow.value
        ) {
          const existingAlias = String(target.fieldConfig[target.fieldKey] || "");
          pendingAlias =
            /^[A-Za-z_][A-Za-z0-9_-]*$/.test(existingAlias) &&
            !connections.value.some((connection) => connection.id === existingAlias)
              ? existingAlias
              : suggestWorkflowConnectionAlias(
                  connectionDraft.value.name.trim(),
                  releaseWorkflowConnectionAliases(flow.value, catalog.value),
                );
          workflowBindings = setWorkflowConnectionBinding(
            workflowBindings,
            flow.value.id,
            pendingAlias,
            id,
          );
        }
      }
      return workflowBindings;
    });
    if (fieldAtStart && fieldAlias && fieldAtStart === pendingFieldConnection)
      setField(fieldAtStart.config, fieldAtStart.field.key, fieldAlias);
    if (fieldAtStart === pendingFieldConnection) pendingFieldConnection = undefined;
    const pending = pendingBlockerConnection.value;
    if (
      pendingAtStart &&
      pending === pendingAtStart &&
      pending &&
      pending.integration === integration &&
      pending.flowId === flowId.value &&
      pending.projectId === projectId.value
    ) {
      const currentIssue = blockingIssues.value.find(
        (issue) =>
          issue.code === pending.code &&
          issue.message === pending.message &&
          issue.path === pending.path,
      );
      if (currentIssue) {
        const target = blockerFieldContext(currentIssue);
        if (target.integration === integration && target.fieldConfig && target.fieldKey)
          target.fieldConfig[target.fieldKey] = pendingAlias || record.id;
      }
    }
    if (pendingBlockerConnection.value === pendingAtStart)
      pendingBlockerConnection.value = undefined;
    if (dialogGeneration === connectionDialogGeneration) connectionVisible.value = false;
  } catch (err) {
    error.value = err instanceof Error ? err.message : t("release-flow.unable-save-connection");
  } finally {
    connectionSaving.value = false;
  }
};
const inspectSource = async (refreshOptions = false) => {
  if (!flow.value || !agent.isReady.value) {
    sourceInspectionPending.value = false;
    return;
  }
  const requestId = ++latestSourceInspection;
  const provider = flow.value.source.provider;
  const config = structuredClone(toRaw(flow.value.source.config));
  if (!shouldInspectReleaseProviderConfig(config)) {
    sourceInspectionPending.value = false;
    inspectionIssues.value = [];
    inspectionOptions.value = {};
    inspectionVersion.value = undefined;
    return;
  }
  sourceInspectionPending.value = true;
  inspectionIssues.value = [];
  inspectionVersion.value = undefined;
  const isCurrent = () =>
    requestId === latestSourceInspection &&
    flow.value?.source.provider === provider &&
    JSON.stringify(flow.value.source.config) === JSON.stringify(config);
  try {
    const result = await api.execute("release:source:inspect", {
      provider,
      config,
      refreshOptions,
    });
    if (!isCurrent()) return;
    if (result.type === "error") {
      inspectionIssues.value = [
        {
          code: "release.source.inspect",
          message: result.ipcError,
          params: { message: result.ipcError },
          severity: "error",
          path: "source",
        },
      ];
      return;
    }
    const data = result.result;
    inspectionIssues.value = (data.issues || []).map((issue) => ({
      ...issue,
      path: issue.path?.startsWith("source.")
        ? issue.path
        : issue.path
          ? `source.${issue.path}`
          : "source",
    }));
    inspectionOptions.value = data.fieldOptions || {};
    inspectionVersion.value = data.version;
  } catch (cause) {
    if (!isCurrent()) return;
    const message = cause instanceof Error ? cause.message : String(cause);
    inspectionIssues.value = [
      {
        code: "release.source.inspect",
        message,
        params: { message },
        severity: "error",
        path: "source",
      },
    ];
  } finally {
    if (requestId === latestSourceInspection) sourceInspectionPending.value = false;
  }
};
const planNodeLabel = (id: string, kind: string) => {
  if (kind === "source") return sourceDefinition.value?.label || id;
  if (kind === "build") {
    const build = flow.value?.builds.find((candidate) => candidate.id === id);
    return build
      ? `${catalog.value.buildTypes.find((type) => type.id === build.type)?.label || build.type} / ${producerDefinition(build.engine)?.label || build.engine}`
      : id;
  }
  const [destinationId, slotId] = id.split(":");
  const destination = flow.value?.destinations.find((candidate) => candidate.id === destinationId);
  return kind === "destination"
    ? `${destinationDefinition(destination?.provider || "")?.label || destinationId} / ${slotId}`
    : id;
};
const nodeIcon = (kind: string) =>
  kind === "source"
    ? "mdi mdi-source-branch"
    : kind === "destination"
      ? "mdi mdi-cloud-upload-outline"
      : kind === "automatic"
        ? "mdi mdi-cog-transfer-outline"
        : "mdi mdi-hammer-wrench";
const shipMenu = [
  {
    label: t("release-flow.ship-without-checking"),
    icon: "pi pi-forward",
    command: () => void ship({ skipPreflight: true }),
  },
  {
    label: t("release-flow.view-plan"),
    icon: "mdi mdi-graph-outline",
    command: () => void router.push(`/workflows/${flowId.value}/${projectId.value}/plan`),
  },
];
// Set by the Ship menu for one run; ship() only opens the release dialog, runShip() executes.
const skipPreflightOnce = ref(false);
const ship = async (options: ShipOptions = {}) => {
  skipPreflightOnce.value = options.skipPreflight === true;
  shipScope.value = options.destinations ?? [];
  if (!flow.value || !readyToShip(shipScope.value)) return;
  try {
    await save();
    const revision = changeRevision.value;
    const fingerprint = JSON.stringify(flow.value);
    const currentPlan = await refreshPlan();
    if (
      !currentPlan ||
      revision !== changeRevision.value ||
      JSON.stringify(flow.value) !== fingerprint ||
      issuesFor(shipScope.value).some((issue) => issue.severity === "error")
    ) {
      if (props.dashboardMode) dashboardRecoveryVisible.value = true;
      return;
    }
    releaseVersion.value =
      (flow.value?.settings?.prefillVersionFromSource !== false && inspectionVersion.value) ||
      localStorage.getItem(LAST_RELEASE_VERSION_KEY) ||
      "1.0.0";
    releaseDescription.value = flow.value?.description || flow.value?.name || "";
    releaseDetailsVisible.value = true;
    if (props.dashboardMode) dashboardRecoveryVisible.value = false;
  } catch {
    // The autosave state provides the retry action and its error message.
    if (props.dashboardMode) dashboardRecoveryVisible.value = true;
  }
};
const cancelReleaseDetails = () => {
  if (props.dashboardMode) emit("closeDashboard");
  else releaseDetailsVisible.value = false;
};
const reviewDashboardRelease = () => {
  dashboardRecoveryVisible.value = false;
  releaseDetailsVisible.value = true;
};
const openDashboardWorkflow = () => {
  dashboardRecoveryVisible.value = false;
  void router.push(`/workflows/${flowId.value}/${projectId.value}`);
};
const shipTo = (destination: ReleaseDestinationConfig) =>
  void ship({ destinations: [destination.id] });
const runShip = async () => {
  const scope = [...shipScope.value];
  if (!flow.value || !readyToShip(scope)) return;
  releaseDetailsVisible.value = false;
  running.value = true;
  try {
    await runAfterSuccessfulSave(save, async () => {
      const revision = changeRevision.value;
      const fingerprint = JSON.stringify(flow.value);
      const currentPlan = await refreshPlan();
      if (
        !currentPlan ||
        revision !== changeRevision.value ||
        JSON.stringify(flow.value) !== fingerprint ||
        persistedRevision.value !== revision ||
        issuesFor(scope).some((issue) => issue.severity === "error")
      ) {
        throw new Error(t("release-flow.saved-workflow-not-ready"));
      }
      if (!flow.value) throw new Error(t("release-flow.workflow-unavailable"));
      let runId = "";
      // Captured now: the editor is left for the run page, and the settings may change later.
      const workflowName = flow.value.name;
      const notifications = structuredClone(toRaw(flow.value.settings?.notifications));
      // Notifications default to on, so the permission is asked here, in answer to the user's click.
      if (shouldNotify(notifications, "success") || shouldNotify(notifications, "failure"))
        void requestNotificationPermission();
      // A scoped run only needs the Connections of the destinations it ships to, so plan it as such.
      const scopedFlow = shipScopedFlow(scope) ?? flow.value;
      let scopedPlan = plan.value;
      if (scope.length) {
        const planned = await api.execute("release:plan", {
          // JSON round trip: the scoped copy holds reactive proxies, which structuredClone rejects.
          config: JSON.parse(JSON.stringify(scopedFlow)) as ReleaseConfig,
        });
        if (planned.type === "error") throw new Error(planned.ipcError);
        scopedPlan = planned.result;
      }
      const connectionValues = resolveDesktopWorkflowConnectionValues(
        scopedFlow,
        catalog.value,
        localConnectionsConfig.value,
        appStore.providerDefinitions,
        scopedPlan,
      );
      if (releaseVersion.value.trim())
        localStorage.setItem(LAST_RELEASE_VERSION_KEY, releaseVersion.value.trim());
      const result = await submitDesktopWorkflowExecution({
        request: {
          name: `workflows/${flowId.value}`,
          release: {
            version: releaseVersion.value.trim(),
            description: releaseDescription.value.trim(),
          },
          connectionValues,
          ...(skipPreflightOnce.value ? { skipPreflight: true } : {}),
          ...(scope.length ? { destinations: scope } : {}),
        },
        readEnvironment: async () => {
          if (uiEnvironment !== "desktop") return {};
          if (!window.pipelab?.readWorkflowEnvironment)
            throw new Error(t("release-flow.desktop-env-error"));
          return window.pipelab.readWorkflowEnvironment(flowId.value);
        },
        execute: (request) =>
          api.execute("workflow:execute", request, async (event) => {
            if (event.type === "workflow-run") {
              runId = event.data.runId;
              await router.push(`/workflows/${flowId.value}/${projectId.value}/runs/${runId}`);
            } else if (event.type === "workflow-event" && runId) {
              publishRunEvent(runId, event.data);
              if (event.data.type === "workflow.completed")
                notifyRunFinished(
                  workflowName,
                  runOutcome(event.data.result.status),
                  notifications,
                );
              else if (event.data.type === "workflow.failed")
                notifyRunFinished(workflowName, "failure", notifications);
            }
          }),
      });
      if (result.type === "error") throw new Error(result.ipcError);
      else if (!runId)
        await router.push(
          `/workflows/${flowId.value}/${projectId.value}/runs/${result.result.runId}`,
        );
    });
  } catch (cause) {
    if (!error.value) error.value = cause instanceof Error ? cause.message : String(cause);
    if (props.dashboardMode) dashboardRecoveryVisible.value = true;
  } finally {
    running.value = false;
  }
};
// "Run again" on a run page lands here with that run's version: open the release dialog with it.
const pendingRerunVersion = ref<string>();
watch(
  () => route.query.rerun,
  (value) => {
    if (typeof value === "string") pendingRerunVersion.value = value;
  },
  { immediate: true },
);
watch(
  [pendingRerunVersion, canShip],
  async ([version, ready]) => {
    if (version === undefined || !ready) return;
    pendingRerunVersion.value = undefined;
    // Consumed, so a reload does not open the dialog again.
    await router.replace({ query: { ...route.query, rerun: undefined } });
    await ship();
    if (releaseDetailsVisible.value && version) releaseVersion.value = version;
  },
  { immediate: true },
);
onUnmounted(() => {
  if (beforeUnloadRegistered && typeof window !== "undefined") {
    window.removeEventListener("beforeunload", beforeUnloadHandler);
    beforeUnloadRegistered = false;
  }
});
const loadWorkflow = async () => {
  if (!agent.isReady.value) return;
  const generation = ++workflowLoadGeneration;
  workflowLoading.value = true;
  loadError.value = "";
  try {
    const [, , , loaded] = await Promise.all([
      appStore.loadReleaseCatalog(),
      connectionsStore.init(),
      appStore.loadProviderDefinitions(),
      workflowDoc.ensure(),
    ]);
    if (generation !== workflowLoadGeneration) return;
    if (!loaded)
      throw new Error(workflowDoc.loadError.value || t("release-flow.unable-load-workflow"));
    if (connectionsStore.status === "error")
      throw new Error(connectionsStore.error || t("release-flow.unable-load-connections"));
    if (appStore.providerStatus === "error")
      throw new Error(appStore.providerError || t("release-flow.unable-load-providers"));
    inspectionIssues.value = [];
    inspectionOptions.value = {};
    inspectionVersion.value = undefined;
    workflowLoading.value = false;
    // The layout plans a freshly loaded workflow; on its own (the dashboard) this page does.
    await Promise.all([
      inspectSource(),
      plan.value || planning.value ? workflowDoc.planned() : refreshPlan(),
    ]);
  } catch (cause) {
    if (generation === workflowLoadGeneration)
      loadError.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    if (generation === workflowLoadGeneration) {
      workflowLoading.value = false;
      initialLoadSettled.value = true;
    }
  }
};
watch(
  agent.isReady,
  (ready) => {
    if (!ready) {
      workflowLoadGeneration++;
      latestSourceInspection++;
      workflowLoading.value = false;
      sourceInspectionPending.value = false;
      return;
    }
    void loadWorkflow();
  },
  { immediate: true },
);
watch([flowId, projectId], () => {
  pendingBlockerConnection.value = undefined;
  workflowLoadGeneration++;
  latestSourceInspection++;
  workflowLoading.value = false;
  sourceInspectionPending.value = false;
  if (agent.isReady.value) void loadWorkflow();
});
</script>

<style scoped>
.release-flow-root {
  display: contents;
}
.release-page {
  display: grid;
  gap: 28px;
  max-width: 1040px;
  margin: 0 auto;
  padding-bottom: 48px;
}

/* ── Header actions ─────────────────────────────────────────────── */
.workflow-readiness {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 11px;
  border: 1px solid var(--pl-border);
  border-radius: 999px;
  color: var(--pl-muted);
  background: var(--pl-sunken);
  font-size: 0.75rem;
  font-weight: 600;
}
.workflow-readiness i {
  font-size: 0.78rem;
}
.workflow-readiness.state-ready {
  color: color-mix(in srgb, var(--pl-ok) 80%, var(--p-text-color));
  border-color: color-mix(in srgb, var(--pl-ok) 30%, transparent);
  background: color-mix(in srgb, var(--pl-ok) 9%, var(--pl-card));
}
.workflow-readiness.state-attention,
.workflow-readiness.state-error {
  color: color-mix(in srgb, var(--pl-warn) 82%, var(--p-text-color));
  border-color: color-mix(in srgb, var(--pl-warn) 32%, transparent);
  background: color-mix(in srgb, var(--pl-warn) 9%, var(--pl-card));
}
.autosave-state {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--pl-muted);
  font-size: 0.75rem;
}
.state-saved i {
  color: var(--pl-ok);
}
.state-error i {
  color: var(--red-500, #ef4444);
}
.ship-scope-note {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--pl-muted);
}
.ship-button {
  min-width: 5.5rem;
}
.config-skeleton {
  display: grid;
  gap: 12px;
}
.sk {
  display: block;
  background: var(--pl-sunken);
  border-radius: 12px;
  animation: sk-pulse 1.2s ease-in-out infinite;
}
.sk-heading {
  width: 110px;
  height: 18px;
  margin-top: 12px;
  border-radius: 6px;
}
.sk-card {
  height: 64px;
  border: 1px solid var(--pl-border);
}
@keyframes sk-pulse {
  50% {
    opacity: 0.55;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sk {
    animation: none;
  }
}
.planner-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

/* ── Action required ────────────────────────────────────────────── */
.action-required-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-card);
  box-shadow: var(--pl-shadow-sm);
}
.blocker-icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 11px;
  color: color-mix(in srgb, var(--pl-warn) 85%, var(--p-text-color));
  background: color-mix(in srgb, var(--pl-warn) 12%, var(--pl-card));
  font-size: 1.1rem;
}
.blocker-copy {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.blocker-copy .eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--pl-muted);
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.blocker-count {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--pl-hover);
  font-size: 0.68rem;
  letter-spacing: 0;
  text-transform: none;
}
.blocker-copy strong {
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.blocker-copy > span:not(.eyebrow) {
  color: var(--pl-muted);
  font-size: 0.82rem;
}
.blocker-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.blocker-navigation {
  display: flex;
  align-items: center;
  gap: 2px;
}

/* ── Sections ───────────────────────────────────────────────────── */
.release-section,
.plan-panel {
  display: grid;
  gap: 0;
}
.section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin: 0 0 12px;
}
.section-heading h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
  letter-spacing: -0.015em;
}
.section-count {
  min-width: 1.35rem;
  padding: 1px 7px;
  border-radius: 999px;
  color: var(--pl-muted);
  background: var(--pl-hover);
  font-size: 0.72rem;
  font-weight: 600;
  text-align: center;
}
.section-heading p {
  margin: 3px 0 0;
  color: var(--pl-muted);
  font-size: 0.82rem;
}
.eyebrow,
.field-label {
  color: var(--pl-muted);
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* ── Trigger ────────────────────────────────────────────────────── */
.trigger-help {
  margin: 0 0 12px;
  color: var(--pl-muted);
  font-size: 0.82rem;
}
.trigger-group {
  display: grid;
  gap: 6px;
  margin-bottom: 12px;
}
.trigger-option {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-card);
  cursor: pointer;
}
.trigger-option:has(input:checked) {
  border-color: var(--pl-accent);
}
.trigger-fields {
  grid-template-columns: 1fr;
  align-items: start;
  margin-top: 4px;
}
.trigger-field {
  display: grid;
  gap: 6px;
}
.trigger-field small {
  color: var(--pl-muted);
  font-size: 0.75rem;
}
.trigger-field .trigger-error {
  color: var(--p-red-500, #ef4444);
}
.trigger-field-wide {
  grid-column: 1 / -1;
}
.trigger-runs {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 8px 12px;
  list-style: none;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-card);
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
}
.trigger-cron {
  font-family: var(--p-font-mono, ui-monospace, monospace);
}
.trigger-option-copy {
  display: grid;
  gap: 2px;
  flex: 1;
  min-width: 0;
}
.trigger-option-copy small {
  color: var(--pl-muted);
  font-size: 0.75rem;
}

/* ── Cards ──────────────────────────────────────────────────────── */
.source-card,
.job-card,
.empty-card,
.plan-panel {
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-card);
  box-shadow: var(--pl-shadow-xs);
}
.source-card,
.job-card {
  transition:
    border-color 0.15s var(--pl-ease),
    box-shadow 0.2s var(--pl-ease);
}
.source-card:hover,
.job-card:hover {
  border-color: var(--pl-border-strong);
  box-shadow: var(--pl-shadow-sm);
}
.source-card,
.job-header {
  display: flex;
  align-items: center;
  gap: 14px;
}
.source-card {
  padding: 12px 16px;
}
.source-card + .source-card {
  margin-top: 8px;
}
.job-card {
  overflow: hidden;
}
.job-card + .job-card {
  margin-top: 8px;
}
.job-card.disabled .job-header {
  opacity: 0.6;
}
/* Not available here (unlike a destination the user switched off): flat grey and dashed. */
.section-actions {
  display: flex;
  align-items: center;
  gap: 16px;
}
.job-card.unavailable {
  border-style: dashed;
  background: var(--p-surface-100, var(--surface-ground));
  color: var(--p-text-muted-color, var(--text-color-secondary));
}
.job-card.unavailable .provider-icon {
  filter: grayscale(1);
}
.job-header {
  padding: 12px 14px 12px 16px;
}
.source-copy,
.job-title {
  display: grid;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.source-copy strong,
.job-title strong {
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.source-copy span,
.job-title span,
.field-value {
  overflow: hidden;
  color: var(--pl-muted);
  font-size: 0.78rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.source-copy small {
  color: var(--pl-muted);
  font-size: 0.72rem;
}
.provider-icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  border: 1px solid var(--pl-border);
  border-radius: 11px;
  color: var(--pl-accent);
  background: linear-gradient(
    145deg,
    var(--pl-card),
    color-mix(in srgb, var(--p-text-color) 5%, var(--pl-card))
  );
  box-shadow: var(--pl-shadow-xs);
  font-size: 18px;
}
.provider-icon > img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}
.dialog-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.destination-toggle {
  flex: 0 0 auto;
}
.row-switch {
  flex: 0 0 auto;
  transform: scale(0.72);
  transform-origin: center;
}

/* Deployments */
.slot-list {
  display: grid;
  gap: 2px;
  padding: 6px 14px 12px 8px;
  border-top: 1px solid var(--pl-border);
  background: var(--pl-sunken);
  animation: pl-reveal 0.18s var(--pl-ease);
}
@keyframes pl-reveal {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}
.slot-row {
  display: flex;
  align-items: center;
  gap: 14px;
  /* right padding reserves the header's chevron column so edit buttons line up */
  padding: 7px 46px 7px 8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--p-text-color);
  text-align: left;
  transition: background 0.15s var(--pl-ease);
}
.slot-row:hover {
  background: var(--pl-hover);
}
.slot-row.disabled:not(.unavailable) > :not(.row-switch) {
  opacity: 0.6;
}
.slot-row.unavailable {
  background: transparent;
  color: var(--p-text-muted-color, var(--text-color-secondary));
  outline: 1px dashed var(--pl-border);
  outline-offset: -1px;
}
.slot-row.unavailable .deployment-main {
  opacity: 0.6;
}
.slot-row > .deployment-main {
  flex: 1;
}
.deployment-main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.deployment-main > span {
  display: grid;
  gap: 1px;
  min-width: 0;
}
.deployment-main strong {
  overflow: hidden;
  font-size: 0.82rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.deployment-main small {
  overflow: hidden;
  color: var(--pl-muted);
  font-size: 0.74rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.slot-output-select {
  min-width: 13rem;
  max-width: 16rem;
  height: 2.1rem;
  border-radius: var(--pl-radius-sm);
}
.slot-output-select :deep(.p-select-label) {
  display: flex;
  align-items: center;
  padding: 0 0.75rem;
  font-size: 0.8rem;
}
.slot-output-select :deep(.p-select-dropdown) {
  width: 2rem;
}
.add-slot {
  justify-self: start;
  margin-top: 4px;
}

.empty-card {
  display: grid;
  place-items: center;
  gap: 6px;
  padding: 36px;
  border-style: dashed;
  box-shadow: none;
  color: var(--pl-muted);
  text-align: center;
}
.empty-card i {
  color: var(--pl-accent);
  font-size: 26px;
}

/* ── Plan panel ─────────────────────────────────────────────────── */
.plan-panel {
  margin-top: 8px;
  padding: 18px;
}
.plan-list {
  display: grid;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}
.plan-list li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px solid var(--pl-border);
  font-size: 0.82rem;
}
.plan-list li:last-child {
  border-bottom: 0;
}
.plan-list i {
  color: var(--pl-accent);
}

/* ── Dialogs: pickers, forms, footers ───────────────────────────── */
.destination-picker {
  display: grid;
  gap: 8px;
}
.destination-choice {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--pl-border);
  border-radius: 12px;
  background: var(--pl-card);
  color: var(--p-text-color);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s var(--pl-ease),
    box-shadow 0.15s var(--pl-ease),
    background 0.15s var(--pl-ease);
}
.destination-choice > span:nth-child(2) {
  display: grid;
  flex: 1;
  gap: 2px;
}
.destination-choice small {
  color: var(--pl-muted);
  font-size: 0.74rem;
}
.destination-choice:hover {
  border-color: var(--pl-border-strong);
  background: var(--pl-sunken);
  box-shadow: var(--pl-shadow-xs);
}
.destination-choice:focus-visible {
  outline: none;
  border-color: var(--pl-accent);
  box-shadow: var(--pl-ring);
}
.settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px 16px;
}
.settings-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.settings-footer-spacer {
  flex: 1;
}
.release-field {
  display: grid;
  gap: 7px;
  min-width: 0;
}
.release-field > label,
.field-label {
  color: var(--p-text-color);
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
}
.release-field > small {
  color: var(--pl-muted);
  font-size: 0.74rem;
  line-height: 1.4;
}
.release-field.wide,
.wide {
  grid-column: 1 / -1;
}
.release-field.destination-toggle {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--pl-border);
  border-radius: 12px;
  background: var(--pl-sunken);
}
.destination-toggle label {
  margin-right: auto;
}
.destination-toggle span {
  color: var(--pl-muted);
  font-size: 0.78rem;
}
.field-issue {
  display: block;
  margin-top: 4px;
  font-size: 0.74rem;
}
.field-issue-error {
  color: var(--red-500, #ef4444);
}
.field-issue-warning {
  color: color-mix(in srgb, var(--pl-warn) 85%, var(--p-text-color));
}
.field-note {
  margin: 0;
  color: var(--pl-muted);
  font-size: 0.78rem;
}
.issue-summary {
  display: grid;
  gap: 6px;
  margin: 10px 0 0;
  padding-left: 18px;
}
.issue-summary li {
  font-size: 0.8rem;
}
.issue-summary .p-tag {
  margin-right: 6px;
}

@media (max-width: 640px) {
  .release-page {
    gap: 22px;
  }
  .action-required-card {
    grid-template-columns: auto minmax(0, 1fr);
  }
  .blocker-actions {
    grid-column: 1 / -1;
    justify-content: space-between;
  }
  .settings-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .section-heading,
  .job-header,
  .source-card {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .slot-row {
    align-items: flex-start;
    flex-wrap: wrap;
  }
}
</style>
