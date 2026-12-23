import { makeLogKey, type DateKey, type Habit, type HabitLogEntry, type HabitSchedule } from '../types/habit';
import { WEEKDAY_SHORT, addDays, diffDays, getWeekday } from '../utils/dates';

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  totalCompletions: number;
  adherence30d: number;
  scheduledDays30d: number;
}

export interface MilestoneDefinition {
  days: number;
  title: string;
  subtitle: string;
}

export const MILESTONES: MilestoneDefinition[] = [
  { days: 3, title: 'Spark', subtitle: 'First momentum locked' },
  { days: 7, title: 'Week Warrior', subtitle: '7 scheduled sessions' },
  { days: 14, title: 'Fortnight', subtitle: '14 sessions strong' },
  { days: 30, title: 'Spartan Month', subtitle: '30 sessions unbroken' },
  { days: 66, title: 'Automatic', subtitle: 'Habit wired deep' },
  { days: 100, title: 'Centurion', subtitle: '100-session mastery' },
];

export function isHabitScheduledOn(habit: Habit, dateKey: DateKey): boolean {
  if (habit.schedule.kind === 'daily') return true;
  return habit.schedule.days.includes(getWeekday(dateKey));
}

export function isHabitPausedOn(habit: Habit, dateKey: DateKey): boolean {
  const periods = habit.pausedPeriods;
  if (!periods || periods.length === 0) return false;
  return periods.some(
    (period) => dateKey >= period.start && (period.end === undefined || dateKey < period.end),
  );
}

export function isHabitActiveOn(
  habit: Habit,
  dateKey: DateKey,
  entry?: HabitLogEntry,
): boolean {
  if ((entry?.value ?? 0) > 0) return true;
  if (habit.createdAt > dateKey) return false;
  return !isHabitPausedOn(habit, dateKey);
}

export function formatScheduleLabel(schedule: HabitSchedule): string {
  if (schedule.kind === 'daily') return 'Every day';
  if (schedule.days.length === 0) return 'No days';
  if (schedule.days.length === 7) return 'Every day';
  const sorted = [...schedule.days].sort((a, b) => a - b);
  return sorted.map((d) => WEEKDAY_SHORT[d]).join(' · ');
}

export function getCompletionRatio(habit: Habit, entry?: HabitLogEntry): number {
  if (!entry || entry.value <= 0) return 0;
  if (habit.target.kind === 'boolean') {
    return entry.value >= 1 ? 1 : 0;
  }
  const target = Math.max(1, habit.target.target);
  return Math.min(1, entry.value / target);
}

export function isHabitCompletedOn(habit: Habit, entry?: HabitLogEntry): boolean {
  return getCompletionRatio(habit, entry) >= 1;
}

function getEffectiveStartDate(
  habit: Habit,
  logs: Record<string, HabitLogEntry>,
): DateKey {
  let earliest = habit.createdAt;
  const prefix = `${habit.id}::`;
  for (const key of Object.keys(logs)) {
    if (!key.startsWith(prefix)) continue;
    const entry = logs[key];
    if (entry && entry.value > 0 && entry.date < earliest) {
      earliest = entry.date;
    }
  }
  return earliest;
}

/**
 * Calculates live currentStreak, bestStreak, totalCompletions, and 30-day adherence.
 * Off-days on custom schedules never break streaks; today stays pending until missed.
 */
export function calculateHabitStats(
  habit: Habit,
  logs: Record<string, HabitLogEntry>,
  todayKey: DateKey,
): HabitStats {
  const effectiveStart = getEffectiveStartDate(habit, logs);
  if (effectiveStart > todayKey) {
    return {
      currentStreak: 0,
      bestStreak: 0,
      totalCompletions: 0,
      adherence30d: 0,
      scheduledDays30d: 0,
    };
  }

  // 1. Current streak (walk backward from today to effectiveStart; 0 while paused)
  let currentStreak = 0;
  const totalSpanDays = diffDays(effectiveStart, todayKey);
  if (!habit.archived) {
    for (let offset = 0; offset <= totalSpanDays; offset++) {
      const cursor = addDays(todayKey, -offset);
      if (!isHabitScheduledOn(habit, cursor)) {
        continue;
      }
      if (isHabitPausedOn(habit, cursor)) {
        break;
      }
      const completed = isHabitCompletedOn(habit, logs[makeLogKey(habit.id, cursor)]);
      if (completed) {
        currentStreak += 1;
      } else if (offset === 0) {
        // Today is scheduled and still in progress — keep prior streak intact until midnight.
        continue;
      } else {
        break;
      }
    }
  }

  // 2. Best streak (walk forward chronologically; paused gaps do not bridge streaks)
  let bestStreak = 0;
  let running = 0;
  for (let offset = 0; offset <= totalSpanDays; offset++) {
    const cursor = addDays(effectiveStart, offset);
    if (!isHabitScheduledOn(habit, cursor)) {
      continue;
    }
    if (isHabitPausedOn(habit, cursor)) {
      running = 0;
      continue;
    }
    if (isHabitCompletedOn(habit, logs[makeLogKey(habit.id, cursor)])) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  // 3. Total completions (includes bonus completions on off-days)
  let totalCompletions = 0;
  const prefix = `${habit.id}::`;
  for (const key of Object.keys(logs)) {
    if (!key.startsWith(prefix)) continue;
    const entry = logs[key];
    if (entry && entry.date <= todayKey && isHabitCompletedOn(habit, entry)) {
      totalCompletions += 1;
    }
  }

  // 4. 30-day adherence across active scheduled days within [max(effectiveStart, today - 29), today]
  const rollingStart = addDays(todayKey, -29);
  const adherenceStart = effectiveStart > rollingStart ? effectiveStart : rollingStart;
  const adherenceSpan = diffDays(adherenceStart, todayKey);
  let scheduledDays30d = 0;
  let completedScheduled30d = 0;
  for (let offset = 0; offset <= adherenceSpan; offset++) {
    const cursor = addDays(adherenceStart, offset);
    if (!isHabitScheduledOn(habit, cursor) || isHabitPausedOn(habit, cursor)) continue;
    scheduledDays30d += 1;
    if (isHabitCompletedOn(habit, logs[makeLogKey(habit.id, cursor)])) {
      completedScheduled30d += 1;
    }
  }
  const adherence30d =
    scheduledDays30d === 0 ? 0 : Math.round((completedScheduled30d / scheduledDays30d) * 100);

  return {
    currentStreak,
    bestStreak,
    totalCompletions,
    adherence30d,
    scheduledDays30d,
  };
}

export function getUnlockedMilestones(bestStreak: number): MilestoneDefinition[] {
  return MILESTONES.filter((m) => bestStreak >= m.days);
}

export function getNextMilestone(bestStreak: number): MilestoneDefinition | null {
  return MILESTONES.find((m) => bestStreak < m.days) ?? null;
}

export function detectNewlyUnlockedMilestone(
  prevBest: number,
  nextBest: number,
): MilestoneDefinition | null {
  if (nextBest <= prevBest) return null;
  const unlocked = MILESTONES.filter((m) => prevBest < m.days && nextBest >= m.days);
  return unlocked.length > 0 ? unlocked[unlocked.length - 1] : null;
}

export interface OverallProgressStats {
  bestCurrent: number;
  bestEver: number;
  totalDone: number;
  totalBadges: number;
  avgAdherence: number;
}

/** Computes aggregate progress summary across active and paused habits. */
export function calculateOverallProgressStats(
  habits: Habit[],
  logs: Record<string, HabitLogEntry>,
  todayKey: DateKey,
): OverallProgressStats {
  let bestCurrent = 0;
  let bestEver = 0;
  let totalDone = 0;
  let totalBadges = 0;
  let adherenceSum = 0;
  let adherenceCount = 0;

  for (const habit of habits) {
    const stats = calculateHabitStats(habit, logs, todayKey);
    if (!habit.archived && stats.currentStreak > bestCurrent) {
      bestCurrent = stats.currentStreak;
    }
    if (stats.bestStreak > bestEver) {
      bestEver = stats.bestStreak;
    }
    totalDone += stats.totalCompletions;
    totalBadges += getUnlockedMilestones(stats.bestStreak).length;
    if (stats.scheduledDays30d > 0) {
      adherenceSum += stats.adherence30d;
      adherenceCount += 1;
    }
  }

  return {
    bestCurrent,
    bestEver,
    totalDone,
    totalBadges,
    avgAdherence: adherenceCount > 0 ? Math.round(adherenceSum / adherenceCount) : 0,
  };
}
