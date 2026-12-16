<template>
  <main class="pairing" aria-labelledby="pairing-title">
    <div class="pairing-shell">
      <header class="pairing-header">
        <span class="pairing-logo" aria-hidden="true">
          <img src="/icon.png" alt="" />
        </span>
        <h1 id="pairing-title">{{ t("hosted-pairing.title") }}</h1>
        <p class="pairing-lead">{{ t("hosted-pairing.lead") }}</p>
      </header>

      <form class="pairing-card" novalidate @submit.prevent="connect">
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
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import Button from "primevue/button";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import { docsUrl, pairingTokenPattern, pairingTokenTtlMinutes } from "@pipelab/constants";
import { pairingCommand } from "../composables/hosted-config";
import { useAgentAvailability } from "../composables/useAgentAvailability";
import { extractPairingToken, getPairingStage, wasPaired } from "../composables/hosted-pairing";

const pairingDocsUrl = `${docsUrl}/cli/reference#pair-the-hosted-editor`;
const minutes = pairingTokenTtlMinutes;

const { t } = useI18n();
const { pairLocal, disconnect, status } = useAgentAvailability();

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

// Sync: the page is unmounted as soon as the agent is ready, so this must run before that.
watch(
  status,
  (next) => {
    if (next === "ready") wasPaired.value = true;
    if (next === "offline") focusToken();
  },
  { flush: "sync" },
);

onMounted(focusToken);
</script>

<style scoped lang="scss">
.pairing {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  overflow-y: auto;
  padding: clamp(1.5rem, 8vh, 4rem) 1rem 2rem;
  background:
    radial-gradient(
      60rem 28rem at 50% -8rem,
      color-mix(in srgb, var(--pl-accent) 12%, transparent),
      transparent 70%
    ),
    var(--pl-sunken);
  color: var(--p-text-color);
}

.pairing-shell {
  width: min(30rem, 100%);
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.pairing-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  text-align: center;

  h1 {
    margin: 0.25rem 0 0;
    font-size: 1.5rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.2;
  }
}

.pairing-logo {
  display: grid;
  place-items: center;
  width: 4rem;
  height: 4rem;
  border-radius: var(--pl-radius);
  background: var(--pl-card);
  border: 1px solid var(--pl-border);
  box-shadow: var(--pl-shadow-md);

  img {
    width: 2.5rem;
    height: 2.5rem;
    object-fit: contain;
  }
}

.pairing-lead {
  margin: 0;
  max-width: 26rem;
  color: var(--pl-muted);
  font-size: var(--pl-control-font-size);
  line-height: 1.5;
}

.pairing-card {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding: 1.5rem;
  background: var(--pl-card);
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius);
  box-shadow: var(--pl-shadow-md);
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
