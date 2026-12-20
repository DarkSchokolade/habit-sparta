import {
  makeLogKey,
  type AppDataSnapshot,
  type DateKey,
  type Habit,
  type HabitColorId,
  type HabitLogEntry,
  type HabitSchedule,
  type HabitTarget,
  type PausedPeriod,
  type Weekday,
} from '../types/habit';
import { HABIT_COLORS } from '../utils/colors';
import { getTodayDateKey, isValidDateKey, toDateKey } from '../utils/dates';
import { clampNonNegativeInt, suggestNumericStep } from '../utils/numbers';
import type { HabitStorageRepository, ImportValidationResult } from './repository';

export const STORAGE_KEY = import.meta.env.VITE_STORAGE_KEY || 'habit-sparta:v1';

export function createEmptySnapshot(): AppDataSnapshot {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    habits: [],
    logs: {},
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseColor(value: unknown): HabitColorId {
  if (typeof value === 'string' && value in HABIT_COLORS) {
    return value as HabitColorId;
  }
  return 'crimson';
}

function parseSchedule(value: unknown): HabitSchedule | null {
  if (!isPlainObject(value)) return null;
  if (value.kind === 'daily') return { kind: 'daily' };
  if (value.kind === 'custom_days' && Array.isArray(value.days)) {
    const validDays = Array.from(
      new Set(
        value.days.filter(
          (d): d is Weekday => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6,
        ),
      ),
    ).sort((a, b) => a - b);
    if (validDays.length === 0) return null;
    return { kind: 'custom_days', days: validDays };
  }
  return null;
}

function parseTarget(value: unknown): HabitTarget | null {
  if (!isPlainObject(value)) return null;
  if (value.kind === 'boolean') return { kind: 'boolean' };
  if (value.kind === 'numeric') {
    const rawTarget = Number(value.target);
    if (!Number.isFinite(rawTarget) || rawTarget <= 0) return null;
    const target = Math.max(1, Math.round(rawTarget));
    const unit =
      typeof value.unit === 'string' && value.unit.trim().length > 0
        ? value.unit.trim()
        : 'units';
    const rawStep = value.step === undefined ? suggestNumericStep(target) : Number(value.step);
    const step = Number.isFinite(rawStep) && rawStep >= 1 ? Math.round(rawStep) : 1;
    return { kind: 'numeric', target, unit, step };
  }
  return null;
}

function parsePausedPeriods(rawValue: unknown): PausedPeriod[] | null {
  if (rawValue === undefined) return [];
  if (!Array.isArray(rawValue)) return null;

  const parsed: PausedPeriod[] = [];
  for (const item of rawValue) {
    if (!isPlainObject(item) || !isValidDateKey(item.start)) return null;
    if (item.end !== undefined) {
      if (!isValidDateKey(item.end) || item.end <= item.start) return null;
      parsed.push({ start: item.start, end: item.end });
    } else {
      parsed.push({ start: item.start });
    }
  }
  return parsed.sort((a, b) => a.start.localeCompare(b.start));
}

function inferLegacyPauseStart(updatedAt: string, createdAt: DateKey, today: DateKey): DateKey {
  const parsed = new Date(updatedAt);
  if (Number.isNaN(parsed.getTime())) return today;
  const key = toDateKey(parsed);
  if (key < createdAt) return createdAt;
  if (key > today) return today;
  return key;
}

function normalizePausedPeriods(
  rawPeriods: PausedPeriod[],
  archived: boolean,
  updatedAt: string,
  createdAt: DateKey,
  today: DateKey,
): PausedPeriod[] {
  if (archived) {
    const hasOpen = rawPeriods.some((p) => p.end === undefined);
    if (hasOpen) return rawPeriods;
    return [
      ...rawPeriods,
      { start: inferLegacyPauseStart(updatedAt, createdAt, today) },
    ];
  }

  const normalized: PausedPeriod[] = [];
  for (const period of rawPeriods) {
    if (period.end !== undefined) {
      normalized.push(period);
    } else if (period.start < today) {
      normalized.push({ start: period.start, end: today });
    }
  }
  return normalized;
}

function parseHabit(raw: unknown, index: number, fallbackDate: string): Habit | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) return null;
  if (typeof raw.name !== 'string' || raw.name.trim().length === 0) return null;

  const schedule = parseSchedule(raw.schedule);
  const target = parseTarget(raw.target);
  const rawPausedPeriods = parsePausedPeriods(raw.pausedPeriods);
  if (!schedule || !target || rawPausedPeriods === null) return null;

  const createdAt = isValidDateKey(raw.createdAt) ? raw.createdAt : fallbackDate;
  const order = typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : index;
  const updatedAt =
    typeof raw.updatedAt === 'string' && raw.updatedAt.length > 0
      ? raw.updatedAt
      : new Date().toISOString();
  const archived = Boolean(raw.archived);
  const pausedPeriods = normalizePausedPeriods(
    rawPausedPeriods,
    archived,
    updatedAt,
    createdAt,
    fallbackDate,
  );

  return {
    id: raw.id.trim(),
    name: raw.name.trim(),
    icon: typeof raw.icon === 'string' && raw.icon.trim().length > 0 ? raw.icon.trim() : 'flame',
    color: parseColor(raw.color),
    schedule,
    target,
    createdAt,
    archived,
    ...(pausedPeriods.length > 0 ? { pausedPeriods } : {}),
    order,
    updatedAt,
  };
}

function formatVersionLabel(value: unknown): string {
  if (value === undefined || value === null) return 'missing';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return 'invalid';
}

function validateAndNormalizeSnapshot(raw: unknown): ImportValidationResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Backup file must contain a JSON object.' };
  }
  if (raw.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported backup schema version (${formatVersionLabel(raw.schemaVersion)}).`,
    };
  }
  if (!Array.isArray(raw.habits) || !isPlainObject(raw.logs)) {
    return { ok: false, error: 'Backup file is missing valid "habits" or "logs" data.' };
  }

  const today = getTodayDateKey();
  const habits: Habit[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.habits.length; i++) {
    const parsed = parseHabit(raw.habits[i], i, today);
    if (!parsed) {
      return { ok: false, error: `Invalid habit configuration at index ${i}.` };
    }
    if (seenIds.has(parsed.id)) {
      return { ok: false, error: `Duplicate habit id "${parsed.id}" in backup.` };
    }
    seenIds.add(parsed.id);
    habits.push(parsed);
  }

  habits.sort((a, b) => a.order - b.order);

  const logs: Record<string, HabitLogEntry> = {};
  for (const rawEntry of Object.values(raw.logs)) {
    if (!isPlainObject(rawEntry)) {
      return { ok: false, error: 'Backup contains a malformed log entry.' };
    }
    const habitId = typeof rawEntry.habitId === 'string' ? rawEntry.habitId.trim() : '';
    if (!habitId || !seenIds.has(habitId)) {
      continue;
    }
    if (!isValidDateKey(rawEntry.date)) {
      return { ok: false, error: `Invalid log date "${String(rawEntry.date)}" in backup.` };
    }
    const rawValue = Number(rawEntry.value);
    if (!Number.isFinite(rawValue) || rawValue < 0) {
      return { ok: false, error: `Invalid log value for ${habitId} on ${rawEntry.date}.` };
    }
    const value = clampNonNegativeInt(rawValue);
    if (value <= 0) continue;

    const key = makeLogKey(habitId, rawEntry.date);
    logs[key] = {
      habitId,
      date: rawEntry.date,
      value,
      updatedAt:
        typeof rawEntry.updatedAt === 'string' && rawEntry.updatedAt.length > 0
          ? rawEntry.updatedAt
          : new Date().toISOString(),
    };
  }

  const snapshot: AppDataSnapshot = {
    schemaVersion: 1,
    exportedAt:
      typeof raw.exportedAt === 'string' && raw.exportedAt.length > 0
        ? raw.exportedAt
        : new Date().toISOString(),
    habits,
    logs,
  };

  return {
    ok: true,
    data: snapshot,
    summary: {
      habitCount: habits.length,
      activeHabitCount: habits.filter((h) => !h.archived).length,
      logCount: Object.keys(logs).length,
    },
  };
}

export function parseAndValidateImportJson(rawText: string): ImportValidationResult {
  try {
    const parsed: unknown = JSON.parse(rawText);
    return validateAndNormalizeSnapshot(parsed);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }
}

export class LocalStorageHabitRepository implements HabitStorageRepository {
  private readonly storageKey: string;

  constructor(storageKey: string = STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  load(): AppDataSnapshot {
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return createEmptySnapshot();
      const parsed = parseAndValidateImportJson(raw);
      return parsed.ok ? parsed.data : createEmptySnapshot();
    } catch {
      return createEmptySnapshot();
    }
  }

  save(snapshot: AppDataSnapshot): void {
    const payload: AppDataSnapshot = {
      ...snapshot,
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(this.storageKey, JSON.stringify(payload));
  }

  clear(): void {
    try {
      window.localStorage.removeItem(this.storageKey);
    } catch {
      // Ignore storage access errors when clearing
    }
  }
}

export function exportSnapshotAsJsonFile(snapshot: AppDataSnapshot): void {
  const payload: AppDataSnapshot = {
    ...snapshot,
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `habit-sparta-backup-${getTodayDateKey()}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
