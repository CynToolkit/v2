<template>
  <div class="artifact-actions">
    <Button
      v-if="path"
      :label="$t('home.open')"
      icon="mdi mdi-folder-open-outline"
      text
      size="small"
      :aria-label="$t('run-detail.open-artifact', { name })"
      :data-artifact-path="path"
      @click="open(path)"
    />
    <Button
      v-if="hostedArtifactId"
      :label="$t('cloud.download')"
      icon="mdi mdi-download"
      text
      size="small"
      :aria-label="$t('run-detail.download-artifact', { name })"
      @click="download(hostedArtifactId)"
    />
    <slot />
  </div>
</template>

<script setup lang="ts">
import Button from "primevue/button";
import { useAPI } from "@renderer/composables/api";
import type { ArtifactActionsProps } from "./ArtifactActions.types";

defineProps<ArtifactActionsProps>();
const emit = defineEmits<{ error: [message: string] }>();

const api = useAPI();
const fail = (cause: unknown) =>
  emit("error", cause instanceof Error ? cause.message : String(cause));

const open = async (path: string) => {
  try {
    const response = await api.openPath(path);
    if (response.type === "error") emit("error", response.ipcError);
  } catch (cause) {
    fail(cause);
  }
};

const download = async (hostedArtifactId: string) => {
  try {
    const response = await api.execute("pipelab-cloud:artifact-download-url", { hostedArtifactId });
    if (response.type === "error") {
      emit("error", response.ipcError);
      return;
    }
    const link = document.createElement("a");
    link.href = response.result.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
  } catch (cause) {
    fail(cause);
  }
};
</script>

<style scoped>
.artifact-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
</style>
