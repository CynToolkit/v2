import { afterEach, describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatTime,
  setDateLocale,
  setTimeFormat,
} from "./format-date";

// Built from local fields so the expectation holds in any time zone.
const instant = new Date(2026, 11, 15, 15, 5);

describe("format-date", () => {
  afterEach(() => {
    setTimeFormat("auto");
    setDateLocale("en-US");
  });

  it("follows the interface language when the format is automatic", () => {
    setDateLocale("fr-FR");
    expect(formatTime(instant)).toBe("15:05");
    expect(formatDateTime(instant)).toContain("15:05");
    expect(formatDateTime(instant)).not.toMatch(/AM|PM/i);

    setDateLocale("en-US");
    expect(formatTime(instant)).toMatch(/3:05\s?PM/);
  });

  it("forces 24-hour time whatever the language", () => {
    setTimeFormat("24h");
    expect(formatTime(instant)).toBe("15:05");
    expect(formatDateTime(instant)).toContain("15:05");
    expect(formatDateTime(instant)).not.toMatch(/AM|PM/i);
  });

  it("forces 12-hour time whatever the language", () => {
    setDateLocale("fr-FR");
    setTimeFormat("12h");
    expect(formatTime(instant)).toMatch(/3:05/);
  });

  it("keeps the day, month and year in the interface language", () => {
    setDateLocale("fr-FR");
    expect(formatDate(instant)).toBe("15 déc. 2026");
  });

  it("accepts a Date, a timestamp and an ISO string", () => {
    const iso = instant.toISOString();
    expect(formatDateTime(instant.getTime())).toBe(formatDateTime(iso));
    expect(formatDateTime(instant)).toBe(formatDateTime(iso));
  });
});
