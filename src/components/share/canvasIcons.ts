type SvgPrimitive =
  | { kind: 'path'; d: string }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; rx?: number };

const CANVAS_VECTOR_ICONS: Record<string, SvgPrimitive[]> = {
  flame: [
    {
      kind: 'path',
      d: 'M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4',
    },
  ],
  footprints: [
    {
      kind: 'path',
      d: 'M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0',
    },
    {
      kind: 'path',
      d: 'M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0',
    },
    { kind: 'path', d: 'M16 17h4' },
    { kind: 'path', d: 'M4 13h4' },
  ],
  droplets: [
    {
      kind: 'path',
      d: 'M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05',
    },
    {
      kind: 'path',
      d: 'M12.56 6.6A11 11 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97',
    },
  ],
  dumbbell: [
    {
      kind: 'path',
      d: 'M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z',
    },
    { kind: 'path', d: 'm2.5 21.5 1.4-1.4' },
    { kind: 'path', d: 'm20.1 3.9 1.4-1.4' },
    {
      kind: 'path',
      d: 'M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z',
    },
    { kind: 'path', d: 'm9.6 14.4 4.8-4.8' },
  ],
  book: [
    { kind: 'path', d: 'M12 5v16' },
    {
      kind: 'path',
      d: 'M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z',
    },
  ],
  brain: [
    { kind: 'path', d: 'M12 18V5' },
    { kind: 'path', d: 'M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4' },
    { kind: 'path', d: 'M17.707 6.294A3 3 0 1 0 12 5a3 3 0 1 0-5.707 1.294' },
    { kind: 'path', d: 'M17.996 5.125a4 4 0 0 1 2.526 5.77' },
    { kind: 'path', d: 'M18 18a4 4 0 0 0 2-7.465' },
    { kind: 'path', d: 'M19.967 17.482a4 4 0 1 1-7.967.517 4 4 0 1 1-7.967-.517' },
    { kind: 'path', d: 'M6 18a4 4 0 0 1-2-7.465' },
    { kind: 'path', d: 'M6.004 5.125a4 4 0 0 0-2.526 5.77' },
  ],
  moon: [
    {
      kind: 'path',
      d: 'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401',
    },
  ],
  code: [
    { kind: 'path', d: 'm18 16 4-4-4-4' },
    { kind: 'path', d: 'm6 8-4 4 4 4' },
    { kind: 'path', d: 'm14.5 4-5 16' },
  ],
  heart: [
    {
      kind: 'path',
      d: 'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5',
    },
  ],
  apple: [
    { kind: 'path', d: 'M12 6.528V3a1 1 0 0 1 1-1' },
    {
      kind: 'path',
      d: 'M18.237 21A15 15 0 0 0 22 11a6 6 0 0 0-10-4.472A6 6 0 0 0 2 11a15.1 15.1 0 0 0 3.763 10 3 3 0 0 0 3.648.648 5.5 5.5 0 0 1 5.178 0A3 3 0 0 0 18.237 21',
    },
  ],
  timer: [
    { kind: 'line', x1: 10, y1: 2, x2: 14, y2: 2 },
    { kind: 'line', x1: 12, y1: 14, x2: 15, y2: 11 },
    { kind: 'circle', cx: 12, cy: 14, r: 8 },
  ],
  sparkles: [
    {
      kind: 'path',
      d: 'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z',
    },
    { kind: 'path', d: 'M20 2v4' },
    { kind: 'path', d: 'M22 4h-4' },
    { kind: 'circle', cx: 4, cy: 20, r: 2 },
  ],
  sun: [
    { kind: 'circle', cx: 12, cy: 12, r: 4 },
    { kind: 'path', d: 'M12 2v2' },
    { kind: 'path', d: 'M12 20v2' },
    { kind: 'path', d: 'm4.93 4.93 1.41 1.41' },
    { kind: 'path', d: 'm17.66 17.66 1.41 1.41' },
    { kind: 'path', d: 'M2 12h2' },
    { kind: 'path', d: 'M20 12h2' },
    { kind: 'path', d: 'm6.34 17.66-1.41 1.41' },
    { kind: 'path', d: 'm19.07 4.93-1.41 1.41' },
  ],
  music: [
    { kind: 'path', d: 'M21 16V3a1 1 0 0 0-1.28-.96l-10 2.917a1 1 0 0 0-.72.96V19' },
    { kind: 'circle', cx: 18, cy: 16, r: 3 },
    { kind: 'circle', cx: 6, cy: 19, r: 3 },
  ],
  shield: [
    {
      kind: 'path',
      d: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z',
    },
  ],
  trophy: [
    { kind: 'path', d: 'M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2' },
    { kind: 'path', d: 'M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2' },
    { kind: 'path', d: 'M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3' },
    { kind: 'path', d: 'M4 22h16' },
    { kind: 'path', d: 'M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z' },
    { kind: 'path', d: 'M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3' },
  ],
  award: [
    {
      kind: 'path',
      d: 'm15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526',
    },
    { kind: 'circle', cx: 12, cy: 8, r: 6 },
  ],
  check: [
    { kind: 'circle', cx: 12, cy: 12, r: 10 },
    { kind: 'path', d: 'm16 9-5.5 5.5L8 12' },
  ],
  calendar: [
    { kind: 'path', d: 'M8 2v3' },
    { kind: 'path', d: 'M16 2v3' },
    { kind: 'rect', x: 3, y: 3, w: 18, h: 18, rx: 2 },
    { kind: 'path', d: 'M3 9h18' },
  ],
  trending: [
    { kind: 'path', d: 'M16 7h6v6' },
    { kind: 'path', d: 'm22 7-8.5 8.5-5-5L2 17' },
  ],
};

/** Draws a 24x24 Lucide vector icon (or custom emoji fallback) onto Canvas 2D. */
export function drawCanvasIcon(
  ctx: CanvasRenderingContext2D,
  iconId: string,
  x: number,
  y: number,
  size: number,
  color: string,
  strokeWidth = 2,
): void {
  const primitives = CANVAS_VECTOR_ICONS[iconId];
  if (!primitives) {
    ctx.save();
    ctx.font = `${Math.round(size * 0.85)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(iconId || '🔥', x + size / 2, y + size / 2 + size * 0.04);
    ctx.restore();
    return;
  }

  const scale = size / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'transparent';

  for (const item of primitives) {
    if (item.kind === 'path') {
      if (typeof Path2D !== 'undefined') {
        ctx.stroke(new Path2D(item.d));
      }
    } else if (item.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(item.cx, item.cy, item.r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (item.kind === 'line') {
      ctx.beginPath();
      ctx.moveTo(item.x1, item.y1);
      ctx.lineTo(item.x2, item.y2);
      ctx.stroke();
    } else if (item.kind === 'rect') {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(item.x, item.y, item.w, item.h, item.rx ?? 0);
      } else {
        ctx.rect(item.x, item.y, item.w, item.h);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}
