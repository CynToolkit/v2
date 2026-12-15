import ConfirmationEventBus from "primevue/confirmationeventbus";
import { i18n } from "../i18n";

/**
 * Asks whether connection values may be saved readable, because the system credential store is
 * unavailable. Shown by the app's ConfirmDialog, so it works from any store or composable.
 */
export const confirmPlaintextConnections = (): Promise<boolean> =>
  new Promise((resolve) => {
    const { t } = i18n.global;
    ConfirmationEventBus.emit("confirm", {
      header: t("connections.save-plaintext-header"),
      message: t("connections.save-plaintext-message"),
      icon: "pi pi-exclamation-triangle",
      rejectLabel: t("base.cancel"),
      acceptLabel: t("connections.save-plaintext-accept"),
      acceptClass: "p-button-danger",
      defaultFocus: "reject",
      accept: () => resolve(true),
      reject: () => resolve(false),
      onHide: () => resolve(false),
    });
  });
