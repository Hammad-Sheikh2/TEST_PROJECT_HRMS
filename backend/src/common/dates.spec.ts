import { addDays, dayOfWeek, daysBetween, fromDbDate, isValidDateOnly, localDateString, toDbDate } from './dates';

describe('dates', () => {
  it('reports the calendar date in the office time zone, not UTC', () => {
    // 03:00 UTC on Dec 7 is still Dec 6 in New York (UTC-5 in winter)
    const instant = new Date('2026-12-07T03:00:00.000Z');
    expect(localDateString('America/New_York', instant)).toBe('2026-12-06');
    expect(localDateString('UTC', instant)).toBe('2026-12-07');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('accepts real calendar dates and rejects impossible or malformed ones', () => {
    expect(isValidDateOnly('2026-02-28')).toBe(true);
    expect(isValidDateOnly('2026-02-31')).toBe(false);
    expect(isValidDateOnly('2026-2-3')).toBe(false);
    expect(isValidDateOnly('07/12/2026')).toBe(false);
  });

  it('round-trips database dates and reports weekdays', () => {
    expect(fromDbDate(toDbDate('2026-12-07'))).toBe('2026-12-07');
    expect(dayOfWeek('2026-12-07')).toBe(1); // Monday
    expect(daysBetween('2026-12-01', '2026-12-08')).toBe(7);
  });
});
