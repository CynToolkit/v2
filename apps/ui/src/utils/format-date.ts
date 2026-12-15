import { ref } from "vue";
import type { TimeFormat } from "@pipelab/shared";

/**
 * Dates shown in the editor are written in the interface language (French gives 24 h, English
 * gives AM/PM), unless the user forces 24-hour or 12-hour time in Settings. The system locale is
 * not used: an English-language machine says nothing about the format its user wants.
 */
export type DateInput = Date | number | string;

const timeFormat = ref<TimeFormat>("auto");
const dateLocale = ref("en-US");

/** The interface language, kept in step by App.vue. */
export const setDateLocale = (value: string) => {
  dateLocale.value = value;
};

export const setTimeFormat = (value: TimeFormat) => {
  timeFormat.value = value;
};

const hourCycle = (): "h23" | "h12" | undefined =>
  timeFormat.value === "24h" ? "h23" : timeFormat.value === "12h" ? "h12" : undefined;

const toDate = (value: DateInput): Date => (value instanceof Date ? value : new Date(value));

// Reading the refs here keeps templates that call these helpers up to date when either changes.
const locale = () => dateLocale.value;

/** "15 Dec 2026" */
export const formatDate = (value: DateInput): string =>
  toDate(value).toLocaleDateString(locale(), { dateStyle: "medium" });

/** "15 Dec 2026, 03:00" */
export const formatDateTime = (value: DateInput): string =>
  toDate(value).toLocaleString(locale(), {
    dateStyle: "medium",
    timeStyle: "short",
    hourCycle: hourCycle(),
  });

/** "03:00" */
export const formatTime = (value: DateInput): string =>
  toDate(value).toLocaleTimeString(locale(), { timeStyle: "short", hourCycle: hourCycle() });
