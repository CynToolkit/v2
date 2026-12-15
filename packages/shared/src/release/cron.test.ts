import { describe, expect, it } from "vitest";
import { nextCronRun, parseCron, shortestCronGapMinutes } from "./cron";

const next = (expression: string, from: Date) => {
  const schedule = parseCron(expression);
  if (!schedule) throw new Error(`invalid: ${expression}`);
  return nextCronRun(schedule, from);
};

describe("parseCron", () => {
  it("reads lists, ranges and steps", () => {
    const schedule = parseCron("0,30 9-11 */10 1,6 1-5")!;
    expect([...schedule.minutes]).toEqual([0, 30]);
    expect([...schedule.hours]).toEqual([9, 10, 11]);
    expect([...schedule.daysOfMonth]).toEqual([1, 11, 21, 31]);
    expect([...schedule.months]).toEqual([1, 6]);
    expect([...schedule.daysOfWeek]).toEqual([1, 2, 3, 4, 5]);
  });

  it("treats 7 as Sunday and accepts aliases", () => {
    expect([...parseCron("0 0 * * 7")!.daysOfWeek]).toEqual([0]);
    expect([...parseCron("@hourly")!.minutes]).toEqual([0]);
    expect(parseCron("@daily")).toBeDefined();
  });

  it("rejects what is not cron", () => {
    for (const bad of [
      "",
      "* * * *",
      "* * * * * *",
      "60 * * * *",
      "* 24 * * *",
      "5-1 * * * *",
      "*/0 * * * *",
      "a * * * *",
      "1/2/3 * * * *",
    ])
      expect(parseCron(bad), bad).toBeUndefined();
  });
});

describe("nextCronRun", () => {
  it("finds the next minute, hour and day", () => {
    expect(next("*/15 * * * *", new Date(2026, 11, 14, 10, 7, 30))).toEqual(
      new Date(2026, 11, 14, 10, 15),
    );
    expect(next("0 3 * * *", new Date(2026, 11, 14, 10, 0))).toEqual(new Date(2026, 11, 15, 3, 0));
    expect(next("0 3 * * *", new Date(2026, 11, 14, 1, 0))).toEqual(new Date(2026, 11, 14, 3, 0));
  });

  it("never returns the current minute", () => {
    expect(next("0 10 * * *", new Date(2026, 11, 14, 10, 0))).toEqual(
      new Date(2026, 11, 15, 10, 0),
    );
  });

  it("follows the weekday and the month", () => {
    // 2026-12-14 is a Monday.
    expect(next("0 9 * * 3", new Date(2026, 11, 14, 12, 0))).toEqual(new Date(2026, 11, 16, 9, 0));
    expect(next("0 0 1 3 *", new Date(2026, 11, 14))).toEqual(new Date(2027, 2, 1, 0, 0));
  });

  it("runs on either day field when both are restricted", () => {
    // The 15th, or any Friday: Friday 2026-12-18 comes first.
    expect(next("0 0 15 * 5", new Date(2026, 11, 14, 12, 0))).toEqual(new Date(2026, 11, 15, 0, 0));
    expect(next("0 0 20 * 5", new Date(2026, 11, 14, 12, 0))).toEqual(new Date(2026, 11, 18, 0, 0));
  });

  it("gives up on a date that never comes", () => {
    expect(next("0 0 31 2 *", new Date(2026, 0, 1))).toBeUndefined();
  });
});

describe("shortestCronGapMinutes", () => {
  it("measures the gap inside the hour, wrapping round", () => {
    expect(shortestCronGapMinutes(parseCron("*/5 * * * *")!)).toBe(5);
    expect(shortestCronGapMinutes(parseCron("0,2 * * * *")!)).toBe(2);
    expect(shortestCronGapMinutes(parseCron("55,2 * * * *")!)).toBe(7);
    expect(shortestCronGapMinutes(parseCron("30 * * * *")!)).toBe(60);
    expect(shortestCronGapMinutes(parseCron("* * * * *")!)).toBe(1);
  });
});
