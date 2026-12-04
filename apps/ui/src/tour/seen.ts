import { toRaw } from "vue";
import { useAppSettings } from "@renderer/store/settings";

// Until the saved settings arrive the store holds defaults; acting on those would replay tours
// for people who finished them, or overwrite what they saved.
const loadedSettings = () => {
  const store = useAppSettings();
  return store.loaded ? store.settings : undefined;
};

/** Have the saved settings arrived? Until then `isTourSeen` has nothing to go on. */
export const settingsLoaded = () => useAppSettings().loaded;

/** Has this page tour been shown (or declined) already? Saved in `settings.tours.seen`. */
export const isTourSeen = (id: string) => loadedSettings()?.tours.seen?.includes(id) ?? false;

/**
 * Page tips only start for people who went through (or turned down) the first-workflow tour,
 * so they never talk over it, nor greet someone who just said they don't want a tour.
 */
export const areTipsEnabled = () => useAppSettings().settings?.tours.dashboard.completed === true;

/** Remember tours as seen. `onboarded` also records that the first-workflow tour is behind them. */
export const rememberTours = async (ids: readonly string[], { onboarded = false } = {}) => {
  const store = useAppSettings();
  const settings = loadedSettings();
  if (!settings) return;
  const seen = new Set(settings.tours.seen ?? []);
  ids.forEach((id) => seen.add(id));
  const alreadyOnboarded = settings.tours.dashboard.completed;
  if (seen.size === (settings.tours.seen?.length ?? 0) && (!onboarded || alreadyOnboarded)) return;
  await store.updateSettings({
    ...toRaw(settings),
    tours: {
      ...settings.tours,
      dashboard: onboarded ? { step: 0, completed: true } : settings.tours.dashboard,
      seen: [...seen],
    },
  });
};
