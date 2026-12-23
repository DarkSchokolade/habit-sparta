import { create as createQrCode } from 'qrcode';

export interface QrMatrix {
  size: number;
  isDark: (row: number, col: number) => boolean;
}

/** Generates a deterministic QR code bit matrix with medium error correction. */
export function generateQrMatrix(text: string): QrMatrix {
  const qr = createQrCode(text, { errorCorrectionLevel: 'M' });
  const { modules } = qr;
  return {
    size: modules.size,
    isDark: (row: number, col: number) => Boolean(modules.get(row, col)),
  };
}
