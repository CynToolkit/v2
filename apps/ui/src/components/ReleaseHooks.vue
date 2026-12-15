<template>
  <section class="hook-editor" :aria-labelledby="`${sectionId}-title`">
    <div class="hook-editor-heading">
      <h3 :id="`${sectionId}-title`">
        <button
          type="button"
          class="hook-toggle"
          :aria-expanded="expanded"
          :disabled="!showCommands"
          @click="open = !expanded"
        >
          <i
            class="mdi"
            :class="expanded ? 'mdi-chevron-down' : 'mdi-chevron-right'"
            aria-hidden="true"
          />
          {{ title }}
          <span v-if="hooks.length" class="hook-count">{{ hooks.length }}</span>
        </button>
      </h3>
      <Button
        v-if="supported && showCommands"
        :label="t('release-fields.add-hook')"
        icon="pi pi-plus"
        outlined
        severity="secondary"
        size="small"
        class="add-hook"
        @click="addHook"
      />
    </div>

    <Select
      v-if="beforeDeployMode"
      v-model="beforeDeployMode"
      :options="beforeDeployModes"
      option-label="label"
      option-value="value"
      :aria-labelledby="`${sectionId}-title`"
    />
    <template v-if="showCommands && expanded">
      <p v-if="supported" class="hook-description">
        {{
          t(
            destinationDefaults
              ? "release-fields.beforeDeploy-defaults-description"
              : `release-fields.${stage}-description`,
          )
        }}
      </p>
      <Message v-if="!supported && hooks.length" severity="warn">
        {{ t("release-fields.unsupported") }}
      </Message>

      <p v-if="!hooks.length" class="empty-hooks">
        <i class="mdi mdi-console" aria-hidden="true" />
        {{ t("release-fields.no-hooks") }}
      </p>
      <article v-for="(hook, index) in hooks" :key="hook.id" class="hook-card">
        <header class="hook-card-heading">
          <strong>{{ t("release-fields.hook", { index: index + 1 }) }}</strong>
          <div class="hook-card-actions">
            <ToggleSwitch
              :model-value="hook.enabled"
              :disabled="!hook.enabled && (!supported || !hook.command.trim())"
              :input-id="`${sectionId}-enabled-${hook.id}`"
              :aria-label="t('release-fields.hook-enabled', { index: index + 1 })"
              @update:model-value="updateHook(index, { enabled: $event })"
            />
            <Button
              icon="pi pi-arrow-up"
              text
              rounded
              size="small"
              severity="secondary"
              :disabled="index === 0"
              :aria-label="t('release-fields.move-hook-up', { index: index + 1 })"
              @click="moveHook(index, -1)"
            />
            <Button
              icon="pi pi-arrow-down"
              text
              rounded
              size="small"
              severity="secondary"
              :disabled="index === hooks.length - 1"
              :aria-label="t('release-fields.move-hook-down', { index: index + 1 })"
              @click="moveHook(index, 1)"
            />
            <Button
              icon="pi pi-trash"
              text
              rounded
              size="small"
              severity="danger"
              :aria-label="t('release-fields.remove-hook', { index: index + 1 })"
              @click="removeHook(index)"
            />
          </div>
        </header>
        <div class="hook-command">
          <label :for="`${sectionId}-command-${hook.id}`">{{ t("release-fields.command") }}</label>
          <InputText
            :id="`${sectionId}-command-${hook.id}`"
            :model-value="hook.command"
            :placeholder="stage === 'beforeBuild' ? 'node ./setSDKEnabled.js 0' : undefined"
            :disabled="!supported"
            :aria-describedby="supported ? `${sectionId}-help` : undefined"
            @update:model-value="setCommand(index, $event)"
          />
        </div>
      </article>
      <small v-if="supported && hooks.length" :id="`${sectionId}-help`" class="hook-help">
        {{ t(`release-fields.${stage}-help`) }}
      </small>
      <details v-if="supported" class="hook-variables">
        <summary>
          {{ t("release-fields.hook-variables") }}
          <span class="hook-count">{{ variables.length }}</span>
        </summary>
        <ul>
          <li v-for="variable in variables" :key="variable.name">
            <button
              type="button"
              class="variable-chip"
              v-tooltip.top="
                `${t(`release-fields.hook-variable-${variable.name}`)} ${t('release-fields.hook-variable-copy')}`
              "
              :aria-label="t('release-fields.hook-variable-copy-name', { name: variable.name })"
              @click="copyVariable(variable.name)"
            >
              <span class="variable-name">{{ variable.name }}</span>
              <span v-if="copied === variable.name" class="variable-value known">
                <i class="mdi mdi-check" aria-hidden="true" /> {{ t("release-fields.copied") }}
              </span>
              <span v-else class="variable-value" :class="{ known: variable.known }">{{
                variable.value
              }}</span>
            </button>
          </li>
        </ul>
      </details>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { nanoid } from "nanoid";
import { useI18n } from "vue-i18n";
import {
  RELEASE_BEFORE_DEPLOY_MODES,
  RELEASE_HOOK_VARIABLES,
  type ReleaseBeforeDeployMode,
  type ReleaseHook,
} from "@pipelab/shared";
import type { ReleaseHooksProps } from "./ReleaseHooks.types";
import { writeClipboard } from "../utils/clipboard";
import Button from "primevue/button";
import Message from "primevue/message";
import ToggleSwitch from "primevue/toggleswitch";
import InputText from "primevue/inputtext";
import Select from "primevue/select";

const props = withDefaults(defineProps<ReleaseHooksProps>(), { supported: true });
const hooks = defineModel<ReleaseHook[]>({ default: () => [] });
const beforeDeployMode = defineModel<ReleaseBeforeDeployMode>("beforeDeployMode");
const { t } = useI18n();
const sectionId = useId();
// Closed when there is nothing in it: a destination's settings hold several of these sections.
const open = ref<boolean>();
const expanded = computed(() => open.value ?? hooks.value.length > 0);
const copied = ref<string>();
const copyVariable = async (name: string) => {
  try {
    await writeClipboard(name);
    copied.value = name;
    window.setTimeout(() => {
      if (copied.value === name) copied.value = undefined;
    }, 1500);
  } catch {
    copied.value = undefined;
  }
};
const showCommands = computed(() => !beforeDeployMode.value || beforeDeployMode.value === "custom");
const beforeDeployModes = computed(() =>
  RELEASE_BEFORE_DEPLOY_MODES.map((value) => ({
    value,
    label: t(`release-fields.beforeDeploy-mode-${value}`),
  })),
);
const variables = computed(() =>
  RELEASE_HOOK_VARIABLES.filter((variable) => variable.stages.includes(props.stage)).map(
    (variable) => {
      const known =
        variable.name === "PIPELAB_HOOK_STAGE" ? props.stage : props.values?.[variable.name];
      return { name: variable.name, value: known ?? variable.example, known: known !== undefined };
    },
  ),
);
const title = computed(() =>
  t(
    props.destinationDefaults
      ? "release-fields.beforeDeploy-defaults-title"
      : `release-fields.${props.stage === "afterBuild" && props.exporter ? "afterExport" : props.stage}-title`,
  ),
);

const commit = (next: ReleaseHook[]) => {
  hooks.value = next;
};
const updateHook = (index: number, changes: Partial<ReleaseHook>) =>
  commit(
    hooks.value.map((hook, itemIndex) => (itemIndex === index ? { ...hook, ...changes } : hook)),
  );
const setCommand = (index: number, command: string | undefined) => {
  const hook = hooks.value[index];
  if (!hook) return;
  const value = command ?? "";
  // Enable a newly completed command. Clearing a command leaves a disabled draft.
  updateHook(index, {
    command: value,
    enabled: Boolean(value.trim()) && (hook.enabled || !hook.command.trim()),
  });
};
const addHook = () => {
  open.value = true;
  commit([
    ...hooks.value,
    {
      id: nanoid(),
      enabled: false,
      command: "",
    },
  ]);
};
const removeHook = (index: number) =>
  commit(hooks.value.filter((_hook, itemIndex) => itemIndex !== index));
const moveHook = (index: number, direction: -1 | 1) => {
  const next = [...hooks.value];
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= next.length) return;
  [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
  commit(next);
};
</script>

<style scoped>
.hook-editor {
  display: grid;
  grid-column: 1 / -1;
  gap: 8px;
  min-width: 0;
  padding-top: 16px;
  border-top: 1px solid var(--pl-border);
}

.hook-editor-heading,
.hook-card-heading,
.hook-card-actions {
  display: flex;
  align-items: center;
}

.hook-editor-heading,
.hook-card-heading {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.hook-editor-heading h3 {
  margin: 0;
  font-size: 0.9rem;
}

.add-hook {
  white-space: nowrap;
}

.hook-description,
.empty-hooks,
.hook-help {
  margin: 0;
  color: var(--pl-muted);
  font-size: 0.8rem;
  line-height: 1.45;
}

.empty-hooks,
.hook-card {
  padding: 12px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);
  background: var(--pl-sunken);
}

.empty-hooks {
  display: flex;
  align-items: center;
  gap: 8px;
}

.empty-hooks i {
  font-size: 1rem;
}

.hook-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}

.hook-card-heading strong {
  font-size: 0.85rem;
}

.hook-card-actions {
  gap: 4px;
}

.hook-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.hook-toggle:disabled {
  cursor: default;
}

.hook-count {
  min-width: 18px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--pl-sunken);
  color: var(--pl-muted);
  font-size: 0.7rem;
  font-weight: 600;
  text-align: center;
}

.hook-variables summary {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--pl-muted);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

.hook-variables ul {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.variable-chip {
  display: inline-flex;
  gap: 6px;
  max-width: 100%;
  padding: 2px 9px;
  border: 1px solid var(--pl-border);
  border-radius: 999px;
  background: var(--pl-sunken);
  color: inherit;
  font-family: var(--pl-font-mono);
  font-size: 0.72rem;
  cursor: pointer;
}

.variable-chip:hover {
  border-color: var(--pl-border-strong);
}

.variable-name {
  color: var(--pl-text);
  font-weight: 600;
}

.variable-value {
  overflow: hidden;
  color: var(--pl-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.variable-value.known {
  color: var(--pl-text);
}

.hook-command {
  display: grid;
  gap: 6px;
  font-size: 0.78rem;
  font-weight: 600;
}

.hook-command input {
  width: 100%;
  min-width: 0;
  font-family: var(--pl-font-mono);
}
</style>
