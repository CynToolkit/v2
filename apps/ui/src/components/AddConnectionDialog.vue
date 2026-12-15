<template>
  <ConnectionSettingsDialog
    v-model:name="name"
    v-model:values="values"
    :visible="visible"
    :title="$t('home.add-connection')"
    :provider-label="integrationName"
    :provider-icon="providerIcon"
    :fields="fields"
    :description="definition?.description"
    :help-url="definition?.helpUrl"
    :ready="ready"
    :saving="saving"
    :testable="testable"
    :testing="testing"
    :test-progress="progress"
    :test-result="testResult"
    @close="$emit('cancel')"
    @cancel="$emit('cancel')"
    @test="runTest"
    @save="save"
  />
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { PreflightResult } from "@pipelab/shared";
import { useConnectionTest } from "@renderer/composables/connection-test";
import ConnectionSettingsDialog from "./ConnectionSettingsDialog.vue";
import { useAppStore } from "../store/app";
import { integrationForReference } from "../utils/release-connection-bindings";
import { providerMetadataIcon } from "../utils/provider-icons";
import {
  addConnectionTestProgress,
  connectionTestFingerprint,
  currentConnectionTest,
  decideConnectionSave,
  type ConnectionTestProgressState,
  type TestedConnection,
} from "../utils/connection-test";

/**
 * The "Add connection" dialog for every place a connection is created from: the same layout, the
 * same Test button and the same rule as the Connections page, which saves only after a test that
 * has not failed. The caller owns the draft and does the saving.
 */
const props = defineProps<{
  visible: boolean;
  /** The provider package (or integration name) the connection is for. */
  integration: string;
  /** Which of the provider's connection types, when the provider has several (Steam account or publisher). */
  integrationName?: string;
  saving: boolean;
}>();
const emit = defineEmits<{
  cancel: [];
  /** The draft is ready to save: it was tested and did not fail, or cannot be tested. */
  save: [];
}>();
const name = defineModel<string>("name", { required: true });
const values = defineModel<Record<string, string>>("values", { required: true });

const { t } = useI18n();
const connectionTest = useConnectionTest();
const appStore = useAppStore();

const definition = computed(() => {
  try {
    return integrationForReference(
      props.integrationName || props.integration,
      appStore.providerDefinitions,
    );
  } catch {
    return undefined;
  }
});
const fields = computed(() => definition.value?.fields);
const integrationName = computed(() => definition.value?.name ?? props.integration);
const testable = computed(() => definition.value?.testable === true);
const providerIcon = computed(() =>
  providerMetadataIcon(appStore.providerDefinitions, props.integration),
);
const ready = computed(
  () => Boolean(name.value.trim()) && Object.values(values.value).some((value) => value?.trim()),
);

const tested = ref<TestedConnection>();
const testing = ref(false);
const progress = ref<ConnectionTestProgressState>();
// Tests and saved connections are keyed by the provider package, not by a connection type's name.
const pluginName = computed(
  () =>
    appStore.providerDefinitions.find(
      (provider) =>
        provider.packageName === props.integration ||
        provider.id === props.integration ||
        provider.integrations?.some((candidate) => candidate.name === props.integration),
    )?.packageName ?? props.integration,
);
const fingerprint = computed(() => connectionTestFingerprint(pluginName.value, values.value));
const testResult = computed(() => currentConnectionTest(fingerprint.value, tested.value));

// A reopened dialog starts clean; a result belongs to the values it tested.
watch(
  () => props.visible,
  (visible) => {
    if (visible) tested.value = undefined;
  },
);

const cannotTest = (): PreflightResult => ({
  status: "unverifiable",
  reason: t("connections.cannot-test"),
});

const runTest = async () => {
  if (testing.value) return;
  const tests = fingerprint.value;
  testing.value = true;
  progress.value = undefined;
  try {
    let result: PreflightResult;
    try {
      const response = await connectionTest.run(
        { pluginName: pluginName.value, values: { ...values.value } },
        (event) => {
          progress.value = addConnectionTestProgress(progress.value, event);
        },
      );
      result = response.type === "error" ? cannotTest() : response.result;
    } catch {
      result = cannotTest();
    }
    tested.value = { fingerprint: tests, result };
  } finally {
    testing.value = false;
    progress.value = undefined;
  }
};

const decision = () =>
  decideConnectionSave({
    testable: testable.value,
    fingerprint: fingerprint.value,
    tested: tested.value,
  }).action;

const save = async () => {
  if (testing.value || props.saving) return;
  if (decision() === "test") await runTest();
  if (decision() === "save") emit("save");
};
</script>
