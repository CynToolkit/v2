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

      <section v-if="stage === 'awaiting-approval'" class="pairing-approval" aria-live="polite">
        <h2>{{ t("hosted-pairing.awaiting-title") }}</h2>
        <p>{{ t("hosted-pairing.awaiting-body", { minutes }) }}</p>
        <div class="pairing-code" :aria-label="t('hosted-pairing.awaiting-code-label')">
          <span class="pairing-code-label">{{ t("hosted-pairing.awaiting-code-label") }}</span>
          <strong>{{ pairingRequest?.code }}</strong>
        </div>
        <p class="pairing-hint">{{ t("hosted-pairing.awaiting-how") }}</p>
        <Button
          type="button"
          text
          severity="secondary"
          :label="t('hosted-pairing.cancel')"
          @click="cancel"
        />
      </section>

      <form v-else class="pairing-form" novalidate @submit.prevent="connect">
        <div class="pairing-field">
          <label for="pipelab-agent-address">{{ t("hosted-pairing.url-label") }}</label>
          <InputText
            id="pipelab-agent-address"
            ref="addressInput"
            v-model="address"
            type="url"
            inputmode="url"
            :placeholder="t('hosted-pairing.url-placeholder')"
            :disabled="busy"
            :invalid="Boolean(addressError)"
            aria-describedby="pipelab-agent-address-hint"
            autofocus
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            fluid
          />
          <small
            id="pipelab-agent-address-hint"
            :class="{ 'is-error': addressError }"
            :role="addressError ? 'alert' : undefined"
          >
            {{ addressError ? t(addressError) : t("hosted-pairing.url-hint") }}
          </small>
        </div>

        <ul
          v-if="knownAgents.length"
          class="pairing-agents"
          :aria-label="t('hosted-pairing.agents-title')"
        >
          <li v-for="agent in knownAgents" :key="agent">
            <button type="button" class="pairing-agent" :disabled="busy" @click="address = agent">
              <i class="mdi mdi-lan-connect" aria-hidden="true" />
              <span>{{ agent }}</span>
            </button>
            <Button
              type="button"
              text
              rounded
              size="small"
              severity="secondary"
              icon="mdi mdi-close"
              :aria-label="t('hosted-pairing.agents-forget', { agent })"
              :disabled="busy"
              @click="forgetAgent(agent)"
            />
          </li>
        </ul>

        <Message
          v-if="stage === 'failed' && failure"
          severity="error"
          role="alert"
          class="pairing-message"
        >
          {{ t(`hosted-pairing.denied-${failure}`) }}
        </Message>
        <Message
          v-else-if="stage === 'failed'"
          severity="error"
          role="alert"
          class="pairing-message"
        >
          <strong>{{ t("hosted-pairing.failed-title") }}</strong>
          <ul>
            <li>{{ t("hosted-pairing.failed-running") }}</li>
            <li>{{ t("hosted-pairing.failed-address") }}</li>
            <li>{{ t("hosted-pairing.failed-origin", { command: serveCommand }) }}</li>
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
            :disabled="!address.trim() || busy"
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

        <div class="pairing-start">
          <h2>{{ t("hosted-pairing.start-title") }}</h2>
          <p>{{ t("hosted-pairing.start-hint") }}</p>
          <div class="pairing-command">
            <code>{{ serveCommand }}</code>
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
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import { useToast } from "primevue/usetoast";
import {
  agentPairingTtlMinutes,
  docsUrl,
  getLocalAgentUrl,
  getServeCommand,
} from "@pipelab/constants";
import { useAgentAvailability } from "../composables/useAgentAvailability";
import { parseAgentUrl } from "../composables/agent-url";
import { getPairingStage, pairingDialogVisible, wasPaired } from "../composables/hosted-pairing";

const pairingDocsUrl = `${docsUrl}/cli/reference#pair-an-editor-with-an-agent`;
const minutes = agentPairingTtlMinutes;
const serveCommand = getServeCommand({
  origin: typeof window === "undefined" ? undefined : window.location.origin,
});

const { t } = useI18n();
const toast = useToast();
const {
  connectAgent,
  disconnect,
  isReady,
  status,
  pairingRequest,
  failure,
  knownAgents,
  refreshAgents,
  forgetAgent,
  getLastAgentUrl,
} = useAgentAvailability();

const address = ref(getLastAgentUrl() ?? getLocalAgentUrl());
const copied = ref(false);
const attempted = ref(false);
const submitted = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

const parsed = computed(() => parseAgentUrl(address.value));
// Only once the user has tried to connect: a half-typed address is not an error yet.
const addressError = computed(() =>
  submitted.value && !parsed.value.ok ? `hosted-pairing.url-${parsed.value.reason}` : undefined,
);
const stage = computed(() =>
  getPairingStage({
    status: status.value,
    // A refusal can arrive without an attempt in this dialog, for example on resuming the last agent.
    attempted: attempted.value || Boolean(failure.value),
    wasReady: wasPaired.value,
    awaitingApproval: Boolean(pairingRequest.value),
  }),
);
const busy = computed(() => stage.value === "connecting" || stage.value === "starting");

const submitLabel = computed(() =>
  stage.value === "connecting"
    ? t("hosted-pairing.connecting")
    : stage.value === "starting"
      ? t("hosted-pairing.starting")
      : t("hosted-pairing.connect"),
);

// Announced to assistive technology; the visible feedback is the button and messages.
const statusText = computed(() => (busy.value ? submitLabel.value : ""));

async function connect() {
  submitted.value = true;
  if (!parsed.value.ok || busy.value) return;
  attempted.value = true;
  try {
    await connectAgent(address.value);
  } catch {
    // The agent status and failure report what went wrong.
  }
}

function cancel() {
  disconnect();
  attempted.value = false;
  submitted.value = false;
}

async function copyCommand() {
  try {
    await navigator.clipboard.writeText(serveCommand);
  } catch {
    return;
  }
  copied.value = true;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => (copied.value = false), 2000);
}

watch(status, (next) => {
  if (next === "ready") wasPaired.value = true;
});

watch(pairingDialogVisible, (visible) => {
  if (visible) void refreshAgents();
});

// The agent is connected: nothing left to do here.
watch(isReady, (ready) => {
  if (!ready) return;
  pairingDialogVisible.value = false;
  toast.add({ severity: "success", summary: t("hosted-pairing.connected"), life: 3000 });
});

// Closing mid-attempt abandons it, and withdraws the request the agent was holding.
function onHide() {
  if (status.value === "connecting" || status.value === "starting") disconnect();
  attempted.value = false;
  submitted.value = false;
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

.pairing-field {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;

  label {
    font-size: var(--pl-control-font-size);
    font-weight: 600;
  }

  small {
    color: var(--pl-muted);
    font-size: var(--pl-control-font-size-sm);
    line-height: 1.5;

    &.is-error {
      color: var(--pl-danger, var(--p-red-500));
    }
  }

  :deep(.p-inputtext) {
    font-family: var(--pl-font-mono);
    font-size: var(--pl-control-font-size-sm);
  }
}

.pairing-agents {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }
}

.pairing-agent {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  padding: 0.375rem 0.625rem;
  background: var(--pl-sunken);
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);
  color: inherit;
  font: inherit;
  font-family: var(--pl-font-mono);
  font-size: var(--pl-control-font-size-sm);
  text-align: left;
  cursor: pointer;

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &:hover:not(:disabled) {
    border-color: var(--pl-border-strong);
  }

  &:focus-visible {
    outline: 2px solid var(--pl-focus);
    outline-offset: 2px;
  }
}

.pairing-approval {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  text-align: center;

  h2 {
    margin: 0;
    font-size: var(--pl-control-font-size);
    font-weight: 600;
  }

  p {
    margin: 0;
    color: var(--pl-muted);
    font-size: var(--pl-control-font-size-sm);
    line-height: 1.5;
  }
}

.pairing-code {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  width: 100%;
  padding: 1rem;
  background: var(--pl-sunken);
  border: 1px solid var(--pl-border);
  border-radius: var(--pl-radius-sm);

  strong {
    font-family: var(--pl-font-mono);
    font-size: 2rem;
    letter-spacing: 0.15em;
    font-variant-numeric: tabular-nums;
  }
}

.pairing-code-label {
  color: var(--pl-muted);
  font-size: var(--pl-control-font-size-sm);
}

.pairing-start {
  h2 {
    margin: 0;
    font-size: var(--pl-control-font-size);
    font-weight: 600;
  }

  p {
    margin: 0.125rem 0 0.625rem;
    color: var(--pl-muted);
    font-size: var(--pl-control-font-size-sm);
    line-height: 1.5;
  }
}
</style>
