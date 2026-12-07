import { buildHabitHeatmap, buildOverallHeatmap } from './heatmap';
import { makeLogKey, type Habit, type HabitLogEntry } from '../types/habit';

describe('heatmap builders', () => {
  const numericHabit: Habit = {
    id: 'steps',
    name: '10k Steps',
    icon: 'footprints',
    color: 'emerald',
    schedule: { kind: 'daily' },
    target: { kind: 'numeric', target: 10000, unit: 'steps', step: 500 },
    createdAt: '2026-12-01',
    archived: false,
    order: 0,
    updatedAt: '2026-12-01T00:00:00Z',
  };

  it('maps partial numeric progress into intensity levels 0..4 and masks future days', () => {
    const logs: Record<string, HabitLogEntry> = {
      [makeLogKey('steps', '2026-12-01')]: { habitId: 'steps', date: '2026-12-01', value: 1500, updatedAt: '' },
      [makeLogKey('steps', '2026-12-02')]: { habitId: 'steps', date: '2026-12-02', value: 4500, updatedAt: '' },
      [makeLogKey('steps', '2026-12-03')]: { habitId: 'steps', date: '2026-12-03', value: 7500, updatedAt: '' },
      [makeLogKey('steps', '2026-12-04')]: { habitId: 'steps', date: '2026-12-04', value: 10000, updatedAt: '' },
    };

    // 2026-12-04 is Friday, so 2026-12-05 (Saturday) is in the same final week column and marked future
    const weeks = buildHabitHeatmap(numericHabit, logs, '2026-12-04', 2);
    expect(weeks).toHaveLength(2);
    const cells = weeks.flatMap((w) => w.cells);
    const byDate = new Map(cells.map((c) => [c.date, c]));

    expect(byDate.get('2026-12-01')?.level).toBe(1);
    expect(byDate.get('2026-12-02')?.level).toBe(2);
    expect(byDate.get('2026-12-03')?.level).toBe(3);
    expect(byDate.get('2026-12-04')?.level).toBe(4);
    expect(byDate.get('2026-12-05')?.isFuture).toBe(true);
    expect(byDate.get('2026-11-30')?.isBeforeCreation).toBe(true);
  });

  it('aggregates overall daily completion across multiple active habits', () => {
    const boolHabit: Habit = {
      id: 'read',
      name: 'Read',
      icon: 'book',
      color: 'amber',
      schedule: { kind: 'daily' },
      target: { kind: 'boolean' },
      createdAt: '2026-12-01',
      archived: false,
      order: 1,
      updatedAt: '2026-12-01T00:00:00Z',
    };

    const logs: Record<string, HabitLogEntry> = {
      [makeLogKey('steps', '2026-12-03')]: { habitId: 'steps', date: '2026-12-03', value: 10000, updatedAt: '' },
      [makeLogKey('steps', '2026-12-04')]: { habitId: 'steps', date: '2026-12-04', value: 10000, updatedAt: '' },
      [makeLogKey('read', '2026-12-04')]: { habitId: 'read', date: '2026-12-04', value: 1, updatedAt: '' },
    };

    const weeks = buildOverallHeatmap([numericHabit, boolHabit], logs, '2026-12-04', 2);
    const cells = new Map(weeks.flatMap((w) => w.cells).map((c) => [c.date, c]));

    expect(cells.get('2026-12-03')?.completedCount).toBe(1);
    expect(cells.get('2026-12-03')?.scheduledCount).toBe(2);
    expect(cells.get('2026-12-03')?.level).toBe(2);
    expect(cells.get('2026-12-04')?.completedCount).toBe(2);
    expect(cells.get('2026-12-04')?.level).toBe(4);
  });

  it('marks unlogged paused days on habit heatmaps and preserves paused habits historical activity in overall heatmap', () => {
    const pausedHabit: Habit = {
      id: 'read',
      name: 'Read',
      icon: 'book',
      color: 'amber',
      schedule: { kind: 'daily' },
      target: { kind: 'boolean' },
      createdAt: '2026-12-01',
      archived: true,
      pausedPeriods: [{ start: '2026-12-03' }],
      order: 0,
      updatedAt: '2026-12-03T00:00:00Z',
    };

    const logs: Record<string, HabitLogEntry> = {
      [makeLogKey('read', '2026-12-01')]: { habitId: 'read', date: '2026-12-01', value: 1, updatedAt: '' },
      [makeLogKey('read', '2026-12-02')]: { habitId: 'read', date: '2026-12-02', value: 1, updatedAt: '' },
    };

    const habitCells = new Map(
      buildHabitHeatmap(pausedHabit, logs, '2026-12-04', 2)
        .flatMap((w) => w.cells)
        .map((c) => [c.date, c]),
    );
    expect(habitCells.get('2026-12-02')?.level).toBe(4);
    expect(habitCells.get('2026-12-02')?.isPaused).toBe(false);
    expect(habitCells.get('2026-12-03')?.isPaused).toBe(true);
    expect(habitCells.get('2026-12-03')?.level).toBe(0);
    expect(habitCells.get('2026-12-04')?.isPaused).toBe(true);

    const overallCells = new Map(
      buildOverallHeatmap([pausedHabit], logs, '2026-12-04', 2)
        .flatMap((w) => w.cells)
        .map((c) => [c.date, c]),
    );
    expect(overallCells.get('2026-12-02')?.completedCount).toBe(1);
    expect(overallCells.get('2026-12-02')?.scheduledCount).toBe(1);
    expect(overallCells.get('2026-12-02')?.level).toBe(4);
    expect(overallCells.get('2026-12-03')?.isPaused).toBe(true);
    expect(overallCells.get('2026-12-03')?.isBeforeCreation).toBe(false);
    expect(overallCells.get('2026-11-30')?.isBeforeCreation).toBe(true);
  });
});
