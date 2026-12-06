import type { HabitDraft } from '../types/habit';

export interface HabitPreset {
  id: string;
  tagline: string;
  draft: HabitDraft;
}

export const STARTER_PRESETS: HabitPreset[] = [
  {
    id: 'steps-10k',
    tagline: 'Large numeric goal · 10k target',
    draft: {
      name: '10k Daily Steps',
      icon: 'footprints',
      color: 'emerald',
      schedule: { kind: 'daily' },
      target: { kind: 'numeric', target: 10000, unit: 'steps', step: 500 },
    },
  },
  {
    id: 'hydrate-8',
    tagline: 'Daily numeric · +1 quick tap',
    draft: {
      name: 'Hydrate',
      icon: 'droplets',
      color: 'cyan',
      schedule: { kind: 'daily' },
      target: { kind: 'numeric', target: 8, unit: 'glasses', step: 1 },
    },
  },
  {
    id: 'workout-mwf',
    tagline: 'Mon / Wed / Fri · smart streaks',
    draft: {
      name: 'Strength Training',
      icon: 'dumbbell',
      color: 'crimson',
      schedule: { kind: 'custom_days', days: [1, 3, 5] },
      target: { kind: 'boolean' },
    },
  },
  {
    id: 'read-20m',
    tagline: 'Daily numeric · +5 min steps',
    draft: {
      name: 'Deep Reading',
      icon: 'book',
      color: 'amber',
      schedule: { kind: 'daily' },
      target: { kind: 'numeric', target: 20, unit: 'mins', step: 5 },
    },
  },
  {
    id: 'clean-sugar',
    tagline: 'Daily check-in · pure discipline',
    draft: {
      name: 'No Added Sugar',
      icon: 'sparkles',
      color: 'violet',
      schedule: { kind: 'daily' },
      target: { kind: 'boolean' },
    },
  },
];

export const SPARTAN_STARTER_PACK_IDS = [
  'steps-10k',
  'hydrate-8',
  'workout-mwf',
  'read-20m',
] as const;

export interface NumericUnitPreset {
  unit: string;
  target: number;
  step: number;
}

export const NUMERIC_UNIT_PRESETS: readonly NumericUnitPreset[] = [
  { unit: 'steps', target: 10000, step: 500 },
  { unit: 'glasses', target: 8, step: 1 },
  { unit: 'mins', target: 30, step: 5 },
  { unit: 'pages', target: 20, step: 5 },
  { unit: 'ml', target: 2000, step: 250 },
  { unit: 'reps', target: 50, step: 10 },
  { unit: 'km', target: 5, step: 1 },
];

export const DEFAULT_NUMERIC_PRESET: NumericUnitPreset = NUMERIC_UNIT_PRESETS[0];

export const QUICK_UNIT_OPTIONS: readonly string[] = NUMERIC_UNIT_PRESETS.map(
  (preset) => preset.unit,
);
