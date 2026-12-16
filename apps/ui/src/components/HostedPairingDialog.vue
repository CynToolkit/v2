<template>
  <Dialog
    v-model:visible="pairingDialogVisible"
    modal
    :draggable="false"
    :header="t('hosted-pairing.title')"
    :style="{ width: '32rem' }"
    :breakpoints="{ '575px': '94vw' }"
    @hide="onHide"
  >
    <div class="pairing">
      <p class="pairing-lead">{{ t("hosted-pairing.lead") }}</p>

      <form class="pairing-form" novalidate @submit.prevent="connect">
        <ol class="pairing-steps">
          <li class="pairing-step">
            <span class="pairing-step-index" aria-hidden="true">1</span>
            <div class="pairing-step-body">
              <h2>{{ t("hosted-pairing.step-start") }}</h2>
              <p>{{ t("hosted-pairing.step-start-hint") }}</p>
              <div class="pairing-command">
                <code>{{ pairingCommand }}</code>
                <Button
                  type="button"
                  text
                  size="small"
                  severity="secondary"
                  :icon="copied ? 'mdi mdi-check' : 'mdi mdi-content-copy'"
                  :label="copied ? t('hosted-pairing.copied') : t('hosted-pairing.copy')"
                  :aria-label="t('hosted-pairing.copy-command')"
                  @click="copyCommand"
                />
              </div>
            </div>
          </li>

          <li class="pairing-step">
            <span
              class="pairing-step-index"
              :class="{ 'is-done': tokenValid }"
              :data-state="tokenValid ? 'done' : 'todo'"
              aria-hidden="true"
            >
              <i v-if="tokenValid" class="mdi mdi-check" />
              <template v-else>2</template>
            </span>
            <div class="pairing-step-body">
              <h2>
                <label for="pipelab-pairing-token">{{ t("hosted-pairing.step-token") }}</label>
              </h2>
              <p id="pipelab-pairing-token-hint">
                {{ t("hosted-pairing.step-token-hint", { minutes }) }}
              </p>
              <div class="pairing-field">
                <InputText
                  id="pipelab-pairing-token"
                  ref="tokenInput"
                  :model-value="token"
                  :type="revealed ? 'text' : 'password'"
                  :placeholder="t('hosted-pairing.token-placeholder')"
                  :disabled="busy"
                  :invalid="stage === 'failed'"
                  :aria-describedby="'pipelab-pairing-token-hint'"
                  autofocus
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck="false"
                  fluid
                  @update:model-value="onInput"
                  @paste="onPaste"
                />
                <Button
                  type="button"
                  text
                  rounded
                  size="small"
                  severity="secondary"
                  class="pairing-reveal"
                  :icon="revealed ? 'mdi mdi-eye-off-outline' : 'mdi mdi-eye-outline'"
                  :aria-label="
                    revealed ? t('hosted-pairing.hide-token') : t('hosted-pairing.show-token')
                  "
                  :aria-pressed="revealed"
                  :disabled="busy"
                  @click="revealed = !revealed"
                />
              </div>
            </div>
          </li>
        </ol>

        <Message v-if="stage === 'failed'" severity="error" role="alert" class="pairing-message">
          <strong>{{ t("hosted-pairing.failed-title") }}</strong>
          <ul>
            <li>{{ t("hosted-pairing.failed-cli") }}</li>
            <li>{{ t("hosted-pairing.failed-expired", { minutes }) }}</li>
            <li>{{ t("hosted-pairing.failed-permission") }}</li>
          </ul>
        </Message>
        <Message v-else-if="stage === 'lost'" severity="warn" role="alert" class="pairing-message">
          <strong>{{ t("hosted-pairing.lost-title") }}</strong>
          <span>{{ t("hosted-pairing.lost-body") }}</span>
        </Message>

        <div class="pairing-actions">
          <Button
            type="submit"
            fluid
            :loading="busy"
            :disabled="!tokenValid || busy"
            :label="submitLabel"
          />
          <Button
            v-if="busy"
            type="button"
            text
            severity="secondary"
            :label="t('hosted-pairing.cancel')"
            @click="cancel"
          />
        </div>

        <p class="pairing-status" role="status" aria-live="polite">{{ statusText }}</p>
      </form>

      <footer class="pairing-footer">
        <p>
          <i class="mdi mdi-shield-lock-outline" aria-hidden="true" />
          {{ t("hosted-pairing.privacy") }}
        </p>
        <a :href="pairingDocsUrl" target="_blank" rel="noopener noreferrer">
          {{ t("hosted-pairing.learn-more") }}
        </a>
      </footer>
    </div>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import { useToast } from "primevue/usetoast";
import { docsUrl, pairingTokenPattern, pairingTokenTtlMinutes } from "@pipelab/constants";
import { pairingCommand } from "../composables/hosted-config";
import { useAgentAvailability } from "../composables/useAgentAvailability";
import {
  extractPairingToken,
  getPairingStage,
  pairingDialogVisible,
  wasPaired,
} from "../composables/hosted-pairing";

const pairingDocsUrl = `${docsUrl}/cli/reference#pair-the-hosted-editor`;
const minutes = pairingTokenTtlMinutes;

const { t } = useI18n();
const toast = useToast();
const { pairLocal, disconnect, isReady, status } = useAgentAvailability();

const token = ref("");
const revealed = ref(false);
const copied = ref(false);
const attempted = ref(false);
const tokenInput = ref<{ $el: HTMLInputElement } | null>(null);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

const tokenValid = computed(() => pairingTokenPattern.test(token.value));
const stage = computed(() => getPairingStage(status.value, attempted.value, wasPaired.value));
const busy = computed(() => stage.value === "connecting" || stage.value === "starting");

const submitLabel = computed(() =>
  stage.value === "connecting"
    ? t("hosted-pairing.connecting")
    : stage.value === "starting"
      ? t("hosted-pairing.starting")
      : t("hosted-pairing.connect"),
);

// Announced to assistive technology; the visible feedback is the button and messages.
const statusText = computed(() =>
  stage.value === "connecting" || stage.value === "starting" ? submitLabel.value : "",
);

const focusToken = () => void nextTick(() => tokenInput.value?.$el?.focus());

const onInput = (value: string | undefined) => {
  token.value = (value ?? "").trim();
};

// A paste can carry the whole terminal line; keep only the token from it.
const onPaste = (event: ClipboardEvent) => {
  const found = extractPairingToken(event.clipboardData?.getData("text") ?? "");
  if (!found) return;
  event.preventDefault();
  token.value = found;
};

async function connect() {
  if (!tokenValid.value || busy.value) return;
  attempted.value = true;
  const submitted = token.value;
  // The credential is not kept once it has been handed to the connection.
  token.value = "";
  try {
    await pairLocal(submitted);
  } catch {
    // The agent status reports the failure without ever including the credential.
  }
}

function cancel() {
  disconnect();
  attempted.value = false;
  token.value = "";
  focusToken();
}

async function copyCommand() {
  try {
    await navigator.clipboard.writeText(pairingCommand);
  } catch {
    return;
  }
  copied.value = true;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => (copied.value = false), 2000);
}

watch(status, (next) => {
  if (next === "ready") wasPaired.value = true;
  if (next === "offline" && pairingDialogVisible.value) focusToken();
});

// The agent is connected: nothing left to do here.
watch(isReady, (ready) => {
  if (!ready) return;
  pairingDialogVisible.value = false;
  toast.add({ severity: "success", summary: t("hosted-pairing.connected"), life: 3000 });
});

// Closing mid-attempt abandons it; the token never outlives the dialog.
function onHide() {
  if (status.value === "connecting" || status.value === "starting") disconnect();
  attempted.value = false;
  token.value = "";
  revealed.value = false;
}
</script>

<style scoped lang="scss">
.pairing {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.pairing-lead {
  margin: 0;
  color: var(--pl-muted);
  font-size: var(--pl-control-font-size);
  line-height: 1.5;
}

.pairing-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.pairing-steps {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pairing-step {
  display: flex;
  gap: 0.875rem;
  min-width: 0;
}

.pairing-step-index {
  flex: none;
  display: grid;
  place-items: center;
  width: 1.625rem;
  height: 1.625rem;
  margin-top: 0.0625rem;
  border-radius: 50%;
  border: 1px solid var(--pl-border-strong);
  color: var(--pl-muted);
  font-size: 0.75rem;
  font-weight: 600;
  transition:
    background-color 0.2s var(--pl-ease),
    border-color 0.2s var(--pl-ease),
    color 0.2s var(--pl-ease);

  &.is-done {
    border-color: var(--pl-ok);
    background: color-mix(in srgb, var(--pl-ok) 14%, transparent);
    color: var(--pl-ok);
  }
}

.pairing-step-body {
  flex: 1;
  min-width: 0;

  h2 {
    margin: 0;
    font-size: var(--pl-control-font-size);
    font-weight: 600;
    line-height: 1.6;
  }

  p {
    margin: 0.125rem 0 0.625rem;
    color: var(--pl-muted);
    font-size: var(--pl-control-font-size-sm);
    line-height: 1.5;
  }
}

.pairing-command {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.25rem 0.25rem 0.75rem;
  background: var(--pl-sunken);
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);

  code {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    font-family: var(--pl-font-mono);
    font-size: var(--pl-control-font-size-sm);
  }
}

.pairing-field {
  position: relative;

  :deep(.p-inputtext) {
    padding-right: 2.75rem;
    font-family: var(--pl-font-mono);
    font-size: var(--pl-control-font-size-sm);
  }

  :deep(.p-inputtext::placeholder) {
    color: var(--pl-muted);
    font-family: inherit;
  }
}

.pairing-reveal {
  position: absolute;
  top: 50%;
  right: 0.25rem;
  transform: translateY(-50%);
}

.pairing-message {
  :deep(.p-message-text) {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--pl-control-font-size-sm);
  }

  ul {
    margin: 0;
    padding-left: 1.125rem;
  }
}

.pairing-actions {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.pairing-status {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.pairing-footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.375rem;
  text-align: center;
  font-size: var(--pl-control-font-size-sm);
  color: var(--pl-muted);

  p {
    margin: 0;
    display: flex;
    align-items: baseline;
    gap: 0.375rem;
    line-height: 1.5;
  }

  a {
    color: var(--pl-accent);
    text-decoration: underline;
    text-underline-offset: 0.2em;
    border-radius: 4px;

    &:focus-visible {
      outline: 2px solid var(--pl-focus);
      outline-offset: 2px;
    }
  }
}
</style>
