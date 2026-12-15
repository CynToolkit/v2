<template>
  <Dialog
    :visible="Boolean(prompt)"
    modal
    :header="prompt?.title"
    :style="{ width: '34rem' }"
    :breakpoints="{ '575px': '92vw' }"
    :closable="!submitting"
    @update:visible="(visible: boolean) => !visible && cancel()"
  >
    <form v-if="prompt" class="sign-in" @submit.prevent="submit">
      <p class="sign-in-help">{{ t("connection-sign-in.instructions") }}</p>

      <label class="sign-in-label" for="sign-in-link">{{ t("connection-sign-in.link") }}</label>
      <div class="sign-in-link">
        <InputText id="sign-in-link" :model-value="prompt.url" readonly @focus="selectAll" />
        <Button
          type="button"
          severity="secondary"
          icon="mdi mdi-content-copy"
          :label="copied ? t('connection-sign-in.copied') : t('connection-sign-in.copy')"
          @click="copy"
        />
        <Button
          type="button"
          severity="secondary"
          icon="mdi mdi-open-in-new"
          :label="t('connection-sign-in.open')"
          @click="open"
        />
      </div>

      <label class="sign-in-label" for="sign-in-return-url">{{
        t("connection-sign-in.return-url")
      }}</label>
      <InputText
        id="sign-in-return-url"
        v-model="pasted"
        autocomplete="off"
        spellcheck="false"
        :placeholder="t('connection-sign-in.return-url-placeholder')"
        :disabled="submitting"
        :invalid="Boolean(prompt.error)"
      />
      <small v-if="prompt.error" class="sign-in-error" role="alert">{{ prompt.error }}</small>
      <small v-else class="sign-in-hint">{{ t("connection-sign-in.automatic") }}</small>

      <div class="sign-in-actions">
        <Button
          type="button"
          severity="secondary"
          text
          :label="t('connection-sign-in.cancel')"
          @click="cancel"
        />
        <Button
          type="submit"
          :label="t('connection-sign-in.submit')"
          :loading="submitting"
          :disabled="!pasted.trim()"
        />
      </div>
    </form>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import { useConnectionTestPrompt } from "../composables/connection-test";
import { useShell } from "../composables/use-shell";

const { t } = useI18n();
const shell = useShell();
const { prompt, submitting, answer, cancel } = useConnectionTestPrompt();

const pasted = ref("");
const copied = ref(false);

// The first question of a test opens the link, as Test did before. Asking again after a refused
// answer keeps the same link, so the person is not sent back to the browser.
watch(
  () => prompt.value?.id,
  (id, previous) => {
    if (!id || !prompt.value) return;
    if (previous === undefined) {
      pasted.value = "";
      copied.value = false;
      void open();
    }
    if (prompt.value.error) pasted.value = "";
  },
);

const open = async () => {
  if (prompt.value) await shell.openExternal(prompt.value.url);
};

const copy = async () => {
  if (!prompt.value) return;
  try {
    await navigator.clipboard.writeText(prompt.value.url);
    copied.value = true;
  } catch {
    copied.value = false;
  }
};

const selectAll = (event: FocusEvent) => (event.target as HTMLInputElement | null)?.select();

const submit = () => {
  const value = pasted.value.trim();
  if (value) void answer(value);
};
</script>

<style scoped>
.sign-in {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sign-in-help {
  margin: 0 0 4px;
  color: var(--pl-muted);
  font-size: 0.86rem;
}
.sign-in-label {
  font-size: 0.8rem;
  font-weight: 600;
}
.sign-in-link {
  display: flex;
  gap: 8px;
}
.sign-in-link :deep(.p-inputtext) {
  flex: 1;
  min-width: 0;
}
.sign-in-error {
  color: var(--p-red-500);
}
.sign-in-hint {
  color: var(--pl-muted);
}
.sign-in-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}
</style>
