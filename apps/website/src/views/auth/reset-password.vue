<template>
  <div class="page">
    <div class="container">
      <div class="logo">Pipelab</div>

      <p v-if="status === 'loading'" role="status">Checking your reset link…</p>

      <form v-else-if="status === 'form'" @submit.prevent="savePassword">
        <h1>Reset your password</h1>
        <label for="new-password">New password</label>
        <input
          id="new-password"
          v-model="password"
          type="password"
          autocomplete="new-password"
          :disabled="isSaving"
        />
        <label for="confirm-password">Confirm new password</label>
        <input
          id="confirm-password"
          v-model="confirmPassword"
          type="password"
          autocomplete="new-password"
          :disabled="isSaving"
        />
        <ul class="rules">
          <li v-for="rule in rules" :key="rule.label" :class="{ ok: rule.isValid }">
            {{ rule.label }}
          </li>
        </ul>
        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
        <button class="btn" type="submit" :disabled="isSaving">Update password</button>
      </form>

      <div v-else-if="status === 'updated'">
        <h1>Password updated</h1>
        <p>Your password has been updated. Open Pipelab and sign in with your new password.</p>
        <button class="btn" @click="openPipelab">Open Pipelab</button>
      </div>

      <div v-else>
        <h1>Reset link unavailable</h1>
        <p role="alert">
          This password reset link is invalid or has expired. Request a new one from the Pipelab
          sign-in dialog.
        </p>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { getPasswordError, PASSWORD_RULES } from "@pipelab/constants";
import { supabase } from "@/utils/supabase";

const router = useRouter();
const status = ref<"loading" | "form" | "updated" | "error">("loading");
const password = ref("");
const confirmPassword = ref("");
const errorMessage = ref("");
const isSaving = ref(false);

const rules = computed(() =>
  PASSWORD_RULES.map((rule) => ({ label: rule.label, isValid: rule.test(password.value) })),
);

onMounted(async () => {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const accessToken = hash.get("access_token");
  const refreshToken = hash.get("refresh_token");
  const isRecovery = hash.get("type") === "recovery";

  // Recovery credentials arrive in the URL hash; remove them before any async work
  // and never log them.
  await router.replace({ hash: "" });

  if (hash.get("error") || !isRecovery || !accessToken || !refreshToken) {
    status.value = "error";
    return;
  }

  try {
    const { data, error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    status.value = error || !data.user ? "error" : "form";
  } catch {
    status.value = "error";
  }
});

const savePassword = async () => {
  errorMessage.value = "";
  const passwordError = getPasswordError(password.value);
  if (passwordError) {
    errorMessage.value = `${passwordError}.`;
    return;
  }
  if (password.value !== confirmPassword.value) {
    errorMessage.value = "Passwords do not match.";
    return;
  }

  isSaving.value = true;
  try {
    const { error } = await supabase.auth.updateUser({ password: password.value });
    if (error) {
      errorMessage.value =
        "Unable to update your password. Request a new reset link and try again.";
      return;
    }
    password.value = "";
    confirmPassword.value = "";
    // The recovery session is only meant for this change; the desktop app signs in itself.
    await supabase.auth.signOut();
    status.value = "updated";
  } catch {
    errorMessage.value = "Unable to update your password. Check your connection and try again.";
  } finally {
    isSaving.value = false;
  }
};

const openPipelab = () => {
  window.open("pipelab://open");
};
</script>

<style lang="scss" scoped>
.page {
  background-color: #f9fafb;
  color: #1f2937;
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
}

.container {
  max-width: 500px;
  width: 90%;
  background: white;
  border-radius: 16px;
  padding: 2rem;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.05);
  text-align: center;
}

.logo {
  margin-bottom: 1.5rem;
  font-weight: 700;
  font-size: 1.5rem;
  color: #4f46e5;
}

form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  text-align: left;
}

input {
  padding: 0.6rem 0.75rem;
  border: 1px solid #d1d5db;
  border-radius: 8px;
}

.rules {
  list-style: none;
  padding: 0;
  margin: 0.5rem 0;
  font-size: 0.85rem;
  color: #6b7280;
}

.rules li.ok {
  color: #10b981;
}

.error {
  color: #ef4444;
}

.btn {
  margin-top: 0.5rem;
  padding: 0.7rem 1.2rem;
  border: 0;
  border-radius: 8px;
  background: #4f46e5;
  color: white;
  font-weight: 600;
  cursor: pointer;
}
</style>
