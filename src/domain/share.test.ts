import {
  buildHabitSharePayload,
  buildInviteLandingUrl,
  buildOverallSharePayload,
  buildShareTextMessage,
  buildShareUrl,
  decodeSharePayload,
  encodeSharePayload,
  extractShareTokenFromHash,
  reconstructShareHeatmapWeeks,
  rleDecodeShareCells,
  rleEncodeShareCells,
} from './share';
import { makeLogKey, type Habit, type HabitLogEntry } from '../types/habit';
import type { ShareCellCode } from '../types/share';

const stepsHabit: Habit = {
  id: 'steps',
  name: '10k Daily Steps',
  icon: 'footprints',
  color: 'emerald',
  schedule: { kind: 'daily' },
  target: { kind: 'numeric', target: 10000, unit: 'steps', step: 500 },
  createdAt: '2026-11-20',
  archived: false,
  order: 0,
  updatedAt: '2026-11-20T00:00:00Z',
};

const workoutHabit: Habit = {
  id: 'workout',
  name: 'Strength Training ⚡',
  icon: '⚡',
  color: 'crimson',
  schedule: { kind: 'custom_days', days: [1, 3, 5] },
  target: { kind: 'boolean' },
  createdAt: '2026-11-20',
  archived: false,
  order: 1,
  updatedAt: '2026-11-20T00:00:00Z',
};

const pausedReadHabit: Habit = {
  id: 'read',
  name: 'Deep Reading',
  icon: 'book',
  color: 'amber',
  schedule: { kind: 'daily' },
  target: { kind: 'boolean' },
  createdAt: '2026-11-20',
  archived: true,
  pausedPeriods: [{ start: '2026-12-01' }],
  order: 2,
  updatedAt: '2026-12-01T00:00:00Z',
};

describe('share domain & snapshot encoding', () => {
  const logs: Record<string, HabitLogEntry> = {
    [makeLogKey('steps', '2026-12-03')]: { habitId: 'steps', date: '2026-12-03', value: 10000, updatedAt: '' },
    [makeLogKey('steps', '2026-12-04')]: { habitId: 'steps', date: '2026-12-04', value: 10000, updatedAt: '' },
    [makeLogKey('steps', '2026-12-05')]: { habitId: 'steps', date: '2026-12-05', value: 10000, updatedAt: '' },
    [makeLogKey('workout', '2026-12-04')]: { habitId: 'workout', date: '2026-12-04', value: 1, updatedAt: '' },
    // Bonus off-day completion (2026-12-05 is Saturday)
    [makeLogKey('workout', '2026-12-05')]: { habitId: 'workout', date: '2026-12-05', value: 1, updatedAt: '' },
    // Historical paused habit streak (3d Spark unlocked before pausing)
    [makeLogKey('read', '2026-11-28')]: { habitId: 'read', date: '2026-11-28', value: 1, updatedAt: '' },
    [makeLogKey('read', '2026-11-29')]: { habitId: 'read', date: '2026-11-29', value: 1, updatedAt: '' },
    [makeLogKey('read', '2026-11-30')]: { habitId: 'read', date: '2026-11-30', value: 1, updatedAt: '' },
  };

  it('keeps overall share privacy-safe by default and optionally includes ranked active highlights', () => {
    const privatePayload = buildOverallSharePayload(
      [stepsHabit, workoutHabit, pausedReadHabit],
      logs,
      '2026-12-05',
      { weeks: 24, displayName: '  Suhas  ', includeHighlights: false },
    );

    expect(privatePayload.scope).toBe('overall');
    expect(privatePayload.displayName).toBe('Suhas');
    expect(privatePayload.highlights).toBeUndefined();
    expect(privatePayload.stats.primaryStreak).toBe(3);
    expect(privatePayload.stats.totalCompletions).toBe(8);
    expect(privatePayload.stats.badgesUnlocked).toBe(2); // 3d on steps + 3d on paused read
    expect(privatePayload.cells).toHaveLength(24 * 7);

    const withHighlights = buildOverallSharePayload(
      [stepsHabit, workoutHabit, pausedReadHabit],
      logs,
      '2026-12-05',
      { weeks: 12, includeHighlights: true },
    );
    expect(withHighlights.cells).toHaveLength(12 * 7);
    expect(withHighlights.highlights).toEqual([
      { name: '10k Daily Steps', color: 'emerald', currentStreak: 3 },
      { name: 'Strength Training ⚡', color: 'crimson', currentStreak: 1 },
    ]);
  });

  it('round-trips RLE cell sequences and rejects malformed inputs', () => {
    const sample: ShareCellCode[] = [
      ...Array<ShareCellCode>(70).fill('u'),
      '0',
      '1',
      '2',
      '3',
      '4',
      'b',
      'B',
      'p',
      'p',
      'p',
      'f',
      'f',
      '0',
      '4',
    ];
    const encoded = rleEncodeShareCells(sample);
    expect(encoded).toBe('70uabcdegh3p2fae');
    expect(rleDecodeShareCells(encoded, 84)).toEqual(sample);

    expect(rleDecodeShareCells('85u', 84)).toBeNull();
    expect(rleDecodeShareCells('84', 84)).toBeNull();
    expect(rleDecodeShareCells('84z', 84)).toBeNull();
    expect(rleDecodeShareCells('0u84u', 84)).toBeNull();
  });

  it('encodes and decodes habit & overall payloads cleanly including Unicode emojis and custom schedules', () => {
    const habitPayload = buildHabitSharePayload(workoutHabit, logs, '2026-12-05', {
      weeks: 24,
      displayName: 'Alex ⚡',
    });

    const token = encodeSharePayload(habitPayload);
    expect(token.length).toBeLessThan(350);

    const decoded = decodeSharePayload(`#share=${token}`);
    expect(decoded).toEqual(habitPayload);

    const weeks = reconstructShareHeatmapWeeks(decoded!);
    expect(weeks).toHaveLength(24);
    const allCells = weeks.flatMap((w) => w.cells);
    const saturday = allCells.find((c) => c.date === '2026-12-05');
    expect(saturday?.isBonus).toBe(true);
    expect(saturday?.level).toBe(4);
  });

  it('safely returns null for tampered, invalid, or oversized share tokens', () => {
    expect(decodeSharePayload('')).toBeNull();
    expect(decodeSharePayload('#share=not-valid-base64!!!')).toBeNull();
    expect(decodeSharePayload('a'.repeat(5000))).toBeNull();

    const badJsonToken = btoa(JSON.stringify({ v: 2, s: 'o' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(decodeSharePayload(badJsonToken)).toBeNull();

    const badDateToken = btoa(
      JSON.stringify({
        v: 1,
        s: 'o',
        w: 12,
        e: '2026-02-30',
        st: [1, 1, 50, 5, 0],
        c: '84a',
      }),
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(decodeSharePayload(badDateToken)).toBeNull();
  });

  it('builds production-safe invite URLs, share URLs, and share captions', () => {
    expect(buildInviteLandingUrl('http://localhost:5173/habit-sparta/')).toBe(
      'https://darkschokolade.github.io/habit-sparta/?ref=share',
    );
    expect(buildInviteLandingUrl('https://example.github.io/habit-sparta/#share=abc')).toBe(
      'https://example.github.io/habit-sparta/?ref=share',
    );

    const payload = buildHabitSharePayload(stepsHabit, logs, '2026-12-05', {
      weeks: 12,
    });
    const shareUrl = buildShareUrl(payload, 'https://darkschokolade.github.io/habit-sparta/');
    expect(shareUrl.startsWith('https://darkschokolade.github.io/habit-sparta/#share=')).toBe(
      true,
    );

    const hashOnly = `#${shareUrl.split('#')[1]}`;
    const token = extractShareTokenFromHash(hashOnly);
    expect(token).not.toBeNull();
    expect(decodeSharePayload(token!)).toEqual(payload);

    const caption = buildShareTextMessage(payload, shareUrl);
    expect(caption).toContain('10k Daily Steps');
    expect(caption).toContain('3-day streak');
    expect(caption).toContain(shareUrl);
  });
});
