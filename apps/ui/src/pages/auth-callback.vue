<template>
  <section class="auth-callback" aria-labelledby="callback-title">
    <h1 v-if="status !== 'processing'" id="callback-title">{{ title }}</h1>
    <LoadingIndicator
      v-if="status === 'processing'"
      id="callback-title"
      :aria-label="t('auth-callback.checking-link')"
    />

    <form v-else-if="status === 'recovery'" class="recovery-form" @submit.prevent="savePassword">
      <p>{{ t("auth-callback.choose-new-password") }}</p>
      <label for="new-password">{{ t("auth-callback.new-password") }}</label>
      <Password
        id="new-password"
        v-model="password"
        :feedback="false"
        toggle-mask
        autocomplete="new-password"
        input-class="w-full"
        :disabled="isSaving"
      />
      <label for="confirm-password">{{ t("auth-callback.confirm-new-password") }}</label>
      <Password
        id="confirm-password"
        v-model="confirmPassword"
        :feedback="false"
        toggle-mask
        autocomplete="new-password"
        input-class="w-full"
        :disabled="isSaving"
      />
      <p v-if="errorMessage" class="error-message" role="alert">{{ errorMessage }}</p>
      <Button type="submit" :label="t('auth-callback.update-password')" :loading="isSaving" />
    </form>

    <div v-else>
      <p :role="status === 'error' ? 'alert' : 'status'">{{ message }}</p>
      <Button
        v-if="status === 'verified' || status === 'updated'"
        :label="t('auth-callback.continue')"
        @click="continueToApp"
      />
      <Button v-else :label="t('auth-callback.return-sign-in')" @click="returnToSignIn" />
    </div>
  </section>
</template>

<script setup lang="ts">
import LoadingIndicator from "../components/LoadingIndicator.vue";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import Button from "primevue/button";
import Password from "primevue/password";
import { useAuth } from "@renderer/store/auth";
import { useI18n } from "vue-i18n";
import { getPasswordErrorKey } from "@renderer/utils/password-rules";

type CallbackStatus = "processing" | "verified" | "recovery" | "updated" | "error";

const route = useRoute();
const router = useRouter();
const auth = useAuth();
const { t } = useI18n();
const status = ref<CallbackStatus>("processing");
const password = ref("");
const confirmPassword = ref("");
const errorMessage = ref("");
const isSaving = ref(false);

const title = computed(() => {
  if (status.value === "recovery") return t("auth-callback.title-reset-password");
  if (status.value === "updated") return t("auth-callback.title-password-updated");
  if (status.value === "verified") return t("auth-callback.title-email-verified");
  return t("auth-callback.title-link-unavailable");
});

const message = computed(() => {
  if (status.value === "verified") return t("auth-callback.account-ready");
  if (status.value === "updated") return t("auth-callback.password-updated-message");
  return t("auth-callback.invalid-link");
});

const clearCallbackParameters = async () => {
  if (Object.keys(route.query).length > 0 || route.hash) {
    await router.replace({ path: route.path });
  }
};

const processCallback = async () => {
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const code = url.searchParams.get("code");
  const callbackError =
    url.searchParams.get("error") || url.searchParams.get("error_description") || hash.get("error");
  const isRecoveryLink =
    url.searchParams.get("type") === "recovery" || hash.get("type") === "recovery";
  await clearCallbackParameters();

  // Recovery links requested from Desktop use the implicit flow: the session tokens arrive in
  // the URL hash instead of a PKCE code.
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  const credentials =
    code ?? (isRecoveryLink && accessToken && refreshToken ? { accessToken, refreshToken } : null);

  if (callbackError || !credentials) {
    status.value = "error";
    return;
  }

  const result = await auth.completeAuthCallback(credentials);
  if (result.error) {
    status.value = "error";
    return;
  }
  status.value = isRecoveryLink ? "recovery" : "verified";
};

const savePassword = async () => {
  errorMessage.value = "";
  const passwordErrorKey = getPasswordErrorKey(password.value);
  if (passwordErrorKey) {
    errorMessage.value = t(passwordErrorKey);
    return;
  }
  if (password.value !== confirmPassword.value) {
    errorMessage.value = t("auth-callback.passwords-do-not-match");
    return;
  }

  isSaving.value = true;
  const result = await auth.updatePassword(password.value);
  isSaving.value = false;
  if (result.error) {
    errorMessage.value = t("auth-callback.unable-update-password");
    return;
  }
  password.value = "";
  confirmPassword.value = "";
  status.value = "updated";
};

const continueToApp = () => void router.replace({ name: "Dashboard" });
const returnToSignIn = () => void router.replace({ name: "Dashboard" });

void processCallback().catch(() => {
  status.value = "error";
  void clearCallbackParameters();
});
</script>

<style scoped>
.auth-callback {
  max-width: 32rem;
  margin: 3rem auto;
  padding: 1.5rem;
  border: 1px solid var(--p-surface-200);
  border-radius: 0.75rem;
  background: var(--p-surface-0);
}

.recovery-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.error-message {
  color: var(--p-red-500);
}
</style>
