<template>
  <div class="integrations-panel">
    <p v-if="!project" class="integrations-empty">{{ $t("project-integrations.no-project") }}</p>
    <p v-else-if="!rows.length" class="integrations-empty">
      {{ $t("project-integrations.empty") }}
    </p>
    <ul v-else class="integration-list">
      <li v-for="row in rows" :key="row.provider" class="integration-row">
        <header class="integration-heading">
          <h2>
            {{
              $t("project-integrations.provider-line", {
                provider: row.providerName,
                integration: row.integration.name,
              })
            }}
          </h2>
          <small v-if="row.integration.description">{{ row.integration.description }}</small>
          <a
            v-if="row.integration.helpUrl"
            class="integration-link"
            :href="row.integration.helpUrl"
            target="_blank"
            rel="noopener noreferrer"
            @click="followExternalLink($event, row.integration.helpUrl)"
          >
            {{ $t("connections.help-link") }}
            <i class="pi pi-external-link" aria-hidden="true" />
          </a>
          <small v-if="row.required && !row.connectionId" class="integration-required">
            <i class="mdi mdi-alert-circle-outline" aria-hidden="true" />
            {{ $t("project-integrations.required-by", { provider: row.providerName }) }}
          </small>
        </header>
        <div class="integration-controls">
          <Select
            :ref="(select) => rememberSelect(row.provider, select)"
            :model-value="row.connectionId || null"
            :options="row.options"
            optionLabel="label"
            optionValue="value"
            show-clear
            :placeholder="$t('project-integrations.choose')"
            :aria-label="$t('project-integrations.connection')"
            class="integration-select"
            :disabled="saving"
            @update:model-value="choose(row, $event)"
          >
            <template #option="{ option }"><OptionLabel :option="option" /></template>
            <template #value="{ value, placeholder }">
              <OptionLabel
                v-if="value"
                :option="row.options.find((option) => option.value === value)"
                :fallback="value"
              />
              <span v-else>{{ placeholder }}</span>
            </template>
            <template #footer>
              <button type="button" class="select-create" @click="createFrom(row)">
                <i class="pi pi-plus" aria-hidden="true" />
                {{ $t("project-integrations.create") }}
              </button>
            </template>
          </Select>
          <Button
            :label="$t('project-integrations.test')"
            outlined
            severity="secondary"
            :loading="testing === row.provider"
            :disabled="!row.connectionId || testing !== undefined"
            @click="test(row)"
          />
        </div>
        <small v-if="results[row.provider]" class="integration-result" role="status">
          <i
            class="mdi"
            :class="
              results[row.provider]?.status === 'verified'
                ? 'mdi-check-circle-outline'
                : 'mdi-alert-circle-outline'
            "
            aria-hidden="true"
          />
          {{ resultText(results[row.provider]!) }}
        </small>
      </li>
    </ul>
    <small v-if="error" class="integration-error" role="alert">{{ error }}</small>

    <AddConnectionDialog
      v-if="draft"
      v-model:name="draft.name"
      v-model:values="draft.values"
      :visible="creating"
      :integration="draft.integration"
      :integration-name="draft.integrationName"
      :saving="saving"
      @cancel="creating = false"
      @save="createConnection"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import Button from "primevue/button";
import Select from "primevue/select";
import type { IntegrationDefinition, PreflightResult, ReleaseFieldOption } from "@pipelab/shared";
import { useConnectionTest } from "@renderer/composables/connection-test";
import { followExternalLink } from "../utils/external-link";
import AddConnectionDialog from "../components/AddConnectionDialog.vue";
import OptionLabel from "../components/OptionLabel.vue";
import { useAppStore } from "../store/app";
import { useConnectionsStore } from "../store/connections";
import { useFiles } from "../store/files";
import { useProjectIntegrationNeeds } from "../composables/project-integration-needs";
import { connectionTestMessage } from "../utils/connection-test";
import {
  connectionDraftForIntegration,
  connectionOptionsForIntegration,
  connectionValues,
} from "../utils/release-connection-bindings";
import type { ConnectionDraft } from "../utils/release-connection-bindings.types";

interface IntegrationRow {
  provider: string;
  providerName: string;
  integration: IntegrationDefinition;
  connectionId: string;
  options: ReleaseFieldOption[];
  /** A workflow of this project uses the provider, so a missing connection matters. */
  required: boolean;
}

const { t } = useI18n();
const connectionTest = useConnectionTest();
const appStore = useAppStore();
const connectionsStore = useConnectionsStore();
const fileStore = useFiles();
const { files, selectedProjectId } = storeToRefs(fileStore);
const needs = useProjectIntegrationNeeds();

const project = computed(() =>
  files.value.projects.find((candidate) => candidate.id === selectedProjectId.value),
);
const connections = computed(() => connectionsStore.connections?.connections ?? []);
const rows = computed<IntegrationRow[]>(() =>
  appStore.providerDefinitions.flatMap((provider) =>
    (provider.integrations ?? [])
      .filter((integration) => integration.editorOnly)
      .map((integration) => {
        const options = connectionOptionsForIntegration(
          connections.value,
          integration.name,
          appStore.providerDefinitions,
        );
        const chosen = project.value?.integrations?.[provider.packageName] ?? "";
        return {
          provider: provider.packageName,
          providerName: provider.name,
          integration,
          // A connection that was deleted no longer counts as chosen.
          connectionId: options.some((option) => option.value === chosen) ? chosen : "",
          options,
          required: needs.providers.value.has(provider.packageName),
        };
      }),
  ),
);

const saving = ref(false);
const error = ref("");
const testing = ref<string>();
const results = ref<Record<string, PreflightResult>>({});

const choose = async (row: IntegrationRow, connectionId: unknown) => {
  if (!project.value) return;
  saving.value = true;
  error.value = "";
  try {
    await fileStore.setProjectIntegration(
      project.value.id,
      row.provider,
      typeof connectionId === "string" ? connectionId : "",
    );
    delete results.value[row.provider];
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    saving.value = false;
  }
};

const resultText = (result: PreflightResult) =>
  result.status === "verified"
    ? (result.details?.join(" · ") ?? connectionTestMessage(result))
    : connectionTestMessage(result);

const test = async (row: IntegrationRow) => {
  const connection = connections.value.find(({ id }) => id === row.connectionId);
  if (!connection) return;
  testing.value = row.provider;
  try {
    const response = await connectionTest.run({
      pluginName: connection.pluginName,
      values: connectionValues(connection, row.integration),
    });
    results.value[row.provider] =
      response.type === "error"
        ? { status: "unverifiable", reason: t("connections.cannot-test") }
        : response.result;
  } catch {
    results.value[row.provider] = { status: "unverifiable", reason: t("connections.cannot-test") };
  } finally {
    testing.value = undefined;
  }
};

const creating = ref(false);
const draft = ref<ConnectionDraft>();
const creatingFor = ref<IntegrationRow>();
const selects = new Map<string, { hide: () => void }>();
const rememberSelect = (provider: string, select: unknown) => {
  if (select && typeof select === "object" && "hide" in select) {
    selects.set(provider, select as { hide: () => void });
  } else {
    selects.delete(provider);
  }
};
const createFrom = (row: IntegrationRow) => {
  selects.get(row.provider)?.hide();
  openCreate(row);
};
const openCreate = (row: IntegrationRow) => {
  try {
    draft.value = {
      ...connectionDraftForIntegration(row.integration.name, appStore.providerDefinitions),
      name: row.integration.name,
    };
    creatingFor.value = row;
    creating.value = true;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  }
};
const createConnection = async () => {
  if (!draft.value || !creatingFor.value) return;
  saving.value = true;
  error.value = "";
  try {
    const record = await connectionsStore.addConnection(draft.value);
    // The new connection is what the project was missing, so it is chosen right away.
    await fileStore.setProjectIntegration(
      project.value?.id ?? "",
      creatingFor.value.provider,
      record.id,
    );
    creating.value = false;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    saving.value = false;
  }
};

onMounted(() => {
  void connectionsStore.init();
  void needs.refresh();
});
</script>

<style scoped>
.integrations-empty {
  color: var(--pl-muted);
}
.integration-list {
  display: grid;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.integration-row {
  display: grid;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--pl-border, var(--p-content-border-color));
  border-radius: 12px;
}
.integration-heading {
  display: grid;
  gap: 4px;
}
.integration-heading h2 {
  margin: 0;
  font-size: 0.95rem;
}
.integration-heading small,
.integration-result {
  color: var(--pl-muted);
  font-size: 0.78rem;
}
.integration-link {
  width: fit-content;
  color: var(--p-primary-color);
  font-size: 0.78rem;
}
.integration-required {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--p-orange-500, #f97316);
}
.integration-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.integration-select {
  flex: 1 1 260px;
  min-width: 0;
}
.integration-error {
  color: var(--p-red-500, #ef4444);
}
</style>
