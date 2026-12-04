import {
  formatCompactNumber,
  formatExactNumber,
  getSliderStep,
  suggestNumericStep,
} from './numbers';

describe('numbers utilities', () => {
  it('suggests intuitive step sizes from small to 10k+ targets', () => {
    expect(suggestNumericStep(8)).toBe(1);
    expect(suggestNumericStep(30)).toBe(5);
    expect(suggestNumericStep(250)).toBe(10);
    expect(suggestNumericStep(2000)).toBe(100);
    expect(suggestNumericStep(10000)).toBe(500);
  });

  it('computes responsive slider snap steps for large targets', () => {
    expect(getSliderStep(8, 1)).toBe(1);
    expect(getSliderStep(10000, 500)).toBe(500);
    expect(getSliderStep(10000, 1)).toBe(100);
  });

  it('formats compact and exact numbers cleanly', () => {
    expect(formatCompactNumber(10000)).toBe('10k');
    expect(formatCompactNumber(6500)).toBe('6.5k');
    expect(formatCompactNumber(850)).toBe('850');
    expect(formatExactNumber(10000)).toBe('10,000');
  });
});
