// The bus the app's ConfirmDialog listens to; PrimeVue ships it without types.
declare module "primevue/confirmationeventbus" {
  const ConfirmationEventBus: { emit(event: "confirm", options: Record<string, unknown>): void };
  export default ConfirmationEventBus;
}
