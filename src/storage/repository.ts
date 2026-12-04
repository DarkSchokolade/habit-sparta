import type { AppDataSnapshot } from '../types/habit';

export interface ImportSummary {
  habitCount: number;
  activeHabitCount: number;
  logCount: number;
}

export type ImportValidationResult =
  | { ok: true; data: AppDataSnapshot; summary: ImportSummary }
  | { ok: false; error: string };

export interface HabitStorageRepository {
  load(): AppDataSnapshot;
  save(snapshot: AppDataSnapshot): void;
  clear(): void;
}
