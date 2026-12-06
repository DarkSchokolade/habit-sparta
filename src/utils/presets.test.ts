import {
  DEFAULT_NUMERIC_PRESET,
  NUMERIC_UNIT_PRESETS,
  QUICK_UNIT_OPTIONS,
} from './presets';

describe('numeric unit presets', () => {
  it('defines realistic target and step defaults for every unit option', () => {
    expect(NUMERIC_UNIT_PRESETS).toEqual([
      { unit: 'steps', target: 10000, step: 500 },
      { unit: 'glasses', target: 8, step: 1 },
      { unit: 'mins', target: 30, step: 5 },
      { unit: 'pages', target: 20, step: 5 },
      { unit: 'ml', target: 2000, step: 250 },
      { unit: 'reps', target: 50, step: 10 },
      { unit: 'km', target: 5, step: 1 },
    ]);
  });

  it('keeps DEFAULT_NUMERIC_PRESET and QUICK_UNIT_OPTIONS in sync', () => {
    expect(DEFAULT_NUMERIC_PRESET).toEqual({
      unit: 'steps',
      target: 10000,
      step: 500,
    });
    expect(QUICK_UNIT_OPTIONS).toEqual(NUMERIC_UNIT_PRESETS.map((p) => p.unit));
  });

  it('ensures every preset has valid positive integers and unique units', () => {
    const seen = new Set<string>();
    for (const preset of NUMERIC_UNIT_PRESETS) {
      expect(preset.unit.trim().length).toBeGreaterThan(0);
      expect(seen.has(preset.unit)).toBe(false);
      seen.add(preset.unit);
      expect(Number.isInteger(preset.target)).toBe(true);
      expect(preset.target).toBeGreaterThanOrEqual(1);
      expect(Number.isInteger(preset.step)).toBe(true);
      expect(preset.step).toBeGreaterThanOrEqual(1);
      expect(preset.step).toBeLessThanOrEqual(preset.target);
    }
  });
});
