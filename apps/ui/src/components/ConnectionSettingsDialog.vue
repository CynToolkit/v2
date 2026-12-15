<template>
  <Dialog
    :visible="visible"
    class="pl-dialog"
    modal
    :header="title"
    :style="{ width: '520px', maxWidth: '94vw' }"
    :closable="!saving"
    :close-on-escape="!saving"
    @update:visible="!$event && $emit('close')"
  >
    <form
      :id="formId"
      v-tour="editing ? undefined : 'connect-dialog'"
      class="connection-settings"
      @submit.prevent="$emit('save')"
    >
      <div class="connection-provider">
        <EditorIconTile>
          <ServiceIcon :icon="providerIcon" fallback="pi pi-user" />
        </EditorIconTile>
        <strong>{{ providerLabel }}</strong>
      </div>

      <fieldset class="connection-settings-fields" :disabled="saving">
        <div class="connection-settings-field">
          <label :for="`${inputPrefix}-name`">{{ $t("connections.name") }}</label>
          <InputText
            :id="`${inputPrefix}-name`"
            v-model="name"
            :placeholder="editing ? undefined : $t('connections.name-placeholder')"
            fluid
          />
        </div>

        <small v-if="description" class="connection-settings-help">{{ description }}</small>
        <a
          v-if="helpUrl"
          class="connection-settings-link"
          :href="helpUrl"
          target="_blank"
          rel="noopener noreferrer"
          @click="followExternalLink($event, helpUrl)"
        >
          {{ $t("connections.help-link") }}
          <i class="pi pi-external-link" aria-hidden="true" />
        </a>

        <template v-if="fields?.length">
          <div
            v-for="field in fields.filter((candidate) => !candidate.generated)"
            :key="field.key"
            class="connection-settings-field"
          >
            <label :for="`${inputPrefix}-field-${field.key}`">{{ field.label }}</label>
            <div
              v-if="field.type === 'file' || field.type === 'directory'"
              class="connection-path-field"
            >
              <InputText
                :id="`${inputPrefix}-field-${field.key}`"
                :model-value="values[field.key]"
                :placeholder="field.placeholder"
                fluid
                @update:model-value="setField(field.key, $event ?? '')"
              />
              <Button
                type="button"
                icon="pi pi-folder-open"
                severity="secondary"
                outlined
                :aria-label="
                  $t(
                    field.type === 'directory'
                      ? 'connections.browse-directory'
                      : 'connections.browse-file',
                  )
                "
                @click="browseForPath(field)"
              />
            </div>
            <InputText
              v-else
              :id="`${inputPrefix}-field-${field.key}`"
              :model-value="values[field.key]"
              :type="field.type === 'password' ? 'password' : 'text'"
              :placeholder="field.placeholder"
              fluid
              @update:model-value="setField(field.key, $event ?? '')"
            />
            <small v-if="field.description" class="connection-settings-help">
              {{ field.description }}
            </small>
          </div>
        </template>

        <template v-else>
          <div class="connection-settings-field">
            <label :for="`${inputPrefix}-email`">
              {{ $t(editing ? "connections.email-identifier" : "connections.email-address") }}
            </label>
            <InputText
              :id="`${inputPrefix}-email`"
              v-model="email"
              :placeholder="editing ? undefined : $t('connections.email-placeholder')"
              fluid
            />
          </div>
          <div class="connection-settings-field">
            <label :for="`${inputPrefix}-key`">
              {{ $t(editing ? "connections.api-key" : "connections.api-key-optional") }}
            </label>
            <InputText
              :id="`${inputPrefix}-key`"
              v-model="apiKey"
              type="password"
              placeholder="••••••••••••••••"
              fluid
            />
          </div>
        </template>
      </fieldset>

      <Message
        v-if="testResult"
        :severity="
          testResult.status === 'verified'
            ? 'success'
            : testResult.status === 'failed'
              ? 'error'
              : 'warn'
        "
        size="small"
      >
        <template v-if="testResult.status === 'verified'">
          <strong>{{ $t("connections.status-verified") }}</strong>
          <ul v-if="testResult.details?.length" class="connection-test-details">
            <li v-for="line in testResult.details" :key="line">{{ line }}</li>
          </ul>
        </template>
        <template v-else>{{ connectionTestMessage(testResult) }}</template>
      </Message>
    </form>

    <template #footer>
      <div class="connection-settings-footer">
        <span
          v-if="testable"
          v-tooltip.top="{
            value: connectionTestProgressDetails(testProgress),
            disabled: !testing || !testProgress,
            class: 'connection-test-tooltip',
          }"
          class="connection-test-button"
        >
          <Button
            :label="
              connectionTestButtonLabel($t('connections.test'), testing ? testProgress : undefined)
            "
            type="button"
            icon="pi pi-check-circle"
            severity="secondary"
            text
            :loading="testing && !saving"
            :disabled="!ready || saving"
            @click="$emit('test')"
          />
        </span>
        <div class="connection-settings-actions">
          <Button
            :label="$t('connections.cancel')"
            type="button"
            severity="secondary"
            text
            :disabled="saving"
            @click="$emit('cancel')"
          />
          <Button
            type="submit"
            :form="formId"
            :label="$t(editing ? 'connections.save-changes' : 'connections.connect-save')"
            :loading="saving"
            :disabled="!ready || testing || saving"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { IconType, IntegrationField, PreflightResult } from "@pipelab/shared";
import { useAPI } from "@renderer/composables/api";
import { followExternalLink } from "../utils/external-link";
import { vTour } from "@renderer/tour";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import EditorIconTile from "./EditorIconTile.vue";
import ServiceIcon from "./ServiceIcon.vue";
import {
  connectionTestButtonLabel,
  connectionTestMessage,
  connectionTestProgressDetails,
  type ConnectionTestProgressState,
} from "../utils/connection-test";

const props = defineProps<{
  visible: boolean;
  editing?: boolean;
  title: string;
  providerLabel: string;
  providerIcon?: IconType;
  fields?: IntegrationField[];
  /** What the connection is for and how it signs in, shown under the Name field. */
  description?: string;
  /** Where to learn how to get the credentials this connection needs. */
  helpUrl?: string;
  ready: boolean;
  saving: boolean;
  testable: boolean;
  testing: boolean;
  /** What a running test reports, such as a download's percent. */
  testProgress?: ConnectionTestProgressState;
  testResult?: PreflightResult;
}>();
defineEmits<{ close: []; cancel: []; save: []; test: [] }>();
const name = defineModel<string>("name", { required: true });
const email = defineModel<string>("email", { default: "" });
const apiKey = defineModel<string>("apiKey", { default: "" });
const values = defineModel<Record<string, string>>("values", { required: true });
const { t } = useI18n();
const api = useAPI();

const formId = computed(() => (props.editing ? "edit-connection-form" : "add-connection-form"));
const inputPrefix = computed(() => (props.editing ? "edit-conn" : "conn"));

const setField = (key: string, value: string) => {
  values.value = { ...values.value, [key]: value };
};

const browseForPath = async (field: IntegrationField) => {
  const draft = values.value;
  const paths = await api.execute("dialog:showOpenDialog", {
    title: t("connections.select-file", { label: field.label }),
    properties: [field.type === "directory" ? "openDirectory" : "openFile"],
  });
  if (
    props.visible &&
    values.value === draft &&
    paths.type === "success" &&
    !paths.result.canceled &&
    paths.result.filePaths.length
  ) {
    setField(field.key, paths.result.filePaths[0]);
  }
};
</script>

<style scoped>
.connection-test-details {
  margin: 4px 0 0;
  padding-left: 18px;
}

.connection-settings,
.connection-settings-fields {
  display: grid;
  gap: 16px;
}

.connection-settings-fields {
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.connection-settings-field {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.connection-settings-field label {
  color: var(--p-text-color);
  font-size: 0.78rem;
  font-weight: 600;
}

.connection-settings-help {
  color: var(--pl-muted);
  font-size: 0.75rem;
  line-height: 1.4;
}
.connection-settings-link {
  width: fit-content;
  color: var(--p-primary-color);
  font-size: 0.75rem;
}

.connection-path-field {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
}

.connection-provider {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);
  background: var(--pl-sunken);
  overflow-wrap: anywhere;
}

.connection-settings-footer,
.connection-settings-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.connection-settings-footer {
  width: 100%;
}

.connection-test-button {
  display: inline-flex;
}

.connection-settings-actions {
  margin-inline-start: auto;
  justify-content: flex-end;
}
</style>

<style>
/* The tooltip lives outside the component, and lists one action per line. */
.connection-test-tooltip .p-tooltip-text {
  white-space: pre-line;
}
</style>
