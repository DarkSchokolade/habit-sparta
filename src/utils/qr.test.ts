import { generateQrMatrix } from './qr';

describe('generateQrMatrix', () => {
  it('produces a valid square QR bit matrix with finder patterns', () => {
    const matrix = generateQrMatrix('https://darkschokolade.github.io/habit-sparta/?ref=share');
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    // Top-left, top-right, and bottom-left finder corner modules are always dark
    expect(matrix.isDark(0, 0)).toBe(true);
    expect(matrix.isDark(0, matrix.size - 1)).toBe(true);
    expect(matrix.isDark(matrix.size - 1, 0)).toBe(true);
    // Adjacent separator module outside top-left finder is light
    expect(matrix.isDark(0, 7)).toBe(false);
  });
});
