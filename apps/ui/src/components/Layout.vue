<template>
  <div class="layout-shell" :class="{ 'sidebar-collapsed': isSidebarCollapsed }">
    <!-- Sidebar -->
    <aside id="app-sidebar" class="sidebar">
      <!-- Logo area -->
      <div class="sidebar-header">
        <div v-show="!isSidebarCollapsed" class="sidebar-logo-area">
          <img v-if="!isElectron" src="/icon.png" alt="Pipelab" class="sidebar-logo" />
          <span class="sidebar-brand">Pipelab</span>
        </div>
        <button
          v-tooltip.right="isSidebarCollapsed ? $t('home.expand-sidebar') : undefined"
          class="sidebar-collapse-btn"
          :aria-label="isSidebarCollapsed ? $t('home.expand-sidebar') : $t('home.collapse-sidebar')"
          :aria-expanded="!isSidebarCollapsed"
          aria-controls="app-sidebar"
          @click="toggleSidebar"
        >
          <i class="mdi" :class="isSidebarCollapsed ? 'mdi-menu' : 'mdi-chevron-left'" />
        </button>
      </div>

      <!-- Project context stays available across every route. -->
      <section v-tour="'project-selector'" class="sidebar-project" :aria-label="$t('home.project')">
        <label
          v-show="!isSidebarCollapsed"
          for="sidebar-project-select-input"
          class="project-label"
        >
          {{ $t("home.project") }}
        </label>
        <div class="project-controls">
          <Select
            id="sidebar-project-select"
            inputId="sidebar-project-select-input"
            :model-value="selectedProjectId"
            :options="projects"
            option-label="name"
            option-value="id"
            :placeholder="$t('home.choose-project')"
            :aria-label="
              activeProject
                ? $t('home.select-project-named', { name: activeProject.name })
                : $t('home.select-project')
            "
            :disabled="!filesReady || projects.length === 0"
            :title="activeProject?.name || $t('home.choose-project')"
            class="sidebar-project-select"
            @update:model-value="selectProject"
          >
            <template #value="slotProps">
              <span v-if="activeProject" class="project-select-value">
                <span class="project-initial" aria-hidden="true">
                  {{ activeProject.name.slice(0, 1).toUpperCase() }}
                </span>
                <span v-if="!isSidebarCollapsed" class="project-name">{{
                  activeProject.name
                }}</span>
              </span>
              <span v-else>{{ slotProps.placeholder }}</span>
            </template>
            <template #option="{ option, selected }">
              <span class="project-option">
                <span class="project-initial" aria-hidden="true">
                  {{ option.name.slice(0, 1).toUpperCase() }}
                </span>
                <span class="project-name">{{ option.name }}</span>
                <template v-if="selected">
                  <button
                    type="button"
                    class="project-action"
                    :aria-label="$t('home.rename-project')"
                    v-tooltip.top="$t('home.rename-project')"
                    :disabled="!filesReady || !isReady"
                    @click.stop="openRenameProject"
                  >
                    <i class="mdi mdi-pencil-outline" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="project-action"
                    :aria-label="$t('home.delete-project')"
                    v-tooltip.top="$t('home.delete-project')"
                    :disabled="!filesReady || !isReady || projects.length <= 1"
                    @click.stop="deleteActiveProject"
                  >
                    <i class="mdi mdi-trash-can-outline" aria-hidden="true" />
                  </button>
                </template>
              </span>
            </template>
            <template #footer>
              <button
                type="button"
                class="project-new-btn"
                :disabled="!filesReady || !isReady"
                @click="openNewProject"
              >
                <i class="mdi mdi-plus" aria-hidden="true" />
                {{ $t("home.new-project") }}
              </button>
            </template>
          </Select>
        </div>
        <small v-if="!filesReady && fileStore.status === 'error'" class="project-load-error">
          {{ $t("home.projects-unavailable") }}
          <button type="button" @click="loadProjects">
            {{ $t("home.retry") }}
          </button>
        </small>
      </section>

      <!-- Navigation -->
      <nav
        v-tour="'sidebar-nav'"
        id="sidebar-nav"
        ref="sidebarNav"
        class="sidebar-nav"
        :aria-label="$t('home.main-navigation')"
        @pointerover="preloadSidebarLink($event.target)"
        @focusin="preloadSidebarLink($event.target)"
      >
        <router-link
          v-tour="'nav-dashboard'"
          to="/dashboard"
          class="sidebar-nav-item"
          :aria-label="$t('headers.dashboard')"
          :class="{ active: route.path === '/dashboard' }"
          :aria-current="route.path === '/dashboard' ? 'page' : undefined"
          v-tooltip.right="isSidebarCollapsed ? $t('headers.dashboard') : undefined"
        >
          <i class="mdi mdi-view-dashboard-outline nav-icon" aria-hidden="true" />
          <span v-show="!isSidebarCollapsed" class="nav-label">{{ $t("headers.dashboard") }}</span>
        </router-link>

        <router-link
          v-tour="'nav-workflows'"
          to="/workflows"
          class="sidebar-nav-item"
          :aria-label="$t('home.workflows')"
          :class="{ active: isWorkflowsRoute }"
          :aria-current="isWorkflowsRoute ? 'page' : undefined"
          v-tooltip.right="isSidebarCollapsed ? $t('home.workflows') : undefined"
        >
          <i class="mdi mdi-rocket-launch-outline nav-icon" aria-hidden="true" />
          <span v-show="!isSidebarCollapsed" class="nav-label">{{ $t("home.workflows") }}</span>
        </router-link>

        <router-link
          v-tour="'nav-connections'"
          to="/connections"
          class="sidebar-nav-item"
          :aria-label="$t('home.connections')"
          :class="{ active: route.name === 'Connections' }"
          :aria-current="route.name === 'Connections' ? 'page' : undefined"
          v-tooltip.right="isSidebarCollapsed ? $t('home.connections') : undefined"
        >
          <i class="mdi mdi-link-variant nav-icon" aria-hidden="true" />
          <span v-show="!isSidebarCollapsed" class="nav-label">{{ $t("home.connections") }}</span>
        </router-link>

        <router-link
          to="/cloud-files"
          class="sidebar-nav-item"
          :aria-label="$t('home.cloud-files')"
          :class="{ active: route.path === '/cloud-files' }"
          :aria-current="route.path === '/cloud-files' ? 'page' : undefined"
          v-tooltip.right="isSidebarCollapsed ? $t('home.cloud-files') : undefined"
        >
          <i class="mdi mdi-cloud-outline nav-icon" aria-hidden="true" />
          <span v-show="!isSidebarCollapsed" class="nav-label">{{ $t("home.cloud-files") }}</span>
        </router-link>

        <router-link
          to="/project-settings"
          class="sidebar-nav-item"
          :aria-label="$t('home.project-settings')"
          :class="{ active: route.name === 'ProjectSettings' }"
          :aria-current="route.name === 'ProjectSettings' ? 'page' : undefined"
          v-tooltip.right="
            integrationNeeds.missing.value.length
              ? $t('project-integrations.attention')
              : isSidebarCollapsed
                ? $t('home.project-settings')
                : undefined
          "
        >
          <i class="mdi mdi-tune-variant nav-icon" aria-hidden="true" />
          <span v-show="!isSidebarCollapsed" class="nav-label">{{
            $t("home.project-settings")
          }}</span>
          <span
            v-if="integrationNeeds.missing.value.length"
            class="nav-attention-dot"
            role="img"
            :aria-label="$t('project-integrations.attention')"
          />
        </router-link>
      </nav>

      <!-- Spacer -->
      <div class="sidebar-spacer" />

      <!-- Status section -->
      <div class="sidebar-status">
        <!-- Connection status -->
        <div
          v-if="!isElectron || !isReady"
          class="sidebar-status-item"
          :class="[connectionState, { 'is-actionable': canPairFromStatus }]"
          :role="canPairFromStatus ? 'button' : undefined"
          :tabindex="canPairFromStatus ? 0 : undefined"
          v-tooltip.right="isSidebarCollapsed ? connectionText : undefined"
          @click="canPairFromStatus && (pairingDialogVisible = true)"
          @keydown.enter="canPairFromStatus && (pairingDialogVisible = true)"
        >
          <span class="status-dot" :class="connectionState" />
          <LoadingIndicator v-if="connectionState === 'connecting'" :aria-label="connectionText" />
          <template v-else>
            <i class="mdi nav-icon" :class="connectionIcon" />
            <span v-show="!isSidebarCollapsed" class="status-text">{{ connectionText }}</span>
          </template>
        </div>

        <!-- Host startup progress -->
        <div
          v-if="startupStatus"
          class="sidebar-status-item loading"
          v-tooltip.right="isSidebarCollapsed ? startupStatus : undefined"
        >
          <LoadingIndicator :aria-label="startupStatus" />
        </div>

        <!-- Update available -->
        <button
          v-if="updateStatus === 'update-available' && updateDownloadUrl"
          class="sidebar-update-btn"
          @click="openLink(updateDownloadUrl)"
          v-tooltip.right="
            isSidebarCollapsed
              ? $t('layout.update-available-version', { version: updateVersion })
              : undefined
          "
        >
          <i class="mdi mdi-download nav-icon" />
          <span v-show="!isSidebarCollapsed" class="status-text">
            {{ $t("layout.update-version", { version: updateVersion }) }}
          </span>
        </button>
        <button
          v-else-if="updateStatus === 'update-downloaded'"
          class="sidebar-update-btn"
          @click="shell.installUpdate()"
          v-tooltip.right="isSidebarCollapsed ? $t('layout.restart-to-update') : undefined"
        >
          <i class="mdi mdi-restart nav-icon" />
          <span v-show="!isSidebarCollapsed" class="status-text">{{
            $t("layout.restart-to-update")
          }}</span>
        </button>
        <div
          v-else-if="updateStatusText"
          class="sidebar-status-item muted"
          v-tooltip.right="isSidebarCollapsed ? updateStatusText : undefined"
        >
          <LoadingIndicator
            v-if="updateStatus === 'checking-for-update'"
            :aria-label="updateStatusText"
          />
          <template v-else>
            <i class="mdi mdi-update nav-icon" />
            <span v-show="!isSidebarCollapsed" class="status-text">{{ updateStatusText }}</span>
          </template>
        </div>
      </div>

      <div class="sidebar-divider" />

      <!-- Bottom actions -->
      <div class="sidebar-bottom">
        <!-- Upgrade -->
        <div
          v-if="isAuthTransportReady && subscriptionStatus === 'ready'"
          class="sidebar-upgrade-wrap"
        >
          <UpgradeNowButton @open-upgrade-dialog="openUpgradeDialog" />
        </div>
        <div v-else-if="isAuthTransportReady && user && subscriptionStatus !== 'ready'">
          <div
            class="sidebar-status-item muted"
            role="status"
            :title="subscriptionError || undefined"
          >
            <template v-if="subscriptionStatus === 'error'">
              <i class="mdi mdi-crown nav-icon" />
              <span v-show="!isSidebarCollapsed">{{ $t("layout.plan-unavailable") }}</span>
            </template>
            <LoadingIndicator v-else :aria-label="$t('layout.plan-checking')" />
          </div>
          <div v-if="subscriptionStatus === 'error' && !isSidebarCollapsed" class="plan-retry-wrap">
            <button
              class="plan-retry"
              type="button"
              :disabled="isLoadingSubscriptions"
              @click="retrySubscription"
            >
              {{ $t("layout.plan-retry") }}
            </button>
          </div>
          <details v-if="subscriptionError && !isSidebarCollapsed" class="plan-error-details">
            <summary>{{ $t("layout.plan-show-error") }}</summary>
            <p>{{ subscriptionError }}</p>
          </details>
        </div>

        <!-- Help & Support -->
        <button
          class="sidebar-nav-item"
          :aria-label="$t('layout.help-support')"
          @click="toggleHelpMenu"
          v-tooltip.right="isSidebarCollapsed ? $t('layout.help-support') : undefined"
        >
          <i class="mdi mdi-help-circle-outline nav-icon" />
          <span v-show="!isSidebarCollapsed" class="nav-label">{{
            $t("layout.help-support")
          }}</span>
        </button>
        <Menu ref="$helpMenu" :model="helpMenuItems" :popup="true">
          <template #item="{ item, props }">
            <a
              v-bind="props.action"
              class="flex justify-content-between align-items-center w-full p-2 cursor-pointer"
            >
              <div class="flex align-items-center">
                <i v-if="item.icon" :class="[item.icon, 'mr-2']"></i>
                <span>{{ item.label }}</span>
              </div>
            </a>
          </template>
        </Menu>

        <!-- Settings -->
        <button
          class="sidebar-nav-item"
          :aria-label="$t('layout.settings')"
          v-tooltip.right="isSidebarCollapsed ? $t('layout.settings') : undefined"
          @click="isSettingsModalVisible = true"
        >
          <i class="mdi mdi-cog-outline nav-icon" />
          <span v-show="!isSidebarCollapsed" class="nav-label">{{ $t("layout.settings") }}</span>
        </button>

        <div v-if="user" class="sidebar-divider" />

        <!-- Account Bottom Row -->
        <div v-if="user" class="sidebar-account-row">
          <div v-show="!isSidebarCollapsed" class="account-left">
            <i class="mdi mdi-account nav-icon" />
            <span class="account-email truncate font-semibold ph-no-capture">{{ user.email }}</span>
          </div>
          <button
            class="account-logout-btn"
            :class="{ 'collapsed-logout': isSidebarCollapsed }"
            v-tooltip.right="isSidebarCollapsed ? $t('layout.logout') : undefined"
            v-tooltip.top="!isSidebarCollapsed ? $t('layout.logout') : undefined"
            @click="logout"
            :disabled="!auth.isAuthTransportReady || auth.isAuthenticating"
            :title="
              auth.isAuthTransportReady
                ? undefined
                : isBrowser
                  ? $t('home.sign-in-unavailable')
                  : $t('layout.reconnect-to-sign-out')
            "
          >
            <i class="mdi mdi-logout" />
          </button>
        </div>

        <!-- Login / Register (if not logged in) -->
        <button
          v-if="!user && auth.hasLoginProvider"
          class="sidebar-nav-item login-btn"
          v-tooltip.right="isSidebarCollapsed ? $t('layout.login-register') : undefined"
          @click="auth.displayAuthModal()"
          :disabled="
            !auth.isAuthTransportReady ||
            auth.authState === 'INITIALIZING' ||
            auth.authState === 'LOADING'
          "
          :title="
            auth.isAuthTransportReady
              ? undefined
              : isBrowser
                ? $t('home.sign-in-unavailable')
                : $t('layout.connect-to-sign-in')
          "
        >
          <i class="mdi mdi-login nav-icon" />
          <span v-show="!isSidebarCollapsed" class="nav-label">{{
            $t("layout.login-register")
          }}</span>
        </button>
        <p
          v-if="isBrowser && !user && !auth.hasLoginProvider && !isSidebarCollapsed"
          class="hosted-account-note"
        >
          {{ $t("home.sign-in-unavailable") }}
        </p>
        <button
          v-if="isBrowser && !user && !auth.hasLoginProvider"
          type="button"
          class="hosted-account-note-trigger"
          :class="{ 'desktop-collapsed-note': isSidebarCollapsed }"
          :aria-label="$t('home.sign-in-unavailable-detail')"
          v-tooltip.right="$t('home.sign-in-unavailable-detail')"
        >
          <i class="mdi mdi-information-outline" aria-hidden="true" />
        </button>
      </div>
    </aside>

    <!-- Main content area -->
    <div class="layout-main">
      <div v-if="agentStatus === 'offline'" class="agent-notice" role="status">
        <i class="mdi mdi-lan-disconnect agent-notice-icon" aria-hidden="true" />
        <div class="agent-notice-copy">
          <strong>{{ $t("layout.agent-offline-title") }}</strong>
          <span>{{
            $t(isBrowser ? "layout.agent-offline-browser" : "layout.agent-offline-desktop")
          }}</span>
        </div>
        <Button
          v-if="isHostedEditor"
          :label="$t('hosted-pairing.connect-agent')"
          icon="mdi mdi-lan-connect"
          size="small"
          @click="pairingDialogVisible = true"
        />
        <Button
          v-else-if="!isBrowser"
          :label="$t('layout.reconnect')"
          icon="mdi mdi-refresh"
          text
          size="small"
          @click="reconnect"
        />
      </div>
      <div class="layout-content">
        <div class="route-content">
          <slot></slot>
        </div>
      </div>
    </div>

    <!-- Auth Dialog (Login / Register / Forgot Password) -->
    <AuthDialog v-if="hasOpenedAuthDialog" />

    <ConfirmDialog />

    <TourHost v-for="tour in tours" :key="tour.definition.id" :tour="tour" />
    <TourBeacon :tours="pageTours" />

    <Dialog
      :visible="needsFirstProject"
      modal
      :closable="false"
      :close-on-escape="false"
      :header="$t('onboarding.welcome-title')"
      :style="{ width: '440px', maxWidth: '90vw' }"
    >
      <form class="project-dialog-content" @submit.prevent="createFirstProject">
        <p class="onboarding-message">{{ $t("onboarding.welcome-message") }}</p>
        <label for="onboarding-project-name">{{ $t("home.project-name") }}</label>
        <InputText
          id="onboarding-project-name"
          v-model="newProjectName"
          class="w-full"
          autofocus
          :placeholder="$t('onboarding.project-name-placeholder')"
          :disabled="isSavingProject"
        />
        <div class="onboarding-guided">
          <Checkbox v-model="wantsGuidedTour" input-id="onboarding-guided-tour" binary />
          <label for="onboarding-guided-tour">{{ $t("onboarding.guided-mode") }}</label>
        </div>
      </form>
      <template #footer>
        <Button
          :label="$t('home.create-project')"
          :disabled="!canCreateProject || isSavingProject || !isReady"
          :loading="isSavingProject"
          @click="createFirstProject"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="isNewProjectModalVisible"
      modal
      :header="$t('home.new-project')"
      :style="{ width: '400px', maxWidth: '90vw' }"
    >
      <div class="project-dialog-content">
        <label for="sidebar-new-project-name">{{ $t("home.project-name") }}</label>
        <InputText
          id="sidebar-new-project-name"
          v-model="newProjectName"
          class="w-full"
          :disabled="isSavingProject"
        />
      </div>
      <template #footer>
        <Button
          :label="$t('base.cancel')"
          text
          severity="secondary"
          :disabled="isSavingProject"
          @click="isNewProjectModalVisible = false"
        />
        <Button
          :label="$t('home.create-project')"
          :disabled="!canCreateProject || isSavingProject"
          :loading="isSavingProject"
          @click="createProject"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="isRenameProjectModalVisible"
      modal
      :header="$t('home.rename-project')"
      :style="{ width: '400px', maxWidth: '90vw' }"
    >
      <div class="project-dialog-content">
        <label for="sidebar-rename-project-name">{{ $t("home.new-project-name") }}</label>
        <InputText
          id="sidebar-rename-project-name"
          v-model="renameProjectName"
          class="w-full"
          :disabled="isSavingProject"
        />
      </div>
      <template #footer>
        <Button
          :label="$t('base.cancel')"
          text
          severity="secondary"
          :disabled="isSavingProject"
          @click="isRenameProjectModalVisible = false"
        />
        <Button
          :label="$t('home.rename-project')"
          :disabled="!renameProjectName.trim() || isSavingProject"
          :loading="isSavingProject"
          @click="renameProject"
        />
      </template>
    </Dialog>

    <!-- Settings Dialog -->
    <Dialog
      v-model:visible="isSettingsModalVisible"
      modal
      :header="$t('layout.settings')"
      :style="{ width: 'min(75vw, 64rem)', height: '80%' }"
      :breakpoints="{ '760px': '95vw' }"
      :pt="{ content: { class: 'settings-dialog-content' } }"
    >
      <Settings v-if="isSettingsModalVisible" />
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import LoadingIndicator from "./LoadingIndicator.vue";
import {
  ref,
  computed,
  inject,
  watch,
  onMounted,
  onUnmounted,
  defineAsyncComponent,
  useTemplateRef,
  type HTMLAttributes,
  type StyleValue,
} from "vue";
import { useAuth } from "@renderer/store/auth";
import { OpenUpgradeDialogKey } from "../utils/injection-keys";
import { useShell } from "@renderer/composables/use-shell";
import { isHostedEditor, uiEnvironment } from "@renderer/composables/ui-runtime";
interface MenuItem {
  label?: string;
  icon?: string;
  command?: (event: unknown) => void;
  url?: string;
  items?: MenuItem[];
  disabled?: boolean;
  visible?: boolean;
  target?: string;
  separator?: boolean;
  style?: StyleValue;
  class?: HTMLAttributes["class"];
  key?: string;
}
import { fail, useLogger } from "@pipelab/shared";
import UpgradeNowButton from "@renderer/components/UpgradeNowButton.vue";
import Menu from "primevue/menu";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Select from "primevue/select";
import InputText from "primevue/inputtext";
import Checkbox from "primevue/checkbox";
import { TourBeacon, TourHost, hasAnchor, isAnyTourRunning, vTour } from "@renderer/tour";
import { finishOnboarding, firstWorkflowTour } from "@renderer/tour/tours/first-workflow";
import { pageTourFor, pageTours } from "@renderer/tour/tours/pages";
import { useAppSettings } from "@renderer/store/settings";
import ConfirmDialog from "primevue/confirmdialog";
import { useFiles } from "@renderer/store/files";
import { useProjectIntegrationNeeds } from "@renderer/composables/project-integration-needs";
import { storeToRefs } from "pinia";
import { useToast } from "primevue/usetoast";
import { useConfirm } from "primevue/useconfirm";
import { nanoid } from "nanoid";
import { loadRouteLocation, useRouter, useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import type { UpdateStatus } from "@pipelab/shared";
import { registerTelemetryProperties, trackEvent } from "../plugins/posthog";
import { handle } from "@renderer/composables/handlers";
import { websocketManager } from "@renderer/composables/websocket-manager";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import { pairingDialogVisible } from "@renderer/composables/hosted-pairing";
import { useAppStore } from "@renderer/store/app";

const Settings = defineAsyncComponent(() => import("@renderer/components/Settings.vue"));
const AuthDialog = defineAsyncComponent(() => import("@renderer/components/AuthDialog.vue"));

const { logger } = useLogger();
const shell = useShell();
const { isReady, status: agentStatus, reconnect } = useAgentAvailability();
const isBrowser = uiEnvironment === "browser";
// On the hosted editor, the disconnected indicator opens the pairing dialog.
const canPairFromStatus = computed(() => isHostedEditor && !isReady.value);
const appStore = useAppStore();
const fileStore = useFiles();
const integrationNeeds = useProjectIntegrationNeeds();
const authStore = useAuth();
const toast = useToast();
const confirm = useConfirm();
const router = useRouter();
const route = useRoute();
const sidebarNav = useTemplateRef<HTMLElement>("sidebarNav");
const preloadedSidebarPaths = new Set<string>();
let cancelSidebarPreload: (() => void) | undefined;

const preloadSidebarLink = (target: EventTarget | null) => {
  const link = target instanceof Element ? target.closest("a") : null;
  if (!link || link.pathname === route.path || preloadedSidebarPaths.has(link.pathname)) return;
  const path = link.pathname;
  preloadedSidebarPaths.add(path);
  // Resolve the lazy view without navigating or mounting it. Its data still loads on entry.
  void loadRouteLocation(router.resolve(path)).catch(() => preloadedSidebarPaths.delete(path));
};

onMounted(() => {
  void router
    .isReady()
    .then(() => {
      if (!sidebarNav.value) return;
      const preloadSidebar = () =>
        sidebarNav.value?.querySelectorAll("a[href]").forEach((link) => preloadSidebarLink(link));
      if ("requestIdleCallback" in window) {
        const handle = window.requestIdleCallback(preloadSidebar, { timeout: 3000 });
        cancelSidebarPreload = () => window.cancelIdleCallback(handle);
      } else {
        const handle = setTimeout(preloadSidebar, 1500);
        cancelSidebarPreload = () => clearTimeout(handle);
      }
    })
    .catch(() => undefined);
});
onUnmounted(() => cancelSidebarPreload?.());

const { t } = useI18n();
const { files } = storeToRefs(fileStore);
const projects = computed(() => files.value.projects);
const filesReady = computed(() => fileStore.status === "ready");
const selectedProjectId = computed(() => fileStore.selectedProjectId);
const activeProject = computed(() =>
  projects.value.find((project) => project.id === selectedProjectId.value),
);
const isWorkflowsRoute = computed(
  () => route.path === "/workflows" || route.path.startsWith("/workflows/"),
);
const isNewProjectModalVisible = ref(false);
const isRenameProjectModalVisible = ref(false);
const isSavingProject = ref(false);
const newProjectName = ref("");
const renameProjectName = ref("");
const canCreateProject = computed(() => newProjectName.value.trim().length > 0);
const isElectron = !!window.electron;

const openUpgradeDialog =
  inject(OpenUpgradeDialogKey) ?? fail("The upgrade dialog was not provided to the layout.");

const $helpMenu = ref();

// Sidebar state
const isSidebarCollapsed = ref(false);
const userSidebarPreference = ref(false); // tracks manual preference

const toggleSidebar = () => {
  isSidebarCollapsed.value = !isSidebarCollapsed.value;
  userSidebarPreference.value = isSidebarCollapsed.value;
};

const updateStatus = ref<UpdateStatus>("update-not-available");
const updateDownloadUrl = ref<string | undefined>(undefined);
const updateVersion = ref<string | undefined>(undefined);
const updateProgress = ref<number | undefined>(undefined);

const appVersion = ref(window.version);
const agentVersion = computed(() => appStore.version || "...");
const uiVersion = process.env.UI_VERSION;
const electronVersion = window.pipelab?.versions?.electron || "N/A";

const startupStatus = ref("");
const loadProjects = async () => {
  if (!isReady.value) return;
  try {
    await fileStore.load(true);
  } catch {
    // The dashboard presents the persisted project load error and retry action.
  }
};

import { useWebSocketAPI } from "@renderer/composables/websocket-client";
const { on } = useWebSocketAPI();

const stopStartupProgress = on("startup:progress", (event) => {
  if (event.type === "progress") {
    startupStatus.value = event.data.message;
  } else if (event.type === "done") {
    startupStatus.value = "";
  }
});
onUnmounted(stopStartupProgress);

watch(
  isReady,
  (ready) => {
    if (ready) {
      void appStore.loadRuntimeInfo().catch(() => {});
      void loadProjects();
    } else startupStatus.value = "";
  },
  { immediate: true },
);

registerTelemetryProperties({
  "app-version": appVersion.value,
  "agent-version": agentVersion.value,
  "ui-version": uiVersion,
  "electron-version": electronVersion,
});

const connectionState = computed(() => websocketManager.connectionState.value);

const connectionIcon = computed(() => {
  switch (connectionState.value) {
    case "connected":
      return "mdi-lan-connect";
    case "connecting":
      return "mdi-lan-pending";
    case "disconnected":
      return "mdi-lan-disconnect";
    case "error":
      return "mdi-lan-disconnect";
    default:
      return "mdi-lan-disconnect";
  }
});

const connectionText = computed(() => {
  switch (connectionState.value) {
    case "connected":
      return t("layout.connection-connected");
    case "connecting":
      return t("layout.connection-connecting");
    case "disconnected":
      return t("layout.connection-disconnected");
    case "error":
      return t("layout.connection-error");
    default:
      return t("layout.connection-disconnected");
  }
});

const updateStatusText = computed(() => {
  switch (updateStatus.value) {
    case "update-not-available":
      return "";
    case "update-downloading":
      return t("layout.update-downloading", { percent: updateProgress.value ?? 0 });
    case "update-available":
      return t("layout.update-available");
    case "checking-for-update":
      return t("layout.update-checking");
    case "error":
      return t("base.error");
    default:
      return "";
  }
});

const toggleHelpMenu = (event: MouseEvent) => {
  $helpMenu.value.toggle(event);
};

// Page walkthroughs are offered by a beacon on their page (see tour/TourBeacon.vue) and from Help.
const tours = [firstWorkflowTour, ...pageTours];

const helpMenuItems = computed(() => [
  {
    label: t("onboarding.start-tour"),
    icon: "mdi mdi-map-marker-path",
    command: () => {
      firstWorkflowTour.start();
    },
  },
  ...(pageTourFor({ path: route.path, has: hasAnchor })
    ? [
        {
          label: t("onboarding.page-tour"),
          icon: "mdi mdi-lightbulb-on-outline",
          command: () => pageTourFor({ path: route.path, has: hasAnchor })?.start(),
        },
      ]
    : []),
  {
    label: t("layout.documentation"),
    icon: "mdi mdi-book-open-page-variant-outline",
    command: () => {
      openLink("https://docs.pipelab.app");
    },
  },
  {
    label: t("layout.community-discord"),
    icon: "pi pi-discord",
    command: () => {
      openLink("https://discord.gg/your-invite-code");
    },
  },
  {
    label: t("layout.report-issue"),
    icon: "mdi mdi-github",
    command: () => {
      openLink("https://github.com/CynToolkit/v2/issues/new");
    },
  },
]);

const openLink = (url: string) => {
  shell.openExternal(url);
  trackEvent("social_link_clicked", { url });
};

const logout = async () => {
  await auth.logout();
  if (auth.authState === "ERROR") {
    toast.add({
      severity: "error",
      summary: t("layout.signout-failed"),
      detail: t("layout.signout-failed-detail"),
      life: 4000,
    });
  }
};

const auth = useAuth();
const {
  user,
  subscriptionStatus,
  subscriptionError,
  isLoadingSubscriptions,
  isAuthModalVisible,
  isAuthTransportReady,
} = storeToRefs(auth);
const hasOpenedAuthDialog = ref(isAuthModalVisible.value);
watch(isAuthModalVisible, (visible) => {
  if (visible) hasOpenedAuthDialog.value = true;
});

const retrySubscription = () => {
  if (isAuthTransportReady.value) void auth.fetchSubscription();
};

watch(
  [projects, selectedProjectId, () => route.params.projectId, filesReady],
  ([availableProjects, selectedId, routeProjectId, ready]) => {
    if (!ready) return;
    const routeId = typeof routeProjectId === "string" ? routeProjectId : undefined;
    const routeProject = routeId && availableProjects.some((project) => project.id === routeId);
    const nextId = routeProject
      ? routeId
      : selectedId && availableProjects.some((project) => project.id === selectedId)
        ? selectedId
        : availableProjects[0]?.id;
    if (nextId !== selectedId) fileStore.selectProject(nextId);
  },
  { immediate: true },
);

const selectProject = async (projectId: string | undefined) => {
  if (!projectId || projectId === selectedProjectId.value) return;
  if (route.params.projectId && route.params.projectId !== projectId) {
    await router.push("/workflows");
  }
  fileStore.selectProject(projectId);
};

const openNewProject = () => {
  if (!filesReady.value || !isReady.value) return;
  isNewProjectModalVisible.value = true;
};

const openRenameProject = () => {
  if (!activeProject.value) return;
  renameProjectName.value = activeProject.value.name;
  isRenameProjectModalVisible.value = true;
};

const createProject = async () => {
  if (!canCreateProject.value || !isReady.value || !filesReady.value) return;
  isSavingProject.value = true;
  const projectId = nanoid();
  const projectName = newProjectName.value.trim();
  try {
    await fileStore.update((state) => {
      state.projects.push({
        id: projectId,
        name: projectName,
        description: "",
      });
    });
    isNewProjectModalVisible.value = false;
    newProjectName.value = "";
    if (route.params.projectId) await router.push("/workflows");
    fileStore.selectProject(projectId);
  } catch (error) {
    toast.add({
      severity: "error",
      summary: t("base.error"),
      detail: String(error),
      life: 5000,
    });
  } finally {
    isSavingProject.value = false;
  }
};

const appSettings = useAppSettings();
const needsFirstProject = computed(() => filesReady.value && projects.value.length === 0);
const wantsGuidedTour = ref(true);
// The first-project dialog decides about the tour itself; keep the automatic offer out of its way.
const isFirstProjectFlow = ref(false);

const createFirstProject = async () => {
  isFirstProjectFlow.value = true;
  await createProject();
  if (projects.value.length === 0) {
    isFirstProjectFlow.value = false;
    return;
  }
  if (wantsGuidedTour.value) firstWorkflowTour.start();
  else {
    await finishOnboarding(true).catch(() => undefined);
  }
};

const renameProject = async () => {
  if (
    !activeProject.value ||
    !renameProjectName.value.trim() ||
    !isReady.value ||
    !filesReady.value
  )
    return;
  isSavingProject.value = true;
  const projectId = activeProject.value.id;
  const name = renameProjectName.value.trim();
  try {
    await fileStore.update((state) => {
      const project = state.projects.find((item) => item.id === projectId);
      if (project) project.name = name;
    });
    isRenameProjectModalVisible.value = false;
  } catch (error) {
    toast.add({
      severity: "error",
      summary: t("base.error"),
      detail: String(error),
      life: 5000,
    });
  } finally {
    isSavingProject.value = false;
  }
};

const deleteActiveProject = () => {
  const project = activeProject.value;
  if (!project || !isReady.value || !filesReady.value || projects.value.length <= 1) return;
  const hasWorkflows = files.value.workflows?.some((workflow) => workflow.project === project.id);
  if (hasWorkflows) {
    toast.add({
      severity: "error",
      summary: t("home.cannot-delete-project"),
      detail: t("home.project-not-empty"),
      life: 5000,
    });
    return;
  }
  confirm.require({
    message: t("home.confirm-delete-project"),
    header: t("home.delete-project"),
    icon: "pi pi-exclamation-triangle",
    rejectClass: "p-button-secondary p-button-outlined",
    acceptClass: "p-button-danger",
    accept: async () => {
      try {
        await fileStore.removeProject(project.id);
      } catch (error) {
        toast.add({
          severity: "error",
          summary: t("base.error"),
          detail: String(error),
          life: 5000,
        });
      }
    },
  });
};

const isSettingsModalVisible = ref(false);

// Offer the tour once to people who already have a project and never finished it
// (also how the Settings "reset guide" action brings it back). Once per session: this condition
// flips whenever data reloads (creating a workflow reloads the projects), which must not restart it.
let tourOffered = false;
watch(
  () =>
    filesReady.value &&
    projects.value.length > 0 &&
    !isFirstProjectFlow.value &&
    appSettings.loaded &&
    appSettings.settings?.tours.dashboard.completed === false &&
    !isSettingsModalVisible.value,
  (shouldStart) => {
    if (!shouldStart || tourOffered || isAnyTourRunning()) return;
    tourOffered = true;
    firstWorkflowTour.start();
  },
);

handle("update:set-status", async (_event, { value }) => {
  updateStatus.value = value.status;
  updateDownloadUrl.value = value.downloadUrl;
  updateVersion.value = value.version;
  updateProgress.value = value.progress;
});
</script>

<style lang="scss" scoped>
/* ─── Layout Shell ──────────────────────────────────────── */
.layout-shell {
  height: 100%;
  width: 100%;
  display: flex;
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  overflow: hidden;
}

/* ─── Sidebar ───────────────────────────────────────────── */
.sidebar {
  width: 240px;
  min-width: 240px;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--pl-sunken);
  border-right: 1px solid var(--pl-border);
  transition:
    width 0.25s cubic-bezier(0.4, 0, 0.2, 1),
    min-width 0.25s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
  z-index: 100;
}

.sidebar-collapsed .sidebar {
  width: 64px;
  min-width: 64px;
}

/* ─── Sidebar Header ────────────────────────────────────── */
.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 12px;
  gap: 8px;
  min-height: 56px;
}

.sidebar-logo-area {
  display: flex;
  align-items: center;
  gap: 10px;
  overflow: hidden;
  min-width: 0;
}

.sidebar-logo {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  object-fit: contain;
}

.sidebar-brand {
  font-size: 1.1rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--p-text-color);
  white-space: nowrap;
}

.sidebar-collapse-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--p-text-muted-color);
  cursor: pointer;
  transition: all 0.15s ease;

  &:focus-visible {
    outline: 2px solid var(--pl-focus);
    outline-offset: 2px;
  }

  &:hover {
    background: var(--p-surface-200);
    color: var(--p-text-color);

    :root.dark & {
      background: var(--p-surface-700);
    }
  }

  i {
    font-size: 18px;
  }
}

.sidebar-collapsed .sidebar-header {
  justify-content: center;
}

.sidebar-collapsed .sidebar-collapse-btn {
  margin: 0 auto;
}

.sidebar-project {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0 10px 10px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--pl-border);
}

/* Visually hidden: the select keeps an accessible name without a label row. */
.project-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

.project-controls {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;

  :deep(.p-button) {
    flex: 0 0 32px;
    width: 28px;
    height: 34px;
  }

  :deep(.p-select-label) {
    padding-inline: 0.5rem 0;
    font-size: 0.9rem;
  }

  :deep(.p-select-dropdown) {
    width: 1.9rem;
  }

  :deep(.p-button:focus-visible),
  :deep(.p-select:focus-visible) {
    outline: 2px solid var(--pl-focus);
    outline-offset: 2px;
  }

  :deep(.p-select-label:focus-visible) {
    position: relative;
    z-index: 1;
    outline: 2px solid var(--pl-focus);
    outline-offset: 2px;
    border-radius: 6px;
  }
}

:global(#sidebar-project-select:has(.p-select-label:focus-visible)) {
  outline-color: var(--pl-focus) !important;
  outline-style: solid !important;
  outline-width: 3px !important;
  outline-offset: 2px !important;
  border-radius: 6px;
}

.sidebar-project-select {
  flex: 1;
  width: 0;
  min-width: 0;
  min-height: 36px;
  border-color: var(--pl-border);
  border-radius: var(--pl-radius-sm);
  background: var(--pl-card);
  box-shadow: var(--pl-shadow-xs);
  transition:
    border-color 0.15s,
    box-shadow 0.15s;

  &:not(.p-disabled):hover {
    border-color: var(--pl-border-strong);
    background: var(--pl-card);
    box-shadow: var(--pl-shadow-sm);
  }

  :deep(.p-select-label) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.project-select-value,
.project-option {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.project-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-option .project-name {
  flex: 1;
}

.project-initial {
  display: grid;
  flex: 0 0 22px;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: var(--p-surface-200);
  color: var(--p-surface-700);
  font-size: 0.7rem;
  font-weight: 700;
  line-height: 1;
}

:root.dark .project-initial {
  background: var(--p-surface-700);
  color: var(--p-surface-100);
}

.p-select-option-selected .project-initial {
  background: rgba(255, 255, 255, 0.2);
  color: inherit;
}

.project-action {
  display: grid;
  flex: 0 0 24px;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  opacity: 0.75;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.18);
    opacity: 1;
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.3;
  }
}

.project-new-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  border: 0;
  border-top: 1px solid var(--p-surface-200);
  background: transparent;
  color: var(--p-text-color);
  font: inherit;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--p-surface-100);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  :root.dark & {
    border-top-color: var(--p-surface-700);

    &:hover:not(:disabled) {
      background: var(--p-surface-800);
    }
  }
}

.project-load-error {
  color: var(--p-red-500, #ef4444);
  font-size: 0.68rem;

  button {
    margin-left: 4px;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
}

.onboarding-message {
  margin: 0 0 0.5rem;
  color: var(--pl-muted);
}

.onboarding-guided {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.project-dialog-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sidebar-collapsed .sidebar-project {
  align-items: center;
  padding: 8px 10px;
}

.sidebar-collapsed .project-controls {
  flex-direction: column;
  gap: 6px;

  :deep(.p-button) {
    flex-basis: 36px;
  }
}

.sidebar-collapsed .sidebar-project-select {
  flex: 0 0 40px;
  width: 40px;
  height: 40px;

  :deep(.p-select-label) {
    display: grid;
    place-items: center;
    padding: 0;
  }

  .project-select-value {
    justify-content: center;
  }

  /* The initial is the control; a chevron squeezed beside it only looks cramped. */
  :deep(.p-select-dropdown) {
    display: none;
  }
}

/* ─── Sidebar Navigation ───────────────────────────────── */
.sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 10px;
}

.sidebar-nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--pl-radius-sm);
  font-size: 0.84rem;
  font-weight: 500;
  color: var(--p-text-muted-color);
  text-decoration: none;
  cursor: pointer;
  background: transparent;
  border: none;
  width: 100%;
  text-align: left;
  transition: all 0.15s ease;
  white-space: nowrap;
  overflow: hidden;

  &:focus-visible {
    outline: 2px solid var(--pl-focus);
    outline-offset: 2px;
  }

  &:hover {
    background: var(--pl-hover);
    color: var(--p-text-color);
  }

  &.disabled {
    opacity: 0.55;
    cursor: not-allowed;

    &:hover {
      background: transparent;
      color: var(--p-text-muted-color);
    }
  }

  &.active {
    background: var(--pl-card);
    color: var(--p-text-color);
    font-weight: 600;
    box-shadow: var(--pl-selected-shadow);

    .nav-icon {
      color: var(--pl-accent);
    }
  }

  .nav-icon {
    font-size: 18px;
    flex-shrink: 0;
    width: 20px;
    text-align: center;
  }

  .nav-label {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .coming-soon-badge {
    font-size: 0.65rem;
    font-weight: 600;
    text-transform: uppercase;
    background: var(--p-surface-200);
    color: var(--p-text-muted-color);
    padding: 2px 6px;
    border-radius: 4px;
    margin-left: auto;

    :root.dark & {
      background: var(--p-surface-800);
    }
  }
}

/* The orange dot used everywhere a thing needs attention. */
.nav-attention-dot {
  position: absolute;
  top: 6px;
  left: 22px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--p-orange-500, #f97316);
  box-shadow: 0 0 0 2px var(--pl-surface, var(--p-content-background));
}

.sidebar-collapsed .sidebar-nav-item {
  justify-content: center;
  padding: 10px;

  .nav-label {
    display: none;
  }
}

/* ─── Sidebar Spacer ────────────────────────────────────── */
.sidebar-spacer {
  flex: 1;
}

/* ─── Sidebar Status ────────────────────────────────────── */
.sidebar-status {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 8px;
}

.sidebar-status-item.is-actionable {
  cursor: pointer;

  &:hover {
    background: var(--pl-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--pl-focus);
    outline-offset: 2px;
  }
}

.sidebar-status-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 0.8rem;
  color: var(--p-text-muted-color);
  white-space: nowrap;
  overflow: hidden;

  .nav-icon {
    font-size: 16px;
    flex-shrink: 0;
    width: 20px;
    text-align: center;
  }

  &.connected {
    .nav-icon,
    .status-dot {
      color: var(--pl-ok);
    }
  }
  &.connecting {
    .nav-icon,
    .status-dot {
      color: var(--pl-warn);
    }
  }
  &.disconnected,
  &.error {
    .nav-icon,
    .status-dot {
      color: var(--pl-danger);
    }
  }
  &.hosted {
    .nav-icon {
      color: var(--p-text-muted-color);
    }
  }

  .status-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.plan-retry-wrap {
  margin: 0 12px 4px 38px;
}

.plan-retry {
  border: 0;
  padding: 2px 4px;
  background: transparent;
  color: var(--p-primary-color);
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;

  &:disabled {
    cursor: default;
    opacity: 0.6;
  }
}

.plan-error-details {
  margin: 0 12px 6px 38px;
  color: var(--p-text-muted-color);
  font-size: 0.75rem;

  summary {
    cursor: pointer;
  }

  p {
    margin: 4px 0 0;
    overflow-wrap: anywhere;
  }
}

.sidebar-collapsed .sidebar-status-item {
  justify-content: center;
  padding: 8px;

  .status-text,
  .status-dot {
    display: none;
  }
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  display: none; /* shown only in expanded mode as an accent */
}

.sidebar-update-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 0.8rem;
  background: rgba(99, 102, 241, 0.08);
  border: 1px solid rgba(99, 102, 241, 0.2);
  color: #6366f1;
  cursor: pointer;
  width: 100%;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(99, 102, 241, 0.15);
  }

  .nav-icon {
    font-size: 16px;
    flex-shrink: 0;
    width: 20px;
    text-align: center;
  }
}

.sidebar-collapsed .sidebar-update-btn {
  justify-content: center;
  padding: 8px;

  .status-text {
    display: none;
  }
}

/* ─── Sidebar Divider ───────────────────────────────────── */
.sidebar-divider {
  height: 1px;
  margin: 8px 12px;
  background: var(--p-surface-200);

  :root.dark & {
    background: var(--p-surface-700);
  }
}

/* ─── Sidebar Bottom ────────────────────────────────────── */
.sidebar-bottom {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 8px 12px;
}

.sidebar-upgrade-wrap {
  padding: 4px 2px;

  :deep(.upgrade-now-button) {
    width: 100%;
    justify-content: center;
    padding: 8px 12px;
    font-size: 0.8rem;
  }
}

.sidebar-collapsed .sidebar-upgrade-wrap {
  :deep(.upgrade-now-button) {
    padding: 8px;
    font-size: 0;
    gap: 0;

    .upgrade-icon {
      font-size: 18px;
      margin-right: 0;
    }
  }
}

/* ─── Account Section ───────────────────────────────────── */
.sidebar-account-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  border-radius: 8px;
  margin-top: 4px;
  background: var(--p-surface-100);
  min-width: 0;
  gap: 16px;

  :root.dark & {
    background: var(--p-surface-850);
  }
}

.sidebar-collapsed .sidebar-account-row {
  background: transparent;
  padding: 0;
  margin-top: 0;
  justify-content: center;
  width: 100%;
}

.account-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;

  .nav-icon {
    font-size: 18px;
    color: var(--p-text-muted-color);
    flex-shrink: 0;
    width: 20px;
    text-align: center;
  }

  .account-email {
    font-size: 0.775rem;
    font-weight: 600;
    color: var(--p-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.account-logout-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--p-text-muted-color);
  cursor: pointer;
  transition: all 0.15s ease;
  flex-shrink: 0;

  i {
    font-size: 16px;
  }

  &:hover {
    background: rgba(239, 68, 68, 0.08);
    color: var(--p-red-500, #ef4444);
  }

  &.collapsed-logout {
    width: 100%;
    height: 36px;
    border-radius: 8px;
    padding: 10px;

    i {
      font-size: 18px;
    }

    &:hover {
      background: var(--p-surface-200);
      color: var(--p-text-color);

      :root.dark & {
        background: var(--p-surface-700);
      }
    }
  }
}

.hosted-account-note {
  margin: 0.25rem 0.5rem;
  color: var(--p-text-muted-color);
  font-size: 0.7rem;
}

.hosted-account-note-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin: 4px auto;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--p-text-muted-color);
  cursor: help;

  &:focus-visible {
    outline: 2px solid var(--pl-focus);
    outline-offset: 2px;
  }
}

:global(.p-dialog-content.settings-dialog-content) {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* ─── Main Content ──────────────────────────────────────── */
.layout-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}

.layout-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.route-content {
  height: 100%;
}

.agent-notice {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.65rem 1rem;
  background: var(--pl-sunken);
  border-bottom: 1px solid var(--pl-border);
  font-size: 0.875rem;
}

.agent-notice-icon {
  flex: 0 0 auto;
  font-size: 1.1rem;
  color: var(--pl-danger);
}

.agent-notice-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.1rem;
  min-width: 0;
}

.agent-notice-copy span {
  color: var(--p-text-muted-color);
}

:root.dark .agent-notice {
  background: var(--p-surface-800);
}

/* ─── Mobile: bottom tab bar ─────────────────────────────── */
@media (max-width: 768px) {
  .layout-shell {
    flex-direction: column;
  }

  .sidebar,
  .sidebar-collapsed .sidebar {
    box-sizing: border-box;
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(112px, 2fr);
    grid-template-rows: auto 44px;
    width: 100%;
    flex: 0 0 auto;
    min-width: 0;
    height: auto;
    min-height: calc(102px + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    align-items: stretch;
    order: 2;
    border-right: none;
    border-top: 1px solid var(--p-surface-200);
    overflow: visible;

    :root.dark & {
      border-top-color: var(--p-surface-700);
    }
  }

  .sidebar-header,
  .sidebar-spacer,
  .sidebar-status,
  .sidebar-divider,
  .sidebar-upgrade-wrap,
  .sidebar-nav-item.disabled,
  .sidebar-nav-item .nav-label,
  .sidebar-nav-item .coming-soon-badge,
  .sidebar-account-row .account-left,
  .sidebar-bottom .sidebar-divider {
    display: none !important;
  }

  .sidebar-nav,
  .sidebar-bottom {
    flex-direction: row;
    align-items: center;
    padding: 0 4px;
    gap: 0;
    min-width: 0;
  }

  .sidebar-nav {
    grid-column: 1;
    grid-row: 2;
    justify-content: space-around;
  }

  .sidebar-bottom {
    grid-column: 2;
    grid-row: 2;
    justify-content: space-around;
    padding-bottom: 0;
  }

  .sidebar-project,
  .sidebar-collapsed .sidebar-project {
    box-sizing: border-box;
    flex: 0 0 auto;
    grid-column: 1 / -1;
    grid-row: 1;
    width: 100%;
    max-width: none;
    padding: 6px 12px 8px;
    border: 0;
  }

  .sidebar-project .project-label {
    display: none !important;
  }

  .sidebar-project-select,
  .sidebar-collapsed .sidebar-project-select {
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
    min-height: 44px;
    height: auto;

    :deep(.p-select-label) {
      overflow: visible;
      overflow-wrap: anywhere;
      text-overflow: clip;
      white-space: normal;
      line-height: 1.25;
    }
  }

  .sidebar-project .project-controls,
  .sidebar-collapsed .sidebar-project .project-controls {
    flex-direction: row;
    gap: 2px;
  }

  .sidebar-project .project-controls :deep(.p-button),
  .sidebar-collapsed .sidebar-project .project-controls :deep(.p-button) {
    box-sizing: border-box;
    flex: 0 0 44px;
    width: 44px;
    height: 44px;
  }

  .project-name {
    overflow: visible;
    overflow-wrap: anywhere;
    text-overflow: clip;
    white-space: normal;
  }

  .hosted-account-note-trigger {
    flex: 0 0 36px;
    width: 36px;
    margin: 0 4px;
    display: flex !important;
  }

  .sidebar-nav-item,
  .sidebar-collapsed .sidebar-nav-item {
    flex: 1;
    justify-content: center;
    padding: 8px 4px;
    min-width: 40px;
    min-height: 44px;

    .nav-icon {
      font-size: 22px;
      width: auto;
    }
  }

  .sidebar-bottom {
    padding: 0 1px;
  }

  .sidebar-bottom > div:not(.sidebar-account-row) {
    display: none !important;
  }

  .hosted-account-note {
    display: none !important;
  }

  .hosted-account-note-trigger {
    box-sizing: border-box;
    flex: 0 0 36px;
    width: 36px;
    margin: 0 4px;
  }

  .sidebar-account-row {
    background: transparent;
    padding: 0;
    margin: 0;
  }

  .account-logout-btn,
  .account-logout-btn.collapsed-logout {
    width: 44px;
    height: 44px;
    padding: 8px;
  }

  .layout-main {
    order: 1;
    padding-bottom: 0;
    min-height: 0;
  }
}

@media (min-width: 769px) {
  .hosted-account-note-trigger:not(.desktop-collapsed-note) {
    display: none;
  }
}

@media (max-width: 440px) {
  .sidebar-nav-item,
  .sidebar-collapsed .sidebar-nav-item {
    min-width: 40px;
    padding-inline: 2px;
  }

  .sidebar-bottom .sidebar-nav-item {
    min-width: 44px;
    padding: 8px 2px;
  }

  .hosted-account-note-trigger {
    margin: 0;
  }
}
</style>
