<template>
  <div class="release-field" :data-control-id="inputId">
    <label :for="inputId">
      {{ field.label }}
      <template v-if="field.required">
        <span class="required-mark" aria-hidden="true"> *</span>
        <span class="p-hidden-accessible">{{ t("release-fields.required") }}</span>
      </template>
    </label>
    <small v-if="field.description" class="field-help">
      <template v-for="(part, index) in descriptionParts" :key="index">
        <strong v-if="part.kind === 'bold'">{{ part.text }}</strong>
        <code v-else-if="part.kind === 'code'">{{ part.text }}</code>
        <template v-else>{{ part.text }}</template>
      </template>
    </small>
    <small
      v-if="
        allowPathEdit && (field.type === 'select' || field.type === 'connection') && !options.length
      "
      class="field-help"
      role="status"
    >
      {{ t("release-fields.agent-options") }}
    </small>
    <template v-if="field.type === 'connection'">
      <div class="connection-field">
        <Select
          :id="inputId"
          ref="connectionSelect"
          :model-value="connectionBinding || null"
          :options="options"
          optionLabel="label"
          optionValue="value"
          filter
          showClear
          :placeholder="t('release-fields.select', { label: field.label.toLowerCase() })"
          class="field-control"
          @update:model-value="emitConnectionBinding"
        >
          <template #option="{ option }"><OptionLabel :option="option" /></template>
          <template #value="{ value, placeholder }">
            <OptionLabel v-if="value" :option="optionFor(options, value)" :fallback="value" />
            <span v-else>{{ placeholder }}</span>
          </template>
          <template #footer>
            <button type="button" class="select-create" @click="createConnection">
              <i class="pi pi-plus" aria-hidden="true" />
              {{ t("release-fields.new-connection") }}
            </button>
          </template>
        </Select>
        <div
          v-if="!hideAdvanced && ((connectionBinding && connectionAliasDraft) || editingAlias)"
          class="connection-alias"
        >
          <template v-if="editingAlias">
            <label :for="`${inputId}-alias`">{{ t("release-fields.workflow-alias") }}</label>
            <InputText
              :id="`${inputId}-alias`"
              :model-value="connectionAliasDraft"
              :placeholder="t('release-fields.alias-placeholder')"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              class="field-control"
              @update:model-value="updateConnectionAliasDraft"
              @blur="finishAliasEdit"
              @keydown.enter.prevent="finishAliasEdit"
            />
            <small
              v-if="
                connectionAliasDraft && !workflowConnectionAliasPattern.test(connectionAliasDraft)
              "
              class="field-issue field-issue-error"
              role="alert"
            >
              {{ t("release-fields.alias-invalid") }}
            </small>
            <small class="field-help">
              {{ t("release-fields.alias-help") }}
            </small>
          </template>
          <span v-else class="alias-caption">
            Alias <code>{{ connectionAliasDraft }}</code>
            <button
              type="button"
              v-tooltip.top="t('release-fields.edit-alias')"
              class="alias-edit"
              :aria-label="t('release-fields.edit-alias-for', { label: field.label })"
              @click="startAliasEdit"
            >
              <i class="pi pi-pencil" aria-hidden="true" />
            </button>
          </span>
        </div>
      </div>
    </template>
    <div v-if="field.type !== 'connection'" class="field-control-row">
      <div v-if="environmentBindingEnabled" class="environment-binding-input">
        <span class="environment-prefix" aria-hidden="true">env.</span>
        <InputText
          :id="`${inputId}-environment-variable`"
          :model-value="environmentVariableName"
          :aria-label="t('release-fields.environment-variable', { label: field.label })"
          :aria-invalid="environmentVariableError ? 'true' : undefined"
          :aria-describedby="environmentVariableError ? `${inputId}-environment-error` : undefined"
          :placeholder="suggestedEnvironmentVariableName"
          class="field-control"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          @update:model-value="updateEnvironmentVariableName"
        />
      </div>
      <Select
        v-else-if="field.type === 'select'"
        :id="inputId"
        :model-value="model"
        :options="options"
        optionLabel="label"
        optionValue="value"
        :loading="optionsPending"
        :disabled="optionsPending && !options.length"
        :placeholder="
          options.length || optionsPending
            ? t('release-fields.select', { label: field.label.toLowerCase() })
            : t('release-fields.none-found')
        "
        :empty-message="t('release-fields.none-found-hint')"
        class="field-control"
        @update:model-value="emitValue"
      >
        <template #option="{ option }"><OptionLabel :option="option" /></template>
        <template #value="{ value, placeholder }">
          <OptionLabel v-if="value" :option="optionFor(options, value)" :fallback="value" />
          <span v-else>{{ placeholder }}</span>
        </template>
      </Select>
      <Select
        v-else-if="isDiscoveredPicker"
        :id="inputId"
        :model-value="model || null"
        :options="discoveredOptions"
        optionLabel="label"
        optionValue="value"
        filter
        :loading="discovery?.status === 'loading'"
        :disabled="discovery?.status !== 'ready'"
        :placeholder="
          discovery?.status === 'loading'
            ? t('release-fields.discovery-loading')
            : t('release-fields.select', { label: field.label.toLowerCase() })
        "
        :empty-message="t('release-fields.none-found')"
        class="field-control"
        @update:model-value="emitValue"
      >
        <template #option="{ option }"><OptionLabel :option="option" /></template>
        <template #value="{ value, placeholder }">
          <OptionLabel
            v-if="value"
            :option="optionFor(discoveredOptions, value)"
            :fallback="value"
          />
          <span v-else>{{ placeholder }}</span>
        </template>
      </Select>
      <InputText
        v-else-if="allowPathEdit && (field.type === 'file' || field.type === 'directory')"
        :id="inputId"
        :model-value="model"
        :placeholder="
          field.required
            ? t('release-fields.required-agent-path')
            : t('release-fields.optional-path')
        "
        class="field-control"
        @update:model-value="emitValue"
      />
      <PathPicker
        v-else-if="field.type === 'file' || field.type === 'directory'"
        :model-value="model"
        :kind="field.type"
        :mode="field.pathMode"
        :label="field.label"
        :file-extensions="field.fileExtensions"
        @update:model-value="emitValue"
      />
      <InputText
        v-else
        :id="inputId"
        :model-value="model"
        :type="field.type === 'password' ? 'password' : 'text'"
        :placeholder="
          computedPlaceholder ??
          field.placeholder ??
          (field.required ? t('release-fields.required-placeholder') : undefined)
        "
        class="field-control"
        @update:model-value="emitValue"
      />
      <Button
        v-if="supportsEnvironmentBinding"
        v-tooltip.top="t('release-fields.environment-tooltip')"
        class="environment-toggle"
        label="$"
        :outlined="!environmentBindingEnabled"
        :severity="environmentBindingEnabled ? undefined : 'secondary'"
        :aria-pressed="environmentBindingEnabled"
        :aria-controls="`${inputId}-environment-variable`"
        :aria-label="t('release-fields.environment-for', { label: field.label })"
        @click="toggleEnvironmentBinding"
      />
      <Button
        v-if="field.testable"
        v-tooltip.top="t('release-fields.test')"
        class="field-test"
        icon="pi pi-verified"
        severity="secondary"
        outlined
        :aria-label="t('release-fields.test-for', { label: field.label })"
        :loading="test?.status === 'running'"
        :disabled="environmentBindingEnabled || !model"
        @click="emit('test')"
      />
      <Button
        v-if="field.reconnectable"
        v-tooltip.top="t('release-fields.reconnect')"
        class="field-reconnect"
        icon="pi pi-sign-in"
        severity="secondary"
        outlined
        :aria-label="t('release-fields.reconnect-for', { label: field.label })"
        :disabled="environmentBindingEnabled || !model || test?.status === 'running'"
        @click="emit('reconnect')"
      />
    </div>
    <div v-if="test" class="field-test-result" :class="`field-test-${test.status}`" role="status">
      <i
        class="pi"
        :class="
          test.status === 'running'
            ? 'pi-spinner pi-spin'
            : test.status === 'verified'
              ? 'pi-check-circle'
              : test.status === 'failed'
                ? 'pi-times-circle'
                : 'pi-exclamation-triangle'
        "
        aria-hidden="true"
      />
      <div class="test-body">
        <ul>
          <li v-if="test.status === 'running'">{{ t("release-fields.test-running") }}</li>
          <li
            v-for="(line, index) in test.lines"
            :key="line"
            :class="{ 'test-title': index === 0 }"
          >
            {{ line }}
          </li>
        </ul>
        <ul v-if="test.facts?.length" class="test-facts">
          <li v-for="fact in test.facts" :key="fact.label" v-tooltip.top="fact.description">
            <span class="fact-label">{{ fact.label }}</span>
            <span class="fact-value">{{ fact.value }}</span>
          </li>
        </ul>
      </div>
    </div>
    <div
      v-if="textSuggestions.length"
      class="field-suggestions"
      role="group"
      :aria-label="t('release-fields.suggestions-for', { label: field.label })"
    >
      <button
        v-for="option in textSuggestions"
        :key="option.value"
        type="button"
        class="suggestion-chip"
        :class="{ active: model === option.value }"
        :aria-pressed="model === option.value"
        @click="toggleSuggestion(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
    <small
      v-if="isDiscoveredPicker && discovery?.message"
      class="field-help discovery-note"
      role="status"
    >
      {{ discovery.message }}
      <router-link v-if="discovery.link" :to="discovery.link.to">{{
        discovery.link.label
      }}</router-link>
      <button
        v-if="discovery.retry"
        type="button"
        class="discovery-retry"
        @click="emit('retry-discovery')"
      >
        {{ t("release-fields.discovery-retry") }}
      </button>
    </small>
    <small v-if="valueNotListed" class="field-issue field-issue-warning" role="status">
      {{ t("release-fields.discovery-not-listed", { value: model }) }}
    </small>
    <small
      v-if="environmentVariableError"
      :id="`${inputId}-environment-error`"
      class="field-issue field-issue-error"
      role="alert"
    >
      {{ environmentVariableError }}
    </small>
    <small
      v-for="issue in issues"
      :key="`${issue.code}:${issue.path || field.key}`"
      class="field-issue"
      :class="issue.severity === 'error' ? 'field-issue-error' : 'field-issue-warning'"
    >
      {{ issueText(issue) }}
    </small>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useValidationIssueText } from "../composables/useValidationIssueText";
import type { ReleaseFieldOption } from "@pipelab/shared";
import type {
  ReleaseFieldControlProps,
  ReleaseFieldControlEmits,
} from "./ReleaseFieldControl.types";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import PathPicker from "./PathPicker.vue";
import OptionLabel from "./OptionLabel.vue";

const props = defineProps<ReleaseFieldControlProps>();
const model = defineModel<string>("value", { required: true });
const emit = defineEmits<ReleaseFieldControlEmits>();
const { t } = useI18n();
const issueText = useValidationIssueText();
const environmentReference = /^\$\{\{\s*env\.([\s\S]*?)\s*\}\}$/;
const environmentVariableNamePattern = /^[A-Za-z_][A-Za-z0-9_]*$/;
const workflowConnectionAliasPattern = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const invalidEnvironmentBindingPrefix = "__pipelab_invalid_binding__:";
const environmentVariableNameError = (name: string) =>
  name ? t("release-fields.invalid-env") : t("release-fields.enter-env");
const parseEnvironmentVariableName = (value: string) => {
  const name = environmentReference.exec(value)?.[1];
  if (name === undefined || !name.startsWith(invalidEnvironmentBindingPrefix)) return name;

  const encodedName = name.slice(invalidEnvironmentBindingPrefix.length);
  if (!/^(?:[\da-f]{4})*$/i.test(encodedName)) return name;
  let decodedName = "";
  for (let index = 0; index < encodedName.length; index += 4)
    decodedName += String.fromCharCode(Number.parseInt(encodedName.slice(index, index + 4), 16));
  return environmentVariableNamePattern.test(decodedName) ? name : decodedName;
};
const encodeInvalidEnvironmentBinding = (name: string) => {
  const encodedName = Array.from({ length: name.length }, (_, index) =>
    name.charCodeAt(index).toString(16).padStart(4, "0"),
  ).join("");
  return `\${{ env.${invalidEnvironmentBindingPrefix}${encodedName} }}`;
};
const initialEnvironmentVariableName =
  props.field.type === "connection" ? undefined : parseEnvironmentVariableName(model.value);
const suggestedEnvironmentVariableName = `PIPELAB_${
  props.field.key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase() || "VALUE"
}`;
const environmentBindingEnabled = ref(initialEnvironmentVariableName !== undefined);
interface DescriptionPart {
  kind: "text" | "bold" | "code";
  text: string;
}
// Descriptions may use **bold** and `code`; they are rendered as elements, never as HTML.
const descriptionParts = computed<DescriptionPart[]>(() =>
  (props.field.description ?? "")
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter(Boolean)
    .map((text: string): DescriptionPart => {
      if (text.startsWith("**") && text.endsWith("**") && text.length > 4)
        return { kind: "bold", text: text.slice(2, -2) };
      if (text.startsWith("`") && text.endsWith("`") && text.length > 2)
        return { kind: "code", text: text.slice(1, -1) };
      return { kind: "text", text };
    }),
);
// An option can carry the value an empty field resolves to (for example the project's saved
// version): show it as the placeholder instead of a generic hint.
const computedPlaceholder = computed(() => {
  const value = props.options.find((option) => typeof option.metadata?.placeholder === "string")
    ?.metadata?.placeholder;
  return typeof value === "string" ? value : undefined;
});
// A field whose choices come from the connected account only takes what the account lists. The
// saved value stays selectable while the list is missing or does not contain it, so opening a field
// never erases it.
const isDiscoveredPicker = computed(
  () =>
    props.field.type === "text" &&
    props.field.discovered === true &&
    props.discovery !== undefined &&
    !environmentBindingEnabled.value,
);
const valueNotListed = computed(
  () =>
    isDiscoveredPicker.value &&
    props.discovery?.status === "ready" &&
    Boolean(model.value) &&
    !props.options.some((option) => option.value === model.value),
);
const discoveredOptions = computed(() =>
  model.value && !props.options.some((option) => option.value === model.value)
    ? [{ label: model.value, value: model.value }, ...props.options]
    : props.options,
);
// Text fields can offer one-click suggestions; the value stays free-form.
const textSuggestions = computed(() =>
  props.field.type === "text" && !props.field.discovered && !environmentBindingEnabled.value
    ? props.options
    : [],
);
const toggleSuggestion = (suggestion: string) =>
  emitValue(model.value === suggestion ? "" : suggestion);
const connectionAliasDraft = ref(model.value);
const editingAlias = ref(false);
const supportsEnvironmentBinding = computed(
  () => props.field.type !== "connection" && !props.hideAdvanced,
);
const environmentVariableName = ref(initialEnvironmentVariableName ?? "");
const literalValue = ref(initialEnvironmentVariableName === undefined ? model.value : "");
const environmentVariableError = ref(
  initialEnvironmentVariableName !== undefined &&
    !environmentVariableNamePattern.test(initialEnvironmentVariableName)
    ? environmentVariableNameError(initialEnvironmentVariableName)
    : "",
);
let lastEmittedValue: string | undefined;

const optionFor = (list: readonly ReleaseFieldOption[], value: unknown) =>
  list.find((option) => option.value === value);
const connectionSelect = ref<InstanceType<typeof Select> | null>(null);
const createConnection = () => {
  connectionSelect.value?.hide();
  emit("add-connection", props.field.integration || "");
};

const emitValue = (value: unknown) => {
  lastEmittedValue = typeof value === "string" ? value : undefined;
  model.value = typeof value === "string" ? value : "";
};
const emitConnectionBinding = (value: unknown) =>
  emit("update:connection-binding", typeof value === "string" ? value : "");

watch(
  () => model.value,
  (value) => {
    connectionAliasDraft.value = value;
    if (value === lastEmittedValue) {
      lastEmittedValue = undefined;
      return;
    }

    const name =
      props.field.type === "connection" ? undefined : parseEnvironmentVariableName(value);
    if (name !== undefined) {
      environmentBindingEnabled.value = true;
      environmentVariableName.value = name;
      environmentVariableError.value = environmentVariableNamePattern.test(name)
        ? ""
        : environmentVariableNameError(name);
      return;
    }

    environmentBindingEnabled.value = false;
    environmentVariableName.value = "";
    environmentVariableError.value = "";
    literalValue.value = value;
  },
);

const updateEnvironmentVariableName = (value: unknown) => {
  const name = typeof value === "string" ? value : "";
  environmentVariableName.value = name;
  if (!environmentVariableNamePattern.test(name)) {
    environmentVariableError.value = environmentVariableNameError(name);
    emitValue(encodeInvalidEnvironmentBinding(name));
  } else {
    environmentVariableError.value = "";
    emitValue(`\${{ env.${name} }}`);
  }
};
const updateConnectionAliasDraft = (value: unknown) => {
  connectionAliasDraft.value = typeof value === "string" ? value : "";
};
const startAliasEdit = async () => {
  editingAlias.value = true;
  await nextTick();
  document.getElementById(`${props.inputId}-alias`)?.focus();
};
const finishAliasEdit = () => {
  const alias = connectionAliasDraft.value;
  if (alias !== model.value) {
    // An invalid alias is never saved; revert instead of leaving the field in a blocked state.
    if (!alias || workflowConnectionAliasPattern.test(alias)) emitValue(alias);
    else connectionAliasDraft.value = model.value;
  }
  editingAlias.value = false;
};

const toggleEnvironmentBinding = () => {
  const enabled = !environmentBindingEnabled.value;
  environmentBindingEnabled.value = enabled;
  environmentVariableError.value = "";
  if (enabled) {
    literalValue.value = model.value;
    environmentVariableName.value = suggestedEnvironmentVariableName;
    environmentVariableError.value = "";
    emitValue(`\${{ env.${suggestedEnvironmentVariableName} }}`);
  } else {
    environmentVariableName.value = "";
    environmentVariableError.value = "";
    emitValue(literalValue.value);
  }
};
</script>

<style scoped>
.release-field {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-column: 1 / -1;
  gap: 6px;
  min-width: 0;
}
.release-field > label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--pl-muted);
}
.required-mark {
  color: var(--p-red-500, #ef4444);
}
.field-help {
  color: var(--pl-muted);
  font-size: 0.7rem;
}
.discovery-note {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
}
.field-test-result {
  --result-color: var(--p-text-muted-color);
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  padding: 10px 12px;
  border-left: 3px solid var(--result-color);
  border-radius: 6px;
  background: color-mix(in srgb, var(--result-color) 9%, transparent);
  font-size: 0.8rem;
  line-height: 1.45;
}
.field-test-result .pi {
  margin-top: 1px;
  color: var(--result-color);
  font-size: 1rem;
}
.test-body {
  display: grid;
  flex: 1;
  gap: 8px;
  min-width: 0;
}
.test-body ul {
  display: grid;
  gap: 3px;
  margin: 0;
  padding: 0;
  color: var(--p-text-muted-color);
  list-style: none;
}
.test-body ul.test-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.test-facts li {
  display: inline-flex;
  gap: 5px;
  padding: 2px 9px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 999px;
  background: var(--p-content-background);
  font-size: 0.75rem;
  cursor: default;
}
.fact-label {
  color: var(--p-text-muted-color);
}
.fact-value {
  color: var(--p-text-color);
  font-weight: 600;
}
.field-test-result li {
  overflow-wrap: anywhere;
}
/* The first line says what was found; the others say what to do about it. */
.field-test-result li.test-title {
  color: var(--p-text-color);
  font-size: 0.875rem;
  font-weight: 600;
}
.field-test-verified {
  --result-color: var(--p-green-600, #16a34a);
}
.field-test-failed {
  --result-color: var(--p-red-600, #dc2626);
}
.field-test-unverifiable {
  --result-color: var(--p-orange-500, #f59e0b);
}
.discovery-retry {
  padding: 0;
  border: 0;
  background: none;
  color: var(--p-primary-color);
  cursor: pointer;
  font: inherit;
  text-decoration: underline;
}
.field-control {
  width: 100%;
  min-width: 0;
}
.field-control-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
  min-width: 0;
}
.field-control-row > :first-child {
  flex: 1;
  min-width: 0;
}
.environment-binding-input {
  display: flex;
  align-items: center;
  gap: 6px;
}
.environment-prefix {
  color: var(--pl-muted);
  font-family: var(--pl-font-mono);
  font-size: 0.78rem;
}
/* Every trailing button in a field row (browse, environment variable) shares one size and shape. */
.field-control-row > .p-button,
.field-control-row :deep(.path-picker > .p-button) {
  flex: 0 0 2.75rem;
  width: 2.75rem;
  min-width: 2.75rem;
  padding: 0;
  justify-content: center;
}
.environment-toggle :deep(.p-button-label) {
  font-family: var(--pl-font-mono);
  font-size: 0.9rem;
  font-weight: 700;
}
.connection-field {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px 8px;
  min-width: 0;
  align-items: center;
}
.connection-alias {
  display: grid;
  grid-column: 1 / -1;
  gap: 6px;
  min-width: 0;
}
.connection-alias > label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--pl-muted);
}
.connection-field .field-control {
  grid-column: 1;
  width: 100%;
}
.field-issue {
  font-size: 0.72rem;
}
.field-issue-error {
  color: var(--p-red-500, #ef4444);
}
.field-issue-warning {
  color: var(--p-yellow-600, #ca8a04);
}
.alias-caption {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--pl-muted);
  font-size: 0.72rem;
}
.alias-caption code {
  font-size: 0.72rem;
}
.alias-edit {
  display: inline-grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 0.7rem;
}
.alias-edit:hover,
.alias-edit:focus-visible {
  background: var(--p-surface-100, var(--surface-hover));
  color: var(--text-color);
}
.field-help :deep(strong) {
  color: var(--p-text-color);
  font-weight: 650;
}
.field-help :deep(code) {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--pl-hover, transparent);
  color: var(--p-text-color);
  font-size: 0.92em;
}
.field-suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.suggestion-chip {
  padding: 3px 11px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 999px;
  background: transparent;
  color: var(--p-text-muted-color);
  cursor: pointer;
  font: inherit;
  font-size: 0.76rem;
  font-weight: 500;
  transition:
    border-color 0.15s,
    background-color 0.15s,
    color 0.15s;
}
.suggestion-chip:hover {
  border-color: var(--pl-border-strong, var(--p-content-border-color));
  background: var(--pl-hover, transparent);
  color: var(--p-text-color);
}
.suggestion-chip:focus-visible {
  outline: none;
  box-shadow: var(--pl-ring, none);
}
.suggestion-chip.active {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 9%, transparent);
  color: var(--p-text-color);
  font-weight: 600;
}
</style>
