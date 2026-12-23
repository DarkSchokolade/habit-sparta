import {
  buildHabitHeatmap,
  buildOverallHeatmap,
  buildWeekColumns,
  type HeatmapLevel,
  type HeatmapWeek,
} from './heatmap';
import {
  calculateHabitStats,
  calculateOverallProgressStats,
  getUnlockedMilestones,
} from './streaks';
import type {
  DateKey,
  Habit,
  HabitColorId,
  HabitDraft,
  HabitLogEntry,
  HabitSchedule,
  HabitTarget,
  Weekday,
} from '../types/habit';
import type {
  ShareCellCode,
  ShareHabitHighlight,
  ShareHabitTemplate,
  ShareSnapshotPayload,
  ShareWeeks,
} from '../types/share';
import { HABIT_COLORS } from '../utils/colors';
import { isValidDateKey } from '../utils/dates';
import { suggestNumericStep } from '../utils/numbers';

export const CANONICAL_APP_URL = 'https://darkschokolade.github.io/habit-sparta/';
export const CANONICAL_DISPLAY_URL = 'darkschokolade.github.io/habit-sparta';
export const SHARE_HASH_PREFIX = '#share=';

const MAX_DISPLAY_NAME_LEN = 24;
const MAX_HABIT_NAME_LEN = 48;
const MAX_UNIT_LEN = 16;
const MAX_ICON_LEN = 16;
export const MAX_SHARED_HABITS = 12;
const MAX_TOKEN_LEN = 4096;

const CELL_TO_WIRE: Record<ShareCellCode, string> = {
  '0': 'a',
  '1': 'b',
  '2': 'c',
  '3': 'd',
  '4': 'e',
  f: 'f',
  u: 'u',
  p: 'p',
  b: 'g',
  B: 'h',
};

const WIRE_TO_CELL: Record<string, ShareCellCode> = {
  a: '0',
  b: '1',
  c: '2',
  d: '3',
  e: '4',
  f: 'f',
  u: 'u',
  p: 'p',
  g: 'b',
  h: 'B',
};

type WireSchedule = 0 | number[];
type WireTarget = 0 | [number, string, number];
type WireHabit = [string, string, string, WireSchedule, WireTarget];
type WireHighlightLegacy = [string, string, number];
type WireHighlightFull = [string, string, string, WireSchedule, WireTarget, number, number];
type WireHighlight = WireHighlightLegacy | WireHighlightFull;

interface WireSharePayloadV1 {
  v: 1;
  s: 'o' | 'h';
  w: 12 | 24;
  e: string;
  n?: string;
  st: [number, number, number, number, number];
  c: string;
  h?: WireHabit;
  hl?: WireHighlight[];
  mc?: number;
}

export type ImportableShareHabitHighlight = ShareHabitHighlight &
  Required<Pick<ShareHabitHighlight, 'icon' | 'schedule' | 'target'>>;

function cloneSchedule(schedule: HabitSchedule): HabitSchedule {
  return schedule.kind === 'daily'
    ? { kind: 'daily' }
    : { kind: 'custom_days', days: [...schedule.days] };
}

function cloneTarget(target: HabitTarget): HabitTarget {
  return target.kind === 'boolean' ? { kind: 'boolean' } : { ...target };
}

function encodeWireSchedule(schedule: HabitSchedule): WireSchedule {
  return schedule.kind === 'daily' ? 0 : [...schedule.days];
}

function encodeWireTarget(target: HabitTarget): WireTarget {
  return target.kind === 'boolean' ? 0 : [target.target, target.unit, target.step];
}

function sanitizeOptionalDisplayName(name?: string): string | undefined {
  const trimmed = name?.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, MAX_DISPLAY_NAME_LEN);
}

function isValidHabitColor(value: unknown): value is HabitColorId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(HABIT_COLORS, value);
}

export function heatmapWeeksToShareCells(weeks: HeatmapWeek[]): ShareCellCode[] {
  const cells: ShareCellCode[] = [];
  for (const week of weeks) {
    for (const cell of week.cells) {
      if (cell.isFuture) {
        cells.push('f');
      } else if (cell.isPaused) {
        cells.push('p');
      } else if (cell.isBeforeCreation) {
        cells.push('u');
      } else if (cell.isBonus) {
        cells.push(cell.level >= 4 ? 'B' : 'b');
      } else {
        cells.push(String(cell.level) as ShareCellCode);
      }
    }
  }
  return cells;
}

export function reconstructShareHeatmapWeeks(payload: ShareSnapshotPayload): HeatmapWeek[] {
  return buildWeekColumns(payload.endDateKey, payload.weeks, (date, index) => {
    const code: ShareCellCode = payload.cells[index] ?? '0';
    if (code === 'f') {
      return {
        date,
        level: 0,
        ratio: 0,
        value: 0,
        target: 1,
        scheduled: false,
        completed: false,
        isFuture: true,
        isBeforeCreation: false,
        isPaused: false,
        isBonus: false,
      };
    }
    if (code === 'p') {
      return {
        date,
        level: 0,
        ratio: 0,
        value: 0,
        target: 1,
        scheduled: false,
        completed: false,
        isFuture: false,
        isBeforeCreation: false,
        isPaused: true,
        isBonus: false,
      };
    }
    if (code === 'u') {
      return {
        date,
        level: 0,
        ratio: 0,
        value: 0,
        target: 1,
        scheduled: false,
        completed: false,
        isFuture: false,
        isBeforeCreation: true,
        isPaused: false,
        isBonus: false,
      };
    }
    if (code === 'b' || code === 'B') {
      const level: HeatmapLevel = code === 'B' ? 4 : 2;
      return {
        date,
        level,
        ratio: 1,
        value: 1,
        target: 1,
        scheduled: false,
        completed: true,
        isFuture: false,
        isBeforeCreation: false,
        isPaused: false,
        isBonus: true,
      };
    }

    const level = Number(code) as HeatmapLevel;
    const ratio =
      level === 4 ? 1 : level === 3 ? 0.75 : level === 2 ? 0.5 : level === 1 ? 0.2 : 0;
    return {
      date,
      level,
      ratio,
      value: level,
      target: 4,
      scheduled: true,
      completed: level === 4,
      isFuture: false,
      isBeforeCreation: false,
      isPaused: false,
      isBonus: false,
    };
  });
}

export function buildOverallSharePayload(
  habits: Habit[],
  logs: Record<string, HabitLogEntry>,
  todayKey: DateKey,
  options: {
    weeks: ShareWeeks;
    displayName?: string;
    includeHighlights?: boolean;
  },
): ShareSnapshotPayload {
  const totals = calculateOverallProgressStats(habits, logs, todayKey);
  const weeks = buildOverallHeatmap(habits, logs, todayKey, options.weeks);

  const includeHighlights = options.includeHighlights ?? true;
  let highlights: ShareHabitHighlight[] | undefined;
  let moreHabitsCount: number | undefined;
  if (includeHighlights) {
    const activeWithStats = habits
      .filter((h) => !h.archived)
      .map((h) => ({
        habit: h,
        stats: calculateHabitStats(h, logs, todayKey),
      }))
      .sort((a, b) => {
        if (b.stats.currentStreak !== a.stats.currentStreak) {
          return b.stats.currentStreak - a.stats.currentStreak;
        }
        if (b.stats.adherence30d !== a.stats.adherence30d) {
          return b.stats.adherence30d - a.stats.adherence30d;
        }
        if (b.stats.bestStreak !== a.stats.bestStreak) {
          return b.stats.bestStreak - a.stats.bestStreak;
        }
        return a.habit.order - b.habit.order;
      });

    const included = activeWithStats.slice(0, MAX_SHARED_HABITS);
    if (included.length > 0) {
      highlights = included.map(({ habit, stats }) => ({
        name: habit.name.slice(0, MAX_HABIT_NAME_LEN),
        icon: habit.icon.slice(0, MAX_ICON_LEN) || 'flame',
        color: habit.color,
        schedule: cloneSchedule(habit.schedule),
        target: cloneTarget(habit.target),
        currentStreak: stats.currentStreak,
        adherence30d: stats.adherence30d,
      }));
    }
    if (activeWithStats.length > MAX_SHARED_HABITS) {
      moreHabitsCount = activeWithStats.length - MAX_SHARED_HABITS;
    }
  }

  const payload: ShareSnapshotPayload = {
    v: 1,
    scope: 'overall',
    weeks: options.weeks,
    endDateKey: todayKey,
    displayName: sanitizeOptionalDisplayName(options.displayName),
    stats: {
      primaryStreak: totals.bestCurrent,
      bestStreak: totals.bestEver,
      adherence30d: totals.avgAdherence,
      totalCompletions: totals.totalDone,
      badgesUnlocked: totals.totalBadges,
    },
    cells: heatmapWeeksToShareCells(weeks),
    highlights,
  };
  if (moreHabitsCount !== undefined) {
    payload.moreHabitsCount = moreHabitsCount;
  }
  return payload;
}

export function buildHabitSharePayload(
  habit: Habit,
  logs: Record<string, HabitLogEntry>,
  todayKey: DateKey,
  options: {
    weeks: ShareWeeks;
    displayName?: string;
  },
): ShareSnapshotPayload {
  const stats = calculateHabitStats(habit, logs, todayKey);
  const weeks = buildHabitHeatmap(habit, logs, todayKey, options.weeks);
  const badgesUnlocked = getUnlockedMilestones(stats.bestStreak).length;

  return {
    v: 1,
    scope: 'habit',
    weeks: options.weeks,
    endDateKey: todayKey,
    displayName: sanitizeOptionalDisplayName(options.displayName),
    stats: {
      primaryStreak: stats.currentStreak,
      bestStreak: stats.bestStreak,
      adherence30d: stats.adherence30d,
      totalCompletions: stats.totalCompletions,
      badgesUnlocked,
    },
    cells: heatmapWeeksToShareCells(weeks),
    habit: {
      name: habit.name.slice(0, MAX_HABIT_NAME_LEN),
      icon: habit.icon.slice(0, MAX_ICON_LEN) || 'flame',
      color: habit.color,
      schedule: habit.schedule,
      target: habit.target,
    },
  };
}

export function rleEncodeShareCells(cells: ShareCellCode[]): string {
  if (cells.length === 0) return '';
  let out = '';
  let current = CELL_TO_WIRE[cells[0]];
  let count = 1;

  for (let i = 1; i < cells.length; i++) {
    const next = CELL_TO_WIRE[cells[i]];
    if (next === current) {
      count += 1;
    } else {
      out += count > 1 ? `${count}${current}` : current;
      current = next;
      count = 1;
    }
  }
  out += count > 1 ? `${count}${current}` : current;
  return out;
}

export function rleDecodeShareCells(encoded: string, expectedLen: number): ShareCellCode[] | null {
  if (!encoded || encoded.length > expectedLen * 2) return null;
  const pattern = /(\d*)([a-hpu])/g;
  const cells: ShareCellCode[] = [];
  let consumedLength = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(encoded)) !== null) {
    if (match.index !== consumedLength) {
      return null;
    }
    consumedLength += match[0].length;
    const count = match[1] === '' ? 1 : Number.parseInt(match[1], 10);
    const code = WIRE_TO_CELL[match[2]];
    if (!code || !Number.isFinite(count) || count < 1 || count > expectedLen) {
      return null;
    }
    if (cells.length + count > expectedLen) {
      return null;
    }
    for (let i = 0; i < count; i++) {
      cells.push(code);
    }
  }

  if (consumedLength !== encoded.length || cells.length !== expectedLen) {
    return null;
  }
  return cells;
}

function encodeUtf8Base64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeUtf8Base64Url(token: string): string | null {
  if (!/^[A-Za-z0-9\-_]+$/.test(token)) return null;
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export function encodeSharePayload(payload: ShareSnapshotPayload): string {
  const wire: WireSharePayloadV1 = {
    v: 1,
    s: payload.scope === 'habit' ? 'h' : 'o',
    w: payload.weeks,
    e: payload.endDateKey,
    st: [
      Math.max(0, Math.round(payload.stats.primaryStreak)),
      Math.max(0, Math.round(payload.stats.bestStreak)),
      Math.min(100, Math.max(0, Math.round(payload.stats.adherence30d))),
      Math.max(0, Math.round(payload.stats.totalCompletions)),
      Math.max(0, Math.round(payload.stats.badgesUnlocked)),
    ],
    c: rleEncodeShareCells(payload.cells),
  };

  const cleanName = sanitizeOptionalDisplayName(payload.displayName);
  if (cleanName) wire.n = cleanName;

  if (payload.scope === 'habit' && payload.habit) {
    wire.h = [
      payload.habit.name.slice(0, MAX_HABIT_NAME_LEN),
      payload.habit.icon.slice(0, MAX_ICON_LEN) || 'flame',
      payload.habit.color,
      encodeWireSchedule(payload.habit.schedule),
      encodeWireTarget(payload.habit.target),
    ];
  }

  if (payload.scope === 'overall' && payload.highlights && payload.highlights.length > 0) {
    wire.hl = payload.highlights.slice(0, MAX_SHARED_HABITS).map((item): WireHighlight => {
      const cleanName = item.name.slice(0, MAX_HABIT_NAME_LEN);
      const cleanStreak = Math.max(0, Math.round(item.currentStreak));
      if (isImportableHighlight(item)) {
        return [
          cleanName,
          item.icon.slice(0, MAX_ICON_LEN) || 'flame',
          item.color,
          encodeWireSchedule(item.schedule),
          encodeWireTarget(item.target),
          cleanStreak,
          Math.min(100, Math.max(0, Math.round(item.adherence30d ?? 0))),
        ];
      }
      return [cleanName, item.color, cleanStreak];
    });
    if (isPositiveInt(payload.moreHabitsCount)) {
      wire.mc = payload.moreHabitsCount;
    }
  }

  return encodeUtf8Base64Url(JSON.stringify(wire));
}

function isNonNegativeInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 0;
}

function isPositiveInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val > 0;
}

function parseScheduleAndTarget(
  rawSchedule: unknown,
  rawTarget: unknown,
): { schedule: HabitSchedule; target: HabitTarget } | null {
  let schedule: HabitSchedule;
  if (rawSchedule === 0) {
    schedule = { kind: 'daily' };
  } else if (Array.isArray(rawSchedule)) {
    const validDays = Array.from(
      new Set(
        rawSchedule.filter(
          (d): d is Weekday => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6,
        ),
      ),
    ).sort((a, b) => a - b);
    if (validDays.length === 0) return null;
    schedule = { kind: 'custom_days', days: validDays };
  } else {
    return null;
  }

  let target: HabitTarget;
  if (rawTarget === 0) {
    target = { kind: 'boolean' };
  } else if (Array.isArray(rawTarget) && rawTarget.length === 3) {
    const [tVal, uVal, sVal] = rawTarget as unknown[];
    if (typeof tVal !== 'number' || !Number.isInteger(tVal) || tVal < 1) return null;
    const cleanUnit =
      typeof uVal === 'string' && uVal.trim() ? uVal.trim().slice(0, MAX_UNIT_LEN) : 'units';
    const cleanStep =
      typeof sVal === 'number' && Number.isInteger(sVal) && sVal >= 1
        ? sVal
        : suggestNumericStep(tVal);
    target = { kind: 'numeric', target: tVal, unit: cleanUnit, step: cleanStep };
  } else {
    return null;
  }

  return { schedule, target };
}

function parseWireHabit(raw: unknown): ShareHabitTemplate | null {
  if (!Array.isArray(raw) || raw.length !== 5) return null;
  const [rawName, rawIcon, rawColor, rawSchedule, rawTarget] = raw as unknown[];

  if (typeof rawName !== 'string' || !rawName.trim()) return null;
  if (!isValidHabitColor(rawColor)) return null;

  const parsed = parseScheduleAndTarget(rawSchedule, rawTarget);
  if (!parsed) return null;

  return {
    name: rawName.trim().slice(0, MAX_HABIT_NAME_LEN),
    icon:
      typeof rawIcon === 'string' && rawIcon.trim()
        ? rawIcon.trim().slice(0, MAX_ICON_LEN)
        : 'flame',
    color: rawColor,
    schedule: parsed.schedule,
    target: parsed.target,
  };
}

function parseWireHighlights(raw: unknown): ShareHabitHighlight[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) return undefined;
  const parsed: ShareHabitHighlight[] = [];
  for (const item of raw.slice(0, MAX_SHARED_HABITS)) {
    if (!Array.isArray(item)) continue;
    if (item.length === 3) {
      const [name, color, streak] = item as unknown[];
      if (typeof name !== 'string' || !name.trim()) continue;
      if (!isValidHabitColor(color)) continue;
      if (!isNonNegativeInt(streak)) continue;
      parsed.push({
        name: name.trim().slice(0, MAX_HABIT_NAME_LEN),
        color,
        currentStreak: streak,
      });
    } else if (item.length === 7) {
      const [name, rawIcon, color, rawSchedule, rawTarget, streak, adherence30d] =
        item as unknown[];
      if (typeof name !== 'string' || !name.trim()) continue;
      if (!isValidHabitColor(color)) continue;
      const schedTarget = parseScheduleAndTarget(rawSchedule, rawTarget);
      if (!schedTarget) continue;
      if (!isNonNegativeInt(streak)) continue;
      if (!isNonNegativeInt(adherence30d) || adherence30d > 100) continue;
      parsed.push({
        name: name.trim().slice(0, MAX_HABIT_NAME_LEN),
        icon:
          typeof rawIcon === 'string' && rawIcon.trim()
            ? rawIcon.trim().slice(0, MAX_ICON_LEN)
            : 'flame',
        color,
        schedule: schedTarget.schedule,
        target: schedTarget.target,
        currentStreak: streak,
        adherence30d,
      });
    }
  }
  return parsed.length > 0 ? parsed : undefined;
}

export function decodeSharePayload(rawInput: string): ShareSnapshotPayload | null {
  if (typeof rawInput !== 'string') return null;
  const token = rawInput.startsWith(SHARE_HASH_PREFIX)
    ? rawInput.slice(SHARE_HASH_PREFIX.length)
    : rawInput.startsWith('share=')
      ? rawInput.slice('share='.length)
      : rawInput;

  if (!token || token.length > MAX_TOKEN_LEN) return null;

  const jsonStr = decodeUtf8Base64Url(token);
  if (!jsonStr) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;

  if (obj.v !== 1) return null;
  if (obj.s !== 'o' && obj.s !== 'h') return null;
  if (obj.w !== 12 && obj.w !== 24) return null;
  if (!isValidDateKey(obj.e)) return null;
  if (!Array.isArray(obj.st) || obj.st.length !== 5) return null;

  const [primaryStreak, bestStreak, adherence30d, totalCompletions, badgesUnlocked] =
    obj.st as unknown[];
  if (
    !isNonNegativeInt(primaryStreak) ||
    !isNonNegativeInt(bestStreak) ||
    !isNonNegativeInt(adherence30d) ||
    adherence30d > 100 ||
    !isNonNegativeInt(totalCompletions) ||
    !isNonNegativeInt(badgesUnlocked)
  ) {
    return null;
  }

  if (typeof obj.c !== 'string') return null;
  const cells = rleDecodeShareCells(obj.c, obj.w * 7);
  if (!cells) return null;

  const scope = obj.s === 'h' ? 'habit' : 'overall';
  let habit: ShareHabitTemplate | undefined;
  if (scope === 'habit') {
    const parsedHabit = parseWireHabit(obj.h);
    if (!parsedHabit) return null;
    habit = parsedHabit;
  }

  const displayName =
    typeof obj.n === 'string' ? sanitizeOptionalDisplayName(obj.n) : undefined;
  const highlights = scope === 'overall' ? parseWireHighlights(obj.hl) : undefined;
  const moreHabitsCount =
    scope === 'overall' && highlights !== undefined && isPositiveInt(obj.mc)
      ? obj.mc
      : undefined;

  const result: ShareSnapshotPayload = {
    v: 1,
    scope,
    weeks: obj.w,
    endDateKey: obj.e,
    displayName,
    stats: {
      primaryStreak,
      bestStreak,
      adherence30d,
      totalCompletions,
      badgesUnlocked,
    },
    cells,
    habit,
    highlights,
  };
  if (moreHabitsCount !== undefined) {
    result.moreHabitsCount = moreHabitsCount;
  }
  return result;
}

export function isImportableHighlight(
  item: ShareHabitHighlight,
): item is ImportableShareHabitHighlight {
  return (
    item.icon !== undefined &&
    item.icon.trim().length > 0 &&
    item.schedule !== undefined &&
    item.target !== undefined
  );
}

export function toHabitDraftFromShareTemplate(template: ShareHabitTemplate): HabitDraft {
  return {
    name: template.name,
    icon: template.icon,
    color: template.color,
    schedule: cloneSchedule(template.schedule),
    target: cloneTarget(template.target),
  };
}

export function highlightToHabitDraft(item: ImportableShareHabitHighlight): HabitDraft {
  return toHabitDraftFromShareTemplate({
    name: item.name,
    icon: item.icon,
    color: item.color,
    schedule: item.schedule,
    target: item.target,
  });
}

export function stripUrlSearchAndHash(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return CANONICAL_APP_URL;
    }
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return CANONICAL_APP_URL;
  }
}

export function buildInviteLandingUrl(currentHref?: string): string {
  if (!currentHref) return `${CANONICAL_APP_URL}?ref=share`;
  try {
    const parsed = new URL(currentHref);
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    ) {
      return `${CANONICAL_APP_URL}?ref=share`;
    }
    parsed.search = '?ref=share';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return `${CANONICAL_APP_URL}?ref=share`;
  }
}

export function formatDisplayAppUrl(currentHref?: string): string {
  const landing = buildInviteLandingUrl(currentHref);
  try {
    const parsed = new URL(landing);
    const trimmedPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.host}${trimmedPath}`;
  } catch {
    return CANONICAL_DISPLAY_URL;
  }
}

export function buildShareUrl(payload: ShareSnapshotPayload, currentHref?: string): string {
  const base = currentHref ? stripUrlSearchAndHash(currentHref) : CANONICAL_APP_URL;
  return `${base}${SHARE_HASH_PREFIX}${encodeSharePayload(payload)}`;
}

export function extractShareTokenFromHash(hash: string): string | null {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) return null;
  const token = hash.slice(SHARE_HASH_PREFIX.length).trim();
  return token.length > 0 ? token : null;
}

export function buildShareTextMessage(
  payload: ShareSnapshotPayload,
  shareUrl: string,
): string {
  const ownerPrefix = payload.displayName ? `${payload.displayName} · ` : '';
  if (payload.scope === 'habit' && payload.habit) {
    const streakLabel =
      payload.stats.primaryStreak > 0
        ? `${payload.stats.primaryStreak}-day streak`
        : `${payload.stats.bestStreak}-day best streak`;
    return `${ownerPrefix}${payload.habit.name}: ${streakLabel} (${payload.stats.adherence30d}% 30d consistency) on Habit Sparta! View my heatmap or try this habit: ${shareUrl}`;
  }

  const highlights = payload.highlights ?? [];
  if (highlights.length > 0) {
    const habitCount = highlights.length;
    const habitLabel = habitCount === 1 ? '1 habit' : `${habitCount} habits`;
    const hasImportable = highlights.some(isImportableHighlight);
    const cta = hasImportable
      ? `View my heatmap & import ${habitCount === 1 ? 'it' : 'them'}:`
      : 'View my heatmap & start yours:';
    return `${ownerPrefix}${habitLabel} · ${payload.stats.adherence30d}% 30-day consistency & ${payload.stats.totalCompletions} check-ins on Habit Sparta! ${cta} ${shareUrl}`;
  }

  return `${ownerPrefix}${payload.stats.adherence30d}% 30-day consistency & ${payload.stats.totalCompletions} check-ins on Habit Sparta! View my heatmap & start yours: ${shareUrl}`;
}
