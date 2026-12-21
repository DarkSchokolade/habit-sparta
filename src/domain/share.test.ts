import {
  MAX_SHARED_HABITS,
  buildHabitSharePayload,
  buildInviteLandingUrl,
  buildOverallSharePayload,
  buildShareTextMessage,
  buildShareUrl,
  decodeSharePayload,
  encodeSharePayload,
  extractShareTokenFromHash,
  highlightToHabitDraft,
  isImportableHighlight,
  reconstructShareHeatmapWeeks,
  rleDecodeShareCells,
  rleEncodeShareCells,
} from './share';
import { calculateHabitStats } from './streaks';
import { makeLogKey, type Habit, type HabitColorId, type HabitLogEntry } from '../types/habit';
import type { ShareCellCode, ShareHabitHighlight } from '../types/share';

function toBase64Url(json: string): string {
  return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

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

  it('defaults overall share highlights ON with full templates and omits them when disabled', () => {
    const defaultPayload = buildOverallSharePayload(
      [stepsHabit, workoutHabit, pausedReadHabit],
      logs,
      '2026-12-05',
      { weeks: 12, displayName: '  Suhas  ' },
    );

    const stepsStats = calculateHabitStats(stepsHabit, logs, '2026-12-05');
    const workoutStats = calculateHabitStats(workoutHabit, logs, '2026-12-05');

    expect(defaultPayload.scope).toBe('overall');
    expect(defaultPayload.displayName).toBe('Suhas');
    expect(defaultPayload.cells).toHaveLength(12 * 7);
    expect(defaultPayload.moreHabitsCount).toBeUndefined();
    expect(defaultPayload.highlights).toEqual([
      {
        name: '10k Daily Steps',
        icon: 'footprints',
        color: 'emerald',
        schedule: { kind: 'daily' },
        target: { kind: 'numeric', target: 10000, unit: 'steps', step: 500 },
        currentStreak: stepsStats.currentStreak,
        adherence30d: stepsStats.adherence30d,
      },
      {
        name: 'Strength Training ⚡',
        icon: '⚡',
        color: 'crimson',
        schedule: { kind: 'custom_days', days: [1, 3, 5] },
        target: { kind: 'boolean' },
        currentStreak: workoutStats.currentStreak,
        adherence30d: workoutStats.adherence30d,
      },
    ]);

    const privatePayload = buildOverallSharePayload(
      [stepsHabit, workoutHabit, pausedReadHabit],
      logs,
      '2026-12-05',
      { weeks: 24, displayName: '  Suhas  ', includeHighlights: false },
    );

    expect(privatePayload.scope).toBe('overall');
    expect(privatePayload.displayName).toBe('Suhas');
    expect(privatePayload.highlights).toBeUndefined();
    expect(privatePayload.moreHabitsCount).toBeUndefined();
    expect(privatePayload.stats.primaryStreak).toBe(3);
    expect(privatePayload.stats.totalCompletions).toBe(8);
    expect(privatePayload.stats.badgesUnlocked).toBe(2); // 3d on steps + 3d on paused read
    expect(privatePayload.cells).toHaveLength(24 * 7);
  });

  it('ranks active habits (including off-day habits, excluding paused) by momentum', () => {
    const today = '2026-12-05'; // Saturday
    const base = {
      icon: 'flame',
      color: 'cyan' as HabitColorId,
      target: { kind: 'boolean' as const },
      createdAt: '2026-12-01',
      archived: false,
      updatedAt: '2026-12-01T00:00:00Z',
    };

    const habitStreakTieLowAdh: Habit = {
      ...base,
      id: 'tie-low-adh',
      name: 'Low Adherence',
      schedule: { kind: 'daily' },
      order: 0,
    };
    const habitStreakTieHighAdh: Habit = {
      ...base,
      id: 'tie-high-adh',
      name: 'High Adherence',
      schedule: { kind: 'custom_days', days: [2, 4] }, // Off-day on Saturday 2026-12-05
      order: 5,
    };
    const habitBestTieLaterOrder: Habit = {
      ...base,
      id: 'best-later',
      name: 'Later Order',
      schedule: { kind: 'daily' },
      order: 4,
    };
    const habitBestTieEarlierOrder: Habit = {
      ...base,
      id: 'best-earlier',
      name: 'Earlier Order',
      schedule: { kind: 'daily' },
      order: 1,
    };
    const habitBestWinner: Habit = {
      ...base,
      id: 'best-winner',
      name: 'Higher Best Streak',
      schedule: { kind: 'daily' },
      order: 9,
    };
    const habitTopStreak: Habit = {
      ...base,
      id: 'top-streak',
      name: 'Top Streak',
      schedule: { kind: 'daily' },
      order: 10,
    };
    const habitPaused: Habit = {
      ...base,
      id: 'paused',
      name: 'Paused Habit',
      schedule: { kind: 'daily' },
      archived: true,
      pausedPeriods: [{ start: '2026-12-04' }],
      order: 0,
    };

    const rankingLogs: Record<string, HabitLogEntry> = {
      // Top Streak: current=3, adherence=60%
      [makeLogKey('top-streak', '2026-12-03')]: { habitId: 'top-streak', date: '2026-12-03', value: 1, updatedAt: '' },
      [makeLogKey('top-streak', '2026-12-04')]: { habitId: 'top-streak', date: '2026-12-04', value: 1, updatedAt: '' },
      [makeLogKey('top-streak', '2026-12-05')]: { habitId: 'top-streak', date: '2026-12-05', value: 1, updatedAt: '' },
      // High Adherence (off-day Sat, scheduled Tue 12-01 & Thu 12-03): current=2, adherence=100%, best=2
      [makeLogKey('tie-high-adh', '2026-12-01')]: { habitId: 'tie-high-adh', date: '2026-12-01', value: 1, updatedAt: '' },
      [makeLogKey('tie-high-adh', '2026-12-03')]: { habitId: 'tie-high-adh', date: '2026-12-03', value: 1, updatedAt: '' },
      // Low Adherence: current=2, adherence=40%, best=2
      [makeLogKey('tie-low-adh', '2026-12-04')]: { habitId: 'tie-low-adh', date: '2026-12-04', value: 1, updatedAt: '' },
      [makeLogKey('tie-low-adh', '2026-12-05')]: { habitId: 'tie-low-adh', date: '2026-12-05', value: 1, updatedAt: '' },
      // Higher Best Streak: current=0, adherence=40%, best=2 (12-01, 12-02)
      [makeLogKey('best-winner', '2026-12-01')]: { habitId: 'best-winner', date: '2026-12-01', value: 1, updatedAt: '' },
      [makeLogKey('best-winner', '2026-12-02')]: { habitId: 'best-winner', date: '2026-12-02', value: 1, updatedAt: '' },
      // Earlier Order & Later Order: current=0, adherence=40%, best=1 (12-01, 12-03)
      [makeLogKey('best-earlier', '2026-12-01')]: { habitId: 'best-earlier', date: '2026-12-01', value: 1, updatedAt: '' },
      [makeLogKey('best-earlier', '2026-12-03')]: { habitId: 'best-earlier', date: '2026-12-03', value: 1, updatedAt: '' },
      [makeLogKey('best-later', '2026-12-01')]: { habitId: 'best-later', date: '2026-12-01', value: 1, updatedAt: '' },
      [makeLogKey('best-later', '2026-12-03')]: { habitId: 'best-later', date: '2026-12-03', value: 1, updatedAt: '' },
    };

    const payload = buildOverallSharePayload(
      [
        habitBestTieLaterOrder,
        habitPaused,
        habitStreakTieLowAdh,
        habitBestWinner,
        habitBestTieEarlierOrder,
        habitStreakTieHighAdh,
        habitTopStreak,
      ],
      rankingLogs,
      today,
      { weeks: 12 },
    );

    expect(payload.highlights?.map((h) => h.name)).toEqual([
      'Top Streak',
      'High Adherence',
      'Low Adherence',
      'Higher Best Streak',
      'Earlier Order',
      'Later Order',
    ]);
  });

  it('caps overall shares at 12 habits, sets moreHabitsCount for extras, and keeps token under 1600 chars', () => {
    const colors: HabitColorId[] = [
      'crimson',
      'emerald',
      'amber',
      'cyan',
      'violet',
      'magenta',
      'lime',
      'cobalt',
    ];
    const makeHabits = (count: number): Habit[] =>
      Array.from({ length: count }, (_, idx) => ({
        id: `h-${idx}`,
        name: `Daily Practice ${idx + 1}`,
        icon: idx % 2 === 0 ? 'flame' : 'book',
        color: colors[idx % colors.length],
        schedule: idx % 3 === 0 ? { kind: 'daily' } : { kind: 'custom_days', days: [1, 3, 5] },
        target:
          idx % 2 === 0
            ? { kind: 'boolean' }
            : { kind: 'numeric', target: 30 + idx, unit: 'min', step: 5 },
        createdAt: '2026-11-20',
        archived: false,
        order: idx,
        updatedAt: '2026-11-20T00:00:00Z',
      }));

    const twelveHabits = makeHabits(MAX_SHARED_HABITS);
    const twelvePayload = buildOverallSharePayload(twelveHabits, {}, '2026-12-05', { weeks: 12 });
    expect(twelvePayload.highlights).toHaveLength(12);
    expect(twelvePayload.moreHabitsCount).toBeUndefined();
    const twelveToken = encodeSharePayload(twelvePayload);
    expect(decodeSharePayload(twelveToken)).toEqual(twelvePayload);

    const fourteenHabits = makeHabits(14);
    const fourteenPayload = buildOverallSharePayload(fourteenHabits, {}, '2026-12-05', { weeks: 24 });
    expect(fourteenPayload.highlights).toHaveLength(12);
    expect(fourteenPayload.moreHabitsCount).toBe(2);

    const fourteenToken = encodeSharePayload(fourteenPayload);
    expect(fourteenToken.length).toBeLessThan(1600);
    expect(decodeSharePayload(fourteenToken)).toEqual(fourteenPayload);
  });

  it('decodes legacy 3-tuple highlights and drops invalid tuples and invalid mc values', () => {
    const legacyToken = toBase64Url(
      JSON.stringify({
        v: 1,
        s: 'o',
        w: 12,
        e: '2026-12-05',
        st: [4, 7, 80, 20, 2],
        c: '84a',
        hl: [
          ['Hydrate', 'cyan', 4],
          ['Bad Color', 'neon', 2],
          ['Wrong Length', 'amber', 1, 2],
          ['Invalid Streak', 'lime', -1],
          ['Bad Schedule 7-tuple', 'flame', 'emerald', [], 0, 2, 50],
          ['Bad Adherence 7-tuple', 'flame', 'emerald', 0, 0, 2, 105],
          ['Valid 7-tuple', 'book', 'violet', [1, 3, 5], [20, 'pages', 5], 6, 90],
        ],
        mc: 3,
      }),
    );

    const decoded = decodeSharePayload(legacyToken);
    expect(decoded).not.toBeNull();
    expect(decoded?.moreHabitsCount).toBe(3);
    expect(decoded?.highlights).toEqual([
      { name: 'Hydrate', color: 'cyan', currentStreak: 4 },
      {
        name: 'Valid 7-tuple',
        icon: 'book',
        color: 'violet',
        schedule: { kind: 'custom_days', days: [1, 3, 5] },
        target: { kind: 'numeric', target: 20, unit: 'pages', step: 5 },
        currentStreak: 6,
        adherence30d: 90,
      },
    ]);

    // Round-tripping mixed legacy + full highlights preserves both forms
    expect(decodeSharePayload(encodeSharePayload(decoded!))).toEqual(decoded);

    // Invalid mc values are ignored
    for (const invalidMc of [0, -2, 1.5, '2']) {
      const token = toBase64Url(
        JSON.stringify({
          v: 1,
          s: 'o',
          w: 12,
          e: '2026-12-05',
          st: [1, 1, 50, 5, 0],
          c: '84a',
          hl: [['Hydrate', 'cyan', 1]],
          mc: invalidMc,
        }),
      );
      expect(decodeSharePayload(token)?.moreHabitsCount).toBeUndefined();
    }

    // Privacy-off share ignores mc when hl is absent
    const mcWithoutHl = toBase64Url(
      JSON.stringify({
        v: 1,
        s: 'o',
        w: 12,
        e: '2026-12-05',
        st: [1, 1, 50, 5, 0],
        c: '84a',
        mc: 4,
      }),
    );
    expect(decodeSharePayload(mcWithoutHl)?.moreHabitsCount).toBeUndefined();
  });

  it('guards importable highlights and clones schedule/target when building HabitDrafts', () => {
    const legacy: ShareHabitHighlight = {
      name: 'Legacy Habit',
      color: 'amber',
      currentStreak: 2,
    };
    const full: ShareHabitHighlight = {
      name: 'Strength Training',
      icon: 'dumbbell',
      color: 'crimson',
      schedule: { kind: 'custom_days', days: [1, 3, 5] },
      target: { kind: 'numeric', target: 45, unit: 'min', step: 5 },
      currentStreak: 5,
      adherence30d: 88,
    };

    expect(isImportableHighlight(legacy)).toBe(false);
    expect(isImportableHighlight({ ...full, icon: '   ' })).toBe(false);
    expect(isImportableHighlight(full)).toBe(true);

    if (!isImportableHighlight(full)) {
      throw new Error('Expected full highlight to be importable');
    }
    const draft = highlightToHabitDraft(full);
    expect(draft).toEqual({
      name: 'Strength Training',
      icon: 'dumbbell',
      color: 'crimson',
      schedule: { kind: 'custom_days', days: [1, 3, 5] },
      target: { kind: 'numeric', target: 45, unit: 'min', step: 5 },
    });

    if (draft.schedule.kind === 'custom_days') {
      draft.schedule.days.push(6);
    }
    if (draft.target.kind === 'numeric') {
      draft.target.target = 999;
    }
    expect(full.schedule).toEqual({ kind: 'custom_days', days: [1, 3, 5] });
    expect(full.target).toEqual({ kind: 'numeric', target: 45, unit: 'min', step: 5 });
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

    const overallWithHabits = buildOverallSharePayload(
      [stepsHabit, workoutHabit],
      logs,
      '2026-12-05',
      { weeks: 12 },
    );
    const overallUrl = buildShareUrl(overallWithHabits, 'https://darkschokolade.github.io/habit-sparta/');
    const overallCaption = buildShareTextMessage(overallWithHabits, overallUrl);
    expect(overallCaption).toContain('2 habits');
    expect(overallCaption).toContain('import them');
    expect(overallCaption).toContain(overallUrl);

    const overallSingleHabit = buildOverallSharePayload([stepsHabit], logs, '2026-12-05', {
      weeks: 12,
    });
    const singleOverallCaption = buildShareTextMessage(overallSingleHabit, overallUrl);
    expect(singleOverallCaption).toContain('1 habit');
    expect(singleOverallCaption).toContain('import it');

    const overallPrivate = buildOverallSharePayload([stepsHabit], logs, '2026-12-05', {
      weeks: 12,
      includeHighlights: false,
    });
    const privateCaption = buildShareTextMessage(overallPrivate, overallUrl);
    expect(privateCaption).not.toContain('import');
    expect(privateCaption).toContain('start yours');

    const legacyCaption = buildShareTextMessage(
      {
        ...overallPrivate,
        highlights: [{ name: 'Hydrate', color: 'cyan', currentStreak: 3 }],
      },
      overallUrl,
    );
    expect(legacyCaption).toContain('1 habit');
    expect(legacyCaption).not.toContain('import');
  });
});
