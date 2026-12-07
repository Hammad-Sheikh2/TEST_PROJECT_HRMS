import { addDays, dayOfWeek } from '../common/dates';

/**
 * Counts Monday to Friday days from start to end (both included), skipping company holidays.
 * Dates are 'YYYY-MM-DD' strings. Returns 0 when start is after end.
 */
export function countWorkingDays(start: string, end: string, holidays: ReadonlySet<string>): number {
  let count = 0;
  for (let day = start; day <= end; day = addDays(day, 1)) {
    const weekday = dayOfWeek(day);
    const isWeekend = weekday === 0 || weekday === 6;
    if (!isWeekend && !holidays.has(day)) {
      count++;
    }
  }
  return count;
}
