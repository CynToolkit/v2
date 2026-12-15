/**
 * Five-field cron (`minute hour day-of-month month day-of-week`), read in the time zone of the
 * machine that runs Pipelab. Supports `*`, lists (`1,15`), ranges (`1-5`) and steps (`1-30/5`, or a star and a slash with a number),
 * the usual aliases (`@hourly`, `@daily`, `@weekly`, `@monthly`) and 0 or 7 for Sunday.
 */
export interface CronSchedule {
  minutes: ReadonlySet<number>;
  hours: ReadonlySet<number>;
  daysOfMonth: ReadonlySet<number>;
  months: ReadonlySet<number>;
  daysOfWeek: ReadonlySet<number>;
  /** Both day fields are restricted: cron then runs on a day that matches either of them. */
  dayFieldsAreAlternatives: boolean;
}

const ALIASES: Record<string, string> = {
  "@hourly": "0 * * * *",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@weekly": "0 0 * * 0",
  "@monthly": "0 0 1 * *",
};

const FIELDS = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12 },
  { name: "day of week", min: 0, max: 7 },
] as const;

const parseNumber = (text: string): number | undefined =>
  /^\d{1,2}$/.test(text) ? Number(text) : undefined;

const parseField = (text: string, min: number, max: number): Set<number> | undefined => {
  const values = new Set<number>();
  for (const part of text.split(",")) {
    const [range = "", step, extra] = part.split("/");
    if (extra !== undefined) return undefined;
    const stepSize = step === undefined ? 1 : parseNumber(step);
    if (stepSize === undefined || stepSize < 1) return undefined;
    let from: number | undefined;
    let to: number | undefined;
    if (range === "*") {
      from = min;
      to = max;
    } else if (range.includes("-")) {
      const [start, end, more] = range.split("-");
      if (more !== undefined) return undefined;
      from = parseNumber(start ?? "");
      to = parseNumber(end ?? "");
    } else {
      from = parseNumber(range);
      // `5/10` means from 5 to the end of the field, every 10.
      to = step === undefined ? from : max;
    }
    if (from === undefined || to === undefined || from < min || to > max || from > to)
      return undefined;
    for (let value = from; value <= to; value += stepSize) values.add(value);
  }
  return values.size ? values : undefined;
};

/** The schedule a cron expression describes, or nothing when it is not valid. */
export const parseCron = (expression: string): CronSchedule | undefined => {
  const trimmed = expression.trim();
  const parts = (ALIASES[trimmed.toLowerCase()] ?? trimmed).split(/\s+/);
  if (parts.length !== FIELDS.length) return undefined;
  const sets = parts.map((part, index) => {
    const field = FIELDS[index]!;
    return parseField(part, field.min, field.max);
  });
  const [minutes, hours, daysOfMonth, months, rawDaysOfWeek] = sets;
  if (!minutes || !hours || !daysOfMonth || !months || !rawDaysOfWeek) return undefined;
  const daysOfWeek = new Set([...rawDaysOfWeek].map((day) => day % 7));
  return {
    minutes,
    hours,
    daysOfMonth,
    months,
    daysOfWeek,
    dayFieldsAreAlternatives: parts[2] !== "*" && parts[4] !== "*",
  };
};

/** The shortest wait between two runs inside an hour, wrapping round to the next hour. */
export const shortestCronGapMinutes = (schedule: CronSchedule): number => {
  const minutes = [...schedule.minutes].sort((a, b) => a - b);
  if (minutes.length < 2) return 60;
  let shortest = 60 - minutes[minutes.length - 1]! + minutes[0]!;
  for (let index = 1; index < minutes.length; index += 1)
    shortest = Math.min(shortest, minutes[index]! - minutes[index - 1]!);
  return shortest;
};

const dayMatches = (schedule: CronSchedule, date: Date) => {
  const ofMonth = schedule.daysOfMonth.has(date.getDate());
  const ofWeek = schedule.daysOfWeek.has(date.getDay());
  return schedule.dayFieldsAreAlternatives ? ofMonth || ofWeek : ofMonth && ofWeek;
};

/** The first minute after `from` that the schedule names, or nothing within the next ten years. */
export const nextCronRun = (schedule: CronSchedule, from: Date): Date | undefined => {
  const candidate = new Date(from);
  candidate.setSeconds(0, 0);
  candidate.setMinutes(candidate.getMinutes() + 1);
  const limit = from.getTime() + 10 * 366 * 24 * 3600_000;
  while (candidate.getTime() <= limit) {
    if (!schedule.months.has(candidate.getMonth() + 1)) {
      candidate.setMonth(candidate.getMonth() + 1, 1);
      candidate.setHours(0, 0, 0, 0);
    } else if (!dayMatches(schedule, candidate)) {
      candidate.setDate(candidate.getDate() + 1);
      candidate.setHours(0, 0, 0, 0);
    } else if (!schedule.hours.has(candidate.getHours())) {
      candidate.setHours(candidate.getHours() + 1, 0, 0, 0);
    } else if (!schedule.minutes.has(candidate.getMinutes())) {
      candidate.setMinutes(candidate.getMinutes() + 1, 0, 0);
    } else return candidate;
  }
  return undefined;
};
