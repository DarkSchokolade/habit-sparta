import type { HabitColorId } from '../types/habit';

export interface HabitColorTheme {
  id: HabitColorId;
  label: string;
  hex: string;
  rgb: string;
}

export const HABIT_COLORS: Record<HabitColorId, HabitColorTheme> = {
  crimson: { id: 'crimson', label: 'Spartan Crimson', hex: '#FF4D5A', rgb: '255, 77, 90' },
  emerald: { id: 'emerald', label: 'Electric Emerald', hex: '#10B981', rgb: '16, 185, 129' },
  amber: { id: 'amber', label: 'Solar Amber', hex: '#F59E0B', rgb: '245, 158, 11' },
  cyan: { id: 'cyan', label: 'Cyan Pulse', hex: '#06B6D4', rgb: '6, 182, 212' },
  violet: { id: 'violet', label: 'Royal Violet', hex: '#8B5CF6', rgb: '139, 92, 246' },
  magenta: { id: 'magenta', label: 'Hot Magenta', hex: '#EC4899', rgb: '236, 72, 153' },
  lime: { id: 'lime', label: 'Lime Volt', hex: '#84CC16', rgb: '132, 204, 22' },
  cobalt: { id: 'cobalt', label: 'Cobalt Blue', hex: '#3B82F6', rgb: '59, 130, 246' },
};

export const HABIT_COLOR_LIST: HabitColorTheme[] = Object.values(HABIT_COLORS);

export function getHabitColor(colorId: HabitColorId): HabitColorTheme {
  return HABIT_COLORS[colorId] ?? HABIT_COLORS.crimson;
}

/** Returns CSS rgba color for heatmap intensity levels 0..4. */
export function getHeatmapCellColor(
  rgb: string,
  level: 0 | 1 | 2 | 3 | 4,
  isFuture = false,
): string {
  if (isFuture) return 'rgba(255, 255, 255, 0.02)';
  switch (level) {
    case 0:
      return 'rgba(255, 255, 255, 0.06)';
    case 1:
      return `rgba(${rgb}, 0.24)`;
    case 2:
      return `rgba(${rgb}, 0.48)`;
    case 3:
      return `rgba(${rgb}, 0.74)`;
    case 4:
      return `rgba(${rgb}, 1)`;
  }
}
