<template>
  <div v-if="!isReady" class="hosted-pairing">
    <Button v-if="!visible" label="Connect local agent" @click="visible = true" />
    <form v-else @submit.prevent="connect">
      <p>
        Run <code>pipelab serve --pair-hosted-editor</code> on this computer and paste the token.
      </p>
      <label for="pipelab-pairing-token">Pairing token</label>
      <input
        id="pipelab-pairing-token"
        v-model.trim="token"
        type="password"
        autocomplete="off"
        spellcheck="false"
      />
      <Button
        type="submit"
        label="Connect"
        :disabled="!validToken || status === 'connecting' || status === 'starting'"
      />
      <Button type="button" label="Cancel" severity="secondary" @click="cancel" />
      <p v-if="attempted && status === 'offline'" role="alert">
        Connection failed. Check the CLI and allow local network access in your browser, then try
        again.
      </p>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import { useAgentAvailability } from "../composables/useAgentAvailability";

const { pairLocal, disconnect, isReady, status } = useAgentAvailability();
const visible = ref(false);
const attempted = ref(false);
const token = ref("");
const validToken = computed(() => /^[a-f0-9]{64}$/.test(token.value));

async function connect() {
  if (!validToken.value || status.value !== "offline") return;
  attempted.value = true;
  const submitted = token.value;
  token.value = "";
  try {
    await pairLocal(submitted);
  } catch {
    // The availability state provides feedback without including credentials.
  }
}

function cancel() {
  disconnect();
  visible.value = false;
  attempted.value = false;
  token.value = "";
}

watch(isReady, (ready) => {
  if (ready) {
    visible.value = false;
    attempted.value = false;
  }
});
</script>

<style scoped>
.hosted-pairing {
  padding: 1rem;
}
form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
form p {
  flex: 0 0 100%;
  margin: 0;
}
</style>
