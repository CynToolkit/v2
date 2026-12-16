<template>
  <div
    v-if="!settingsLoaded && !isBrowser"
    class="settings-loading"
    role="status"
    aria-live="polite"
  >
    <p v-if="agentStatus === 'offline'">{{ t("settings-page.settings-available-agent") }}</p>
    <p v-else-if="isReady && settingsStatus === 'error'">{{ settingsError || t("base.error") }}</p>
    <LoadingIndicator v-else :aria-label="t('settings-page.loading-settings')" />
    <Button
      v-if="isReady && settingsStatus === 'error'"
      :label="$t('home.retry')"
      text
      @click="loadSettings"
    />
  </div>
  <div v-else class="settings-container" :inert="!isBrowser && !isReady">
    <!-- Left Sidebar -->
    <nav class="settings-sidebar" :aria-label="t('settings-page.sections-label')">
      <!-- Options Group -->
      <div class="sidebar-group">
        <div class="sidebar-group-header">{{ t("settings-page.options") }}</div>
        <button
          type="button"
          class="sidebar-item"
          :aria-current="currentSection === 'general' ? 'true' : undefined"
          @click="currentSection = 'general'"
        >
          <i class="mdi mdi-tune mr-2"></i>
          <span>{{ t("settings.tabs.general") }}</span>
        </button>
        <button
          type="button"
          class="sidebar-item"
          :aria-current="currentSection === 'advanced' ? 'true' : undefined"
          @click="currentSection = 'advanced'"
        >
          <i class="mdi mdi-server mr-2"></i>
          <span>{{ t("settings.tabs.advanced") }}</span>
        </button>
        <!-- Versions tab hidden in bundled mode — one bundle, one version; connection
             and update status already live in the sidebar. Re-enable: uncomment. -->
        <!-- <div
          class="sidebar-item"
          :class="{ active: currentSection === 'versions' }"
          @click="currentSection = 'versions'"
        >
          <i class="mdi mdi-information mr-2"></i>
          <span>{{ t("settings.tabs.versions") }}</span>
        </div> -->
      </div>

      <!-- Account Group -->
      <div v-if="user" class="sidebar-group">
        <div class="sidebar-group-header">{{ t("settings-page.account") }}</div>
        <button
          type="button"
          class="sidebar-item"
          :aria-current="currentSection === 'profile' ? 'true' : undefined"
          @click="currentSection = 'profile'"
        >
          <i class="mdi mdi-account-outline mr-2"></i>
          <span>{{ t("settings-page.profile") }}</span>
        </button>
        <button
          type="button"
          class="sidebar-item"
          :aria-current="currentSection === 'billing' ? 'true' : undefined"
          @click="currentSection = 'billing'"
        >
          <i class="mdi mdi-credit-card mr-2"></i>
          <span>{{ t("settings-page.billing") }}</span>
        </button>
        <!-- <div
          class="sidebar-item"
          :class="{ active: currentSection === 'team' }"
          @click="currentSection = 'team'"
        >
          <i class="mdi mdi-account-multiple-outline mr-2"></i>
          <span>Team</span>
        </div> -->
      </div>
    </nav>

    <!-- Right Content Panel -->
    <div class="settings-content">
      <!-- General Tab Content -->
      <div v-if="currentSection === 'general'" class="settings-panel">
        <div class="section-header">
          <h3>{{ t("settings.tabs.general") }}</h3>
          <p class="description">{{ t("settings-page.general-description") }}</p>
        </div>

        <div class="settings-group">
          <div class="setting-item">
            <div class="setting-content">
              <label for="app-theme" class="setting-title">{{ t("settings.darkTheme") }}</label>
              <div class="setting-description">
                {{
                  isBrowser
                    ? t("settings-page.stored-in-browser")
                    : t("settings-page.theme-description")
                }}
              </div>
            </div>
            <div class="setting-action">
              <ToggleSwitch
                :disabled="!isBrowser && !settingsRef"
                :aria-label="t('settings-page.toggle-dark-mode')"
                input-id="app-theme"
                :model-value="
                  isBrowser ? browserPreferences.theme === 'dark' : settingsRef?.theme === 'dark'
                "
                @update:model-value="updateTheme"
              />
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-content">
              <label for="language-select" class="setting-title">{{
                $t("settings.language")
              }}</label>
              <div class="setting-description">
                {{
                  isBrowser
                    ? t("settings-page.stored-in-browser")
                    : t("settings-page.language-description")
                }}
              </div>
            </div>
            <div class="setting-action">
              <Select
                input-id="language-select"
                v-model="currentLocale"
                :options="['auto', ...$i18n.availableLocales]"
                :disabled="!isBrowser && !settingsRef"
                class="w-[200px]"
              >
                <template #option="slotProps">
                  <div class="flex items-center">
                    <div>{{ $t("settings.languageOptions." + slotProps.option) }}</div>
                  </div>
                </template>
                <template #value="slotProps">
                  <div class="flex items-center">
                    <div>{{ $t("settings.languageOptions." + slotProps.value) }}</div>
                  </div>
                </template>
              </Select>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-content">
              <label for="time-format-select" class="setting-title">{{
                $t("settings.timeFormat")
              }}</label>
              <div class="setting-description">
                {{
                  isBrowser
                    ? t("settings-page.stored-in-browser")
                    : t("settings-page.time-format-description")
                }}
              </div>
            </div>
            <div class="setting-action">
              <Select
                input-id="time-format-select"
                v-model="currentTimeFormat"
                :options="[...TIME_FORMATS]"
                :disabled="!isBrowser && !settingsRef"
                class="w-[200px]"
              >
                <template #option="slotProps">
                  <div>{{ $t("settings.timeFormatOptions." + slotProps.option) }}</div>
                </template>
                <template #value="slotProps">
                  <div>{{ $t("settings.timeFormatOptions." + slotProps.value) }}</div>
                </template>
              </Select>
            </div>
          </div>

          <div v-if="!isBrowser && telemetryAvailable" class="setting-item">
            <div class="setting-content">
              <label for="telemetry-toggle" class="setting-title">{{
                t("settings-page.telemetry")
              }}</label>
              <div class="setting-description">{{ t("settings-page.telemetry-description") }}</div>
            </div>
            <div class="setting-action">
              <ToggleSwitch
                input-id="telemetry-toggle"
                :disabled="!settingsRef"
                :model-value="settingsRef?.telemetry === 'granted'"
                @update:model-value="updateTelemetry"
              />
            </div>
          </div>

          <div v-if="desktopUpdates" class="setting-item">
            <div class="setting-content">
              <label id="update-channel-label" for="update-channel" class="setting-title">
                {{ t("settings-page.update-channel") }}
              </label>
              <div
                id="update-channel-status"
                class="setting-description"
                role="status"
                :aria-busy="checkingChannel"
              >
                <template v-if="!checkingChannel && channelCheckFailed">
                  {{ t("settings-page.unable-check-releases") }}
                  <Button :label="$t('home.retry')" text size="small" @click="checkUpdateChannel" />
                </template>
                <template v-else-if="!checkingChannel && channelUpdate">
                  {{ t("settings-page.version-available", { version: channelUpdate.version }) }}
                </template>
                <template
                  v-else-if="
                    !checkingChannel && selectedChannel && selectedChannel !== installedChannel
                  "
                >
                  {{ t("settings-page.channel-no-newer-release") }}
                </template>
                <template v-else>{{ t("settings-page.automatic-updates") }}</template>
              </div>
            </div>
            <div class="setting-action flex flex-wrap gap-2">
              <Select
                input-id="update-channel"
                aria-labelledby="update-channel-label"
                :pt="{ label: { 'aria-describedby': 'update-channel-status' } }"
                :model-value="selectedChannel"
                :options="updateChannels"
                option-label="label"
                option-value="value"
                :loading="checkingChannel"
                :disabled="checkingChannel || !installedChannel"
                @update:model-value="selectUpdateChannel"
              />
              <Button
                v-if="channelUpdate"
                :label="t('settings-page.open-release')"
                outlined
                size="small"
                @click="shell.openExternal(channelUpdate.downloadUrl)"
              />
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-content">
              <div class="setting-title">{{ t("settings-page.dashboard-guide") }}</div>
              <div class="setting-description">
                {{ t("settings-page.dashboard-guide-description") }}
              </div>
            </div>
            <div class="setting-action flex gap-2">
              <Button
                outlined
                severity="secondary"
                size="small"
                :label="t('settings.restart-dashboard-tour')"
                :disabled="!canRestartTour"
                :title="
                  canRestartTour ? undefined : t('settings-page.restart-dashboard-agent-title')
                "
                @click="restartTour"
              >
                <template #icon>
                  <i class="mdi mdi-refresh mr-2"></i>
                </template>
              </Button>
            </div>
          </div>
          <p v-if="browserPreferenceError" class="settings-preference-error" role="alert">
            {{ browserPreferenceError }}
          </p>
        </div>
      </div>

      <div v-else-if="currentSection === 'advanced' && !isReady" class="settings-panel">
        <div class="section-header">
          <h3>{{ t("settings.tabs.advanced") }}</h3>
          <p class="description" role="status">
            {{ t("settings-page.machine-settings-require-agent") }}
          </p>
        </div>
      </div>

      <!-- Advanced Tab Content -->
      <div v-else-if="currentSection === 'advanced'" class="settings-panel">
        <div class="section-header">
          <h3>{{ t("settings.tabs.advanced") }}</h3>
          <p class="description">
            {{ t("settings.manage-where-the-app-stores-temporary-and-cache-files") }}
          </p>
        </div>

        <div v-if="storageInfo && storageInfo.disk" class="storage-card mb-4">
          <div class="card-header mb-3">
            <div class="card-header-left">
              <div class="card-header-title">
                <i class="pi pi-database"></i>
                <span>{{ t("settings.disk-usage") }}</span>
              </div>
              <Button
                v-tooltip.top="t('settings-page.refresh-storage-info')"
                text
                severity="secondary"
                size="small"
                class="card-header-icon-btn"
                @click="refreshStorageInfo"
              >
                <i class="pi pi-refresh"></i>
              </Button>
            </div>
            <div class="card-header-right">
              {{ formatSize(storageInfo.disk.total - storageInfo.disk.free) }} /
              {{ formatSize(storageInfo.disk.total) }}
            </div>
          </div>

          <div class="usage-bar-container mb-4">
            <div class="usage-bar">
              <div
                class="usage-segment pipelab-segment"
                :style="{
                  width: (storageInfo.disk.pipelab / storageInfo.disk.total) * 100 + '%',
                }"
                v-tooltip="
                  t('settings.storage-pipelab') + ': ' + formatSize(storageInfo.disk.pipelab)
                "
              ></div>
              <div
                class="usage-segment other-segment"
                :style="{
                  width:
                    ((storageInfo.disk.total - storageInfo.disk.free - storageInfo.disk.pipelab) /
                      storageInfo.disk.total) *
                      100 +
                    '%',
                }"
                v-tooltip="
                  t('settings.storage-other') +
                  ': ' +
                  formatSize(
                    storageInfo.disk.total - storageInfo.disk.free - storageInfo.disk.pipelab,
                  )
                "
              ></div>
            </div>
          </div>

          <div class="usage-details grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="detail-item">
              <div class="flex items-center gap-1.5 mb-0.5 dot-container">
                <div class="dot pipelab-dot"></div>
                <span class="detail-label">{{ t("settings.storage-pipelab") }}</span>
              </div>
              <div class="detail-value text-sm">{{ formatSize(storageInfo.disk.pipelab) }}</div>
            </div>
            <div class="detail-item">
              <div class="flex items-center gap-1.5 mb-0.5 dot-container">
                <div class="dot other-dot"></div>
                <span class="detail-label">{{ t("settings.storage-other") }}</span>
              </div>
              <div class="detail-value text-sm">
                {{
                  formatSize(
                    storageInfo.disk.total - storageInfo.disk.free - storageInfo.disk.pipelab,
                  )
                }}
              </div>
            </div>
            <div class="detail-item">
              <div class="flex items-center gap-1.5 mb-0.5 dot-container">
                <div class="dot free-dot"></div>
                <span class="detail-label">{{ t("settings.storage-free") }}</span>
              </div>
              <div class="detail-value text-sm">{{ formatSize(storageInfo.disk.free) }}</div>
            </div>
          </div>

          <!-- Sandbox Subfolders Breakdown -->
          <div
            v-if="storageInfo?.disk?.folders && storageInfo.disk.folders.length > 0"
            class="sandbox-breakdown-container mt-4"
          >
            <h4 class="text-sm font-semibold mb-3 opacity-90">
              {{ t("settings-page.storage-breakdown") }}
            </h4>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div
                v-for="folder in storageInfo?.disk?.folders"
                :key="folder.name"
                class="detail-item"
              >
                <div class="flex items-center gap-1.5 mb-0.5 dot-container">
                  <div class="dot pipelab-dot"></div>
                  <span class="detail-label">{{ getFolderLabel(folder) }}</span>
                </div>
                <div class="detail-value text-sm">{{ formatSize(folder.size) }}</div>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="storage-card mb-4 dummy-storage-card">
          <div class="card-header mb-3">
            <div class="card-header-left">
              <div class="card-header-title opacity-60">
                <i class="pi pi-database"></i>
                <span>{{ t("settings.disk-usage") }}</span>
              </div>
            </div>
            <div class="card-header-right opacity-60">-- / --</div>
          </div>

          <div class="usage-bar-container mb-4">
            <div class="usage-bar">
              <div
                class="usage-segment"
                style="width: 100%; opacity: 0.1; background: var(--p-surface-400)"
              ></div>
            </div>
          </div>

          <div class="usage-details grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="detail-item opacity-60">
              <div class="flex items-center gap-1.5 mb-0.5 dot-container">
                <div class="dot" style="background: var(--p-surface-400)"></div>
                <span class="detail-label">{{ t("settings.storage-pipelab") }}</span>
              </div>
              <div class="detail-value text-sm">--</div>
            </div>
            <div class="detail-item opacity-60">
              <div class="flex items-center gap-1.5 mb-0.5 dot-container">
                <div class="dot" style="background: var(--p-surface-300)"></div>
                <span class="detail-label">{{ t("settings.storage-other") }}</span>
              </div>
              <div class="detail-value text-sm">--</div>
            </div>
            <div class="detail-item opacity-60">
              <div class="flex items-center gap-1.5 mb-0.5 dot-container">
                <div class="dot" style="background: var(--p-surface-200)"></div>
                <span class="detail-label">{{ t("settings.storage-free") }}</span>
              </div>
              <div class="detail-value text-sm">--</div>
            </div>
          </div>
        </div>

        <div class="settings-group mt-4">
          <div class="setting-item">
            <div class="setting-content">
              <span class="setting-title">{{ t("settings-page.run-history-title") }}</span>
              <span class="setting-description">{{
                t("settings-page.run-history-description")
              }}</span>
            </div>
            <div class="setting-action">
              <Button
                :label="t('settings-page.clear-run-history')"
                severity="danger"
                size="small"
                outlined
                icon="pi pi-trash"
                :loading="clearingBuildHistory"
                @click="clearBuildHistory"
              />
            </div>
          </div>
        </div>

        <!-- Cache Cleanup Group -->
        <div class="settings-group mt-4">
          <div class="setting-item">
            <div class="setting-content">
              <span class="setting-title">{{ t("settings-page.clean-package-cache-title") }}</span>
              <span class="setting-description">
                {{ t("settings-page.clean-package-cache-description") }}
              </span>
            </div>
            <div class="setting-action">
              <Button
                :label="t('settings-page.clean-package-cache-button')"
                severity="danger"
                size="small"
                outlined
                icon="pi pi-trash"
                :loading="cleaningPackages"
                @click="cleanPackagesCache"
              />
            </div>
          </div>
        </div>

        <!-- Custom Paths Settings Group -->
        <div class="settings-group mt-4">
          <div class="setting-item flex-column align-items-stretch">
            <div class="setting-content mb-2">
              <span class="setting-title">{{ t("settings-page.package-cache-folder") }}</span>
              <span class="setting-description">
                {{ t("settings-page.package-cache-folder-description") }}
              </span>
            </div>
            <div class="flex gap-2 align-items-center">
              <InputText
                :model-value="settingsRef?.cacheFolder || ''"
                class="flex-grow-1"
                size="small"
                readonly
                :placeholder="t('settings-page.default-cache-folder')"
              />
              <Button
                :label="$t('settings.browse', 'Browse')"
                size="small"
                severity="secondary"
                @click="browseCacheFolder"
              />
              <Button
                icon="pi pi-folder-open"
                size="small"
                severity="secondary"
                outlined
                v-tooltip.top="t('settings-page.open-folder')"
                @click="openCacheFolder"
              />
              <Button
                v-if="settingsRef?.cacheFolder"
                icon="pi pi-refresh"
                size="small"
                severity="danger"
                outlined
                v-tooltip.top="t('settings-page.reset-default')"
                @click="resetCacheFolder"
              />
            </div>
          </div>

          <div class="setting-item flex-column align-items-stretch mt-3">
            <div class="setting-content mb-2">
              <span class="setting-title">{{ t("settings-page.workflow-temp-folder") }}</span>
              <span class="setting-description">{{
                t("settings-page.workflow-temp-folder-description")
              }}</span>
            </div>
            <div class="flex gap-2 align-items-center">
              <InputText
                :model-value="settingsRef?.tempFolder || ''"
                class="flex-grow-1"
                size="small"
                readonly
                :placeholder="t('settings-page.default-temp-folder')"
              />
              <Button
                :label="$t('settings.browse', 'Browse')"
                size="small"
                severity="secondary"
                @click="browseTempFolder"
              />
              <Button
                icon="pi pi-folder-open"
                size="small"
                severity="secondary"
                outlined
                v-tooltip.top="t('settings-page.open-folder')"
                @click="openTempFolder"
              />
              <Button
                v-if="settingsRef?.tempFolder"
                icon="pi pi-refresh"
                size="small"
                severity="danger"
                outlined
                v-tooltip.top="t('settings-page.reset-default')"
                @click="resetTempFolder"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Versions Tab Content (hidden in bundled mode — see sidebar-item above).
      <div v-if="currentSection === 'versions'" class="settings-panel">
        <div class="section-header">
          <h3>{{ t("settings.tabs.versions") }}</h3>
          <p class="description">
            Information about the application components and runtime versions.
          </p>
        </div>

        <div class="settings-group">
          <div class="setting-item">
            <div class="setting-content">
              <span class="setting-title">Application Version</span>
              <span class="setting-description">The core version of the Pipelab desktop app.</span>
            </div>
            <div class="setting-action flex items-center gap-2">
              <span class="font-mono text-sm mr-2">{{ formatVersion(appVersion) }}</span>
              <Button
                icon="pi pi-copy"
                severity="secondary"
                text
                size="small"
                v-tooltip.top="'Copy version'"
                @click="copyToClipboard(appVersion)"
              />
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-content">
              <span class="setting-title">Agent Version</span>
              <span class="setting-description">The version of the workflow execution engine.</span>
            </div>
            <div class="setting-action flex items-center gap-2">
              <span class="font-mono text-sm mr-2">{{ formatVersion(agentVersion) }}</span>
              <Button
                icon="pi pi-copy"
                severity="secondary"
                text
                size="small"
                v-tooltip.top="'Copy version'"
                @click="copyToClipboard(agentVersion)"
              />
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-content">
              <span class="setting-title">UI Version</span>
              <span class="setting-description">The version of the frontend user interface.</span>
            </div>
            <div class="setting-action flex items-center gap-2">
              <span class="font-mono text-sm mr-2">{{ formatVersion(uiVersion) }}</span>
              <Button
                icon="pi pi-copy"
                severity="secondary"
                text
                size="small"
                v-tooltip.top="'Copy version'"
                @click="copyToClipboard(uiVersion)"
              />
            </div>
          </div>

          <div v-if="isElectron" class="setting-item">
            <div class="setting-content">
              <span class="setting-title">Electron Version</span>
              <span class="setting-description"
                >The underlying Electron runtime framework version.</span
              >
            </div>
            <div class="setting-action flex items-center gap-2">
              <span class="font-mono text-sm mr-2">{{ formatVersion(electronVersion) }}</span>
              <Button
                icon="pi pi-copy"
                severity="secondary"
                text
                size="small"
                v-tooltip.top="'Copy version'"
                @click="copyToClipboard(electronVersion)"
              />
            </div>
          </div>
        </div>
      </div>
      -->

      <!-- Billing Tab Content -->
      <div v-if="currentSection === 'billing'" class="settings-panel">
        <div class="section-header">
          <h3>{{ t("settings-page.billing-title") }}</h3>
          <p class="description">{{ t("settings-page.billing-description") }}</p>
        </div>

        <div v-if="subscriptionStatus === 'error'" role="status">
          <p>{{ t("settings-page.unable-check-plan") }}</p>
          <Button :label="$t('home.retry')" text @click="authStore.fetchSubscription()" />
          <p v-if="authStore.subscriptionError" role="alert">{{ authStore.subscriptionError }}</p>
        </div>
        <LoadingIndicator
          v-else-if="subscriptionStatus !== 'ready'"
          :aria-label="t('settings-page.checking-plan')"
        />
        <div v-else-if="subscriptions.length > 0" class="billing-container">
          <div
            v-for="subscription in subscriptions"
            :key="subscription.id"
            class="settings-group mb-4"
          >
            <div v-if="subscription.status === 'active'">
              <!-- Row 1: Plan Name -->
              <div class="setting-item">
                <div class="setting-content">
                  <span class="setting-title">{{ t("settings-page.subscription-plan") }}</span>
                  <span class="setting-description">{{
                    t("settings-page.current-active-subscription")
                  }}</span>
                </div>
                <div class="setting-action flex items-center gap-2">
                  <span class="font-bold text-sm text-color mr-2">{{
                    subscription.product.name
                  }}</span>
                  <span class="installed-badge">{{ t("settings-page.active") }}</span>
                </div>
              </div>

              <!-- Row 2: Price -->
              <div class="setting-item">
                <div class="setting-content">
                  <span class="setting-title">{{ t("settings-page.pricing") }}</span>
                  <span class="setting-description">{{
                    t("settings-page.pricing-description")
                  }}</span>
                </div>
                <div class="setting-action">
                  <span class="font-semibold text-sm text-color">
                    {{ subscription.currency?.toUpperCase() ?? "" }}
                    {{
                      subscription.amount !== undefined
                        ? (subscription.amount / 100).toFixed(2)
                        : "0.00"
                    }}
                    /
                    {{ subscription.recurringInterval ?? "" }}
                  </span>
                </div>
              </div>

              <!-- Row 3: Start Date -->
              <div class="setting-item">
                <div class="setting-content">
                  <span class="setting-title">{{ $t("settings.start-date") }}</span>
                  <span class="setting-description">{{
                    t("settings-page.subscription-started")
                  }}</span>
                </div>
                <div class="setting-action">
                  <span class="text-sm font-medium text-color">{{
                    subscription.currentPeriodStart
                      ? formatDate(subscription.currentPeriodStart)
                      : ""
                  }}</span>
                </div>
              </div>

              <!-- Row 4: Renewal Date -->
              <div class="setting-item">
                <div class="setting-content">
                  <span class="setting-title">{{ $t("settings.renewal-date") }}</span>
                  <span class="setting-description">{{
                    t("settings-page.subscription-renews")
                  }}</span>
                </div>
                <div class="setting-action">
                  <span class="text-sm font-medium text-color">{{
                    subscription.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : ""
                  }}</span>
                </div>
              </div>
            </div>
          </div>

          <Button
            class="manage-portal-btn w-full py-2"
            severity="secondary"
            outlined
            :loading="isBillingPortalUrlLoading"
            @click="openBillingPortal"
          >
            <template #icon>
              <i class="pi pi-external-link mr-2"></i>
            </template>
            {{ $t("settings.manage-subscription") }}
          </Button>
          <p v-if="billingPortalError" role="alert" class="text-red-500 mt-2">
            {{ billingPortalError }}
          </p>
        </div>

        <UpgradeDialog v-else />
      </div>

      <!-- Profile Tab Content -->
      <div v-if="currentSection === 'profile'" class="settings-panel">
        <div class="section-header">
          <h3>{{ t("settings-page.profile") }}</h3>
          <p class="description">{{ t("settings-page.profile-description") }}</p>
        </div>

        <div class="settings-group">
          <div class="setting-item">
            <div class="setting-content">
              <span class="setting-title">{{ t("settings-page.email-address") }}</span>
              <span class="setting-description">{{ t("settings-page.account-email") }}</span>
            </div>
            <div class="setting-action">
              <span class="text-sm font-semibold ph-no-capture">{{ user?.email }}</span>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-content">
              <span class="setting-title">{{ t("settings-page.user-id") }}</span>
              <span class="setting-description">{{ t("settings-page.unique-identifier") }}</span>
            </div>
            <div class="setting-action flex items-center gap-2">
              <span class="font-mono text-xs mr-2">{{ user?.id }}</span>
              <Button
                icon="pi pi-copy"
                severity="secondary"
                text
                size="small"
                v-tooltip.top="t('settings-page.copy-user-id')"
                @click="copyToClipboard(user?.id || '')"
              />
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-content">
              <span class="setting-title">{{ t("settings-page.date-joined") }}</span>
              <span class="setting-description">{{ t("settings-page.registered-date") }}</span>
            </div>
            <div class="setting-action">
              <span class="text-sm font-medium text-color">
                {{
                  user?.created_at ? formatDate(user.created_at) : t("settings-page.not-applicable")
                }}
              </span>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-content">
              <span class="setting-title">{{ t("settings-page.status") }}</span>
              <span class="setting-description">{{ t("settings-page.subscription-status") }}</span>
            </div>
            <div class="setting-action flex items-center gap-2">
              <span class="text-sm font-semibold">
                {{
                  subscriptionStatus === "ready"
                    ? subscriptions.length > 0 && subscriptions[0].status === "active"
                      ? subscriptions[0].product.name
                      : t("settings-page.free-tier")
                    : t("settings-page.unavailable")
                }}
              </span>
              <span
                class="installed-badge"
                :class="{
                  'bg-green-100 text-green-800':
                    subscriptionStatus === 'ready' && subscriptions.length > 0,
                }"
              >
                {{
                  subscriptionStatus !== "ready"
                    ? t("settings-page.unavailable")
                    : subscriptions.length > 0 && subscriptions[0].status === "active"
                      ? t("settings-page.premium")
                      : t("settings-page.free")
                }}
              </span>
            </div>
          </div>
        </div>

        <div class="mt-4 flex justify-end">
          <Button
            :label="t('settings-page.sign-out')"
            severity="danger"
            outlined
            size="small"
            icon="pi pi-sign-out"
            @click="logout"
          />
        </div>
      </div>

      <!-- Team Tab Content -->
      <div v-if="currentSection === 'team'" class="settings-panel">
        <div class="section-header">
          <h3>{{ t("settings-page.team-management") }}</h3>
          <p class="description">{{ t("settings-page.team-description") }}</p>
        </div>

        <div
          class="flex flex-column items-center justify-center py-8 text-center border border-dashed rounded-lg bg-surface-50 dark:bg-surface-950 border-surface-200 dark:border-surface-800 p-6"
        >
          <i class="mdi mdi-account-multiple text-4xl mb-2 text-primary"></i>
          <span class="text-sm font-bold block mb-1">{{
            t("settings-page.teams-coming-soon")
          }}</span>
          <span class="text-xs text-muted max-w-[320px]">
            {{ t("settings-page.teams-detail") }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import LoadingIndicator from "./LoadingIndicator.vue";
import { computed, onMounted, ref, toRaw, watch, inject } from "vue";
import { useAppSettings } from "@renderer/store/settings";
import { storeToRefs } from "pinia";
import Card from "primevue/card";
import InputNumber from "primevue/inputnumber";
import Select from "primevue/select";
import { useAuth } from "@renderer/store/auth";
import { openAsyncUrl } from "@renderer/utils/open-async-url";
import { useBuildHistory } from "../store/build-history";
import { useAPI } from "@renderer/composables/api";
import { websocketManager } from "@renderer/composables/websocket-manager";
import { useShell } from "@renderer/composables/use-shell";

import { useI18n } from "vue-i18n";
import type { AvailableUpdate, Locales, TimeFormat, UpdateChannel } from "@pipelab/shared";
import { TIME_FORMATS, resolveLocale } from "@pipelab/shared";
import { watchDebounced } from "@vueuse/core";
import { useToast } from "primevue/usetoast";
import { useConfirm } from "primevue/useconfirm";
import { useAgentAvailability } from "@renderer/composables/useAgentAvailability";
import {
  browserPreferences,
  saveBrowserPreference,
  findLocale,
} from "@renderer/composables/browser-preferences";
import { uiEnvironment } from "@renderer/composables/ui-runtime";
import type { GetFolderLabelFolder } from "./Settings.types";
import { formatDate } from "../utils/format-date";
import Button from "primevue/button";
import ToggleSwitch from "primevue/toggleswitch";
import { isTelemetryAvailable } from "../plugins/posthog";
import UpgradeDialog from "@renderer/components/UpgradeDialog.vue";
import InputText from "primevue/inputtext";
import type { I18nSchema } from "../i18n.types";

const { t, locale } = useI18n<I18nSchema, Locales>();

const confirm = useConfirm();
const appSettings = useAppSettings();
const authStore = useAuth();
const buildHistoryStore = useBuildHistory();
const api = useAPI();
const shell = useShell();
const { isReady, status: agentStatus } = useAgentAvailability();
const isBrowser = uiEnvironment === "browser";
const currentSection = ref("general");
const browserPreferenceError = ref("");

const desktopUpdates = !isBrowser && window.isPackaged ? window.pipelab : undefined;
const updateChannels = [
  { label: t("settings-page.stable-channel"), value: "stable" },
  { label: t("settings-page.beta-channel"), value: "beta" },
];
const installedChannel = ref<UpdateChannel>();
const selectedChannel = ref<UpdateChannel>();
const channelUpdate = ref<AvailableUpdate | null>(null);
const checkingChannel = ref(false);
const channelCheckFailed = ref(false);

async function checkUpdateChannel() {
  if (!desktopUpdates || checkingChannel.value) return;
  checkingChannel.value = true;
  channelCheckFailed.value = false;
  channelUpdate.value = null;
  try {
    if (!installedChannel.value) {
      installedChannel.value = await desktopUpdates.getUpdateChannel();
      selectedChannel.value = installedChannel.value;
    } else if (selectedChannel.value && selectedChannel.value !== installedChannel.value) {
      channelUpdate.value = await desktopUpdates.findUpdateForChannel(selectedChannel.value);
    }
  } catch {
    channelCheckFailed.value = true;
  } finally {
    checkingChannel.value = false;
  }
}

function selectUpdateChannel(channel: UpdateChannel) {
  selectedChannel.value = channel;
  void checkUpdateChannel();
}

onMounted(checkUpdateChannel);

const openCacheFolder = () => shell.openManagedFolder("cache");

const openTempFolder = () => shell.openManagedFolder("temp");

const browseCacheFolder = async () => {
  const result = await api.execute("dialog:showOpenDialog", {
    properties: ["openDirectory"],
    title: t("settings-page.select-cache-folder"),
  });
  if (result.type === "success" && !result.result.canceled && result.result.filePaths.length > 0) {
    appSettings.updateSettings({
      ...toRaw(settingsRef.value),
      cacheFolder: result.result.filePaths[0],
    });
  }
};

const browseTempFolder = async () => {
  const result = await api.execute("dialog:showOpenDialog", {
    properties: ["openDirectory"],
    title: t("settings-page.select-temp-folder"),
  });
  if (result.type === "success" && !result.result.canceled && result.result.filePaths.length > 0) {
    appSettings.updateSettings({
      ...toRaw(settingsRef.value),
      tempFolder: result.result.filePaths[0],
    });
  }
};

const resetCacheFolder = () => {
  appSettings.updateSettings({
    ...toRaw(settingsRef.value),
    cacheFolder: undefined,
  });
};

const resetTempFolder = () => {
  appSettings.updateSettings({
    ...toRaw(settingsRef.value),
    tempFolder: undefined,
  });
};

const {
  settings: settingsRef,
  loaded: settingsLoaded,
  status: settingsStatus,
  error: settingsError,
} = storeToRefs(appSettings);
const { subscriptions, user, subscriptionStatus } = storeToRefs(authStore);
const { storageInfo } = storeToRefs(buildHistoryStore);

const loadSettings = () => appSettings.load().catch(() => {});
watch(
  isReady,
  (ready) => {
    if (ready) void loadSettings();
  },
  { immediate: true },
);
watch(
  [isReady, currentSection],
  ([ready, section]) => {
    if (ready && section === "advanced")
      void buildHistoryStore.refreshStorageInfo().catch(() => {});
  },
  { immediate: true },
);

const currentLocale = computed({
  get: () => (isBrowser ? browserPreferences.locale : settingsRef.value?.locale || "auto"),
  set: (value: string) => {
    browserPreferenceError.value = "";
    const nextLocale = findLocale(value);
    if (!nextLocale) return;
    if (isBrowser) {
      if (!saveBrowserPreference("locale", nextLocale)) {
        browserPreferenceError.value = t("settings-page.browser-storage-language-error");
      }
      return;
    }
    appSettings.updateSettings({
      ...toRaw(settingsRef.value),
      locale: nextLocale,
    });
  },
});

const telemetryAvailable = isTelemetryAvailable();
const updateTelemetry = (granted: boolean) => {
  if (!settingsRef.value) return;
  void appSettings.updateSettings({
    ...toRaw(settingsRef.value),
    telemetry: granted ? "granted" : "denied",
  });
};

const currentTimeFormat = computed<TimeFormat>({
  get: () =>
    isBrowser ? browserPreferences.timeFormat : (settingsRef.value?.timeFormat ?? "auto"),
  set: (value) => {
    const next = TIME_FORMATS.find((known) => known === value);
    if (!next) return;
    if (isBrowser) {
      saveBrowserPreference("timeFormat", next);
      return;
    }
    appSettings.updateSettings({ ...toRaw(settingsRef.value), timeFormat: next });
  },
});

// Update i18n locale when settings change
watch(
  () => (isBrowser ? undefined : settingsRef.value?.locale),
  (newLocale) => {
    if (newLocale) {
      locale.value = resolveLocale(newLocale, navigator.languages);
    }
  },
  { immediate: true },
);

const updateTheme = (value: boolean) => {
  browserPreferenceError.value = "";
  if (isBrowser) {
    if (!saveBrowserPreference("theme", value ? "dark" : "light")) {
      browserPreferenceError.value = t("settings-page.browser-storage-theme-error");
    }
    return;
  }
  return appSettings.updateSettings({
    ...toRaw(settingsRef.value),
    theme: value ? "dark" : "light",
  });
};

const isBillingPortalUrlLoading = ref(false);
const billingPortalError = ref("");

const openBillingPortal = async () => {
  if (!authStore.isAuthTransportReady || !user.value) return;
  isBillingPortalUrlLoading.value = true;
  billingPortalError.value = "";
  let requestError: string | undefined;
  const result = await openAsyncUrl(async () => {
    const { data, error } = await authStore.invokeFunction("customer-portal");
    const portalUrl =
      data && typeof data === "object" && "customerPortal" in data
        ? data.customerPortal
        : undefined;
    if (error || typeof portalUrl !== "string") {
      requestError = error?.message;
      return undefined;
    }
    return portalUrl;
  });
  if (result !== "opened") {
    billingPortalError.value =
      result === "blocked"
        ? t("settings-page.open-billing-portal-blocked")
        : (requestError ?? t("settings-page.unable-open-billing-portal"));
  }
  isBillingPortalUrlLoading.value = false;
};

const formatSize = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
};

const getFolderLabel = (folder: GetFolderLabelFolder) => {
  const key = `settings.storage-${folder.name}`;
  const translated = t(key);
  return translated === key ? folder.label : translated;
};

const refreshStorageInfo = async () => {
  try {
    await buildHistoryStore.refreshStorageInfo();
  } catch (error) {
    console.error("Failed to refresh storage info:", error);
  }
};

const cleaningPackages = ref(false);
const clearingBuildHistory = ref(false);

const clearBuildHistory = () => {
  confirm.require({
    message: t("settings-page.clear-history-confirm-message"),
    header: t("settings-page.clear-history-confirm-header"),
    icon: "pi pi-exclamation-triangle",
    rejectClass: "p-button-secondary p-button-outlined",
    acceptClass: "p-button-danger",
    accept: async () => {
      clearingBuildHistory.value = true;
      try {
        await buildHistoryStore.clearHistory();
        await buildHistoryStore.refreshStorageInfo();
        toast.add({
          severity: "success",
          summary: t("base.success", "Success"),
          detail: t("settings-page.history-cleared"),
          life: 5000,
        });
      } catch (error) {
        toast.add({
          severity: "error",
          summary: t("base.error", "Error"),
          detail: error instanceof Error ? error.message : String(error),
          life: 5000,
        });
      } finally {
        clearingBuildHistory.value = false;
      }
    },
  });
};

const cleanPackagesCache = () => {
  confirm.require({
    message: t("settings-page.package-cache-confirm-message"),
    header: t("settings-page.clean-package-cache-title"),
    icon: "pi pi-exclamation-triangle",
    rejectClass: "p-button-secondary p-button-outlined",
    acceptClass: "p-button-danger",
    accept: async () => {
      cleaningPackages.value = true;
      try {
        const result = await api.execute("system:packages:cleanup");
        if (result.type === "success") {
          toast.add({
            severity: "success",
            summary: t("base.success", "Success"),
            detail: t("settings-page.package-cache-cleared-restarting"),
            life: 2000,
          });
          setTimeout(async () => {
            await shell.relaunch();
            cleaningPackages.value = false;
          }, 1500);
        } else {
          toast.add({
            severity: "error",
            summary: t("base.error", "Error"),
            detail: result.ipcError || t("settings-page.package-cache-clear-failed"),
            life: 3000,
          });
          cleaningPackages.value = false;
        }
      } catch (e) {
        toast.add({
          severity: "error",
          summary: t("base.error", "Error"),
          detail:
            (e instanceof Error && e.message) || t("settings-page.package-cache-clear-failed"),
          life: 3000,
        });
        cleaningPackages.value = false;
      }
    },
    reject: () => {
      // do nothing
    },
  });
};

const canRestartTour = computed(() => isReady.value && Boolean(settingsRef.value));

const restartTour = async () => {
  if (!canRestartTour.value || !settingsRef.value) return;
  const tours = { ...settingsRef.value.tours };
  tours.dashboard = { step: 0, completed: false };
  tours.seen = [];
  try {
    await appSettings.updateSettings({
      ...toRaw(settingsRef.value),
      tours,
    });
    toast.add({
      severity: "success",
      summary: t("base.success", "Success"),
      detail: t("settings.tour-reset-success"),
      life: 3000,
    });
  } catch (error) {
    toast.add({
      severity: "error",
      summary: t("base.error", "Error"),
      detail:
        error instanceof Error ? error.message : t("settings-page.unable-restart-dashboard-guide"),
      life: 3000,
    });
  }
};

const toast = useToast();

const copyToClipboard = (text: string) => {
  navigator.clipboard.writeText(text);
  toast.add({
    severity: "success",
    summary: t("settings-page.copied"),
    detail: t("settings-page.version-copied", { version: text }),
    life: 2000,
  });
};

// Obsidian refactoring additions

const logout = async () => {
  await authStore.logout();
};
</script>

<style lang="scss" scoped>
.settings-loading {
  padding: 2rem;
}

.settings-container {
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  border-radius: var(--pl-radius);
  background: var(--pl-card);
  border: 1px solid var(--pl-border);
  overflow: hidden;
}

.settings-sidebar {
  flex: 0 0 clamp(9rem, 23%, 13rem);
  background: var(--pl-sunken);
  border-right: 1px solid var(--pl-border);
  display: flex;
  flex-direction: column;
  padding: 1rem 0.6rem;
  overflow-y: auto;
  gap: 0.85rem;

  /* Custom scrollbar for sidebar */
  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: var(--pl-border);
    border-radius: 3px;
  }
}

.sidebar-group {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.sidebar-group-header {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--pl-muted);
  padding: 0 0.5rem 0.35rem;
}

.sidebar-item {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 0.4rem 0.6rem;
  border: 0;
  border-radius: var(--pl-radius-sm);
  background: transparent;
  font-weight: 500;
  font-size: 0.85rem;
  font-family: inherit;
  color: var(--pl-muted);
  text-align: left;
  cursor: pointer;
  transition:
    background-color 0.15s var(--pl-ease),
    color 0.15s var(--pl-ease);
  user-select: none;
  white-space: nowrap;

  i {
    font-size: 1rem;
    opacity: 0.85;
    transition: transform 0.2s ease;
  }

  &:hover:not([aria-current]) {
    background: var(--pl-hover);
    color: var(--p-text-color);
  }

  &[aria-current] {
    background: var(--pl-card);
    color: var(--p-text-color);
    box-shadow: var(--pl-selected-shadow);
    font-weight: 600;
  }

  &:focus-visible {
    outline: 2px solid var(--pl-focus);
    outline-offset: -2px;
  }
}

.settings-preference-error {
  margin: 0.5rem 0;
  color: var(--pl-danger);
  font-size: 0.8rem;
}

.settings-content {
  flex: 1;
  min-width: 0;
  min-height: 0;
  padding: 1rem 1.5rem;
  overflow-y: auto;
  background: var(--pl-card);

  /* Custom scrollbar for content */
  &::-webkit-scrollbar {
    width: 8px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: var(--pl-border);
    border-radius: 4px;
  }
}

.settings-panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* Clear, subtle delimitations in groups */
.settings-group {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--pl-border);
  border-radius: 8px;
  background: var(--pl-card);
  overflow: hidden;
}

.setting-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.65rem 0.85rem;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--pl-border);
  border-radius: 0;
  transition: all 0.2s ease;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: var(--pl-hover);
  }
}

.setting-item {
  .setting-content {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    flex: 1;
    padding-right: 2rem;
  }

  .setting-title {
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--p-text-color);
    cursor: default;
    margin: 0;
  }

  .setting-description {
    font-size: 0.8rem;
    color: var(--pl-muted);
    line-height: 1.4;
    opacity: 0.85;
  }

  .setting-action {
    display: flex;
    align-items: center;
    flex-shrink: 0;
  }
}

/* Billing Layout */
.billing-container {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.storage-card {
  background: var(--pl-card);
  border: 1px solid var(--pl-border);
  border-radius: 12px;
  padding: 1rem;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .card-header-left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .card-header-title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    font-size: 0.9rem;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--p-text-color);

    i {
      font-size: 14px;
      line-height: 1;
      color: var(--pl-accent);
    }

    span {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .card-header-icon-btn {
    width: 28px;
    height: 28px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    flex-shrink: 0;

    i {
      font-size: 12px;
      line-height: 1;
    }
  }

  .card-header-right {
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--pl-muted);
    opacity: 0.8;
    white-space: nowrap;
  }

  .usage-bar-container {
    background: #cbd5e1;
    height: 12px;
    border-radius: 100px;
    position: relative;
    padding: 0;
    overflow: hidden;
    border: 1px solid rgba(0, 0, 0, 0.05);
  }

  .usage-bar {
    display: flex;
    height: 100%;
    width: 100%;
    gap: 0;
  }

  .usage-segment {
    height: 100%;
    transition: width 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
    border-right: 2px solid #cbd5e1;
  }

  .pipelab-segment {
    background: linear-gradient(135deg, #a855f7 0%, #8b5cf6 100%);
    min-width: 8px;
  }

  .other-segment {
    background: #3b82f6;
  }

  .detail-item {
    padding: 0.55rem 0.75rem;
    background: var(--pl-card);
    border-radius: 12px;
    border: 1px solid var(--pl-border);
    transition: all 0.2s ease;
    cursor: default;

    &:hover {
      border-color: var(--pl-border);
      background: var(--pl-hover);
    }
  }

  .detail-label {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-weight: 700;
    opacity: 0.6;
  }

  .detail-value {
    font-size: 0.95rem;
    font-weight: 700;
  }

  .dot {
    width: 9px;
    height: 9px;
    border-radius: 3px;
    flex-shrink: 0;
    position: relative;
    top: 0.5px;
  }

  .sandbox-breakdown-container {
    padding-top: 0.85rem;
    border-top: 1px solid var(--pl-border);
  }

  .pipelab-dot {
    background: linear-gradient(135deg, #8b5cf6 0%, #6366f1 100%);
  }
  .other-dot {
    background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
  }
  .free-dot {
    background: #cbd5e1;
  }
}

.section-header {
  padding-bottom: 0.6rem;
  border-bottom: 1px solid var(--pl-border);

  h3 {
    margin: 0 0 0.35rem 0;
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--p-text-color);
    letter-spacing: -0.01em;
  }

  .description {
    margin: 0;
    font-size: 0.9rem;
    color: var(--pl-muted);
  }
}

.dot-container {
  display: flex;
  align-items: center;
  gap: 8px;
}
@media (max-width: 760px) {
  .settings-container {
    flex-direction: column;
  }

  .settings-sidebar {
    flex: 0 0 auto;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 0.5rem;
    padding: 0.6rem;
    border-right: 0;
    border-bottom: 1px solid var(--pl-border);
  }

  .sidebar-group {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    flex: 1 1 12rem;
  }

  .sidebar-group-header {
    grid-column: 1 / -1;
  }

  .settings-content {
    padding: 0.9rem;
  }

  .setting-item {
    flex-wrap: wrap;
    gap: 0.65rem;

    .setting-content {
      flex: 1 0 min(100%, 7rem);
      min-width: 0;
      padding-right: 0;
    }
  }
}
</style>
