<template>
  <section
    v-if="visible"
    class="telemetry-consent"
    :aria-label="t('telemetry-consent.region-label')"
  >
    <div class="telemetry-consent-text">
      <strong>{{ t("telemetry-consent.title") }}</strong>
      <p>
        {{ t("telemetry-consent.body") }}
        <a href="#" @click.prevent="openPrivacy">{{ t("telemetry-consent.more") }}</a>
      </p>
    </div>
    <div class="telemetry-consent-actions">
      <Button
        :label="t('telemetry-consent.decline')"
        severity="secondary"
        size="small"
        @click="choose('denied')"
      />
      <Button :label="t('telemetry-consent.allow')" size="small" @click="choose('granted')" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import Button from "primevue/button";
import type { TelemetryChoice } from "@pipelab/shared";
import { useAppSettings } from "@renderer/store/settings";
import { useShell } from "@renderer/composables/use-shell";
import { isTelemetryAvailable } from "../plugins/posthog";

const { t } = useI18n();
const settingsStore = useAppSettings();
const shell = useShell();

// Asked once, and only where reporting can run at all (packaged desktop with a PostHog key).
const visible = computed(
  () =>
    isTelemetryAvailable() &&
    settingsStore.loaded &&
    settingsStore.settings !== undefined &&
    settingsStore.settings.telemetry === undefined,
);

const choose = (telemetry: TelemetryChoice) => {
  if (!settingsStore.settings) return;
  void settingsStore.updateSettings({ ...settingsStore.settings, telemetry });
};

const openPrivacy = () => shell.openExternal("https://docs.pipelab.app/guide/privacy");
</script>

<style scoped>
.telemetry-consent {
  position: fixed;
  left: 1rem;
  bottom: 1rem;
  /* Above PrimeVue modal masks (they start at 1100): the first-run welcome dialog opens at the same time. */
  z-index: 3000;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 24rem;
  padding: 1rem;
  background: var(--pl-card);
  color: var(--p-text-color);
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
}

.telemetry-consent p {
  margin: 0.25rem 0 0;
  color: var(--pl-muted);
  font-size: 0.875rem;
}

.telemetry-consent a {
  color: inherit;
  text-decoration: underline;
}

.telemetry-consent-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
