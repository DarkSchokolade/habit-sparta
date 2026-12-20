import { makeLogKey, type DateKey, type Habit, type HabitLogEntry } from '../types/habit';
import { addDays, getWeekday, parseDateKey } from '../utils/dates';
import {
  getCompletionRatio,
  isHabitActiveOn,
  isHabitCompletedOn,
  isHabitPausedOn,
  isHabitScheduledOn,
} from './streaks';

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
  isPaused: boolean;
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

export function buildWeekColumns(
  endDateKey: DateKey,
  weeks: number,
  buildCell: (date: DateKey, index: number) => HeatmapCell,
): HeatmapWeek[] {
  const safeWeeks = Math.max(1, weeks);
  const endWeekday = getWeekday(endDateKey);
  const gridEnd = addDays(endDateKey, 6 - endWeekday);
  const gridStart = addDays(gridEnd, -(safeWeeks * 7 - 1));

  const columns: HeatmapWeek[] = [];
  let lastLabeledMonth = -1;
  let cellIndex = 0;

  for (let w = 0; w < safeWeeks; w++) {
    const startDate = addDays(gridStart, w * 7);
    const cells: HeatmapCell[] = [];
    let monthLabel: string | undefined;

    for (let d = 0; d < 7; d++) {
      const date = addDays(startDate, d);
      cells.push(buildCell(date, cellIndex++));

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
        isPaused: false,
        isBonus: false,
      };
    }

    const isPaused = !isBeforeCreation && value <= 0 && isHabitPausedOn(habit, date);
    if (isPaused) {
      return {
        date,
        level: 0,
        ratio: 0,
        value: 0,
        target,
        scheduled,
        completed: false,
        isFuture: false,
        isBeforeCreation: false,
        isPaused: true,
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
      isPaused: false,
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
  let earliestDate: DateKey | null = null;
  for (const h of habits) {
    if (earliestDate === null || h.createdAt < earliestDate) {
      earliestDate = h.createdAt;
    }
  }
  for (const entry of Object.values(logs)) {
    if (entry.value > 0 && (earliestDate === null || entry.date < earliestDate)) {
      earliestDate = entry.date;
    }
  }

  return buildWeekColumns(endDateKey, weeks, (date) => {
    const isFuture = date > endDateKey;
    if (isFuture || habits.length === 0) {
      return {
        date,
        level: 0,
        ratio: 0,
        value: 0,
        target: 0,
        scheduled: false,
        completed: false,
        isFuture,
        isBeforeCreation: habits.length === 0,
        isPaused: false,
        isBonus: false,
        scheduledCount: 0,
        completedCount: 0,
      };
    }

    const relevant = habits.filter((h) =>
      isHabitActiveOn(h, date, logs[makeLogKey(h.id, date)]),
    );
    if (relevant.length === 0) {
      const isBeforeCreation = earliestDate === null || date < earliestDate;
      return {
        date,
        level: 0,
        ratio: 0,
        value: 0,
        target: 0,
        scheduled: false,
        completed: false,
        isFuture: false,
        isBeforeCreation,
        isPaused: !isBeforeCreation,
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
        isPaused: false,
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
      isPaused: false,
      isBonus: bonusCompletions > 0,
      scheduledCount: 0,
      completedCount: bonusCompletions,
    };
  });
}
