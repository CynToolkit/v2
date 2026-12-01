<template>
  <p v-if="!auth.isAuthTransportReady" role="status">
    {{
      auth.hasLoginProvider ? t("upgrade.reconnect-agent") : t("upgrade.browser-auth-unavailable")
    }}
  </p>
  <div class="upgrade-dialog" :inert="!auth.isAuthTransportReady">
    <div class="dialog-header">
      <h2>{{ t("upgrade.title") }}</h2>
      <p>{{ t("upgrade.subtitle") }}</p>
    </div>

    <p v-if="auth.subscriptionStatus !== 'ready'" role="status">
      {{
        auth.subscriptionStatus === "error"
          ? t("upgrade.unable-current-plan")
          : t("upgrade.checking-current-plan")
      }}
      <button
        v-if="auth.isAuthTransportReady && auth.subscriptionStatus === 'error'"
        @click="auth.fetchSubscription()"
      >
        {{ t("upgrade.retry-plan-check") }}
      </button>
    </p>

    <div class="plans-container">
      <!-- Loading state -->
      <div v-if="isLoading" class="loading-state">
        <p>{{ t("upgrade.loading-plans") }}</p>
      </div>

      <!-- Error state -->
      <div v-else-if="error" class="error-state">
        <p class="error-message">{{ error }}</p>
        <button class="retry-button" @click="fetchPlansFromPolar">{{ t("upgrade.retry") }}</button>
      </div>

      <!-- Plans display -->
      <template v-else>
        <div
          v-for="(plan, index) in plans"
          :key="index"
          class="plan-card"
          :class="{ placeholder: plan.name === 'Free' }"
        >
          <div class="plan-header">
            <h3>{{ plan.name }}</h3>
            <div v-for="(price, pIndex) in plan.prices" :key="pIndex">
              <span v-if="price.amountType === 'free'" class="price">{{ t("upgrade.free") }}</span>
              <span v-else-if="price.amountType === 'fixed'" class="price">
                {{ (price.priceAmount ?? 0) / 100 }} {{ price.priceCurrency }} /
                {{ plan.recurringInterval }}
              </span>
            </div>
          </div>
          <div class="plan-features">
            <ul>
              <li v-for="(benefit, bIndex) in plan.benefits" :key="bIndex">
                {{ benefit.description }}
              </li>
            </ul>
          </div>
          <button
            class="plan-button"
            :disabled="isPlanDisabled(plan) || !auth.isAuthTransportReady"
            @click="handlePlanAction(plan)"
          >
            {{ getPlanButtonText(plan) }}
          </button>
        </div>
      </template>
    </div>

    <div class="dialog-footer"></div>
  </div>
</template>

<script lang="ts" setup>
import { ref, watch } from "vue";
import { useAuth } from "@renderer/store/auth";
import type { BillingPlan } from "@renderer/types/billing";
import { openAsyncUrl } from "@renderer/utils/open-async-url";
import { useI18n } from "vue-i18n";

type Plan = BillingPlan;

const emit = defineEmits(["close"]);
const auth = useAuth();
const { t } = useI18n();

// State for plans, loading, and error
const plans = ref<Plan[]>([]);
const isLoading = ref(false);
const error = ref<string | null>(null);

// Function to fetch plans from polar.sh using the actual cloud function
const fetchPlansFromPolar = async () => {
  if (!auth.isAuthTransportReady) return;
  try {
    isLoading.value = true;
    error.value = null;

    const { data, error: invokeError } = await auth.invokeFunction("polar-available-plans");
    if (invokeError) throw invokeError;
    if (!data || typeof data !== "object" || !("plans" in data) || !Array.isArray(data.plans)) {
      throw new Error(t("upgrade.invalid-plans-response"));
    }
    plans.value = data.plans;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : t("upgrade.unable-load-plans");
  } finally {
    isLoading.value = false;
  }
};

const isCurrentPlan = (plan: Plan) => {
  if (auth.subscriptionStatus !== "ready") return false;
  // If plan is Free, it's current if user has no subscriptions
  if (plan.name === "Free") {
    return auth.subscriptions.length === 0;
  }

  // For paid plans, check if user has a subscription to this product
  // Assuming plan.id corresponds to product_id
  return auth.subscriptions.some((sub) => {
    // Check both ID and name just to be safe, depending on what the API returns
    return sub.product.id === plan.id || sub.product.name === plan.name;
  });
};

const isPlanDisabled = (plan: Plan) => {
  if (!auth.isAuthTransportReady || auth.subscriptionStatus !== "ready") return true;
  // Always disable if it's the current plan
  if (isCurrentPlan(plan)) return true;

  // If not logged in, button is enabled (to allow login)
  if (!auth.isLoggedIn) return false;

  // If logged in and plan is Free (but not current, meaning user is on paid plan),
  // disable for now (downgrade flow)
  if (plan.name === "Free") return true;

  return false;
};

const getPlanButtonText = (plan: Plan) => {
  if (auth.subscriptionStatus !== "ready")
    return auth.subscriptionStatus === "error"
      ? t("upgrade.plan-unavailable")
      : t("upgrade.checking-plan");
  if (isCurrentPlan(plan)) {
    return t("upgrade.current-plan");
  }

  if (!auth.isLoggedIn) {
    return auth.hasLoginProvider ? t("upgrade.login-to-upgrade") : t("upgrade.login-unavailable");
  }

  return t("upgrade.upgrade-to", { name: plan.name });
};

const handlePlanAction = (plan: Plan) => {
  if (!auth.isLoggedIn) {
    if (auth.hasLoginProvider) {
      auth.displayAuthModal(t("upgrade.login-required"), t("upgrade.login-to-upgrade-message"));
    }
    return;
  }

  upgradeToPlan(plan);
};

const upgradeToPlan = async (plan: Plan) => {
  if (!auth.isAuthTransportReady || auth.subscriptionStatus !== "ready") return;
  error.value = null;
  let requestError: string | undefined;
  const result = await openAsyncUrl(async () => {
    const { data, error: invokeError } = await auth.invokeFunction("checkout", {
      body: { itemIds: [plan.id] },
    });
    const checkoutUrl =
      data && typeof data === "object" && "checkoutURL" in data ? data.checkoutURL : undefined;
    if (invokeError || typeof checkoutUrl !== "string") {
      requestError = invokeError?.message;
      return undefined;
    }
    return checkoutUrl;
  });
  if (result !== "opened") {
    error.value =
      result === "blocked"
        ? t("upgrade.allow-popups-checkout")
        : (requestError ?? t("upgrade.unable-start-checkout"));
  }
};

// Fetch plans when component is mounted
watch(
  () => auth.isAuthTransportReady,
  (ready) => {
    if (ready) void fetchPlansFromPolar();
  },
  { immediate: true },
);

const closeDialog = () => {
  emit("close");
};
</script>

<style lang="scss" scoped>
.upgrade-dialog {
  background: white;
  border-radius: 12px;
}

.loading-state,
.error-state {
  text-align: center;
  padding: 40px 20px;
  color: #666;
}

.error-message {
  color: #ef4444;
  margin-bottom: 16px;
}

.retry-button {
  background-color: #6366f1;
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  transition: background-color 0.2s ease;

  &:hover {
    background-color: #5856eb;
  }
}

.dialog-header {
  text-align: center;
  margin-bottom: 24px;

  h2 {
    font-size: 24px;
    font-weight: 600;
    color: #333;
    margin-bottom: 8px;
  }

  p {
    color: #666;
    font-size: 14px;
  }
}

.plans-container {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.plan-card {
  background: #f8f9fa;
  border: 1px solid #e9ecef;
  border-radius: 8px;
  padding: 16px;
  position: relative;

  &.placeholder {
    opacity: 0.7;
  }

  .plan-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;

    h3 {
      font-size: 16px;
      font-weight: 600;
      color: #333;
    }

    .price {
      font-size: 14px;
      font-weight: 500;
      color: #6366f1;
    }
  }

  .plan-features {
    margin-bottom: 16px;

    ul {
      list-style: none;
      padding: 0;
      margin: 0;

      li {
        font-size: 12px;
        color: #666;
        margin-bottom: 4px;
        padding-left: 16px;
        position: relative;

        &::before {
          content: "•";
          position: absolute;
          left: 0;
          color: #6366f1;
        }
      }
    }
  }

  .plan-button {
    width: 100%;
    padding: 8px 16px;
    background-color: #6366f1;
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
    transition: background-color 0.2s ease;

    &:hover {
      background-color: #5856eb;
    }

    &:disabled {
      background-color: #cbd5e1;
      cursor: not-allowed;
    }
  }
}

.dialog-footer {
  text-align: right;

  .close-button {
    background: none;
    border: 1px solid #d1d5db;
    padding: 8px 16px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    transition: all 0.2s ease;

    &:hover {
      background-color: #f3f4f6;
    }
  }
}
</style>
