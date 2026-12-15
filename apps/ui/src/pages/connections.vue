<template>
  <PageShell :title="$t('home.connections')" :description="$t('home.connections-description')">
    <template #actions>
      <Button
        v-tour="'connections-add'"
        :label="$t('home.add-connection')"
        icon="mdi mdi-plus"
        :disabled="!connectionDataReady || !agent.isReady.value"
        @click="openAddConnectionDialog"
      />
    </template>
    <Toast />
    <EditorList
      v-model="searchQuery"
      :aria-label="$t('home.connections')"
      :search-label="$t('connections.filter-label')"
      :search-placeholder="$t('connections.filter-placeholder')"
    >
      <div
        v-if="connectionDataReady && connectionRows.length"
        class="editor-list-items"
        role="list"
      >
        <EditorListItem
          v-for="row in connectionRows"
          :key="row.account.id"
          v-tour="row.account.id === addedConnectionId ? 'connections-added' : undefined"
          class="connection-row"
          role="listitem"
          :name="row.account.name"
          :description="row.label"
          :to="connectionRoute(row.account.id)"
          :link-label="$t('connections.edit-named', { name: row.account.name })"
          replace
          :edit-label="$t('connections.edit-named', { name: row.account.name })"
          :menu-label="$t('connections.actions-for', { name: row.account.name })"
          :actions-disabled="!agent.isReady.value || row.testing || deleting"
          @edit="navigateToEdit(row.account.id)"
          @menu="openRowMenu($event, row.account)"
        >
          <template #icon>
            <img v-if="row.icon?.type === 'image'" :src="row.icon.image" alt="" />
            <i v-else :class="getIconClass(row.icon) || 'pi pi-user'" />
          </template>
          <template #metadata>
            <div class="connection-status" role="status" :aria-busy="row.testing">
              <span
                v-if="row.testing"
                v-tooltip.top="{
                  value: connectionTestProgressDetails(row.progress),
                  disabled: !row.progress,
                  class: 'connection-test-tooltip',
                }"
                class="connection-status-progress"
              >
                <LoadingIndicator :aria-label="$t('app.checking')" />
                <small v-if="row.progress">{{ row.progress.lines.at(-1)?.text }}</small>
              </span>
              <Tag
                v-else
                v-tooltip.top="{
                  value: row.result ? connectionTestSummary(row.result) : '',
                  disabled: !row.result || !connectionTestSummary(row.result),
                  class: 'connection-test-tooltip',
                }"
                :tabindex="row.result && connectionTestSummary(row.result) ? 0 : undefined"
                :severity="
                  row.result?.status === 'verified'
                    ? 'success'
                    : row.result?.status === 'failed'
                      ? 'danger'
                      : row.result
                        ? 'warn'
                        : 'secondary'
                "
                :value="
                  $t(
                    row.result
                      ? `connections.status-${row.result.status}`
                      : row.testable
                        ? 'connections.status-untested'
                        : 'connections.status-unsupported',
                  )
                "
              />
            </div>
          </template>
        </EditorListItem>
      </div>
      <div v-else class="editor-list-empty" role="status">
        <template v-if="agent.status.value === 'offline'">
          {{ $t("connections.unavailable-offline") }}
        </template>
        <template v-else-if="connectionLoadFailed">
          {{
            connectionLoadError ||
            connectionsStore.error ||
            appStore.providerError ||
            $t("base.error")
          }}
          <Button
            v-if="agent.isReady.value"
            :label="$t('connections.retry')"
            text
            size="small"
            @click="loadConnectionData"
          />
        </template>
        <LoadingIndicator
          v-else-if="!connectionDataReady"
          :aria-label="$t('connections.loading')"
        />
        <template v-else-if="searchQuery.trim() && connectedAccounts.length">
          <i class="mdi mdi-magnify-close editor-list-empty-icon" aria-hidden="true" />
          <span class="editor-list-empty-title">{{ $t("connections.no-match") }}</span>
          <Button text severity="secondary" @click="searchQuery = ''">
            {{ $t("home.clear-search") }}
          </Button>
        </template>
        <template v-else>
          <i class="mdi mdi-link-variant editor-list-empty-icon" aria-hidden="true" />
          <strong class="editor-list-empty-title">{{ $t("connections.none-title") }}</strong>
          <p class="editor-list-empty-hint">{{ $t("connections.none-body") }}</p>
        </template>
      </div>
    </EditorList>

    <Menu ref="rowMenu" :model="rowMenuItems" popup />
    <ConfirmDialog group="delete-connection" />

    <ConnectionSettingsDialog
      :visible="Boolean(selectedConnection)"
      editing
      v-model:name="editConnectionName"
      v-model:email="editConnectionEmail"
      v-model:apiKey="editConnectionKey"
      v-model:values="editDynamicFields"
      :title="$t('connections.edit-title')"
      :provider-label="
        selectedConnectionIntegration?.name ||
        formatPluginName(selectedConnection?.pluginName ?? '')
      "
      :provider-icon="getPluginIcon(selectedConnection?.pluginName ?? '') ?? undefined"
      :fields="selectedConnectionIntegration?.fields"
      :description="selectedConnectionIntegration?.description"
      :help-url="selectedConnectionIntegration?.helpUrl"
      :ready="connectionDataReady && agent.isReady.value"
      :saving="editSaving"
      :testable="editTestable"
      :testing="editTesting"
      :test-progress="editProgress"
      :test-result="editTestResult"
      @close="closeConnectionEdit"
      @cancel="closeConnectionEdit"
      @test="runEditTest"
      @save="saveConnectionEdits"
    />

    <ConnectionSettingsDialog
      v-if="selectedConnectTarget"
      :visible="isConnectDialogVisible"
      v-model:name="newConnectionName"
      v-model:email="newConnectionEmail"
      v-model:apiKey="newConnectionKey"
      v-model:values="dynamicFields"
      :title="$t('home.add-connection')"
      :provider-label="selectedConnectTarget.integrationName"
      :provider-icon="getPluginIcon(selectedConnectTarget.pluginName) ?? undefined"
      :fields="selectedConnectTarget.fields"
      :description="selectedConnectTarget.description"
      :ready="connectionDataReady && agent.isReady.value"
      :saving="connectingAccountLoader"
      :testable="addTestable"
      :testing="addTesting"
      :test-progress="addProgress"
      :test-result="addTestResult"
      @close="isConnectDialogVisible = false"
      @cancel="cancelConnectDialog"
      @test="runAddTest"
      @save="saveNewAccount"
    />

    <Dialog
      v-model:visible="isAddConnectionVisible"
      class="pl-dialog"
      modal
      :header="$t('connections.add-new')"
      :style="{ width: '520px', maxWidth: '94vw' }"
      :content-style="{ display: 'flex', overflow: 'hidden', minHeight: 0 }"
    >
      <div v-tour="'add-connection-dialog'" class="integration-picker">
        <IconField>
          <InputIcon class="pi pi-search" />
          <InputText
            v-model="addSearchQuery"
            :placeholder="$t('connections.search-integrations')"
            :aria-label="$t('connections.search-integrations-label')"
            autofocus
            fluid
          />
        </IconField>

        <Accordion
          v-if="filteredIntegrationGroups.length"
          v-model:value="openIntegrationGroups"
          class="integration-picker-options"
          multiple
        >
          <AccordionPanel
            v-for="group in filteredIntegrationGroups"
            :key="group.id"
            :value="group.id"
            class="integration-picker-panel pl-row-card"
          >
            <AccordionHeader>
              <span class="integration-picker-provider">
                <EditorIconTile>
                  <ServiceIcon :icon="group.icon" />
                </EditorIconTile>
                <span>{{ group.label }}</span>
              </span>
            </AccordionHeader>
            <AccordionContent>
              <div class="integration-picker-suboptions">
                <Button
                  v-for="target in group.targets"
                  :key="target.integrationName"
                  size="small"
                  severity="secondary"
                  text
                  class="integration-picker-suboption"
                  @click="selectTargetToConnect(target)"
                >
                  <ServiceIcon :fallback="target.iconClass" size="sm" />
                  <span>{{ target.integrationName }}</span>
                  <i class="pi pi-chevron-right integration-picker-next" aria-hidden="true" />
                </Button>
              </div>
            </AccordionContent>
          </AccordionPanel>
        </Accordion>
        <p v-else class="integration-picker-empty" role="status">
          {{ $t("connections.no-integrations") }}
        </p>
      </div>
      <template #footer>
        <Button
          :label="$t('connections.cancel')"
          text
          severity="secondary"
          @click="isAddConnectionVisible = false"
        />
      </template>
    </Dialog>
  </PageShell>
</template>

<script lang="ts" setup>
import LoadingIndicator from "../components/LoadingIndicator.vue";
import { vTour } from "@renderer/tour";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import { buildIntegrationGroups, filterIntegrationGroups } from "./integration-targets";
import { initialConnectionValues } from "../utils/connection-record";
type IntegrationTarget = ReturnType<typeof buildIntegrationGroups>[number]["targets"][number];
import { ref, computed, watch } from "vue";
import { useConnectionsStore } from "@renderer/store/connections";
import { useAppStore } from "@renderer/store/app";
import { storeToRefs } from "pinia";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import ConfirmDialog from "primevue/confirmdialog";
import Menu from "primevue/menu";
import Tag from "primevue/tag";
import type { MenuItem } from "primevue/menuitem";
import { useConfirm } from "primevue/useconfirm";
import Toast from "primevue/toast";
import PageShell from "@renderer/components/PageShell.vue";
import EditorList from "@renderer/components/EditorList.vue";
import EditorListItem from "@renderer/components/EditorListItem.vue";
import ServiceIcon from "@renderer/components/ServiceIcon.vue";
import ConnectionSettingsDialog from "@renderer/components/ConnectionSettingsDialog.vue";
import EditorIconTile from "@renderer/components/EditorIconTile.vue";
import Accordion from "primevue/accordion";
import AccordionPanel from "primevue/accordionpanel";
import AccordionHeader from "primevue/accordionheader";
import AccordionContent from "primevue/accordioncontent";
import Dialog from "primevue/dialog";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import { useToast } from "primevue/usetoast";
import { useAPI } from "@renderer/composables/api";
import { useConnectionTest } from "@renderer/composables/connection-test";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import {
  connectionIntegrationFieldValue,
  serializeConnectionIntegrationValues,
} from "../utils/connection-field-values";
import {
  addConnectionTestProgress,
  connectionTestFingerprint,
  connectionTestSummary,
  connectionTestProgressDetails,
  currentConnectionTest,
  decideConnectionSave,
  type ConnectionTestProgressState,
  type TestedConnection,
} from "../utils/connection-test";
import type { ConnectionTestProgress, IconType, PreflightResult } from "@pipelab/shared";
import { hashConnectionTestFingerprint } from "@pipelab/shared";

interface ConnectedAccount {
  id: string;
  pluginName: string;
  integrationName?: string;
  name: string;
  email?: string;
  password?: string;
  apiKey?: string;
  path?: string;
  gameId?: string;
  createdAt: string;
  isDefault: boolean;
  [key: string]: unknown;
}

// Store & Composables
const connectionsStore = useConnectionsStore();
const appStore = useAppStore();
const api = useAPI();
const connectionTest = useConnectionTest();
const { t } = useI18n();
const toast = useToast();
const confirm = useConfirm();
const route = useRoute();
const router = useRouter();
const agent = useAgentAvailability();

const { connections: connectionsRef } = storeToRefs(connectionsStore);
const { providerDefinitions } = storeToRefs(appStore);
const connectionDataReady = computed(
  () => connectionsStore.status === "ready" && appStore.providerStatus === "ready",
);

// State
const selectedConnectionId = computed(() =>
  typeof route.params.connectionId === "string" ? route.params.connectionId : "",
);
const addedConnectionId = ref("");
const rowMenu = ref<InstanceType<typeof Menu>>();
const rowMenuItems = ref<MenuItem[]>([]);
const deleting = ref(false);
const searchQuery = ref("");
const addSearchQuery = ref("");
const openIntegrationGroups = ref<string | string[] | null | undefined>([]);
const isAddConnectionVisible = ref(false);
const isConnectDialogVisible = ref(false);
const selectedConnectPluginName = ref("");
const selectedConnectTarget = ref<IntegrationTarget | null>(null);

// Add Form State
const newConnectionName = ref("");
const newConnectionEmail = ref("");
const newConnectionKey = ref("");
const dynamicFields = ref<Record<string, string>>({});
const connectingAccountLoader = ref(false);
const connectionLoadError = ref("");
const connectionLoadFailed = computed(
  () =>
    Boolean(connectionLoadError.value) ||
    connectionsStore.status === "error" ||
    appStore.providerStatus === "error",
);
useRouteReadiness(
  computed(
    () =>
      !agent.isReady.value ||
      connectionDataReady.value ||
      !!connectionLoadError.value ||
      !!connectionsStore.error ||
      appStore.providerStatus === "error",
  ),
);
let connectionLoadGeneration = 0;

// Edit Form State
const editConnectionName = ref("");
const editConnectionEmail = ref("");
const editConnectionKey = ref("");
const editDynamicFields = ref<Record<string, string>>({});

// Connection test state: a result only applies to the exact values it was run for.
const editTested = ref<TestedConnection>();
const editTesting = ref(false);
const editSaving = ref(false);
let editTestGeneration = 0;
const savedTests = ref(new Map<string, TestedConnection>());
const savedTestsPending = ref(new Set<string>());

/**
 * Brings back each connection's last test or run preflight result for the values it has now. It
 * never expires; a newer test or preflight of the same values replaces it.
 */
const restoreSavedTests = async () => {
  const accounts = [...connectedAccounts.value];
  const hashed = await Promise.all(
    accounts.map(async (account) => {
      const fingerprint = connectionTestFingerprint(account.pluginName, accountValues(account));
      return { account, fingerprint, hash: await hashConnectionTestFingerprint(fingerprint) };
    }),
  );
  const hashes = hashed.flatMap(({ hash }) => (hash ? [hash] : []));
  if (!hashes.length) return;
  const response = await api.execute("connection:test-states", { hashes });
  if (response.type !== "success") return;
  for (const { account, fingerprint, hash } of hashed) {
    const state = hash ? response.result[hash] : undefined;
    if (state && !savedTests.value.has(account.id))
      savedTests.value.set(account.id, { fingerprint, result: state.result });
  }
};
const addTested = ref<TestedConnection>();
const addTesting = ref(false);

const editProgress = ref<ConnectionTestProgressState>();
const addProgress = ref<ConnectionTestProgressState>();
const savedProgress = ref(new Map<string, ConnectionTestProgressState>());

const runConnectionTest = async (
  pluginName: string,
  values: Record<string, string>,
  onProgress?: (progress: ConnectionTestProgress) => void,
): Promise<PreflightResult> => {
  try {
    const response = await connectionTest.run({ pluginName, values }, onProgress);
    if (response.type === "error")
      return { status: "unverifiable", reason: t("connections.cannot-test") };
    return response.result;
  } catch {
    return { status: "unverifiable", reason: t("connections.cannot-test") };
  }
};

// --- Computed ---
const editTestable = computed(() => selectedConnectionIntegration.value?.testable === true);
const editTestFingerprint = computed(() =>
  connectionTestFingerprint(selectedConnection.value?.pluginName ?? "", editDynamicFields.value),
);
const editTestResult = computed(() =>
  currentConnectionTest(editTestFingerprint.value, editTested.value),
);
const addTestable = computed(() => selectedConnectTarget.value?.testable === true);
const addTestFingerprint = computed(() =>
  connectionTestFingerprint(selectedConnectPluginName.value, dynamicFields.value),
);
const addTestResult = computed(() =>
  currentConnectionTest(addTestFingerprint.value, addTested.value),
);

const connectedAccounts = computed((): readonly ConnectedAccount[] => {
  return connectionsRef.value?.connections || [];
});

const selectedConnection = computed(() => {
  if (!connectionDataReady.value || !selectedConnectionId.value) return null;
  return connectedAccounts.value.find((acc) => acc.id === selectedConnectionId.value) || null;
});

const integrationGroups = computed(() => buildIntegrationGroups(providerDefinitions.value));
const filteredIntegrationGroups = computed(() =>
  filterIntegrationGroups(integrationGroups.value, addSearchQuery.value),
);

watch([() => addSearchQuery.value.trim(), filteredIntegrationGroups], ([query, groups]) => {
  openIntegrationGroups.value = query ? groups.map((group) => group.id) : [];
});

const accountIntegration = (conn: ConnectedAccount) => {
  const def = providerDefinitions.value.find(
    (p) => p.packageName === conn.pluginName || p.id === conn.pluginName,
  );
  if (!def?.integrations?.length) return null;

  if (conn.integrationName) {
    const named = def.integrations.find((integration) => integration.name === conn.integrationName);
    if (named) return named;
  }
  if (def.integrations.length === 1) return def.integrations[0];

  // Find the integration that matches the saved connection fields best
  let bestMatch = def.integrations[0];
  let maxScore = -1;

  for (const integration of def.integrations) {
    let score = 0;
    for (const field of integration.fields) {
      let hasVal = false;
      if (field.key === "username" || field.key === "email") hasVal = !!conn.email;
      else if (field.key === "apiKey" || field.key === "token" || field.key === "key")
        hasVal = !!conn.apiKey;
      else if (field.key === "path" || field.key === "sdk") hasVal = !!conn.path;
      else if (field.key === "gameId") hasVal = !!conn.gameId;

      if (hasVal) score += 1;
    }
    if (score > maxScore) {
      maxScore = score;
      bestMatch = integration;
    }
  }
  return bestMatch;
};
const selectedConnectionIntegration = computed(() =>
  selectedConnection.value ? accountIntegration(selectedConnection.value) : null,
);
const connectionRows = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  return connectedAccounts.value.flatMap((account) => {
    const provider = formatPluginName(account.pluginName);
    const integration = accountIntegration(account);
    const label = integration?.name || provider;
    if (
      query &&
      ![account.name, label, provider].some((value) => value.toLowerCase().includes(query))
    )
      return [];
    const testable = integration?.testable === true;
    const tested = savedTests.value.get(account.id);
    return [
      {
        account,
        icon: getPluginIcon(account.pluginName),
        label,
        testable,
        testing: savedTestsPending.value.has(account.id),
        progress: savedProgress.value.get(account.id),
        result:
          testable && tested
            ? currentConnectionTest(
                connectionTestFingerprint(account.pluginName, accountValues(account)),
                tested,
              )
            : undefined,
      },
    ];
  });
});

const accountValues = (account: ConnectedAccount) =>
  Object.fromEntries(
    (accountIntegration(account)?.fields ?? []).map((field) => [
      field.key,
      connectionIntegrationFieldValue(account, field.key),
    ]),
  );

watch(
  selectedConnection,
  (account) => {
    editTestGeneration++;
    const tested = account ? savedTests.value.get(account.id) : undefined;
    editTested.value = tested?.result.status === "verified" ? tested : undefined;
    editTesting.value = false;
    editConnectionName.value = account?.name ?? "";
    editConnectionEmail.value = account?.email ?? "";
    editConnectionKey.value = account?.apiKey ?? "";
    editDynamicFields.value = account ? accountValues(account) : {};
  },
  { immediate: true },
);

// --- Helpers ---
const formatPluginName = (name: string) => {
  const def = providerDefinitions.value.find((p) => p.packageName === name || p.id === name);
  if (def?.name) {
    return def.name;
  }
  if (name.startsWith("@pipelab/plugin-")) {
    const raw = name.replace("@pipelab/plugin-", "");
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }
  if (name.startsWith("plugin-")) {
    const raw = name.replace("plugin-", "");
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }
  return name;
};

const getPluginIcon = (packageName: string) => {
  const cleanSearched = packageName
    .replace("@pipelab/plugin-", "")
    .replace("plugin-", "")
    .toLowerCase();
  const def = providerDefinitions.value.find((p) => {
    if (!p.packageName) return false;
    const cleanDef = p.packageName
      .replace("@pipelab/plugin-", "")
      .replace("plugin-", "")
      .toLowerCase();
    return cleanDef === cleanSearched || p.packageName === packageName || p.id === packageName;
  });
  return def?.icon || null;
};

const getIconClass = (iconObj: IconType | null | undefined) => {
  if (iconObj?.type !== "icon" || !iconObj.icon) return "";
  const iconName = iconObj.icon;
  if (iconName.startsWith("mdi-")) {
    return `mdi ${iconName}`;
  }
  if (iconName.startsWith("pi-")) {
    return `pi ${iconName}`;
  }
  return iconName;
};

const connectionRoute = (connectionId: string) => ({
  name: "Connections",
  params: { connectionId },
});
const navigateToEdit = (connectionId: string) => void router.replace(connectionRoute(connectionId));

const closeConnectionEdit = (visible = false) => {
  if (!visible && selectedConnectionId.value)
    void router.replace({ name: "Connections", params: { connectionId: null } });
};

const testSavedConnection = async (account: ConnectedAccount) => {
  const pending = savedTestsPending.value;
  if (!agent.isReady.value || pending.has(account.id)) return;
  const values = accountValues(account);
  const fingerprint = connectionTestFingerprint(account.pluginName, values);
  pending.add(account.id);
  try {
    const result = await runConnectionTest(account.pluginName, values, (progress) =>
      savedProgress.value.set(
        account.id,
        addConnectionTestProgress(savedProgress.value.get(account.id), progress),
      ),
    );
    if (pending === savedTestsPending.value)
      savedTests.value.set(account.id, { fingerprint, result });
  } finally {
    pending.delete(account.id);
    savedProgress.value.delete(account.id);
  }
};

const openRowMenu = (event: Event, account: ConnectedAccount) => {
  rowMenuItems.value = [
    ...(accountIntegration(account)?.testable
      ? [
          {
            label: t("connections.test"),
            icon: "pi pi-check-circle",
            command: () => void testSavedConnection(account),
          },
        ]
      : []),
    {
      label: t("connections.delete"),
      icon: "pi pi-trash",
      command: () =>
        confirm.require({
          group: "delete-connection",
          header: t("connections.delete"),
          message: t("connections.delete-confirm", { name: account.name }),
          icon: "pi pi-exclamation-triangle",
          rejectProps: { label: t("connections.cancel"), severity: "secondary", text: true },
          acceptProps: { label: t("connections.delete"), severity: "danger" },
          defaultFocus: "reject",
          accept: () => void disconnectAccount(account.id),
        }),
    },
  ];
  rowMenu.value?.toggle(event);
};

// --- Storage Persistence ---
const saveConnections = async (
  list: ConnectedAccount[],
  workflowBindings = connectionsRef.value?.workflowBindings,
) => {
  if (!agent.isReady.value || !connectionDataReady.value)
    throw new Error(t("connections.save-unable"));
  await connectionsStore.updateConnections({
    version: "1.0.0",
    connections: list,
    workflowBindings,
  });
};

const disconnectAccount = async (accountId: string) => {
  const target = connectedAccounts.value.find((a) => a.id === accountId);
  if (!target || deleting.value) return;

  const updated = connectedAccounts.value.filter((a) => a.id !== accountId);
  const workflowBindings = connectionsRef.value?.workflowBindings?.filter(
    (binding) => binding.connectionId !== accountId,
  );

  deleting.value = true;
  try {
    await saveConnections(updated, workflowBindings);
    savedTests.value.delete(accountId);
  } catch (err) {
    toast.add({
      severity: "error",
      summary: t("connections.delete-failed"),
      detail: err instanceof Error ? err.message : t("connections.save-unable"),
      life: 5000,
    });
    return;
  } finally {
    deleting.value = false;
  }

  toast.add({
    severity: "success",
    summary: t("connections.deleted"),
    detail: t("connections.deleted-detail", { name: target.name }),
    life: 2500,
  });
};

const selectTargetToConnect = (target: IntegrationTarget) => {
  isAddConnectionVisible.value = false;
  selectedConnectTarget.value = target;
  selectedConnectPluginName.value = target.pluginName;
  openConnectDialog();
};

const cancelConnectDialog = () => {
  isConnectDialogVisible.value = false;
  isAddConnectionVisible.value = true;
};

const openAddConnectionDialog = () => {
  addSearchQuery.value = "";
  openIntegrationGroups.value = [];
  addedConnectionId.value = "";
  isAddConnectionVisible.value = true;
};

const openConnectDialog = () => {
  newConnectionName.value = "";
  newConnectionEmail.value = "";
  newConnectionKey.value = "";
  dynamicFields.value = {};
  addTested.value = undefined;

  const target = selectedConnectTarget.value;
  if (target?.fields) dynamicFields.value = initialConnectionValues(target.fields);

  isConnectDialogVisible.value = true;
};

const saveNewAccount = async () => {
  if (
    !connectionDataReady.value ||
    !agent.isReady.value ||
    connectingAccountLoader.value ||
    addTesting.value
  )
    return;
  if (!newConnectionName.value.trim()) {
    toast.add({
      severity: "error",
      summary: t("connections.validation-error"),
      detail: t("connections.name-required"),
      life: 3000,
    });
    return;
  }

  connectingAccountLoader.value = true;
  try {
    const addDecision = decideConnectionSave({
      testable: addTestable.value,
      fingerprint: addTestFingerprint.value,
      tested: addTested.value,
    });
    if (addDecision.action === "test") {
      await runAddTest();
      if (
        decideConnectionSave({
          testable: addTestable.value,
          fingerprint: addTestFingerprint.value,
          tested: addTested.value,
        }).action !== "save"
      )
        return;
    } else if (addDecision.action === "block") return;

    if (!connectionDataReady.value || !agent.isReady.value)
      throw new Error(t("connections.save-unable"));
    const target = selectedConnectTarget.value;
    const newAcc = await connectionsStore.addConnection({
      name: newConnectionName.value,
      integration: selectedConnectPluginName.value,
      integrationName: target?.integrationName ?? "",
      values: target?.fields.length
        ? dynamicFields.value
        : { email: newConnectionEmail.value, apiKey: newConnectionKey.value },
    });
    const newId = newAcc.id;

    if (addTested.value && addTestResult.value) savedTests.value.set(newId, addTested.value);
    searchQuery.value = "";
    addedConnectionId.value = newId;

    toast.add({
      severity: "success",
      summary: t("connections.added"),
      detail: t("connections.added-detail", { name: newAcc.name }),
      life: 3000,
    });

    isConnectDialogVisible.value = false;
  } catch (err) {
    toast.add({
      severity: "error",
      summary: t("connections.add-failed"),
      detail: (err instanceof Error && err.message) || t("connections.unexpected-error"),
      life: 5000,
    });
  } finally {
    connectingAccountLoader.value = false;
  }
};

const runEditTest = async () => {
  if (editTesting.value || !selectedConnection.value) return;
  const generation = ++editTestGeneration;
  const fingerprint = editTestFingerprint.value;
  const pluginName = selectedConnection.value.pluginName;
  editTesting.value = true;
  editProgress.value = undefined;
  try {
    const result = await runConnectionTest(
      pluginName,
      { ...editDynamicFields.value },
      (progress) => {
        if (generation === editTestGeneration)
          editProgress.value = addConnectionTestProgress(editProgress.value, progress);
      },
    );
    if (generation === editTestGeneration) editTested.value = { fingerprint, result };
  } finally {
    if (generation === editTestGeneration) {
      editTesting.value = false;
      editProgress.value = undefined;
    }
  }
};

const runAddTest = async () => {
  if (addTesting.value) return;
  const fingerprint = addTestFingerprint.value;
  addTesting.value = true;
  addProgress.value = undefined;
  try {
    const result = await runConnectionTest(
      selectedConnectPluginName.value,
      { ...dynamicFields.value },
      (progress) => (addProgress.value = addConnectionTestProgress(addProgress.value, progress)),
    );
    addTested.value = { fingerprint, result };
  } finally {
    addTesting.value = false;
    addProgress.value = undefined;
  }
};

const saveConnectionEdits = async () => {
  if (!connectionDataReady.value || !agent.isReady.value) return;
  const account = selectedConnection.value;
  if (!account || editTesting.value || editSaving.value) return;
  if (!editConnectionName.value.trim()) {
    toast.add({
      severity: "error",
      summary: t("connections.validation-error"),
      detail: t("connections.name-required"),
      life: 3000,
    });
    return;
  }

  editSaving.value = true;
  try {
    const decision = decideConnectionSave({
      testable: editTestable.value,
      fingerprint: editTestFingerprint.value,
      tested: editTested.value,
    });
    if (decision.action === "test") {
      await runEditTest();
      if (selectedConnection.value !== account) return;
      const afterTest = decideConnectionSave({
        testable: editTestable.value,
        fingerprint: editTestFingerprint.value,
        tested: editTested.value,
      });
      if (afterTest.action !== "save") return;
    } else if (decision.action === "block") return;

    const updated = connectedAccounts.value.map((conn) => {
      if (conn.id === account.id) {
        const integration = selectedConnectionIntegration.value;
        const copy: ConnectedAccount = {
          ...conn,
          name: editConnectionName.value,
          integrationName: integration?.name,
        };
        if (integration?.fields) {
          copy.email = undefined;
          copy.password = undefined;
          copy.apiKey = undefined;
          copy.path = undefined;
          copy.gameId = undefined;
          for (const field of integration.fields) {
            const val = editDynamicFields.value[field.key] || "";
            copy[field.key] = val;
            if (field.key === "username" || field.key === "email") copy.email = val;
            else if (field.key === "password") copy.password = val;
            else if (field.key === "apiKey" || field.key === "token" || field.key === "key")
              copy.apiKey = val;
            else if (field.key === "path" || field.key === "sdk") copy.path = val;
            else if (field.key === "gameId") copy.gameId = val;
          }
        } else {
          copy.email = editConnectionEmail.value;
          copy.apiKey = editConnectionKey.value;
        }
        return copy;
      }
      return conn;
    });

    const tested = editTested.value;
    const fingerprint = editTestFingerprint.value;
    await saveConnections(updated);
    if (tested && currentConnectionTest(fingerprint, tested))
      savedTests.value.set(account.id, tested);
    if (selectedConnectionId.value === account.id) closeConnectionEdit();
  } catch (err) {
    toast.add({
      severity: "error",
      summary: t("connections.save-failed"),
      detail: err instanceof Error ? err.message : t("connections.save-unable"),
      life: 5000,
    });
    return;
  } finally {
    editSaving.value = false;
  }

  toast.add({
    severity: "success",
    summary: t("connections.saved"),
    detail: t("connections.saved-detail"),
    life: 2500,
  });
};

const loadConnectionData = async () => {
  if (!agent.isReady.value) return;
  const generation = ++connectionLoadGeneration;
  connectionLoadError.value = "";
  const results = await Promise.allSettled([
    connectionsStore.init(),
    appStore.loadProviderDefinitions(),
  ]);
  const failed = results.find((result) => result.status === "rejected");
  if (generation !== connectionLoadGeneration || !agent.isReady.value) return;
  if (failed?.status === "rejected")
    connectionLoadError.value =
      failed.reason instanceof Error ? failed.reason.message : String(failed.reason);
  else if (connectionsStore.status === "error" || appStore.providerStatus === "error")
    connectionLoadError.value =
      connectionsStore.error || appStore.providerError || t("connections.load-unable");
  else await restoreSavedTests();
};
watch(
  agent.isReady,
  (ready) => {
    if (ready) void loadConnectionData();
    else {
      connectionLoadGeneration++;
      connectionLoadError.value = "";
      savedTests.value.clear();
      savedTestsPending.value = new Set();
    }
  },
  { immediate: true },
);
</script>

<style lang="scss" scoped>
.connection-status-progress {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.connection-status {
  /* The row's link covers the whole row; the status sits above it so it can be hovered. */
  position: relative;
  z-index: 2;
  display: grid;
  justify-items: end;
  gap: 3px;
  min-width: 0;
  overflow-wrap: anywhere;

  small {
    color: var(--pl-muted);
  }
}

.integration-picker {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  min-height: 0;
}

.integration-picker-options {
  display: grid;
  align-content: start;
  grid-auto-rows: max-content;
  gap: 8px;
  min-height: 0;
  max-block-size: 24rem;
  padding: 1px;
  overflow-y: auto;
  overscroll-behavior: contain;

  --p-accordion-panel-border-width: 1px;
  --p-accordion-panel-border-color: var(--pl-border);
  --p-accordion-header-padding: 10px 12px;
  --p-accordion-header-border-width: 0;
  --p-accordion-header-first-border-width: 0;
  --p-accordion-header-background: transparent;
  --p-accordion-header-active-background: transparent;
  --p-accordion-header-hover-background: var(--pl-hover);
  --p-accordion-header-active-hover-background: var(--pl-hover);
  --p-accordion-header-color: var(--p-text-color);
  --p-accordion-header-active-color: var(--p-text-color);
  --p-accordion-header-hover-color: var(--p-text-color);
  --p-accordion-header-active-hover-color: var(--p-text-color);
  --p-accordion-header-font-size: 0.92rem;
  --p-accordion-header-focus-ring-color: var(--pl-focus);
  --p-accordion-header-focus-ring-offset: -2px;
  --p-accordion-content-background: transparent;
  --p-accordion-content-border-width: 0;
  --p-accordion-content-padding: 0 12px 8px;
}

.integration-picker-panel {
  overflow: hidden;
}

.integration-picker-provider {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.integration-picker-suboptions {
  display: grid;
  gap: 2px;
  padding-inline-start: 20px;
}

.integration-picker-suboption {
  justify-content: flex-start;
  gap: 10px;
  min-height: 38px;
  text-align: start;
  overflow-wrap: anywhere;
}

.integration-picker-next {
  flex-shrink: 0;
  margin-inline-start: auto;
  font-size: 0.75rem;
}

.integration-picker-empty {
  margin: 0;
  padding: 24px 12px;
  border: 1px dashed var(--pl-border-strong);
  border-radius: var(--pl-radius);
  background: var(--pl-sunken);
  color: var(--pl-muted);
  text-align: center;
}
</style>
