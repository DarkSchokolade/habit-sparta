import type {
  DateKey,
  HabitColorId,
  HabitSchedule,
  HabitTarget,
} from './habit';

export type ShareScope = 'overall' | 'habit';
export type ShareAspectRatio = 'status' | 'square';
export type ShareWeeks = 12 | 24;

/**
 * Compact cell state used on share cards and `#share=` snapshots:
 * - '0'..'4': active completion intensity level 0..4
 * - 'f': future day (date > endDateKey)
 * - 'u': before tracking started
 * - 'p': paused day with no logged progress
 * - 'b': off-day bonus (overall intensity level 2)
 * - 'B': off-day bonus completed (habit intensity level 4)
 */
export type ShareCellCode = '0' | '1' | '2' | '3' | '4' | 'f' | 'u' | 'p' | 'b' | 'B';

export interface ShareHabitTemplate {
  name: string;
  icon: string;
  color: HabitColorId;
  schedule: HabitSchedule;
  target: HabitTarget;
}

export interface ShareHabitHighlight {
  name: string;
  color: HabitColorId;
  currentStreak: number;
  icon?: string;
  schedule?: HabitSchedule;
  target?: HabitTarget;
  adherence30d?: number;
}

export interface ShareStatsSummary {
  primaryStreak: number;
  bestStreak: number;
  adherence30d: number;
  totalCompletions: number;
  badgesUnlocked: number;
}

export interface ShareSnapshotPayload {
  v: 1;
  scope: ShareScope;
  weeks: ShareWeeks;
  endDateKey: DateKey;
  displayName?: string;
  stats: ShareStatsSummary;
  cells: ShareCellCode[];
  habit?: ShareHabitTemplate;
  highlights?: ShareHabitHighlight[];
  moreHabitsCount?: number;
}

export interface ShareCardRenderOptions {
  aspectRatio: ShareAspectRatio;
  showQrCode: boolean;
  inviteUrl: string;
  displayUrl: string;
}
