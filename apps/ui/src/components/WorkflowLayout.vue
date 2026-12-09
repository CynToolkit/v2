<template>
  <div class="workflow-shell pl-workflow">
    <header class="workflow-header">
      <div class="workflow-titlebar">
        <div class="workflow-identity">
          <div class="workflow-icon"><i class="mdi mdi-rocket-launch-outline" /></div>
          <div class="workflow-heading">
            <h1 v-if="title">{{ title }}</h1>
            <h1
              v-else
              class="title-skeleton"
              :aria-label="$t('workflow-layout.loading-workflow')"
            />
          </div>
        </div>
        <div ref="actionsEl" class="workflow-actions" />
      </div>
    </header>

    <div ref="nav" class="workflow-nav-bar">
      <Tabs :value="active" scrollable>
        <TabList :pt="{ content: { 'aria-label': $t('workflow-layout.navigation') } }">
          <Tab
            v-for="tab in tabs"
            :key="tab.id"
            v-slot="{ class: tabClass, a11yAttrs }"
            :value="tab.id"
            as-child
          >
            <RouterLink v-slot="{ href, navigate }" :to="tab.to" custom>
              <a
                v-tour="`tab-${tab.id}`"
                v-bind="{ ...a11yAttrs, onKeydown: undefined }"
                :id="`${tabPanelId}-${tab.id}`"
                :class="[
                  tabClass,
                  'workflow-tab',
                  { 'workflow-settings-tab': tab.id === 'settings' },
                ]"
                :href="href"
                :aria-controls="tabPanelId"
                :aria-current="active === tab.id ? 'page' : undefined"
                :aria-label="tab.id === 'settings' ? tab.label : undefined"
                v-tooltip.bottom="tab.id === 'settings' ? tab.label : undefined"
                @click="navigate"
                @keydown="onTabKeydown($event, a11yAttrs.onKeydown)"
              >
                <i :class="tab.icon" aria-hidden="true" />
                <span v-if="tab.id !== 'settings'">{{ tab.label }}</span>
              </a>
            </RouterLink>
          </Tab>
        </TabList>
      </Tabs>
    </div>

    <div :id="tabPanelId" role="tabpanel" :aria-labelledby="`${tabPanelId}-${active}`" tabindex="0">
      <RouterView v-slot="{ Component, route: current }">
        <!-- Tabs stay mounted, so switching is instant and keeps scroll and open rows. They are
             cached per workflow, and each page refreshes itself when shown again. A run's page is
             not cached: it follows a live run. -->
        <KeepAlive :max="12" exclude="run-detail">
          <component
            :is="Component"
            :key="`${projectId}/${flowId}/${String(current.name)}`"
            class="tab-content"
          />
        </KeepAlive>
      </RouterView>
    </div>
  </div>
</template>

<script setup lang="ts">
import { vTour } from "@renderer/tour";
import { computed, nextTick, onMounted, onUnmounted, ref, watch, provide, useId } from "vue";
import Tabs from "primevue/tabs";
import TabList from "primevue/tablist";
import Tab from "primevue/tab";
import { onBeforeRouteLeave, RouterLink, RouterView, useRoute } from "vue-router";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { workflowActionsKey } from "../composables/workflow-header-state";
import { provideWorkflowDocument } from "../composables/useWorkflowDocument";
import { useI18n } from "vue-i18n";
import { preloadPlanLayout } from "../pages/workflow-plan-graph";

type TabId = "configuration" | "builds" | "plan" | "runs" | "settings";

const actionsEl = ref<HTMLElement>();
provide(workflowActionsKey, actionsEl);

const route = useRoute();
const { t } = useI18n();
const agent = useAgentAvailability();
const flowId = computed(() => String(route.params.flowId));
const projectId = computed(() => String(route.params.projectId));
const basePath = computed(() => `/workflows/${flowId.value}/${projectId.value}`);

const ROUTE_TAB: Record<string, TabId> = {
  Workflow: "configuration",
  WorkflowBuilds: "builds",
  WorkflowPlan: "plan",
  WorkflowRuns: "runs",
  WorkflowRunDetail: "runs",
  // Artifacts belong to runs, so they share the Runs tab.
  WorkflowArtifacts: "runs",
  WorkflowSettings: "settings",
};
const active = computed(() => ROUTE_TAB[String(route.name)] ?? "configuration");
const tabPanelId = useId();
const nav = ref<HTMLElement>();

const onTabKeydown = (event: KeyboardEvent, focusTab: (event: KeyboardEvent) => void) => {
  // The actual URL controls selection. Leave Enter to the link and give Space the same action.
  if (event.key === "Enter") return;
  if (event.key === " ") {
    event.preventDefault();
    if (event.currentTarget instanceof HTMLAnchorElement) event.currentTarget.click();
    return;
  }
  focusTab(event);
};

const key = computed(() => `${projectId.value}/${flowId.value}`);

// The workflow is loaded, planned and saved here once, and shared with every tab.
const workflowDoc = provideWorkflowDocument({ flowId, projectId });
// The previous workflow stays in the document until the next one has loaded.
const current = computed(() =>
  workflowDoc.flow.value?.id === flowId.value ? workflowDoc.flow.value : undefined,
);
const title = computed(() => current.value?.name);
const tabs = computed(() => [
  {
    id: "configuration" as const,
    label: t("workflow-layout.configuration"),
    icon: "mdi mdi-tune-variant",
    to: basePath.value,
  },
  {
    id: "builds" as const,
    label: t("workflow-layout.builds"),
    icon: "mdi mdi-hammer-wrench",
    to: `${basePath.value}/builds`,
  },
  {
    id: "plan" as const,
    label: t("workflow-layout.plan"),
    icon: "mdi mdi-graph-outline",
    to: `${basePath.value}/plan`,
  },
  {
    id: "runs" as const,
    label: t("workflow-layout.runs"),
    icon: "mdi mdi-history",
    to: `${basePath.value}/runs`,
  },
  {
    id: "settings" as const,
    label: t("workflow-layout.settings"),
    icon: "mdi mdi-cog-outline",
    to: `${basePath.value}/settings`,
  },
]);

watch(
  [() => agent.isReady.value, flowId, projectId],
  async () => {
    const { ok, hydrated } = await workflowDoc.load();
    // Kept drafts already have a plan scheduled; a freshly loaded workflow needs one.
    if (ok && hydrated) await workflowDoc.refreshPlan();
  },
  { immediate: true },
);

// Leaving the workflow (not just switching tabs) saves what is pending; if it cannot, stay.
onBeforeRouteLeave(async () => {
  try {
    await workflowDoc.flush();
    return true;
  } catch {
    return false;
  }
});
const warnBeforeUnload = (event: BeforeUnloadEvent) => {
  if (workflowDoc.hasUnsaved.value) event.preventDefault();
};
onMounted(() => window.addEventListener("beforeunload", warnBeforeUnload));
onUnmounted(() => window.removeEventListener("beforeunload", warnBeforeUnload));

// All tabs share one scroll container, so a shorter tab would reset the position of a taller one.
// Remember it per tab and put it back when the tab is shown again.
const scrollByTab = new Map<string, number>();
const scroller = () => nav.value?.closest<HTMLElement>(".layout-content") ?? undefined;
watch(
  () => String(route.name),
  async (to, from) => {
    const element = scroller();
    if (!element) return;
    scrollByTab.set(`${key.value}/${from}`, element.scrollTop);
    await nextTick();
    element.scrollTop = scrollByTab.get(`${key.value}/${to}`) ?? 0;
  },
  { flush: "pre" },
);

// Warm the other tabs once the page is idle, so a first visit does not wait on a download
// (or, under the dev server, on a compile).
const warmTabs = () =>
  void Promise.allSettled([
    import("../pages/release-flow.vue"),
    import("../pages/workflow-builds.vue"),
    import("../pages/workflow-plan.vue"),
    import("../pages/workflow-runs.vue"),
    import("../pages/workflow-settings.vue"),
    preloadPlanLayout(),
  ]);
onMounted(() => {
  if ("requestIdleCallback" in window) window.requestIdleCallback(warmTabs, { timeout: 3000 });
  else setTimeout(warmTabs, 1500);
});
</script>

<style scoped>
.workflow-shell {
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: 20px clamp(16px, 3vw, 40px) 64px;
  box-sizing: border-box;
}
.workflow-header {
  display: grid;
  gap: 14px;
  margin-bottom: 28px;
}
.workflow-titlebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px 24px;
  flex-wrap: wrap;
}
.workflow-identity {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}
.workflow-icon {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: 0 0 auto;
  color: var(--pl-accent);
  background: linear-gradient(
    145deg,
    var(--pl-sunken),
    color-mix(in srgb, var(--p-text-color) 7%, var(--p-content-background))
  );
  border: 1px solid var(--pl-border);
  border-radius: 12px;
  box-shadow: var(--pl-shadow-xs);
  font-size: 22px;
}
.workflow-heading {
  min-width: 0;
}
.workflow-heading h1 {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
}
.workflow-heading p {
  margin: 3px 0 0;
  color: var(--pl-muted);
  font-size: 0.84rem;
}
.workflow-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px 12px;
}
.workflow-header {
  margin-bottom: 0;
}
.workflow-nav-bar {
  position: sticky;
  top: 0;
  z-index: 6;
  margin: 14px 0 28px;
  min-width: 0;

  --p-tabs-tablist-background: var(--pl-page);
  --p-tabs-tablist-border-color: var(--pl-border);
  --p-tabs-tablist-border-width: 0 0 1px;
  --p-tabs-nav-button-background: var(--pl-page);
  --p-tabs-tab-padding: 10px 14px;
  --p-tabs-tab-gap: 8px;
  --p-tabs-tab-font-size: 0.86rem;
  --p-tabs-tab-border-width: 0;
  --p-tabs-tab-margin: 0;
  --p-tabs-tab-background: transparent;
  --p-tabs-tab-color: var(--pl-muted);
  --p-tabs-tab-hover-background: var(--pl-hover);
  --p-tabs-tab-hover-color: var(--p-text-color);
  --p-tabs-tab-active-background: transparent;
  --p-tabs-tab-active-color: var(--p-text-color);
  --p-tabs-tab-focus-ring-color: var(--pl-focus);
  --p-tabs-tab-focus-ring-offset: -2px;
  --p-tabs-active-bar-background: var(--pl-accent);
  --p-tabs-active-bar-bottom: 0;
  --p-tabs-active-bar-height: 2px;
}

.workflow-tab {
  display: inline-flex;
  align-items: center;
  border-radius: var(--pl-radius-sm) var(--pl-radius-sm) 0 0;
  text-decoration: none;
  white-space: nowrap;
}

.workflow-tab i {
  font-size: 1.05rem;
}

.workflow-settings-tab {
  margin-inline-start: auto;
}
.title-skeleton {
  width: 160px;
  height: 1.5rem;
  border-radius: 8px;
  background: var(--pl-sunken);
  animation: title-pulse 1.2s ease-in-out infinite;
}
@keyframes title-pulse {
  50% {
    opacity: 0.5;
  }
}
/* Reserve the scrollbar's width on workflow pages, so it appearing as content loads cannot
   shift the layout sideways. */
:global(.layout-content:has(.workflow-shell)) {
  scrollbar-gutter: stable;
}
@media (prefers-reduced-motion: reduce) {
  .workflow-nav-bar {
    --p-tabs-transition-duration: 0s;
  }
  .title-skeleton {
    animation: none;
  }
}
@media (max-width: 640px) {
  .workflow-shell {
    padding: 14px 14px 40px;
  }
  .workflow-titlebar {
    align-items: flex-start;
  }
  .workflow-actions {
    justify-content: flex-start;
  }
  .workflow-nav-bar {
    --p-tabs-tab-padding: 10px;
  }
}
</style>
