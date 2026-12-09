<template>
  <section class="hook-editor" :aria-labelledby="`${sectionId}-title`">
    <div class="hook-editor-heading">
      <h3 :id="`${sectionId}-title`">{{ title }}</h3>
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
    <template v-if="showCommands">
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
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import { nanoid } from "nanoid";
import { useI18n } from "vue-i18n";
import {
  RELEASE_BEFORE_DEPLOY_MODES,
  type ReleaseBeforeDeployMode,
  type ReleaseHook,
} from "@pipelab/shared";
import type { ReleaseHooksProps } from "./ReleaseHooks.types";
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
const showCommands = computed(() => !beforeDeployMode.value || beforeDeployMode.value === "custom");
const beforeDeployModes = computed(() =>
  RELEASE_BEFORE_DEPLOY_MODES.map((value) => ({
    value,
    label: t(`release-fields.beforeDeploy-mode-${value}`),
  })),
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
const addHook = () =>
  commit([
    ...hooks.value,
    {
      id: nanoid(),
      enabled: false,
      command: "",
    },
  ]);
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
