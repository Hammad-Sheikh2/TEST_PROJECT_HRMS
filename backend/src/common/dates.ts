/**
 * Calendar helpers.
 * The API uses plain 'YYYY-MM-DD' strings. The database stores them as UTC-midnight dates (@db.Date).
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

/** Converts 'YYYY-MM-DD' to the UTC-midnight Date that Prisma stores for @db.Date. */
export function toDbDate(dateOnly: string): Date {
  return new Date(`${dateOnly}T00:00:00.000Z`);
}

/** Converts a stored @db.Date value back to 'YYYY-MM-DD'. */
export function fromDbDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Adds whole days to a 'YYYY-MM-DD' string. Uses UTC arithmetic, so daylight saving changes do not matter. */
export function addDays(dateOnly: string, days: number): string {
  const date = toDbDate(dateOnly);
  date.setUTCDate(date.getUTCDate() + days);
  return fromDbDate(date);
}

/** Day of week for a 'YYYY-MM-DD' string: 0 is Sunday, 6 is Saturday. */
export function dayOfWeek(dateOnly: string): number {
  return toDbDate(dateOnly).getUTCDay();
}

/** Whole days from start to end (end minus start). */
export function daysBetween(start: string, end: string): number {
  return Math.round((toDbDate(end).getTime() - toDbDate(start).getTime()) / 86_400_000);
}

/** True when the value is a real calendar date in YYYY-MM-DD form (rejects things like 2026-02-31). */
export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) {
    return false;
  }
  const date = toDbDate(value);
  return !Number.isNaN(date.getTime()) && fromDbDate(date) === value;
}
