import type { VNode } from "vue";

// PrimeVue 5 passes these attributes to its asChild slot at runtime.
declare module "primevue/tab" {
  interface TabSlots {
    default(props: {
      class: string;
      a11yAttrs: Record<string, unknown> & { onKeydown: (event: KeyboardEvent) => void };
    }): VNode[];
  }
}
