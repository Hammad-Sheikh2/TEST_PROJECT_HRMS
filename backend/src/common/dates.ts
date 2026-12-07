/**
 * Calendar helpers.
 * The API, the entities and the database all use plain 'YYYY-MM-DD' strings for calendar dates.
 * TypeORM reads and writes `date` columns as these strings, so no conversion is needed at the database boundary.
 */

export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The current calendar date in an IANA time zone, as 'YYYY-MM-DD'. */
export function localDateString(timeZone: string, now: Date = new Date()): string {
  // The 'en-CA' locale formats dates as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** 'YYYY-MM-DD' as a UTC-midnight Date. Used for date arithmetic only. */
function toUtcDate(dateOnly: string): Date {
  return new Date(`${dateOnly}T00:00:00.000Z`);
}

function fromUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Adds whole days to a 'YYYY-MM-DD' string. Uses UTC arithmetic, so daylight saving changes do not matter. */
export function addDays(dateOnly: string, days: number): string {
  const date = toUtcDate(dateOnly);
  date.setUTCDate(date.getUTCDate() + days);
  return fromUtcDate(date);
}

/** Day of week for a 'YYYY-MM-DD' string: 0 is Sunday, 6 is Saturday. */
export function dayOfWeek(dateOnly: string): number {
  return toUtcDate(dateOnly).getUTCDay();
}

/** Whole days from start to end (end minus start). */
export function daysBetween(start: string, end: string): number {
  return Math.round((toUtcDate(end).getTime() - toUtcDate(start).getTime()) / 86_400_000);
}

/** True when the value is a real calendar date in YYYY-MM-DD form (rejects things like 2026-02-31). */
export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) {
    return false;
  }
  const date = toUtcDate(value);
  return !Number.isNaN(date.getTime()) && fromUtcDate(date) === value;
}
