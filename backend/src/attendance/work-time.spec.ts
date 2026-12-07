import { attendanceState, workedMinutes } from './work-time';

describe('workedMinutes', () => {
  it('rounds to the nearest whole minute', () => {
    // 8 hours 30 minutes 20 seconds is 510.33 minutes
    expect(workedMinutes(new Date('2026-12-07T13:00:00Z'), new Date('2026-12-07T21:30:20Z'))).toBe(510);
  });

  it('never returns a negative value', () => {
    expect(workedMinutes(new Date('2026-12-07T14:00:00Z'), new Date('2026-12-07T13:00:00Z'))).toBe(0);
  });
});

describe('attendanceState', () => {
  it('derives the state of the day from its record', () => {
    expect(attendanceState(null)).toBe('NOT_CLOCKED_IN');
    expect(attendanceState({ clockIn: null, clockOut: null })).toBe('NOT_CLOCKED_IN');
    expect(attendanceState({ clockIn: new Date(), clockOut: null })).toBe('CLOCKED_IN');
    expect(attendanceState({ clockIn: new Date(), clockOut: new Date() })).toBe('CLOCKED_OUT');
  });
});
