<template>
  <div v-if="isDevMode" class="dev-benefits-override" :class="{ collapsed: isCollapsed }">
    <div class="dev-panel">
      <div class="panel-header">
        <h4 v-if="!isCollapsed">{{ t("upgrade.dev-benefits-override") }}</h4>
        <span v-else class="collapsed-title">{{ t("upgrade.dev-tools") }}</span>
        <button class="toggle-btn" @click="toggleCollapse">
          <i class="mdi" :class="isCollapsed ? 'mdi-chevron-up' : 'mdi-chevron-down'"></i>
        </button>
      </div>

      <div v-if="!isCollapsed">
        <div v-for="benefit in benefits" :key="benefit.key" class="benefit-item">
          <div class="benefit-header">
            <span class="benefit-label">{{ t("upgrade.cloud-save") }}</span>
            <select
              :value="auth.devOverrides[benefit.key] || 'actual'"
              class="override-select"
              @change="onOverrideChange(benefit.key, $event)"
            >
              <option value="actual">{{ t("upgrade.use-actual") }}</option>
              <option value="force-on">{{ t("upgrade.force-on") }}</option>
              <option value="force-off">{{ t("upgrade.force-off") }}</option>
            </select>
          </div>
          <div class="status-container">
            <span class="status actual" :class="{ active: actualStatus[benefit.key] }">
              {{
                actualStatus[benefit.key]
                  ? t("upgrade.actual-active")
                  : t("upgrade.actual-inactive")
              }}
            </span>
            <span class="status effective" :class="{ active: effectiveStatus[benefit.key] }">
              {{
                effectiveStatus[benefit.key]
                  ? t("upgrade.effective-active")
                  : t("upgrade.effective-inactive")
              }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useAuth } from "../store/auth";
import { useI18n } from "vue-i18n";

const auth = useAuth();
const { t } = useI18n();
const isCollapsed = ref(true);

const benefits = [{ key: "cloud-save" }] as const;

const isDevMode = computed(() => process.env.NODE_ENV === "development");

const toggleCollapse = () => {
  isCollapsed.value = !isCollapsed.value;
};

const actualStatus = computed(() => ({
  "cloud-save": auth.getActualBenefit("cloud-save"),
}));

const effectiveStatus = computed(() => ({
  "cloud-save": auth.hasBenefit("cloud-save"),
}));

const onOverrideChange = (benefit: string, event: Event) => {
  if (event.target instanceof HTMLSelectElement) auth.setDevOverride(benefit, event.target.value);
};
</script>

<style scoped>
.dev-benefits-override {
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 1000;
}

.dev-panel {
  background: rgba(0, 0, 0, 0.8);
  color: white;
  padding: 16px;
  border-radius: 8px;
  min-width: 300px;
  font-size: 14px;
  transition: all 0.3s ease;
}

.dev-benefits-override.collapsed .dev-panel {
  min-width: auto;
  padding: 8px 12px;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.dev-benefits-override.collapsed .panel-header {
  margin-bottom: 0;
}

.panel-header h4 {
  margin: 0;
  font-size: 16px;
}

.collapsed-title {
  font-weight: bold;
  margin-right: 8px;
}

.toggle-btn {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: white;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.toggle-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}

.benefit-item {
  margin-bottom: 12px;
}

.benefit-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.benefit-label {
  font-weight: 500;
}

.override-select {
  background: rgba(255, 255, 255, 0.1);
  color: white;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 4px;
  padding: 2px 6px;
  font-size: 12px;
}

.override-select:focus {
  outline: none;
  border-color: rgba(255, 255, 255, 0.5);
}

.status-container {
  display: flex;
  gap: 8px;
}

.status {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.2);
}

.status.active {
  background: rgba(34, 197, 94, 0.3);
  color: #22c55e;
}

.status.actual {
  opacity: 0.8;
}
</style>
