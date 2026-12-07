/** Minutes between clock-in and clock-out, rounded to the nearest minute. Never negative. */
export function workedMinutes(clockIn: Date, clockOut: Date): number {
  const minutes = Math.round((clockOut.getTime() - clockIn.getTime()) / 60_000);
  return Math.max(0, minutes);
}

export type AttendanceState = 'NOT_CLOCKED_IN' | 'CLOCKED_IN' | 'CLOCKED_OUT';

/** Where the employee is in the day, from that day's record (null when there is no record). */
export function attendanceState(record: { clockIn: Date | null; clockOut: Date | null } | null): AttendanceState {
  if (!record || !record.clockIn) {
    return 'NOT_CLOCKED_IN';
  }
  return record.clockOut ? 'CLOCKED_OUT' : 'CLOCKED_IN';
}
