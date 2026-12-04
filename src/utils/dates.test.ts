import {
  addDays,
  diffDays,
  formatDisplayDate,
  getDateRange,
  isValidDateKey,
  parseDateKey,
  toDateKey,
} from './dates';

describe('dates utilities', () => {
  it('formats local dates without UTC midnight drift', () => {
    const lateNight = new Date(2026, 11, 4, 23, 55, 0); // Dec 4, 2026 23:55 local
    const earlyMorning = new Date(2026, 11, 5, 0, 5, 0); // Dec 5, 2026 00:05 local
    expect(toDateKey(lateNight)).toBe('2026-12-04');
    expect(toDateKey(earlyMorning)).toBe('2026-12-05');
  });

  it('validates real calendar dates including leap years', () => {
    expect(isValidDateKey('2024-02-29')).toBe(true);
    expect(isValidDateKey('2025-02-29')).toBe(false);
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('2026-12-05')).toBe(true);
    expect(isValidDateKey('12-05-2026')).toBe(false);
  });

  it('adds and diffs calendar days cleanly across month/year boundaries', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-01-02', -3)).toBe('2025-12-30');
    expect(diffDays('2026-12-01', '2026-12-05')).toBe(4);
    expect(getDateRange('2026-12-03', '2026-12-05')).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
    expect(parseDateKey('2026-12-05').getHours()).toBe(12);
  });

  it('formats display labels for today, yesterday, and older dates', () => {
    expect(formatDisplayDate('2026-12-05', '2026-12-05')).toBe('Today');
    expect(formatDisplayDate('2026-12-04', '2026-12-05')).toBe('Yesterday');
    expect(formatDisplayDate('2026-12-01', '2026-12-05')).toContain('Dec');
  });
});
