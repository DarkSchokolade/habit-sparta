import type { DateKey, Weekday } from '../types/habit';

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Formats a local Date into 'YYYY-MM-DD' without UTC conversion drift. */
export function toDateKey(date: Date): DateKey {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(now: Date = new Date()): DateKey {
  return toDateKey(now);
}

/** Validates that a value is a real calendar date in 'YYYY-MM-DD' format. */
export function isValidDateKey(value: unknown): value is DateKey {
  if (typeof value !== 'string') return false;
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

/** Parses 'YYYY-MM-DD' at local noon so DST shifts never alter the calendar date. */
export function parseDateKey(key: DateKey): Date {
  const match = DATE_KEY_PATTERN.exec(key);
  if (!match) {
    throw new Error(`Invalid DateKey: ${key}`);
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
}

export function addDays(key: DateKey, delta: number): DateKey {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + delta);
  return toDateKey(date);
}

export function diffDays(startKey: DateKey, endKey: DateKey): number {
  const start = parseDateKey(startKey);
  const end = parseDateKey(endKey);
  const utcStart = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const utcEnd = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((utcEnd - utcStart) / MS_PER_DAY);
}

export function getWeekday(key: DateKey): Weekday {
  return parseDateKey(key).getDay() as Weekday;
}

export function getDateRange(startKey: DateKey, endKey: DateKey): DateKey[] {
  if (startKey > endKey) return [];
  const totalDays = diffDays(startKey, endKey);
  const result: DateKey[] = [];
  for (let i = 0; i <= totalDays; i++) {
    result.push(addDays(startKey, i));
  }
  return result;
}

export function formatDisplayDate(key: DateKey, todayKey: DateKey): string {
  if (key === todayKey) return 'Today';
  if (key === addDays(todayKey, -1)) return 'Yesterday';
  const date = parseDateKey(key);
  const sameYear = date.getFullYear() === parseDateKey(todayKey).getFullYear();
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function formatFullDate(key: DateKey): string {
  return parseDateKey(key).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatMonthDay(key: DateKey): string {
  return parseDateKey(key).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}
