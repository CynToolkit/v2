<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { ReleaseDestinationAccountPreview } from "../utils/release-connection-bindings";
import type { ReleaseDestinationAccountPreviewProps } from "./ReleaseDestinationAccountPreview.types";

const props = defineProps<ReleaseDestinationAccountPreviewProps>();
const { t } = useI18n();
const reusedAccounts = computed(() => {
  const destinationsByConnection = new Map<string, Map<string, ReleaseDestinationAccountPreview>>();
  for (const preview of props.previews) {
    const destinations = destinationsByConnection.get(preview.connectionId) || new Map();
    destinations.set(preview.destinationId, preview);
    destinationsByConnection.set(preview.connectionId, destinations);
  }
  return [...destinationsByConnection.entries()]
    .filter(([, destinations]) => destinations.size > 1)
    .map(([connectionId, destinations]) => {
      const previews = [...destinations.values()];
      return {
        connectionId,
        destinationLabels: previews.map((preview) => preview.destinationLabel),
        connectionName: previews[0]!.connectionName,
        integrationName: previews[0]!.integrationName,
      };
    });
});
</script>

<template>
  <section v-if="reusedAccounts.length" :aria-label="$t('app.connection-reuse')" class="wide">
    <p
      v-for="warning in reusedAccounts"
      :key="warning.connectionId"
      role="status"
      class="connection-reuse-warning"
    >
      {{
        t("app.connection-reuse-warning", {
          destinations: warning.destinationLabels.join(` ${t("app.and")} `),
          connection: warning.connectionName,
          integration: warning.integrationName,
        })
      }}
    </p>
  </section>
</template>

<style scoped>
.connection-reuse-warning {
  border-left: 3px solid var(--p-orange-500, #f59e0b);
  margin: 0.75rem 0 0;
  padding-left: 0.75rem;
}
</style>
