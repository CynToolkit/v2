import { ref, watch, onScopeDispose } from "vue";
import type { ConnectionDiscoverInput, ReleaseFieldOption } from "@pipelab/shared";
import { useAPI } from "./api";

export interface ConnectionDiscoveryNotice {
  /** `not-configured`: the connection has no credential for it. `failed`: the lookup went wrong. */
  kind: "not-configured" | "failed";
  reason: string;
}

const DEBOUNCE_MS = 400;

/**
 * Choices a connection can offer for the fields of the open dialog (games, depots, branches),
 * fetched by the backend and refreshed when the connection or `scope` changes. It is only a
 * convenience: any failure leaves `options` empty and the fields stay free text.
 *
 * `request` returns nothing when there is nothing to ask, such as no connection chosen yet.
 */
export const useConnectionDiscovery = (request: () => ConnectionDiscoverInput | undefined) => {
  const api = useAPI();
  const options = ref<Record<string, ReleaseFieldOption[]>>({});
  const notice = ref<ConnectionDiscoveryNotice>();
  const loading = ref(false);
  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const reset = () => {
    options.value = {};
    notice.value = undefined;
    loading.value = false;
  };

  const run = async () => {
    const current = request();
    const id = ++latest;
    if (!current) return reset();
    loading.value = true;
    try {
      const response = await api.execute("connection:discover", current);
      if (id !== latest) return;
      if (response.type === "error") {
        options.value = {};
        notice.value = { kind: "failed", reason: response.ipcError };
      } else if (response.result.status === "unavailable") {
        options.value = {};
        notice.value = { kind: response.result.kind, reason: response.result.reason };
      } else {
        options.value = response.result.options;
        notice.value = undefined;
      }
    } catch (cause) {
      if (id !== latest) return;
      options.value = {};
      notice.value = {
        kind: "failed",
        reason: cause instanceof Error ? cause.message : String(cause),
      };
    } finally {
      if (id === latest) loading.value = false;
    }
  };

  watch(
    // The request holds the connection's secret, so it is only compared, never stored or shown.
    () => JSON.stringify(request() ?? null),
    () => {
      clearTimeout(timer);
      if (!request()) return void run();
      loading.value = true;
      timer = setTimeout(() => void run(), DEBOUNCE_MS);
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    clearTimeout(timer);
    latest++;
  });

  /** Asks again now, for a Retry after a failure. */
  const reload = () => {
    clearTimeout(timer);
    return run();
  };

  return { options, notice, loading, reload };
};
