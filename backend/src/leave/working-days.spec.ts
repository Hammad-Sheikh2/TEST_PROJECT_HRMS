import { countWorkingDays } from './working-days';

describe('countWorkingDays', () => {
  it('counts Monday to Friday only', () => {
    // Mon 2026-12-07 to Sun 2026-12-13 has five weekdays
    expect(countWorkingDays('2026-12-07', '2026-12-13', new Set())).toBe(5);
  });

  it('skips company holidays that fall on weekdays', () => {
    expect(countWorkingDays('2026-12-07', '2026-12-13', new Set(['2026-12-09']))).toBe(4);
  });

  it('returns zero for a weekend-only range and for an inverted range', () => {
    expect(countWorkingDays('2026-12-12', '2026-12-13', new Set())).toBe(0);
    expect(countWorkingDays('2026-12-10', '2026-12-07', new Set())).toBe(0);
  });
});
