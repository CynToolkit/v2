import { useLogger, isSupabaseAvailable, supabase } from "@pipelab/shared";
import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from "@supabase/supabase-js";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { useAPI } from "@renderer/composables/api";
import { uiEnvironment } from "@renderer/composables/ui-runtime";
import { defineStore } from "pinia";
import { computed, readonly, ref, shallowRef, watch } from "vue";
import posthog from "posthog-js";
import { createEventHook } from "@vueuse/core";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { withRequestTimeout } from "@renderer/utils/request-timeout";
import type { BillingSubscription } from "@renderer/types/billing";
import type {
  AuthActionResponseData,
  InFlightSubscription,
  OnAuthChanged,
  OnSubscriptionChanged,
  InvokeFunctionOptions,
  ResetPasswordResult,
} from "./auth.types";
import { i18n } from "../i18n";

export type Subscription = BillingSubscription;

export type SubscriptionStatus = "idle" | "loading" | "ready" | "error";
interface AuthActionResponse {
  data: AuthActionResponseData;
  error: Error | null;
  requiresPlaintextConsent?: boolean;
}

// Define a more comprehensive AuthStateType
export type AuthStateType =
  | "INITIALIZING" // App is checking for existing session
  | "SIGNED_IN"
  | "SIGNED_OUT"
  | "ERROR"
  | "AWAITING_VALIDATION"
  | "LOADING"; // Authentication action in progress

export const useAuth = defineStore("auth", () => {
  const logger = useLogger();
  const user = shallowRef<User>();
  const authState = ref<AuthStateType>("INITIALIZING"); // Start in INITIALIZING state
  const isAuthenticating = ref(false); // Track loading state for auth actions
  const errorMessage = ref<string | null>(); // For storing error messages to display to the user
  const subscriptions = ref<Subscription[]>([]); // Store user subscriptions
  const subscriptionError = ref<string>(); // Store subscription loading errors
  const subscriptionStatus = ref<SubscriptionStatus>("idle");
  const isLoadingSubscriptions = computed(() => subscriptionStatus.value === "loading");
  let subscriptionRequestId = 0;
  let inFlightSubscription: InFlightSubscription | undefined;
  let initPromise: Promise<void> | undefined;
  let authRequestId = 0;
  const { isReady } = useAgentAvailability();
  const isBrowserRuntime = uiEnvironment === "browser";
  const browserClient = isBrowserRuntime
    ? supabase({
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          flowType: "pkce",
        },
      })
    : null;
  const hasLoginProvider = isBrowserRuntime ? browserClient !== null : isSupabaseAvailable();
  const isAuthTransportReady = computed(() =>
    isBrowserRuntime ? hasLoginProvider : isReady.value,
  );

  const callbackUrl = (type?: "recovery") => {
    const origin = typeof window === "undefined" ? "http://localhost" : window.location.origin;
    const url = new URL("/auth/callback", origin);
    if (type) url.searchParams.set("type", type);
    return url.toString();
  };

  const setUser = (nextUser?: User) => {
    const previousId = user.value?.id;
    user.value = nextUser;
    if (previousId !== nextUser?.id) {
      subscriptionRequestId++;
      subscriptions.value = [];
      subscriptionError.value = undefined;
      subscriptionStatus.value = "idle";
    }
  };

  const isAuthModalVisible = ref(false);
  const authModalTitle = ref<string>();
  const authModalSubTitle = ref<string>();

  const onAuthChanged = createEventHook<OnAuthChanged>();
  const onSubscriptionChanged = createEventHook<OnSubscriptionChanged>();

  const api = useAPI();
  if (!isBrowserRuntime)
    api.on("auth:getUser", (data) => {
      if (!isReady.value) return;
      authRequestId++;
      initPromise = undefined;
      // Auth events may carry session-related data. Keep payloads out of logs.
      if (data.type === "end" && data.data.type === "success" && data.data.result.user) {
        setUser(data.data.result.user);
        authState.value = "SIGNED_IN";
        if (isReady.value) void fetchSubscription();
      } else {
        setUser(undefined);
        subscriptions.value = [];
        subscriptionError.value = undefined;
        subscriptionStatus.value = "ready";
        posthog.reset();
        authState.value = "SIGNED_OUT";
      }
    });

  const displayAuthModal = (title?: string, subtitle?: string) => {
    isAuthModalVisible.value = true;
    authModalTitle.value = title;
    authModalSubTitle.value = subtitle;
  };

  const hideAuthModal = () => {
    isAuthModalVisible.value = false;
    authModalTitle.value = undefined;
    authModalSubTitle.value = undefined;
  };

  const setAuthState = (state: AuthStateType) => {
    authState.value = state;
    logger.logger().debug(`[Auth State] Changed to: ${state}`);
  };

  const clearError = () => {
    errorMessage.value = null;
  };

  const billingFunctionError = async (error: unknown) => {
    if (error instanceof FunctionsHttpError) {
      let code: string | undefined;
      const response = error.context instanceof Response ? error.context : undefined;
      if (response) {
        try {
          const body: unknown = await response.clone().json();
          if (
            body &&
            typeof body === "object" &&
            "error" in body &&
            typeof body.error === "string"
          ) {
            code = body.error;
          }
        } catch {
          // Keep the status-based message when the error body is not JSON.
        }
      }

      const messages: Record<string, string> = {
        unauthorized: i18n.global.t("auth.billing-session-expired"),
        origin_not_allowed: i18n.global.t("auth.billing-origin-not-allowed"),
        billing_unavailable: i18n.global.t("auth.billing-not-configured"),
        authentication_unavailable: i18n.global.t("auth.billing-session-check-failed"),
        billing_provider_unavailable: i18n.global.t("auth.billing-provider-unavailable"),
        billing_customer_not_found: i18n.global.t("auth.billing-customer-not-found"),
        invalid_products: i18n.global.t("auth.billing-invalid-products"),
      };
      return new Error(
        messages[code ?? ""] ??
          i18n.global.t("auth.billing-request-status", {
            status: response?.status ?? i18n.global.t("auth.unknown-error"),
          }),
      );
    }
    if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
      return new Error(i18n.global.t("auth.billing-service-unreachable"));
    }
    return error instanceof Error ? error : new Error(i18n.global.t("auth.billing-request-failed"));
  };

  const invokeFunction = async (name: string, options?: InvokeFunctionOptions) => {
    try {
      if (isBrowserRuntime) {
        if (!browserClient) {
          return {
            data: null,
            error: new Error(i18n.global.t("auth.billing-config-missing")),
          };
        }
        const result = await withRequestTimeout(
          browserClient.functions.invoke(name, options),
          i18n.global.t("auth.cloud-request-timeout"),
        );
        return {
          data: result.data,
          error: result.error ? await billingFunctionError(result.error) : null,
        };
      }
      if (!isReady.value)
        return { data: null, error: new Error(i18n.global.t("auth.desktop-agent-not-connected")) };

      const result = await withRequestTimeout(
        api.execute("auth:invoke", { name, options }),
        i18n.global.t("auth.cloud-request-timeout"),
      );
      if (result.type === "error") return { data: null, error: new Error(result.ipcError) };
      const { data, error } = result.result;
      return {
        data,
        error: error
          ? new Error(error.message || i18n.global.t("auth.cloud-request-failed"))
          : null,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : i18n.global.t("auth.cloud-request-failed");
      return { data: null, error: new Error(message) };
    }
  };

  const getCloudAccessToken = async () => {
    if (isBrowserRuntime) {
      if (!browserClient) return null;
      const { data, error } = await browserClient.auth.getSession();
      return error || data.session?.user.is_anonymous ? null : (data.session?.access_token ?? null);
    }
    if (!isReady.value) return null;
    const result = await api.execute("auth:getCloudAccessToken");
    return result.type === "success" ? result.result.accessToken : null;
  };

  const fetchSubscription = async () => {
    const currentUser = user.value;
    if (!currentUser || currentUser.is_anonymous) {
      subscriptions.value = [];
      subscriptionError.value = undefined;
      subscriptionStatus.value = currentUser ? "ready" : "idle";
      onSubscriptionChanged.trigger({ subscriptions: subscriptions.value });
      return;
    }
    if (!isAuthTransportReady.value) return;
    if (!currentUser.email) {
      subscriptionError.value = i18n.global.t("auth.user-email-unavailable");
      subscriptionStatus.value = "error";
      return;
    }
    if (inFlightSubscription?.userId === currentUser.id) return inFlightSubscription.promise;
    if (subscriptionStatus.value === "ready") return;

    const requestId = ++subscriptionRequestId;
    const userId = currentUser.id;
    subscriptionStatus.value = "loading";
    subscriptionError.value = undefined;

    const promise = (async () => {
      try {
        const { data, error } = await invokeFunction("polar-user-plan");
        if (error) throw error;
        if (
          !data ||
          typeof data !== "object" ||
          !("subscriptions" in data) ||
          !Array.isArray(data.subscriptions)
        ) {
          throw new Error(i18n.global.t("auth.invalid-subscriptions-response"));
        }
        if (requestId !== subscriptionRequestId || user.value?.id !== userId) return;
        subscriptions.value = data.subscriptions;
        subscriptionStatus.value = "ready";
      } catch (error) {
        if (requestId !== subscriptionRequestId || user.value?.id !== userId) return;
        subscriptionError.value =
          error instanceof Error ? error.message : i18n.global.t("auth.unknown-error");
        subscriptionStatus.value = "error";
      } finally {
        if (inFlightSubscription?.requestId === requestId) inFlightSubscription = undefined;
        if (requestId === subscriptionRequestId && user.value?.id === userId) {
          onSubscriptionChanged.trigger({ subscriptions: subscriptions.value });
        }
      }
    })();
    inFlightSubscription = { requestId, userId, promise };
    return promise;
  };

  const applyBrowserSession = (session: Session | null) => {
    const nextUser = session?.user;
    setUser(nextUser);
    if (nextUser) {
      authState.value = "SIGNED_IN";
      queueMicrotask(() => void fetchSubscription());
      return;
    }
    subscriptions.value = [];
    subscriptionError.value = undefined;
    subscriptionStatus.value = "ready";
    posthog.reset();
    authState.value = "SIGNED_OUT";
  };

  if (isBrowserRuntime && browserClient) {
    browserClient.auth.onAuthStateChange((event, session) => {
      onAuthChanged.trigger({ event, session });
      if (event !== "INITIAL_SESSION") applyBrowserSession(session);
    });
  }

  // The backend now handles the auth state.
  // We will pull the user state during init and after each action.

  // Initialize auth only after the local agent is ready.
  const init = async () => {
    if (isBrowserRuntime) {
      if (!browserClient) {
        setUser(undefined);
        subscriptions.value = [];
        subscriptionError.value = undefined;
        subscriptionStatus.value = "ready";
        errorMessage.value = i18n.global.t("auth.browser-auth-unavailable");
        authState.value = "ERROR";
        return;
      }
      if (initPromise) return initPromise;
      if (authState.value !== "INITIALIZING" && authState.value !== "ERROR") return;
      setAuthState("LOADING");
      const requestId = ++authRequestId;
      initPromise = (async () => {
        try {
          const { data, error } = await withRequestTimeout(
            browserClient.auth.getSession(),
            i18n.global.t("auth.session-restoration-timeout"),
          );
          if (requestId !== authRequestId) return;
          if (error) throw error;
          applyBrowserSession(data.session);
          clearError();
        } catch {
          if (requestId !== authRequestId) return;
          setUser(undefined);
          authState.value = "ERROR";
          subscriptionStatus.value = "ready";
          errorMessage.value = i18n.global.t("auth.restore-session-failed");
        } finally {
          if (requestId === authRequestId) initPromise = undefined;
        }
      })();
      return initPromise;
    }

    if (!isSupabaseAvailable()) {
      setUser(undefined);
      subscriptions.value = [];
      subscriptionError.value = undefined;
      subscriptionStatus.value = "ready";
      authState.value = "SIGNED_OUT";
      return;
    }

    if (!isReady.value) return;
    if (initPromise) return initPromise;
    if (authState.value !== "INITIALIZING") {
      logger.logger().warn("[Auth] Init called when not in INITIALIZING state. Ignoring.");
      return; // Prevent duplicate init calls
    }
    logger.logger().info("[Auth] Initializing authentication...");
    setAuthState("LOADING"); // Set loading state during init
    const requestId = ++authRequestId;
    initPromise = (async () => {
      try {
        const result = await withRequestTimeout(
          api.execute("auth:getUser"),
          i18n.global.t("auth.session-restoration-timeout"),
        );
        if (requestId !== authRequestId) return;
        if (result.type === "error") throw new Error(result.ipcError);
        if (result.type === "success" && result.result.user) {
          const currentUser = result.result.user;
          logger.logger().info("[Auth] Found existing user during init.");
          setUser(currentUser);
          authState.value = "SIGNED_IN";
          if (isReady.value) void fetchSubscription();
        } else {
          logger.logger().info("[Auth] No user found during init");
          posthog.reset();
          setUser(undefined);
          subscriptions.value = [];
          subscriptionError.value = undefined;
          subscriptionStatus.value = "ready";
          authState.value = "SIGNED_OUT";
        }
      } catch (e) {
        if (requestId !== authRequestId) return;
        logger.logger().error("[Auth] Unexpected error during init:", e);
        authState.value = "ERROR"; // Set error state if init fails unexpectedly
        errorMessage.value = i18n.global.t("auth.auth-initialize-failed");
      } finally {
        if (requestId === authRequestId) initPromise = undefined;
      }
    })();
    return initPromise;
  };

  watch(
    isReady,
    (ready) => {
      if (isBrowserRuntime) {
        if (authState.value === "INITIALIZING") void init();
        return;
      }
      if (!ready) {
        authRequestId++;
        subscriptionRequestId++;
        initPromise = undefined;
        inFlightSubscription = undefined;
        subscriptions.value = [];
        subscriptionError.value = undefined;
        subscriptionStatus.value = "idle";
        isAuthenticating.value = false;
        authState.value = "INITIALIZING";
        return;
      }
      if (authState.value === "INITIALIZING") {
        void init();
      } else if (user.value && subscriptionStatus.value !== "ready") {
        void fetchSubscription();
      }
    },
    { immediate: true },
  );

  const login = async (
    email: string,
    pwd: string,
    allowPlaintextSession = false,
  ): Promise<AuthActionResponse> => {
    const requestId = ++authRequestId;
    initPromise = undefined;
    isAuthenticating.value = true;
    setAuthState("LOADING");
    clearError();
    try {
      let result: AuthActionResponse;
      if (isBrowserRuntime) {
        if (!browserClient) throw new Error(i18n.global.t("auth.browser-auth-not-configured"));
        result = await withRequestTimeout(
          browserClient.auth.signInWithPassword({ email, password: pwd }),
          i18n.global.t("auth.sign-in-timeout"),
        );
      } else {
        const response = await withRequestTimeout(
          api.execute("auth:signInWithPassword", {
            email,
            password: pwd,
            ...(allowPlaintextSession && { allowPlaintextSession }),
          }),
          i18n.global.t("auth.sign-in-timeout"),
        );
        result =
          response.type === "success"
            ? {
                data: { user: response.result.data.user, session: null },
                error: response.result.error,
                requiresPlaintextConsent: response.result.requiresPlaintextConsent,
              }
            : {
                data: { user: null, session: null },
                error: new Error(response.ipcError || i18n.global.t("auth.sign-in-failed")),
              };
      }
      if (requestId !== authRequestId) {
        return result;
      }

      if (result.requiresPlaintextConsent) {
        setAuthState(user.value ? "SIGNED_IN" : "SIGNED_OUT");
      } else if (result.error) {
        setAuthState("ERROR");
        errorMessage.value = result.error.message || i18n.global.t("auth.sign-in-details-failed");
      } else {
        if (isBrowserRuntime) {
          applyBrowserSession(result.data.session);
        } else {
          setUser(result.data.user ?? undefined);
          authState.value = result.data.user ? "SIGNED_IN" : "SIGNED_OUT";
          if (result.data.user) void fetchSubscription();
        }
      }
      return result;
    } catch (error) {
      if (requestId === authRequestId) {
        setAuthState("ERROR");
        errorMessage.value =
          error instanceof Error && /timed out/i.test(error.message)
            ? error.message
            : i18n.global.t("auth.unable-sign-in");
      }
      return {
        data: { user: null, session: null },
        error: error instanceof Error ? error : new Error(i18n.global.t("auth.sign-in-failed")),
      };
    } finally {
      isAuthenticating.value = false;
    }
  };

  const register = async (
    email: string,
    pwd: string,
    allowPlaintextSession = false,
  ): Promise<AuthActionResponse> => {
    const requestId = ++authRequestId;
    initPromise = undefined;
    isAuthenticating.value = true;
    setAuthState("LOADING");
    clearError();
    try {
      let result: AuthActionResponse;
      if (isBrowserRuntime) {
        if (!browserClient) throw new Error(i18n.global.t("auth.browser-auth-not-configured"));
        result = await withRequestTimeout(
          browserClient.auth.signUp({
            email,
            password: pwd,
            options: { emailRedirectTo: callbackUrl() },
          }),
          i18n.global.t("auth.registration-timeout"),
        );
      } else {
        const response = await withRequestTimeout(
          api.execute("auth:signUp", {
            email,
            password: pwd,
            ...(allowPlaintextSession && { allowPlaintextSession }),
          }),
          i18n.global.t("auth.registration-timeout"),
        );
        result =
          response.type === "success"
            ? {
                data: { user: response.result.data.user, session: null },
                error: response.result.error,
                requiresPlaintextConsent: response.result.requiresPlaintextConsent,
              }
            : {
                data: { user: null, session: null },
                error: new Error(response.ipcError || i18n.global.t("auth.registration-failed")),
              };
      }

      if (requestId !== authRequestId) return result;
      if (result.requiresPlaintextConsent) {
        setAuthState(user.value ? "SIGNED_IN" : "SIGNED_OUT");
      } else if (result.error) {
        setAuthState("ERROR");
        errorMessage.value = result.error.message || i18n.global.t("auth.registration-failed");
      } else {
        if (isBrowserRuntime && result.data.session) {
          applyBrowserSession(result.data.session);
        } else {
          setAuthState("AWAITING_VALIDATION");
        }
      }
      return result;
    } catch {
      if (requestId === authRequestId) {
        setAuthState("ERROR");
        errorMessage.value = i18n.global.t("auth.unable-register");
      }
      return {
        data: { user: null, session: null },
        error: new Error(i18n.global.t("auth.registration-failed")),
      };
    } finally {
      isAuthenticating.value = false;
    }
  };

  const logout = async (): Promise<void> => {
    const requestId = ++authRequestId;
    initPromise = undefined;
    isAuthenticating.value = true; // Indicate loading during logout if needed
    setAuthState("LOADING"); // Optionally set authState to loading during logout
    clearError();
    try {
      if (isBrowserRuntime) {
        if (!browserClient) throw new Error(i18n.global.t("auth.browser-auth-not-configured"));
        const { error } = await withRequestTimeout(
          browserClient.auth.signOut({ scope: "local" }),
          i18n.global.t("auth.sign-out-timeout"),
        );
        if (error) throw error;
      } else {
        const result = await withRequestTimeout(
          api.execute("auth:signOut"),
          i18n.global.t("auth.sign-out-timeout"),
        );
        if (result.type === "error")
          throw new Error(result.ipcError || i18n.global.t("auth.sign-out-failed"));
      }
      if (requestId !== authRequestId) return;
      logger.logger().info("[Auth] Signed out.");
      user.value = undefined;
      posthog.reset();
      setAuthState("SIGNED_OUT");
      subscriptions.value = [];
      subscriptionError.value = undefined;
      subscriptionStatus.value = "ready";
      subscriptionRequestId++;
    } catch {
      if (requestId !== authRequestId) return;
      setAuthState("ERROR");
      errorMessage.value = i18n.global.t("auth.logout-failed");
    } finally {
      isAuthenticating.value = false;
    }
  };

  const resetPassword = async (email: string): Promise<ResetPasswordResult> => {
    authRequestId++;
    initPromise = undefined;
    isAuthenticating.value = true;
    setAuthState("LOADING");
    clearError();
    try {
      let error: Error | null;
      if (isBrowserRuntime) {
        if (!browserClient) throw new Error(i18n.global.t("auth.browser-auth-not-configured"));
        const result = await withRequestTimeout(
          browserClient.auth.resetPasswordForEmail(email, {
            redirectTo: callbackUrl("recovery"),
          }),
          i18n.global.t("auth.password-reset-timeout"),
        );
        error = result.error;
      } else {
        const result = await withRequestTimeout(
          api.execute("auth:resetPasswordForEmail", { email }),
          i18n.global.t("auth.password-reset-timeout"),
        );
        if (result.type === "error")
          throw new Error(result.ipcError || i18n.global.t("auth.reset-request-failed"));
        error = result.result.error;
      }
      if (error) {
        setAuthState("ERROR");
        errorMessage.value = error.message || i18n.global.t("auth.failed-send-reset-email");
        return { error };
      } else {
        setAuthState("SIGNED_OUT"); // Reset to signed out state
        return { error: null };
      }
    } catch {
      setAuthState("ERROR");
      errorMessage.value = i18n.global.t("auth.unable-send-reset-email");
      return { error: new Error(i18n.global.t("auth.password-reset-failed")) };
    } finally {
      isAuthenticating.value = false;
    }
  };

  const updatePassword = async (password: string): Promise<ResetPasswordResult> => {
    if (!isBrowserRuntime || !browserClient) {
      return { error: new Error(i18n.global.t("auth.password-recovery-unavailable")) };
    }
    isAuthenticating.value = true;
    setAuthState("LOADING");
    clearError();
    try {
      const { data, error } = await withRequestTimeout(
        browserClient.auth.updateUser({ password }),
        i18n.global.t("auth.password-update-timeout"),
      );
      if (error) {
        setAuthState("ERROR");
        errorMessage.value = error.message || i18n.global.t("auth.unable-update-password");
        return { error };
      }
      if (data.user) setUser(data.user);
      authState.value = "SIGNED_IN";
      return { error: null };
    } catch {
      setAuthState("ERROR");
      errorMessage.value = i18n.global.t("auth.unable-update-password-retry");
      return { error: new Error(i18n.global.t("auth.password-update-failed")) };
    } finally {
      isAuthenticating.value = false;
    }
  };

  /**
   * Completes an emailed link. Browser-initiated links carry a PKCE `code`; links requested
   * from Desktop use the implicit flow and carry the session tokens instead.
   */
  const completeAuthCallback = async (
    credentials: string | { accessToken: string; refreshToken: string },
  ): Promise<ResetPasswordResult> => {
    if (!isBrowserRuntime || !browserClient) {
      return { error: new Error(i18n.global.t("auth.browser-auth-unavailable-runtime")) };
    }
    const requestId = ++authRequestId;
    initPromise = undefined;
    isAuthenticating.value = true;
    setAuthState("LOADING");
    clearError();
    let callbackEvent: AuthChangeEvent | undefined;
    const { data } = browserClient.auth.onAuthStateChange((event) => {
      callbackEvent = event;
    });
    try {
      const { data, error } = await withRequestTimeout(
        typeof credentials === "string"
          ? browserClient.auth.exchangeCodeForSession(credentials)
          : browserClient.auth.setSession({
              access_token: credentials.accessToken,
              refresh_token: credentials.refreshToken,
            }),
        i18n.global.t("auth.account-link-verification-timeout"),
      );
      if (requestId !== authRequestId)
        return { error: new Error(i18n.global.t("auth.account-link-cancelled")) };
      if (error) throw error;
      // The exchange emits SIGNED_IN for verification links and PASSWORD_RECOVERY for
      // recovery links; the callback route uses the URL type to choose its UI.
      const verifiedEvents: AuthChangeEvent[] = ["SIGNED_IN", "PASSWORD_RECOVERY"];
      if (
        !data.session ||
        !data.user ||
        !callbackEvent ||
        !verifiedEvents.includes(callbackEvent)
      ) {
        throw new Error(i18n.global.t("auth.account-link-unverified"));
      }
      applyBrowserSession(data.session);
      return { error: null };
    } catch {
      if (requestId === authRequestId) {
        authState.value = "ERROR";
        errorMessage.value = i18n.global.t("auth.account-link-invalid");
      }
      return { error: new Error(i18n.global.t("auth.account-link-unverified")) };
    } finally {
      data.subscription.unsubscribe();
      if (requestId === authRequestId) isAuthenticating.value = false;
    }
  };

  const isLoggedIn = computed(() => authState.value === "SIGNED_IN");

  const benefits = {
    "cloud-save": "16955d3e-3e0f-4574-9093-87a32edf237c",
  };

  const devOverrides = ref<Record<string, string>>({});

  const loadDevOverrides = () => {
    if (process.env.NODE_ENV === "development") {
      const stored = localStorage.getItem("dev-benefits-overrides");
      if (stored) {
        devOverrides.value = JSON.parse(stored);
      }
    }
  };

  const saveDevOverrides = () => {
    if (process.env.NODE_ENV === "development") {
      localStorage.setItem("dev-benefits-overrides", JSON.stringify(devOverrides.value));
    }
  };

  const setDevOverride = (benefit: string, value: string) => {
    devOverrides.value[benefit] = value;
    saveDevOverrides();
  };

  const getActualBenefit = (benefit: keyof typeof benefits) => {
    // Check subscriptions for actual status
    return subscriptions.value.some((subscription) => {
      const productBenefits = subscription.product?.benefits;
      return (
        Array.isArray(productBenefits) &&
        productBenefits.some((productBenefit) => productBenefit?.id === benefits[benefit])
      );
    });
  };

  const hasBenefit = (benefit: keyof typeof benefits) => {
    // Check dev overrides in development mode
    if (process.env.NODE_ENV === "development") {
      const override = devOverrides.value[benefit];
      if (override !== undefined) {
        switch (override) {
          case "force-on":
            return true;
          case "force-off":
            return false;
          case "actual":
          default:
            // Fall through to actual check
            break;
        }
      }
    }

    // Default behavior: check subscriptions
    const actual = getActualBenefit(benefit);
    return actual;
  };

  // Load overrides on store creation
  loadDevOverrides();

  const hasCloudSaveBenefit = computed(() => hasBenefit("cloud-save"));

  return {
    user,
    authState,
    isLoggedIn,
    isAuthenticating,
    hasLoginProvider,
    isAuthTransportReady,
    errorMessage,
    subscriptions: readonly(subscriptions),
    subscriptionError: readonly(subscriptionError),
    isLoadingSubscriptions,
    subscriptionStatus: readonly(subscriptionStatus),
    hasBenefit,
    getActualBenefit,
    devOverrides: readonly(devOverrides),
    setDevOverride,

    clearError,
    init, // Keep init for explicit re-initialization if needed, though generally called once on app start.
    login,
    register,
    logout,
    resetPassword,
    updatePassword,
    completeAuthCallback,
    fetchSubscription,
    invokeFunction,
    getCloudAccessToken,

    displayAuthModal,
    hideAuthModal,
    isAuthModalVisible,
    authModalTitle,
    authModalSubTitle,

    hasCloudSaveBenefit,

    onAuthChanged: onAuthChanged.on,
    onSubscriptionChanged: onSubscriptionChanged.on,
  };
});
