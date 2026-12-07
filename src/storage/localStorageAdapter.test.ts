import {
  LocalStorageHabitRepository,
  parseAndValidateImportJson,
} from './localStorageAdapter';
import type { AppDataSnapshot } from '../types/habit';

describe('storage & JSON backup validation', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves and reloads a valid snapshot via LocalStorageHabitRepository', () => {
    const repo = new LocalStorageHabitRepository('habit-sparta-test');
    const snapshot: AppDataSnapshot = {
      schemaVersion: 1,
      exportedAt: '2026-12-05T00:00:00Z',
      habits: [
        {
          id: 'h1',
          name: '10k Daily Steps',
          icon: 'footprints',
          color: 'emerald',
          schedule: { kind: 'daily' },
          target: { kind: 'numeric', target: 10000, unit: 'steps', step: 500 },
          createdAt: '2026-12-01',
          archived: false,
          order: 0,
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
      logs: {
        'h1::2026-12-04': {
          habitId: 'h1',
          date: '2026-12-04',
          value: 8420,
          updatedAt: '2026-12-04T20:00:00Z',
        },
      },
    };

    repo.save(snapshot);
    const loaded = repo.load();
    expect(loaded.habits).toHaveLength(1);
    expect(loaded.habits[0].name).toBe('10k Daily Steps');
    expect(loaded.logs['h1::2026-12-04']?.value).toBe(8420);
  });

  it('rejects malformed JSON, unsupported versions, and invalid habit configs on import', () => {
    expect(parseAndValidateImportJson('not json').ok).toBe(false);
    expect(parseAndValidateImportJson(JSON.stringify({ schemaVersion: 2, habits: [], logs: {} })).ok).toBe(false);

    const invalidCustomSchedule = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-05T00:00:00Z',
      habits: [
        {
          id: 'h1',
          name: 'Empty Days',
          icon: 'flame',
          color: 'crimson',
          schedule: { kind: 'custom_days', days: [] },
          target: { kind: 'boolean' },
          createdAt: '2026-12-05',
          archived: false,
          order: 0,
        },
      ],
      logs: {},
    });
    expect(parseAndValidateImportJson(invalidCustomSchedule).ok).toBe(false);

    const invalidLogDate = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-05T00:00:00Z',
      habits: [
        {
          id: 'h1',
          name: 'Valid Habit',
          icon: 'flame',
          color: 'crimson',
          schedule: { kind: 'daily' },
          target: { kind: 'boolean' },
          createdAt: '2026-12-05',
          archived: false,
          order: 0,
        },
      ],
      logs: {
        'h1::2026-02-30': { habitId: 'h1', date: '2026-02-30', value: 1 },
      },
    });
    expect(parseAndValidateImportJson(invalidLogDate).ok).toBe(false);

    const invalidPausedRange = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-05T00:00:00Z',
      habits: [
        {
          id: 'h1',
          name: 'Bad Pause',
          icon: 'flame',
          color: 'crimson',
          schedule: { kind: 'daily' },
          target: { kind: 'boolean' },
          createdAt: '2026-12-01',
          archived: false,
          pausedPeriods: [{ start: '2026-12-05', end: '2026-12-03' }],
          order: 0,
        },
      ],
      logs: {},
    });
    expect(parseAndValidateImportJson(invalidPausedRange).ok).toBe(false);
  });

  it('round-trips pausedPeriods and migrates legacy archived: true backups without pausedPeriods', () => {
    const legacyBackup = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-05T00:00:00Z',
      habits: [
        {
          id: 'legacy',
          name: 'Legacy Archived',
          icon: 'flame',
          color: 'amber',
          schedule: { kind: 'daily' },
          target: { kind: 'boolean' },
          createdAt: '2026-11-20',
          archived: true,
          order: 0,
          updatedAt: '2026-12-02T12:00:00Z',
        },
        {
          id: 'modern',
          name: 'Modern Paused',
          icon: 'book',
          color: 'cyan',
          schedule: { kind: 'daily' },
          target: { kind: 'boolean' },
          createdAt: '2026-11-20',
          archived: true,
          pausedPeriods: [
            { start: '2026-11-25', end: '2026-11-28' },
            { start: '2026-12-03' },
          ],
          order: 1,
          updatedAt: '2026-12-03T12:00:00Z',
        },
      ],
      logs: {},
    });

    const result = parseAndValidateImportJson(legacyBackup);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.summary.habitCount).toBe(2);
    expect(result.summary.activeHabitCount).toBe(0);
    expect(result.data.habits[0].pausedPeriods).toEqual([{ start: '2026-12-02' }]);
    expect(result.data.habits[1].pausedPeriods).toEqual([
      { start: '2026-11-25', end: '2026-11-28' },
      { start: '2026-12-03' },
    ]);
  });
});
