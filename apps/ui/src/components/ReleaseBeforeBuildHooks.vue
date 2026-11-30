<template>
  <section class="release-field wide hook-editor" aria-labelledby="before-build-hooks-title">
    <div class="hook-editor-heading">
      <div>
        <h3 id="before-build-hooks-title">{{ t("release-fields.hook-title") }}</h3>
        <p>
          {{ t("release-fields.hook-description") }}
        </p>
      </div>
      <Button
        v-if="supported"
        :label="t('release-fields.add-hook')"
        icon="pi pi-plus"
        text
        size="small"
        @click="addHook"
      />
    </div>

    <Message v-if="!supported && hooks.length" severity="warn">
      {{ t("release-fields.unsupported") }}
    </Message>
    <Message v-else-if="supported" severity="info">
      {{ t("release-fields.supported-info") }}
    </Message>

    <p v-if="!hooks.length" class="empty-hooks">{{ t("release-fields.no-hooks") }}</p>
    <article v-for="(hook, index) in hooks" :key="hook.id" class="hook-card">
      <header class="hook-card-heading">
        <strong>{{ t("release-fields.hook", { index: index + 1 }) }}</strong>
        <div class="hook-card-actions">
          <ToggleSwitch
            :model-value="hook.enabled"
            :input-id="`before-build-enabled-${hook.id}`"
            :aria-label="t('release-fields.hook-enabled', { index: index + 1 })"
            @update:model-value="updateHook(index, { enabled: $event })"
          />
          <Button
            icon="pi pi-arrow-up"
            text
            rounded
            :disabled="index === 0"
            :aria-label="t('release-fields.move-hook-up', { index: index + 1 })"
            @click="moveHook(index, -1)"
          />
          <Button
            icon="pi pi-arrow-down"
            text
            rounded
            :disabled="index === hooks.length - 1"
            :aria-label="t('release-fields.move-hook-down', { index: index + 1 })"
            @click="moveHook(index, 1)"
          />
          <Button
            icon="pi pi-trash"
            text
            rounded
            severity="danger"
            :aria-label="t('release-fields.remove-hook', { index: index + 1 })"
            @click="removeHook(index)"
          />
        </div>
      </header>
      <div class="hook-fields">
        <div class="release-field">
          <label :for="`before-build-command-${hook.id}`">{{ t("release-fields.command") }}</label>
          <InputText
            :id="`before-build-command-${hook.id}`"
            :model-value="hook.command"
            placeholder="node ./setSDKEnabled.js 0"
            :disabled="!supported"
            @update:model-value="updateHook(index, { command: $event })"
          />
        </div>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { nanoid } from "nanoid";
import { useI18n } from "vue-i18n";
import type { ReleaseBeforeBuildHook } from "@pipelab/shared";
import type {
  ReleaseBeforeBuildHooksProps,
  ReleaseBeforeBuildHooksEmits,
} from "./ReleaseBeforeBuildHooks.types";
import Button from "primevue/button";
import Message from "primevue/message";
import ToggleSwitch from "primevue/toggleswitch";
import InputText from "primevue/inputtext";

const props = defineProps<ReleaseBeforeBuildHooksProps>();
const emit = defineEmits<ReleaseBeforeBuildHooksEmits>();
const { t } = useI18n();

const commit = (hooks: ReleaseBeforeBuildHook[]) => emit("update:hooks", hooks);
const updateHook = (index: number, changes: Partial<ReleaseBeforeBuildHook>) =>
  commit(
    props.hooks.map((hook, itemIndex) => (itemIndex === index ? { ...hook, ...changes } : hook)),
  );
const addHook = () =>
  commit([
    ...props.hooks,
    {
      id: nanoid(),
      enabled: true,
      command: "",
    },
  ]);
const removeHook = (index: number) =>
  commit(props.hooks.filter((_hook, itemIndex) => itemIndex !== index));
const moveHook = (index: number, direction: -1 | 1) => {
  const next = [...props.hooks];
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= next.length) return;
  [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
  commit(next);
};
</script>

<style scoped>
.hook-editor {
  gap: 0.75rem;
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
  gap: 0.75rem;
}

.hook-editor-heading h3 {
  margin: 0;
  font-size: 1rem;
}

.hook-editor-heading p,
.empty-hooks {
  margin: 0.25rem 0 0;
  color: var(--text-color-secondary);
  font-size: 0.875rem;
}

.hook-card {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid var(--surface-border);
  border-radius: var(--border-radius);
}

.hook-card-heading {
  min-height: 2rem;
}

.hook-card-actions {
  gap: 0.25rem;
}

.hook-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

@media (max-width: 48rem) {
  .hook-fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
