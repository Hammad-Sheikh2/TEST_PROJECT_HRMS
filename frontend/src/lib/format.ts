import type { AttendanceState } from '../api/types';

/** The date part of an API date. Dates arrive as 'YYYY-MM-DD' or as ISO timestamps. */
export function formatDate(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : '—';
}

/** A timestamp in the browser's time zone, for reading. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  return new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Worked minutes as "8h 05m". */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) {
    return '—';
  }
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

/** Today's date in the browser's time zone, as 'YYYY-MM-DD'. */
export function todayIso(): string {
  return new Date().toLocaleDateString('en-CA');
}

export function attendanceLabel(state: AttendanceState): string {
  switch (state) {
    case 'CLOCKED_IN':
      return 'Clocked in';
    case 'CLOCKED_OUT':
      return 'Clocked out for the day';
    case 'NOT_CLOCKED_IN':
      return 'Not clocked in';
  }
}
