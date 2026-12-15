import { reactive } from "vue";
import type { LocalePreference, TimeFormat } from "@pipelab/shared";
import { LOCALES, TIME_FORMATS } from "@pipelab/shared";

export interface BrowserPreferences {
  theme: "light" | "dark";
  locale: LocalePreference;
  timeFormat: TimeFormat;
}

type PreferenceStorage = Pick<Storage, "getItem" | "setItem">;

const defaultPreferences: BrowserPreferences = {
  theme: "light",
  locale: "auto",
  timeFormat: "auto",
};

const browserStorage = (): PreferenceStorage | undefined => {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
};

/** The saved language choice equal to `value` ("auto" or a supported language), if any. */
export const findLocale = (value: unknown): LocalePreference | undefined =>
  value === "auto" ? "auto" : LOCALES.find((locale) => locale === value);

export const readBrowserPreferences = (
  storage: Pick<Storage, "getItem"> | undefined = browserStorage(),
): BrowserPreferences => {
  if (!storage) return { ...defaultPreferences };
  try {
    const theme = storage.getItem("pipelab.theme");
    const locale = storage.getItem("pipelab.locale");
    const timeFormat = TIME_FORMATS.find(
      (known) => known === storage.getItem("pipelab.timeFormat"),
    );
    return {
      theme: theme === "dark" || theme === "light" ? theme : defaultPreferences.theme,
      locale: findLocale(locale) ?? defaultPreferences.locale,
      timeFormat: timeFormat ?? defaultPreferences.timeFormat,
    };
  } catch {
    return { ...defaultPreferences };
  }
};

export const browserPreferences = reactive(readBrowserPreferences());

export const saveBrowserPreference = <Key extends keyof BrowserPreferences>(
  key: Key,
  value: BrowserPreferences[Key],
  storage: Pick<Storage, "setItem"> | undefined = browserStorage(),
): boolean => {
  if (!storage) return false;
  try {
    storage.setItem(`pipelab.${key}`, value);
  } catch {
    return false;
  }
  browserPreferences[key] = value;
  return true;
};
