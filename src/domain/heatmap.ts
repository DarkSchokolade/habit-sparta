import { makeLogKey, type DateKey, type Habit, type HabitLogEntry } from '../types/habit';
import { addDays, getWeekday, parseDateKey } from '../utils/dates';
import { getCompletionRatio, isHabitCompletedOn, isHabitScheduledOn } from './streaks';

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatmapCell {
  date: DateKey;
  level: HeatmapLevel;
  ratio: number;
  value: number;
  target: number;
  scheduled: boolean;
  completed: boolean;
  isFuture: boolean;
  isBeforeCreation: boolean;
  isBonus: boolean;
  scheduledCount?: number;
  completedCount?: number;
}

export interface HeatmapWeek {
  startDate: DateKey;
  monthLabel?: string;
  cells: HeatmapCell[];
}

function ratioToLevel(ratio: number, isFullComplete: boolean): HeatmapLevel {
  if (isFullComplete || ratio >= 1) return 4;
  if (ratio >= 0.66) return 3;
  if (ratio >= 0.33) return 2;
  if (ratio > 0) return 1;
  return 0;
}

function buildWeekColumns(
  endDateKey: DateKey,
  weeks: number,
  buildCell: (date: DateKey) => HeatmapCell,
): HeatmapWeek[] {
  const safeWeeks = Math.max(1, weeks);
  const endWeekday = getWeekday(endDateKey);
  const gridEnd = addDays(endDateKey, 6 - endWeekday);
  const gridStart = addDays(gridEnd, -(safeWeeks * 7 - 1));

  const columns: HeatmapWeek[] = [];
  let lastLabeledMonth = -1;

  for (let w = 0; w < safeWeeks; w++) {
    const startDate = addDays(gridStart, w * 7);
    const cells: HeatmapCell[] = [];
    let monthLabel: string | undefined;

    for (let d = 0; d < 7; d++) {
      const date = addDays(startDate, d);
      cells.push(buildCell(date));

      const parsed = parseDateKey(date);
      const month = parsed.getMonth();
      if (parsed.getDate() === 1 || (w === 0 && d === 0 && parsed.getDate() <= 21)) {
        if (month !== lastLabeledMonth) {
          monthLabel = parsed.toLocaleDateString('en-US', { month: 'short' });
          lastLabeledMonth = month;
        }
      }
    }

    columns.push({ startDate, monthLabel, cells });
  }

  return columns;
}

export function buildHabitHeatmap(
  habit: Habit,
  logs: Record<string, HabitLogEntry>,
  endDateKey: DateKey,
  weeks = 20,
): HeatmapWeek[] {
  const target = habit.target.kind === 'numeric' ? habit.target.target : 1;

  return buildWeekColumns(endDateKey, weeks, (date) => {
    const isFuture = date > endDateKey;
    const entry = logs[makeLogKey(habit.id, date)];
    const value = entry?.value ?? 0;
    const isBeforeCreation = date < habit.createdAt && value <= 0;
    const scheduled = isHabitScheduledOn(habit, date);

    if (isFuture) {
      return {
        date,
        level: 0,
        ratio: 0,
        value: 0,
        target,
        scheduled,
        completed: false,
        isFuture: true,
        isBeforeCreation: false,
        isBonus: false,
      };
    }

    const ratio = getCompletionRatio(habit, entry);
    const completed = isHabitCompletedOn(habit, entry);
    const level = ratioToLevel(ratio, completed);

    return {
      date,
      level,
      ratio,
      value,
      target,
      scheduled,
      completed,
      isFuture: false,
      isBeforeCreation,
      isBonus: !scheduled && completed,
    };
  });
}

export function buildOverallHeatmap(
  habits: Habit[],
  logs: Record<string, HabitLogEntry>,
  endDateKey: DateKey,
  weeks = 20,
): HeatmapWeek[] {
  const activeHabits = habits.filter((h) => !h.archived);

  return buildWeekColumns(endDateKey, weeks, (date) => {
    const isFuture = date > endDateKey;
    if (isFuture || activeHabits.length === 0) {
      return {
        date,
        level: 0,
        ratio: 0,
        value: 0,
        target: 0,
        scheduled: false,
        completed: false,
        isFuture,
        isBeforeCreation: activeHabits.length === 0,
        isBonus: false,
        scheduledCount: 0,
        completedCount: 0,
      };
    }

    const relevant = activeHabits.filter(
      (h) => h.createdAt <= date || Boolean(logs[makeLogKey(h.id, date)]),
    );
    if (relevant.length === 0) {
      return {
        date,
        level: 0,
        ratio: 0,
        value: 0,
        target: 0,
        scheduled: false,
        completed: false,
        isFuture: false,
        isBeforeCreation: true,
        isBonus: false,
        scheduledCount: 0,
        completedCount: 0,
      };
    }

    const scheduled = relevant.filter((h) => isHabitScheduledOn(h, date));
    if (scheduled.length > 0) {
      let ratioSum = 0;
      let completedCount = 0;
      for (const h of scheduled) {
        const entry = logs[makeLogKey(h.id, date)];
        ratioSum += getCompletionRatio(h, entry);
        if (isHabitCompletedOn(h, entry)) completedCount += 1;
      }
      const avgRatio = ratioSum / scheduled.length;
      const allDone = completedCount === scheduled.length;
      return {
        date,
        level: ratioToLevel(avgRatio, allDone),
        ratio: avgRatio,
        value: completedCount,
        target: scheduled.length,
        scheduled: true,
        completed: allDone,
        isFuture: false,
        isBeforeCreation: false,
        isBonus: false,
        scheduledCount: scheduled.length,
        completedCount,
      };
    }

    // Off-day across all active habits: reflect bonus completions if logged.
    let bonusCompletions = 0;
    for (const h of relevant) {
      if (isHabitCompletedOn(h, logs[makeLogKey(h.id, date)])) {
        bonusCompletions += 1;
      }
    }
    return {
      date,
      level: bonusCompletions > 0 ? 2 : 0,
      ratio: bonusCompletions > 0 ? 1 : 0,
      value: bonusCompletions,
      target: 0,
      scheduled: false,
      completed: bonusCompletions > 0,
      isFuture: false,
      isBeforeCreation: false,
      isBonus: bonusCompletions > 0,
      scheduledCount: 0,
      completedCount: bonusCompletions,
    };
  });
}
