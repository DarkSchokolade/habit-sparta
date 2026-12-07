import {
  calculateHabitStats,
  detectNewlyUnlockedMilestone,
  getUnlockedMilestones,
} from './streaks';
import { makeLogKey, type Habit, type HabitLogEntry } from '../types/habit';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    name: 'Test Habit',
    icon: 'flame',
    color: 'crimson',
    schedule: { kind: 'daily' },
    target: { kind: 'boolean' },
    createdAt: '2026-11-20',
    archived: false,
    order: 0,
    updatedAt: '2026-11-20T00:00:00Z',
    ...overrides,
  };
}

function makeLogs(habitId: string, entries: [string, number][]): Record<string, HabitLogEntry> {
  const result: Record<string, HabitLogEntry> = {};
  for (const [date, value] of entries) {
    result[makeLogKey(habitId, date)] = {
      habitId,
      date,
      value,
      updatedAt: `${date}T12:00:00Z`,
    };
  }
  return result;
}

describe('streak calculations', () => {
  it('keeps prior daily streak alive while today is pending, and breaks if yesterday was missed', () => {
    const habit = makeHabit({ createdAt: '2026-12-01' });
    const pendingLogs = makeLogs('h1', [
      ['2026-12-02', 1],
      ['2026-12-03', 1],
      ['2026-12-04', 1],
    ]);

    const pendingStats = calculateHabitStats(habit, pendingLogs, '2026-12-05');
    expect(pendingStats.currentStreak).toBe(3);
    expect(pendingStats.bestStreak).toBe(3);

    const brokenStats = calculateHabitStats(habit, pendingLogs, '2026-12-06');
    expect(brokenStats.currentStreak).toBe(0);
    expect(brokenStats.bestStreak).toBe(3);
  });

  it('preserves streaks across off-days on Mon/Wed/Fri schedules and counts bonus completions', () => {
    // 2026-11-30=Mon, 12-02=Wed, 12-04=Fri, 12-05=Sat (off-day)
    const habit = makeHabit({
      createdAt: '2026-11-30',
      schedule: { kind: 'custom_days', days: [1, 3, 5] },
    });
    const logs = makeLogs('h1', [
      ['2026-11-30', 1], // Mon
      ['2026-12-02', 1], // Wed
      ['2026-12-04', 1], // Fri
      ['2026-12-05', 1], // Sat bonus
    ]);

    const stats = calculateHabitStats(habit, logs, '2026-12-05');
    expect(stats.currentStreak).toBe(3);
    expect(stats.bestStreak).toBe(3);
    expect(stats.totalCompletions).toBe(4);
    expect(stats.adherence30d).toBe(100);
    expect(stats.scheduledDays30d).toBe(3);
  });

  it('requires meeting full numeric target (10,000 steps) to advance streak', () => {
    const stepsHabit = makeHabit({
      createdAt: '2026-12-03',
      target: { kind: 'numeric', target: 10000, unit: 'steps', step: 500 },
    });

    const partialLogs = makeLogs('h1', [
      ['2026-12-03', 10000],
      ['2026-12-04', 8500], // incomplete
    ]);
    const partialStats = calculateHabitStats(stepsHabit, partialLogs, '2026-12-05');
    expect(partialStats.currentStreak).toBe(0);
    expect(partialStats.bestStreak).toBe(1);
    expect(partialStats.totalCompletions).toBe(1);

    const completeLogs = makeLogs('h1', [
      ['2026-12-03', 10000],
      ['2026-12-04', 10250],
      ['2026-12-05', 10000],
    ]);
    const completeStats = calculateHabitStats(stepsHabit, completeLogs, '2026-12-05');
    expect(completeStats.currentStreak).toBe(3);
    expect(completeStats.bestStreak).toBe(3);
  });

  it('detects milestone badge unlocks permanently via bestStreak', () => {
    expect(getUnlockedMilestones(2)).toHaveLength(0);
    expect(getUnlockedMilestones(7).map((m) => m.days)).toEqual([3, 7]);
    expect(detectNewlyUnlockedMilestone(2, 3)?.days).toBe(3);
    expect(detectNewlyUnlockedMilestone(6, 7)?.title).toBe('Week Warrior');
    expect(detectNewlyUnlockedMilestone(7, 8)).toBeNull();
  });

  it('zeroes currentStreak while paused and starts fresh on resume without losing bestStreak or 30d adherence', () => {
    const logs = makeLogs('h1', [
      ['2026-12-01', 1],
      ['2026-12-02', 1],
      ['2026-12-03', 1], // 3d milestone unlocked
      ['2026-12-08', 1], // Resumed and logged today
    ]);

    const pausedHabit = makeHabit({
      createdAt: '2026-12-01',
      archived: true,
      pausedPeriods: [{ start: '2026-12-04' }],
    });
    const pausedStats = calculateHabitStats(pausedHabit, logs, '2026-12-07');
    expect(pausedStats.currentStreak).toBe(0);
    expect(pausedStats.bestStreak).toBe(3);
    expect(pausedStats.totalCompletions).toBe(3);
    expect(pausedStats.scheduledDays30d).toBe(3);
    expect(pausedStats.adherence30d).toBe(100);
    expect(getUnlockedMilestones(pausedStats.bestStreak).map((m) => m.days)).toEqual([3]);

    const resumedHabit = makeHabit({
      createdAt: '2026-12-01',
      archived: false,
      pausedPeriods: [{ start: '2026-12-04', end: '2026-12-08' }],
    });
    const resumedStats = calculateHabitStats(resumedHabit, logs, '2026-12-08');
    expect(resumedStats.currentStreak).toBe(1);
    expect(resumedStats.bestStreak).toBe(3);
    expect(resumedStats.totalCompletions).toBe(4);
    expect(resumedStats.scheduledDays30d).toBe(4);
    expect(resumedStats.adherence30d).toBe(100);
  });

  it('does not bridge bestStreak across paused gaps and preserves custom-day streaks paused only on off-days', () => {
    // Mon/Wed/Fri schedule: paused Sat Dec 5 and resumed Sun Dec 6 before Mon Dec 7
    const customHabit = makeHabit({
      createdAt: '2026-11-30',
      schedule: { kind: 'custom_days', days: [1, 3, 5] },
      pausedPeriods: [{ start: '2026-12-05', end: '2026-12-07' }],
    });
    const customLogs = makeLogs('h1', [
      ['2026-11-30', 1], // Mon
      ['2026-12-02', 1], // Wed
      ['2026-12-04', 1], // Fri
    ]);
    const customStats = calculateHabitStats(customHabit, customLogs, '2026-12-07');
    expect(customStats.currentStreak).toBe(3);
    expect(customStats.bestStreak).toBe(3);

    // Daily habit paused for Dec 4..5 must not bridge Dec 1-3 + Dec 6-7 into a 5d bestStreak
    const dailyHabit = makeHabit({
      createdAt: '2026-12-01',
      pausedPeriods: [{ start: '2026-12-04', end: '2026-12-06' }],
    });
    const dailyLogs = makeLogs('h1', [
      ['2026-12-01', 1],
      ['2026-12-02', 1],
      ['2026-12-03', 1],
      ['2026-12-06', 1],
      ['2026-12-07', 1],
    ]);
    const dailyStats = calculateHabitStats(dailyHabit, dailyLogs, '2026-12-07');
    expect(dailyStats.currentStreak).toBe(2);
    expect(dailyStats.bestStreak).toBe(3);
  });
});
