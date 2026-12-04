/** Picks an intuitive default +/- step based on the magnitude of a numeric habit target. */
export function suggestNumericStep(target: number): number {
  if (!Number.isFinite(target) || target <= 0) return 1;
  if (target >= 5000) return 500;
  if (target >= 1000) return 100;
  if (target >= 100) return 10;
  if (target >= 25) return 5;
  return 1;
}

/**
 * Computes a thumb-friendly snap step for range sliders so large targets like
 * 10,000 steps don't feel twitchy on narrow phone screens, while respecting larger
 * user-configured step increments.
 */
export function getSliderStep(target: number, configuredStep: number): number {
  const safeTarget = Math.max(1, target);
  const safeStep = Math.max(1, configuredStep);
  if (safeTarget / safeStep <= 120) {
    return safeStep;
  }
  const roughStep = safeTarget / 100;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const residual = roughStep / magnitude;
  let niceFactor = 1;
  if (residual > 5) niceFactor = 10;
  else if (residual > 2) niceFactor = 5;
  else if (residual > 1) niceFactor = 2;
  return Math.max(safeStep, niceFactor * magnitude);
}

/** Formats numbers compactly for tight mobile pills (e.g. 10000 -> "10k", 6500 -> "6.5k"). */
export function formatCompactNumber(value: number): string {
  const safe = Math.max(0, Math.round(value));
  if (safe >= 1_000_000) {
    return `${Number((safe / 1_000_000).toFixed(1))}M`;
  }
  if (safe >= 1_000) {
    return `${Number((safe / 1_000).toFixed(1))}k`;
  }
  return safe.toLocaleString('en-US');
}

export function formatExactNumber(value: number): string {
  return Math.max(0, Math.round(value)).toLocaleString('en-US');
}

export function clampNonNegativeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}
