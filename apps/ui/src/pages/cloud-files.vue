<template>
  <PageShell :title="$t('home.cloud-files')" :description="$t('home.cloud-files-description')">
    <template v-if="auth.user" #actions>
      <button type="button" class="secondary-button" :disabled="loading" @click="load">
        {{ $t("home.refresh") }}
      </button>
    </template>

    <div v-if="!auth.user" class="empty-state signin-state" role="status">
      <i class="mdi mdi-cloud-lock-outline empty-state-icon" aria-hidden="true" />
      <h2>{{ $t("cloud.sign-in-title") }}</h2>
      <p class="muted">
        {{ $t("cloud.sign-in-body") }}
      </p>
    </div>
    <LoadingIndicator v-else-if="loading && !overview" :aria-label="$t('cloud.loading')" />
    <p v-else-if="error" class="notice error" role="alert">{{ error }}</p>

    <template v-if="auth.user && overview">
      <section
        v-if="overview.notifications.length"
        class="warning"
        :aria-label="$t('cloud.notices')"
      >
        <article v-for="notice in overview.notifications" :key="notice.id">
          <strong>{{ $t("cloud.scheduled-deletion") }}</strong>
          <p>{{ notice.message }}</p>
        </article>
      </section>

      <section class="usage-card" :aria-label="$t('cloud.storage-usage')">
        <div>
          <h2>{{ $t("cloud.storage") }}</h2>
          <p>
            {{ $t("cloud.used", { size: formatBytes(overview.usage.usedBytes) }) }}
            <span v-if="overview.usage.quotaBytes !== null">
              {{ $t("cloud.of-quota", { size: formatBytes(overview.usage.quotaBytes) }) }}
            </span>
          </p>
        </div>
        <div
          class="usage-track"
          role="progressbar"
          :aria-label="$t('cloud.storage-used')"
          :aria-valuenow="usagePercent"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <span :style="{ width: `${usagePercent}%` }" />
        </div>
        <p v-if="overview.usage.retentionDays" class="muted">
          {{ $t("cloud.retention", { days: overview.usage.retentionDays }) }}
        </p>
        <p v-if="overview.entitlement.status === 'grace'" class="grace-copy">
          {{ $t("cloud.grace", { date: formatDate(overview.entitlement.graceUntil) }) }}
        </p>
        <p v-else-if="overview.entitlement.status !== 'active'" class="muted">
          {{ $t("cloud.plan-required") }}
        </p>
      </section>

      <section class="artifacts-section" aria-labelledby="artifacts-heading">
        <div class="section-heading">
          <h2 id="artifacts-heading">{{ $t("cloud.artifacts") }}</h2>
          <span class="muted">{{
            $t("cloud.files-count", { count: overview.artifacts.length })
          }}</span>
        </div>
        <p v-if="overview.artifacts.length === 0" class="empty-state">
          {{ $t("cloud.empty") }}
        </p>
        <article v-for="artifact in overview.artifacts" :key="artifact.id" class="artifact-card">
          <div class="artifact-main">
            <div class="artifact-title-row">
              <h3>{{ artifact.original_name }}</h3>
              <span v-if="artifact.pinned" class="pin-badge">{{ $t("cloud.latest-release") }}</span>
            </div>
            <p class="muted">
              {{ artifact.artifact_output_id }} · {{ formatBytes(Number(artifact.size)) }} ·
              {{ $t("cloud.uploaded", { date: formatDate(artifact.uploaded_at) }) }}
            </p>
            <p class="identity muted">
              {{
                $t("cloud.identity", {
                  project: artifact.project_id,
                  profile: artifact.build_profile_id,
                  target: artifact.build_target_id,
                })
              }}
            </p>
            <div v-if="shareUrls[artifact.id]" class="share-link-row">
              <label class="sr-only" :for="`share-${artifact.id}`">{{
                $t("cloud.share-link")
              }}</label>
              <input :id="`share-${artifact.id}`" :value="shareUrls[artifact.id]" readonly />
              <button type="button" class="secondary-button" @click="copyShareLink(artifact.id)">
                {{ $t("cloud.copy-link") }}
              </button>
            </div>
          </div>
          <div class="artifact-actions">
            <button type="button" class="secondary-button" @click="download(artifact)">
              {{ $t("cloud.download") }}
            </button>
            <button
              v-if="artifact.hasShareLink"
              type="button"
              class="secondary-button"
              @click="share(artifact)"
            >
              {{ shareUrls[artifact.id] ? $t("cloud.show-link") : $t("cloud.get-link") }}
            </button>
            <button v-else type="button" class="secondary-button" @click="share(artifact)">
              {{ $t("cloud.create-link") }}
            </button>
            <button
              v-if="artifact.hasShareLink"
              type="button"
              class="text-button"
              @click="revoke(artifact)"
            >
              {{ $t("cloud.revoke-link") }}
            </button>
            <button type="button" class="danger-button" @click="remove(artifact)">
              {{ $t("cloud.delete") }}
            </button>
          </div>
        </article>
      </section>
    </template>
  </PageShell>
</template>

<script setup lang="ts">
import LoadingIndicator from "../components/LoadingIndicator.vue";
import { useRouteReadiness } from "@renderer/composables/useRouteReadiness";
import PageShell from "@renderer/components/PageShell.vue";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useAuth } from "@renderer/store/auth";
import { formatDate as formatShortDate } from "../utils/format-date";

interface Artifact {
  id: string;
  original_name: string;
  artifact_output_id: string;
  project_id: string;
  build_profile_id: string;
  build_target_id: string;
  artifact_kind: "file" | "directory";
  size: number | string;
  uploaded_at: string;
  expires_at: string;
  pinned: boolean;
  hasShareLink: boolean;
}

interface OverviewUsage {
  usedBytes: number;
  quotaBytes: number | null;
  retentionDays: number | null;
}

interface OverviewEntitlement {
  status: string;
  graceUntil: string | null;
}

interface OverviewNotification {
  id: string;
  message: string;
  deadline_at: string;
}

interface Overview {
  artifacts: Artifact[];
  usage: OverviewUsage;
  entitlement: OverviewEntitlement;
  notifications: OverviewNotification[];
}

const { t } = useI18n();
const auth = useAuth();
const workerUrl = process.env.PIPELAB_CLOUD_WORKER_URL;
const overview = ref<Overview>();
const loading = ref(false);
const initialLoadSettled = ref(false);
useRouteReadiness(initialLoadSettled);
const error = ref("");
const shareUrls = ref<Record<string, string>>({});
const usagePercent = computed(() => {
  const quota = overview.value?.usage.quotaBytes;
  if (!quota || quota <= 0) return 0;
  return Math.min(100, Math.round((overview.value!.usage.usedBytes / quota) * 100));
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const numberOrNull = (value: unknown) => (typeof value === "number" ? value : null);

/** The Worker response is untrusted JSON, so check the parts the page reads before using it. */
const toOverview = (result: Record<string, unknown>): Overview => {
  const { artifacts, usage, entitlement, notifications } = result;
  if (
    !Array.isArray(artifacts) ||
    !Array.isArray(notifications) ||
    !isRecord(usage) ||
    typeof usage.usedBytes !== "number" ||
    !isRecord(entitlement) ||
    typeof entitlement.status !== "string"
  )
    throw new Error(t("cloud.err-overview"));
  return {
    artifacts,
    notifications,
    usage: {
      usedBytes: usage.usedBytes,
      quotaBytes: numberOrNull(usage.quotaBytes),
      retentionDays: numberOrNull(usage.retentionDays),
    },
    entitlement: {
      status: entitlement.status,
      graceUntil: typeof entitlement.graceUntil === "string" ? entitlement.graceUntil : null,
    },
  };
};

const callWorker = async (action: string, payload: Record<string, unknown> = {}) => {
  if (!workerUrl) throw new Error(t("cloud.err-not-configured"));
  const accessToken = await auth.getCloudAccessToken();
  if (!accessToken) throw new Error(t("cloud.err-sign-in"));
  const response = await fetch(new URL("/", workerUrl), {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
  const result: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const message =
      result && typeof result === "object" && "error" in result && typeof result.error === "string"
        ? result.error
        : t("cloud.err-request", { status: response.status });
    throw new Error(message);
  }
  if (!isRecord(result)) throw new Error(t("cloud.err-response"));
  return result;
};

const load = async () => {
  if (!auth.user) {
    overview.value = undefined;
    initialLoadSettled.value = true;
    return;
  }
  loading.value = true;
  error.value = "";
  try {
    overview.value = toOverview(await callWorker("listArtifacts"));
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : t("cloud.err-load");
  } finally {
    loading.value = false;
    initialLoadSettled.value = true;
  }
};

const refreshAfterAction = async (action: () => Promise<void>) => {
  error.value = "";
  try {
    await action();
    await load();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : t("cloud.err-action");
  }
};

const download = (artifact: Artifact) =>
  refreshAfterAction(async () => {
    const result = await callWorker("getArtifactDownloadUrl", { hostedArtifactId: artifact.id });
    if (typeof result.downloadUrl !== "string") throw new Error(t("cloud.err-download-url"));
    const anchor = document.createElement("a");
    anchor.href = result.downloadUrl;
    anchor.rel = "noopener noreferrer";
    anchor.target = "_blank";
    anchor.click();
  });

const share = (artifact: Artifact) =>
  refreshAfterAction(async () => {
    const existing = await callWorker("getShareLink", { hostedArtifactId: artifact.id });
    let shareUrl = typeof existing.shareUrl === "string" ? existing.shareUrl : undefined;
    if (!shareUrl) {
      const created = await callWorker("createShareLink", { hostedArtifactId: artifact.id });
      if (typeof created.shareUrl !== "string") throw new Error(t("cloud.err-share-link"));
      shareUrl = created.shareUrl;
    }
    shareUrls.value = { ...shareUrls.value, [artifact.id]: shareUrl };
  });

const copyShareLink = async (artifactId: string) => {
  const shareUrl = shareUrls.value[artifactId];
  if (!shareUrl) return;
  try {
    await navigator.clipboard.writeText(shareUrl);
    error.value = t("cloud.link-copied");
  } catch {
    error.value = t("cloud.clipboard-unavailable");
  }
};

const revoke = (artifact: Artifact) =>
  refreshAfterAction(async () => {
    await callWorker("revokeShareLink", { hostedArtifactId: artifact.id });
    const next = { ...shareUrls.value };
    delete next[artifact.id];
    shareUrls.value = next;
  });

const remove = (artifact: Artifact) => {
  if (!window.confirm(t("cloud.confirm-delete", { name: artifact.original_name }))) return;
  return refreshAfterAction(async () => {
    await callWorker("deleteArtifact", { hostedArtifactId: artifact.id });
  });
};

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`;
};

const formatDate = (value: string | null) => {
  if (!value) return "an unknown date";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "an unknown date" : formatShortDate(date);
};

onMounted(() => void load());
watch(
  () => auth.user?.id,
  () => {
    shareUrls.value = {};
    void load();
  },
);
</script>

<style scoped>
.section-heading,
.artifact-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.empty-state.signin-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 3.5rem 1.5rem;
  border-style: dashed;
  background: transparent;
  text-align: center;
}
.signin-state h2 {
  color: var(--p-text-color, #18181b);
}
.signin-state h2,
.signin-state p {
  margin: 0;
}
.signin-state p {
  max-width: 420px;
  line-height: 1.5;
}
.empty-state-icon {
  color: var(--p-text-muted-color, #64748b);
  font-size: 2rem;
  opacity: 0.7;
}
h1,
h2,
h3,
p {
  margin-top: 0;
}
h1 {
  margin-bottom: 0.5rem;
  font-size: 1.6rem;
  font-weight: 650;
  line-height: 1.15;
  letter-spacing: -0.03em;
}
h2 {
  margin-bottom: 0.5rem;
  font-size: 1.1rem;
}
h3 {
  margin: 0;
  font-size: 1rem;
  overflow-wrap: anywhere;
}
.muted {
  color: var(--p-text-muted-color, #64748b);
  font-size: 0.9rem;
}
.notice,
.warning,
.usage-card,
.artifact-card,
.empty-state {
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  background: var(--pl-card);
}
.notice,
.warning {
  margin: 1rem 0;
  padding: 1rem;
}
.error {
  color: var(--pl-danger);
}
.warning {
  border-color: color-mix(in srgb, var(--pl-warn) 35%, var(--pl-border));
  background: color-mix(in srgb, var(--pl-warn) 8%, var(--pl-card));
  color: var(--pl-warn);
}
.warning p {
  margin: 0.35rem 0 0;
}
.usage-card {
  margin-bottom: 1.5rem;
  padding: 1.2rem;
}
.usage-card > p:last-child {
  margin-bottom: 0;
}
.usage-track {
  height: 9px;
  margin: 1rem 0 0.6rem;
  overflow: hidden;
  border-radius: 99px;
  background: var(--pl-skeleton);
}
.usage-track span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--pl-accent);
}
.grace-copy {
  margin: 0.75rem 0 0;
  color: var(--pl-warn);
}
.section-heading {
  margin: 1.5rem 0 0.8rem;
}
.section-heading h2 {
  margin: 0;
}
.empty-state {
  padding: 1.2rem;
  color: var(--pl-muted);
}
.artifact-card {
  display: flex;
  justify-content: space-between;
  gap: 1.5rem;
  margin-bottom: 0.75rem;
  padding: 1rem;
}
.artifact-main {
  min-width: 0;
}
.artifact-main p {
  margin: 0.45rem 0 0;
}
.identity {
  overflow-wrap: anywhere;
}
.pin-badge {
  flex: none;
  border-radius: 99px;
  padding: 0.2rem 0.55rem;
  background: #172554;
  color: #bfdbfe;
  font-size: 0.75rem;
}
.artifact-actions {
  display: flex;
  flex-wrap: wrap;
  align-content: start;
  justify-content: flex-end;
  gap: 0.5rem;
}
.secondary-button,
.danger-button,
.text-button {
  min-height: 36px;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);
  padding: 0.45rem 0.7rem;
  background: var(--pl-sunken);
  color: inherit;
  cursor: pointer;
}
.secondary-button:hover {
  border-color: var(--pl-accent);
}
.secondary-button:focus-visible,
.danger-button:focus-visible,
.text-button:focus-visible,
.share-link-row input:focus-visible {
  outline: 2px solid var(--pl-focus);
  outline-offset: 2px;
}
.secondary-button:disabled {
  opacity: 0.55;
  cursor: wait;
}
.danger-button {
  border-color: color-mix(in srgb, var(--pl-danger) 35%, var(--pl-border));
  color: var(--pl-danger);
}
.text-button {
  border: 0;
  background: transparent;
  color: var(--pl-danger);
}
.share-link-row {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.8rem;
}
.share-link-row input {
  min-width: 0;
  flex: 1;
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);
  padding: 0.5rem;
  background: var(--pl-sunken);
  color: var(--p-text-color, #18181b);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 720px) {
  .artifact-card {
    flex-direction: column;
  }
  .artifact-actions {
    justify-content: flex-start;
  }
}
</style>
