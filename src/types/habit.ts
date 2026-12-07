export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun .. 6 = Sat
export type DateKey = string; // Local calendar date 'YYYY-MM-DD'

export type HabitColorId =
  | 'crimson'
  | 'emerald'
  | 'amber'
  | 'cyan'
  | 'violet'
  | 'magenta'
  | 'lime'
  | 'cobalt';

export type HabitSchedule =
  | { kind: 'daily' }
  | { kind: 'custom_days'; days: Weekday[] };

export type HabitTarget =
  | { kind: 'boolean' }
  | { kind: 'numeric'; target: number; unit: string; step: number };

export interface PausedPeriod {
  start: DateKey;
  end?: DateKey;
}

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: HabitColorId;
  schedule: HabitSchedule;
  target: HabitTarget;
  createdAt: DateKey;
  archived: boolean;
  pausedPeriods?: PausedPeriod[];
  order: number;
  updatedAt: string;
}

export interface HabitLogEntry {
  habitId: string;
  date: DateKey;
  value: number;
  updatedAt: string;
}

export interface AppDataSnapshot {
  schemaVersion: 1;
  exportedAt: string;
  habits: Habit[];
  logs: Record<string, HabitLogEntry>;
}

export interface HabitDraft {
  name: string;
  icon: string;
  color: HabitColorId;
  schedule: HabitSchedule;
  target: HabitTarget;
}

export function makeLogKey(habitId: string, date: DateKey): string {
  return `${habitId}::${date}`;
}
