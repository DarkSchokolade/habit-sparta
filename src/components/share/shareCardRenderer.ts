import { reconstructShareHeatmapWeeks } from '../../domain/share';
import { MILESTONES, formatScheduleLabel, getNextMilestone } from '../../domain/streaks';
import type { HabitSchedule, HabitTarget } from '../../types/habit';
import type {
  ShareCardRenderOptions,
  ShareHabitHighlight,
  ShareSnapshotPayload,
} from '../../types/share';
import { getHabitColor, getHeatmapCellColor } from '../../utils/colors';
import { WEEKDAY_LETTER, formatMonthDay, parseDateKey } from '../../utils/dates';
import { formatCompactNumber } from '../../utils/numbers';
import { generateQrMatrix } from '../../utils/qr';
import { drawCanvasIcon } from './canvasIcons';

const CARD_WIDTH = 1080;
const STATUS_HEIGHT = 1920;
const SQUARE_HEIGHT = 1080;
const FONT_FAMILY =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

type ActivityVariant =
  | 'hero1'
  | 'hero2'
  | 'hero3'
  | 'hero4'
  | 'grid2x3'
  | 'grid2x4'
  | 'grid2x6'
  | 'squareHero1'
  | 'squareHero2'
  | 'square2x2'
  | 'square2x3'
  | 'square2x4';

function formatDaysWord(count: number): string {
  return count === 1 ? 'day' : 'days';
}

function formatTargetSummary(target: HabitTarget): string {
  return target.kind === 'numeric'
    ? `${formatCompactNumber(target.target)} ${target.unit}`
    : 'Check-in';
}

function formatCompactDate(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatHighlightSubline(item: ShareHabitHighlight): string {
  const parts: string[] = [];
  if (item.schedule) {
    parts.push(item.schedule.kind === 'daily' ? 'Daily' : formatScheduleLabel(item.schedule));
  }
  if (item.target) {
    parts.push(formatTargetSummary(item.target));
  }
  return parts.join(' · ');
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const safeW = Math.max(0, w);
  const safeH = Math.max(0, h);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, safeW, safeH, Math.min(r, safeW / 2, safeH / 2));
  } else {
    const radius = Math.min(r, safeW / 2, safeH / 2);
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + safeW - radius, y);
    ctx.quadraticCurveTo(x + safeW, y, x + safeW, y + radius);
    ctx.lineTo(x + safeW, y + safeH - radius);
    ctx.quadraticCurveTo(x + safeW, y + safeH, x + safeW - radius, y + safeH);
    ctx.lineTo(x + radius, y + safeH);
    ctx.quadraticCurveTo(x, y + safeH, x, y + safeH - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}

function drawCardBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 2,
): void {
  fillRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let current = text;
  while (current.length > 1 && ctx.measureText(`${current}…`).width > maxWidth) {
    current = current.slice(0, -1);
  }
  return `${current.trimEnd()}…`;
}

/** Shrinks font size dynamically in 2px steps down to minSize before truncating. */
function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  options: { maxWidth: number; maxSize: number; minSize: number; weight?: number },
): { fontSize: number; text: string } {
  const weight = options.weight ?? 700;
  const maxWidth = Math.max(0, options.maxWidth);
  for (let size = options.maxSize; size >= options.minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT_FAMILY}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return { fontSize: size, text };
    }
  }
  ctx.font = `${weight} ${options.minSize}px ${FONT_FAMILY}`;
  return { fontSize: options.minSize, text: truncateText(ctx, text, maxWidth) };
}

function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  percent: number,
  colorHex: string,
): void {
  const safeW = Math.max(0, w);
  const clamped = Math.max(0, Math.min(100, percent));
  drawCardBox(ctx, x, y, safeW, h, 999, 'rgba(255, 255, 255, 0.1)');
  if (clamped > 0 && safeW > 0) {
    const fillW = Math.min(safeW, Math.max(h, (safeW * clamped) / 100));
    drawCardBox(ctx, x, y, fillW, h, 999, colorHex);
  }
}

/** Draws a crisp rounded-cap circular ring gauge with an optional centered label. */
function drawRingGauge(
  ctx: CanvasRenderingContext2D,
  params: {
    cx: number;
    cy: number;
    radius: number;
    lineWidth: number;
    percent: number;
    colorHex: string;
    trackColor?: string;
    centerText?: string;
    centerFontSize?: number;
    centerColor?: string;
  },
): void {
  const {
    cx,
    cy,
    radius,
    lineWidth,
    percent,
    colorHex,
    trackColor = 'rgba(255, 255, 255, 0.11)',
    centerText,
    centerFontSize = 20,
    centerColor = '#FFFFFF',
  } = params;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = trackColor;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  const clamped = Math.max(0, Math.min(100, percent));
  if (clamped > 0) {
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + (clamped / 100) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  if (centerText) {
    ctx.font = `700 ${centerFontSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = centerColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(centerText, cx, cy + 1);
  }
  ctx.restore();
}

/** Draws an icon inside a tinted rounded medallion with optional radial glow. */
function drawIconMedallion(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    size: number;
    radius: number;
    icon: string;
    colorHex: string;
    colorRgb: string;
    glow?: boolean;
    strokeWidth?: number;
  },
): void {
  const { x, y, size, radius, icon, colorHex, colorRgb, glow, strokeWidth = 2.2 } = params;
  if (glow) {
    const cx = x + size / 2;
    const cy = y + size / 2;
    const r = size * 0.9;
    const grad = ctx.createRadialGradient(cx, cy, size * 0.12, cx, cy, r);
    grad.addColorStop(0, `rgba(${colorRgb}, 0.28)`);
    grad.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCardBox(
    ctx,
    x,
    y,
    size,
    size,
    radius,
    `rgba(${colorRgb}, 0.17)`,
    `rgba(${colorRgb}, 0.48)`,
    2,
  );
  const glyph = Math.round(size * 0.52);
  drawCanvasIcon(
    ctx,
    icon,
    x + (size - glyph) / 2,
    y + (size - glyph) / 2,
    glyph,
    colorHex,
    strokeWidth,
  );
}

/** Draws a 7-dot visual weekday strip (S M T W T F S) for custom schedules. */
function drawWeekdayDots(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    schedule: HabitSchedule;
    colorRgb: string;
    dotSize: number;
    gap: number;
    fontSize: number;
  },
): number {
  const { x, y, schedule, colorRgb, dotSize, gap, fontSize } = params;
  const activeSet: ReadonlySet<number> =
    schedule.kind === 'daily' ? new Set([0, 1, 2, 3, 4, 5, 6]) : new Set(schedule.days);

  for (let d = 0; d < 7; d++) {
    const dx = x + d * (dotSize + gap);
    const active = activeSet.has(d);
    drawCardBox(
      ctx,
      dx,
      y,
      dotSize,
      dotSize,
      Math.round(dotSize * 0.28),
      active ? `rgba(${colorRgb}, 0.28)` : 'rgba(255, 255, 255, 0.05)',
      active ? `rgba(${colorRgb}, 0.72)` : 'rgba(255, 255, 255, 0.09)',
      1.5,
    );
    ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = active ? '#FFFFFF' : '#71717A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(WEEKDAY_LETTER[d], dx + dotSize / 2, y + dotSize / 2 + 0.5);
  }
  return 7 * dotSize + 6 * gap;
}

/** Draws a minimalist privacy shield illustration with concentric rings. */
function drawShieldEmblem(
  ctx: CanvasRenderingContext2D,
  params: { cx: number; cy: number; radius: number; accentHex: string; accentRgb: string },
): void {
  const { cx, cy, radius, accentHex, accentRgb } = params;
  const ringRadii = [radius * 1.48, radius * 1.2, radius * 0.94];
  const alphas = [0.06, 0.12, 0.22];

  ringRadii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${accentRgb}, ${alphas[idx]})`;
    ctx.lineWidth = idx === 2 ? 2.5 : 1.5;
    ctx.stroke();
  });

  const glow = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 1.35);
  glow.addColorStop(0, `rgba(${accentRgb}, 0.26)`);
  glow.addColorStop(1, `rgba(${accentRgb}, 0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.35, 0, Math.PI * 2);
  ctx.fill();

  const innerSize = Math.round(radius * 1.22);
  drawCardBox(
    ctx,
    cx - innerSize / 2,
    cy - innerSize / 2,
    innerSize,
    innerSize,
    Math.round(innerSize * 0.28),
    `rgba(${accentRgb}, 0.18)`,
    `rgba(${accentRgb}, 0.55)`,
    2.5,
  );
  const iconSize = Math.round(innerSize * 0.56);
  drawCanvasIcon(ctx, 'shield', cx - iconSize / 2, cy - iconSize / 2, iconSize, accentHex, 2.3);
}

function drawQrBox(
  ctx: CanvasRenderingContext2D,
  url: string,
  x: number,
  y: number,
  boxSize: number,
  labelY: number,
  labelFontSize: number,
): void {
  drawCardBox(ctx, x, y, boxSize, boxSize, 16, '#FFFFFF');
  const qr = generateQrMatrix(url);
  const quiet = Math.round(boxSize * 0.08);
  const drawable = boxSize - quiet * 2;
  const moduleSize = drawable / qr.size;

  ctx.fillStyle = '#09090B';
  for (let row = 0; row < qr.size; row++) {
    for (let col = 0; col < qr.size; col++) {
      if (qr.isDark(row, col)) {
        const rx = x + quiet + col * moduleSize;
        const ry = y + quiet + row * moduleSize;
        ctx.fillRect(rx, ry, Math.ceil(moduleSize), Math.ceil(moduleSize));
      }
    }
  }

  ctx.font = `700 ${labelFontSize}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('SCAN', x + boxSize / 2, labelY);
}

function drawCombinedHeaderBanner(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  options: ShareCardRenderOptions,
  accentRgb: string,
  bounds: { x: number; y: number; w: number; h: number; compact: boolean },
): void {
  const { x, y, w, h, compact } = bounds;
  drawCardBox(
    ctx,
    x,
    y,
    w,
    h,
    compact ? 24 : 30,
    '#121216',
    `rgba(${accentRgb}, 0.4)`,
    2,
  );

  const padIn = compact ? 20 : 28;
  const qrSize = compact ? 104 : 146;
  const qrX = x + w - padIn - qrSize;
  const qrY = y + (compact ? 11 : 16);

  if (options.showQrCode) {
    const divX = qrX - (compact ? 18 : 24);
    ctx.beginPath();
    ctx.moveTo(divX, y + (compact ? 16 : 22));
    ctx.lineTo(divX, y + h - (compact ? 16 : 22));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawQrBox(
      ctx,
      options.inviteUrl,
      qrX,
      qrY,
      qrSize,
      qrY + qrSize + (compact ? 7 : 10),
      compact ? 14 : 18,
    );
  }

  const leftRightEdge = options.showQrCode ? qrX - (compact ? 36 : 48) : x + w - padIn;
  const leftW = leftRightEdge - (x + padIn);

  const badgeSize = compact ? 58 : 72;
  const badgeX = x + padIn;
  const badgeY = y + (compact ? 16 : 22);
  const grad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeSize, badgeY + badgeSize);
  grad.addColorStop(0, '#FF4D5A');
  grad.addColorStop(1, '#F59E0B');

  fillRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, compact ? 15 : 18);
  ctx.fillStyle = grad;
  ctx.fill();

  const shieldSize = compact ? 32 : 40;
  drawCanvasIcon(
    ctx,
    'shield',
    badgeX + (badgeSize - shieldSize) / 2,
    badgeY + (badgeSize - shieldSize) / 2,
    shieldSize,
    '#FFFFFF',
    2.3,
  );

  const textX = badgeX + badgeSize + (compact ? 16 : 20);
  const textMaxW = Math.max(0, leftRightEdge - textX);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (payload.displayName) {
    const tagText = 'HABIT SPARTA';
    ctx.font = `700 ${compact ? 12 : 15}px ${FONT_FAMILY}`;
    const tagPadX = compact ? 10 : 12;
    const tagW = ctx.measureText(tagText).width + tagPadX * 2;
    const tagH = compact ? 24 : 30;
    const tagGap = compact ? 10 : 12;

    const fitted = fitFontSize(ctx, payload.displayName, {
      maxWidth: Math.max(0, textMaxW - tagW - tagGap),
      maxSize: compact ? 34 : 44,
      minSize: compact ? 24 : 30,
      weight: 700,
    });
    const nameWidth = ctx.measureText(fitted.text).width;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(fitted.text, textX, y + (compact ? 13 : 19));

    const tagX = textX + nameWidth + tagGap;
    const tagY = y + (compact ? 18 : 26);
    if (tagX + tagW <= leftRightEdge) {
      drawCardBox(
        ctx,
        tagX,
        tagY,
        tagW,
        tagH,
        999,
        'rgba(255, 77, 90, 0.16)',
        'rgba(255, 77, 90, 0.45)',
        1.5,
      );
      ctx.font = `700 ${compact ? 12 : 15}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#FF7B85';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, tagX + tagW / 2, tagY + tagH / 2 + 0.5);
    }
  } else {
    const fitted = fitFontSize(ctx, 'Habit Sparta', {
      maxWidth: textMaxW,
      maxSize: compact ? 36 : 46,
      minSize: compact ? 26 : 34,
      weight: 700,
    });
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(fitted.text, textX, y + (compact ? 13 : 18));
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `500 ${compact ? 20 : 25}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText(
    truncateText(ctx, 'Offline · Local · Free', textMaxW),
    textX,
    y + (compact ? 53 : 71),
  );

  // Readable URL pill
  const pillH = compact ? 42 : 54;
  const pillY = y + h - (compact ? 16 : 22) - pillH;
  const dotRadius = compact ? 5 : 5.5;
  const innerPadLeft = compact ? 30 : 36;
  const innerPadRight = compact ? 18 : 22;

  const fittedUrl = fitFontSize(ctx, options.displayUrl, {
    maxWidth: Math.max(0, leftW - innerPadLeft - innerPadRight),
    maxSize: compact ? 20 : 24,
    minSize: compact ? 16 : 18,
    weight: 600,
  });
  const urlW = ctx.measureText(fittedUrl.text).width;
  const pillW = Math.min(leftW, innerPadLeft + urlW + innerPadRight);

  drawCardBox(
    ctx,
    badgeX,
    pillY,
    pillW,
    pillH,
    compact ? 12 : 16,
    '#1A1A21',
    'rgba(255, 255, 255, 0.14)',
    1.5,
  );

  ctx.beginPath();
  ctx.arc(badgeX + (compact ? 16 : 19), pillY + pillH / 2, dotRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#FF4D5A';
  ctx.fill();

  ctx.fillStyle = '#F4F4F5';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(fittedUrl.text, badgeX + innerPadLeft, pillY + pillH / 2 + 0.5);
}

interface StatTileSpec {
  label: string;
  value: string;
  suffix?: string;
  icon: string;
  iconColor: string;
  ringPercent?: number;
}

function getStatTilesForPayload(
  payload: ShareSnapshotPayload,
  accentHex: string,
): StatTileSpec[] {
  if (payload.scope === 'habit') {
    return [
      {
        label: 'CURRENT',
        value: `${payload.stats.primaryStreak}`,
        suffix: formatDaysWord(payload.stats.primaryStreak),
        icon: 'flame',
        iconColor: accentHex,
      },
      {
        label: 'BEST STREAK',
        value: `${payload.stats.bestStreak}`,
        suffix: formatDaysWord(payload.stats.bestStreak),
        icon: 'trophy',
        iconColor: '#FBBF24',
      },
      {
        label: '30D RATE',
        value: `${payload.stats.adherence30d}`,
        suffix: '%',
        icon: 'calendar',
        iconColor: '#22D3EE',
        ringPercent: payload.stats.adherence30d,
      },
      {
        label: 'TOTAL DONE',
        value: formatCompactNumber(payload.stats.totalCompletions),
        icon: 'check',
        iconColor: '#34D399',
      },
    ];
  }

  return [
    {
      label: 'TOP STREAK',
      value: `${payload.stats.primaryStreak}`,
      suffix: formatDaysWord(payload.stats.primaryStreak),
      icon: 'flame',
      iconColor: '#FF4D5A',
    },
    {
      label: '30D RATE',
      value: `${payload.stats.adherence30d}`,
      suffix: '%',
      icon: 'trending',
      iconColor: '#34D399',
      ringPercent: payload.stats.adherence30d,
    },
    {
      label: 'CHECK-INS',
      value: formatCompactNumber(payload.stats.totalCompletions),
      icon: 'check',
      iconColor: '#22D3EE',
    },
    {
      label: 'BADGES',
      value: `${payload.stats.badgesUnlocked}`,
      icon: 'award',
      iconColor: '#FBBF24',
    },
  ];
}

function drawLargeStatTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tile: StatTileSpec,
): void {
  drawCardBox(ctx, x, y, w, h, 24, '#121216', 'rgba(255, 255, 255, 0.1)', 2);

  const padX = 26;
  const iconSize = 24;
  const topY = y + 20;
  drawCanvasIcon(ctx, tile.icon, x + padX, topY, iconSize, tile.iconColor, 2.3);

  const hasRing = typeof tile.ringPercent === 'number';
  const ringRadius = 38;
  const ringRightReserve = hasRing ? ringRadius * 2 + 34 : 0;
  const labelX = x + padX + iconSize + 10;
  ctx.font = `700 20px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    truncateText(ctx, tile.label, Math.max(0, x + w - padX - ringRightReserve - labelX)),
    labelX,
    topY + iconSize / 2 + 0.5,
  );

  const valY = y + 58;
  const maxValAreaW = Math.max(0, w - padX * 2 - ringRightReserve);
  let suffixW = 0;
  if (tile.suffix) {
    ctx.font = `600 25px ${FONT_FAMILY}`;
    suffixW = ctx.measureText(tile.suffix).width + 8;
  }
  const fitted = fitFontSize(ctx, tile.value, {
    maxWidth: Math.max(0, maxValAreaW - suffixW),
    maxSize: 60,
    minSize: 40,
    weight: 700,
  });
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(fitted.text, x + padX, valY);

  if (tile.suffix) {
    const valW = ctx.measureText(fitted.text).width;
    ctx.font = `600 25px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(tile.suffix, x + padX + valW + 8, valY + Math.round(fitted.fontSize * 0.42));
  }

  if (hasRing) {
    drawRingGauge(ctx, {
      cx: x + w - padX - ringRadius - 4,
      cy: y + h / 2,
      radius: ringRadius,
      lineWidth: 9,
      percent: tile.ringPercent ?? 0,
      colorHex: tile.iconColor,
    });
  }
}

function drawCompactStatTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tile: StatTileSpec,
): void {
  drawCardBox(ctx, x, y, w, h, 18, '#121216', 'rgba(255, 255, 255, 0.1)', 1.5);

  const padX = 16;
  const iconSize = 18;
  const topY = y + 14;
  drawCanvasIcon(ctx, tile.icon, x + padX, topY, iconSize, tile.iconColor, 2.2);

  const hasRing = typeof tile.ringPercent === 'number';
  const ringRadius = 22;
  const ringReserve = hasRing ? ringRadius * 2 + 16 : 0;

  const labelX = x + padX + iconSize + 7;
  ctx.font = `700 15px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    truncateText(ctx, tile.label, Math.max(0, x + w - padX - ringReserve - labelX)),
    labelX,
    topY + iconSize / 2 + 0.5,
  );

  const valY = y + 40;
  const maxValW = Math.max(0, w - padX * 2 - ringReserve);
  let suffixW = 0;
  if (tile.suffix) {
    ctx.font = `600 19px ${FONT_FAMILY}`;
    suffixW = ctx.measureText(tile.suffix).width + 6;
  }
  const fitted = fitFontSize(ctx, tile.value, {
    maxWidth: Math.max(0, maxValW - suffixW),
    maxSize: 38,
    minSize: 26,
    weight: 700,
  });
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';
  ctx.fillText(fitted.text, x + padX, valY);

  if (tile.suffix) {
    const valW = ctx.measureText(fitted.text).width;
    ctx.font = `600 19px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(tile.suffix, x + padX + valW + 6, valY + 13);
  }

  if (hasRing) {
    drawRingGauge(ctx, {
      cx: x + w - padX - ringRadius - 2,
      cy: y + h / 2,
      radius: ringRadius,
      lineWidth: 6,
      percent: tile.ringPercent ?? 0,
      colorHex: tile.iconColor,
    });
  }
}

function drawHeatmapCard(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  accentRgb: string,
  bounds: { x: number; y: number; w: number; h: number; compact: boolean },
): void {
  const { x, y, w, h, compact } = bounds;
  const weeks = reconstructShareHeatmapWeeks(payload);
  drawCardBox(
    ctx,
    x,
    y,
    w,
    h,
    compact ? 24 : 30,
    '#121216',
    'rgba(255, 255, 255, 0.1)',
    2,
  );

  const padX = compact ? 24 : 28;
  const headerTopY = y + (compact ? 18 : 22);
  const pillH = compact ? 32 : 38;
  const headerCenterY = headerTopY + pillH / 2;

  ctx.font = `700 ${compact ? 19 : 24}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#E4E4E7';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('HEATMAP', x + padX, headerCenterY);

  const pillText = `${payload.weeks}W · ${formatMonthDay(payload.endDateKey)}`;
  ctx.font = `700 ${compact ? 17 : 21}px ${FONT_FAMILY}`;
  const pillW = ctx.measureText(pillText).width + (compact ? 26 : 32);
  const pillX = x + w - padX - pillW;
  const pillY = headerCenterY - pillH / 2;
  drawCardBox(ctx, pillX, pillY, pillW, pillH, 999, '#1A1A21', 'rgba(255, 255, 255, 0.14)', 1.5);
  ctx.fillStyle = '#F4F4F5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);

  const labelColWidth = compact ? 28 : 34;
  const labelGap = compact ? 8 : 10;
  const availableGridWidth = w - padX * 2 - labelColWidth - labelGap;

  const isTwelve = payload.weeks === 12;
  const gap = isTwelve ? (compact ? 8 : 9) : 5;
  const maxCellByWidth = Math.floor(
    (availableGridWidth - (weeks.length - 1) * gap) / weeks.length,
  );
  const monthRowOffset = pillY + pillH + (compact ? 12 : 16);
  const monthToGrid = compact ? 24 : 28;
  const legendY = y + h - (compact ? 28 : 36);
  const legendClearTop = legendY - (compact ? 22 : 28);
  const availableGridHeight = Math.max(96, legendClearTop - (monthRowOffset + monthToGrid));
  const maxCellByHeight = Math.floor((availableGridHeight - 6 * gap) / 7);
  const cellCap = isTwelve ? (h >= 500 ? 58 : 48) : 34;
  const cellSize = Math.max(14, Math.min(cellCap, maxCellByWidth, maxCellByHeight));

  const gridWidth = weeks.length * cellSize + (weeks.length - 1) * gap;
  const gridHeight = 7 * cellSize + 6 * gap;
  const gridStartX =
    x +
    padX +
    labelColWidth +
    labelGap +
    Math.max(0, Math.floor((availableGridWidth - gridWidth) / 2));
  const extraV = Math.max(0, availableGridHeight - gridHeight);
  const monthY = monthRowOffset + Math.floor(extraV / 2);
  const gridStartY = monthY + monthToGrid;

  const axisFont = compact ? 17 : 20;
  const rowLabels = ['', 'M', '', 'W', '', 'F', ''];
  ctx.font = `600 ${axisFont}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let row = 0; row < 7; row++) {
    if (!rowLabels[row]) continue;
    const cy = gridStartY + row * (cellSize + gap) + cellSize / 2;
    ctx.fillText(rowLabels[row], gridStartX - labelGap - labelColWidth / 2, cy);
  }

  for (let wIdx = 0; wIdx < weeks.length; wIdx++) {
    const week = weeks[wIdx];
    const colX = gridStartX + wIdx * (cellSize + gap);

    if (week.monthLabel) {
      ctx.font = `600 ${axisFont}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#A1A1AA';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(week.monthLabel, colX, monthY);
    }

    for (let dIdx = 0; dIdx < week.cells.length; dIdx++) {
      const cell = week.cells[dIdx];
      const cellY = gridStartY + dIdx * (cellSize + gap);
      const radius = Math.max(4, Math.round(cellSize * 0.22));
      const fill = cell.isPaused
        ? 'rgba(255, 255, 255, 0.03)'
        : getHeatmapCellColor(accentRgb, cell.level, cell.isFuture);

      if (cell.isFuture) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        drawCardBox(ctx, colX, cellY, cellSize, cellSize, radius, fill);
        ctx.restore();
      } else if (cell.isPaused) {
        ctx.save();
        fillRoundedRect(ctx, colX, cellY, cellSize, cellSize, radius);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      } else {
        drawCardBox(ctx, colX, cellY, cellSize, cellSize, radius, fill);
      }
    }
  }

  // Concise legend row
  const boxSize = compact ? 18 : 22;
  const boxGap = 6;
  const legendFont = compact ? 17 : 20;
  ctx.font = `600 ${legendFont}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const moreW = ctx.measureText('More').width;
  const lessW = ctx.measureText('Less').width;
  const rightEdge = x + w - padX;
  ctx.fillText('More', rightEdge, legendY);

  const squaresEndX = rightEdge - moreW - 12;
  for (let lvl = 4; lvl >= 0; lvl--) {
    const sx = squaresEndX - (5 - lvl) * boxSize - (4 - lvl) * boxGap;
    const fill = getHeatmapCellColor(accentRgb, lvl as 0 | 1 | 2 | 3 | 4);
    drawCardBox(ctx, sx, legendY - boxSize / 2, boxSize, boxSize, 5, fill);
  }

  const squaresStartX = squaresEndX - 5 * boxSize - 4 * boxGap;
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText('Less', squaresStartX - 12, legendY);

  const dateMaxW = Math.max(0, squaresStartX - 12 - lessW - 20 - (x + padX));
  ctx.font = `600 ${compact ? 17 : 20}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.fillText(truncateText(ctx, formatCompactDate(payload.endDateKey), dateMaxW), x + padX, legendY);
}

function drawStreakPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  y: number,
  height: number,
  fontSize: number,
  iconSize: number,
  colorHex: string,
  colorRgb: string,
): number {
  ctx.font = `700 ${fontSize}px ${FONT_FAMILY}`;
  const padX = Math.round(height * 0.34);
  const gap = 6;
  const textW = ctx.measureText(text).width;
  const pillW = padX * 2 + iconSize + gap + textW;
  const px = rightX - pillW;

  drawCardBox(
    ctx,
    px,
    y,
    pillW,
    height,
    999,
    `rgba(${colorRgb}, 0.16)`,
    `rgba(${colorRgb}, 0.45)`,
    2,
  );
  drawCanvasIcon(
    ctx,
    'flame',
    px + padX,
    y + (height - iconSize) / 2,
    iconSize,
    colorHex,
    2.3,
  );
  ctx.fillStyle = colorHex;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + padX + iconSize + gap, y + height / 2 + 0.5);
  return px;
}

/** Renders a hero card with glowing medallion, weekday dots for custom schedules, and 30d ring gauge. */
function drawHeroActivityCard(
  ctx: CanvasRenderingContext2D,
  item: ShareHabitHighlight,
  bounds: { x: number; y: number; w: number; h: number; variant: 'hero1' | 'hero2' | 'squareHero1' | 'squareHero2' },
): void {
  const { x, y, w, h, variant } = bounds;
  const color = getHabitColor(item.color);
  const hasIcon = Boolean(item.icon && item.icon.trim().length > 0);
  const hasAdherence = typeof item.adherence30d === 'number' && Number.isFinite(item.adherence30d);
  const adherence = hasAdherence ? Math.max(0, Math.min(100, Math.round(item.adherence30d ?? 0))) : 0;
  const streakLabel = `${item.currentStreak}d`;
  const isBig = variant === 'hero1';
  const isStatus = variant === 'hero1' || variant === 'hero2';
  const isSq2 = variant === 'squareHero2';

  drawCardBox(
    ctx,
    x,
    y,
    w,
    h,
    isStatus ? 28 : 22,
    '#121216',
    `rgba(${color.rgb}, 0.34)`,
    2,
  );

  const padX = isBig ? 32 : isStatus ? 28 : isSq2 ? 22 : 26;
  const iconBox = isBig ? 104 : isStatus ? 92 : isSq2 ? 70 : 88;
  const iconY = y + Math.round((h - iconBox) / 2);

  if (hasIcon) {
    drawIconMedallion(ctx, {
      x: x + padX,
      y: iconY,
      size: iconBox,
      radius: Math.round(iconBox * 0.27),
      icon: item.icon ?? 'flame',
      colorHex: color.hex,
      colorRgb: color.rgb,
      glow: true,
    });
  } else {
    drawCardBox(
      ctx,
      x + padX + Math.round((iconBox - 16) / 2),
      y + Math.round((h - iconBox * 0.72) / 2),
      16,
      Math.round(iconBox * 0.72),
      999,
      color.hex,
    );
  }

  const rightEdge = x + w - padX;
  const ringRadius = isBig ? 54 : isStatus ? 46 : isSq2 ? 36 : 44;
  let contentRight = rightEdge;

  if (hasAdherence) {
    const ringCx = rightEdge - ringRadius - 4;
    drawRingGauge(ctx, {
      cx: ringCx,
      cy: y + h / 2,
      radius: ringRadius,
      lineWidth: isBig ? 12 : isStatus ? 10 : isSq2 ? 8 : 10,
      percent: adherence,
      colorHex: color.hex,
      centerText: `${adherence}%`,
      centerFontSize: isBig ? 30 : isStatus ? 26 : isSq2 ? 20 : 25,
    });
    contentRight = ringCx - ringRadius - (isStatus ? 26 : 20);
  }

  const textX = x + padX + iconBox + (isStatus ? 26 : 20);
  const availW = Math.max(0, contentRight - textX);

  const pillH = isBig ? 48 : isStatus ? 42 : isSq2 ? 32 : 38;
  const pillFont = isBig ? 27 : isStatus ? 24 : isSq2 ? 19 : 22;
  const pillIcon = isBig ? 23 : isStatus ? 20 : isSq2 ? 16 : 19;

  // Center stack vertically inside hero card
  const hasScheduleDots = Boolean(item.schedule && item.schedule.kind === 'custom_days');
  const hasMeta = Boolean(item.target || item.schedule);

  if (isBig || variant === 'squareHero1') {
    const nameFit = fitFontSize(ctx, item.name, {
      maxWidth: availW,
      maxSize: isBig ? 52 : 40,
      minSize: isBig ? 36 : 28,
      weight: 700,
    });
    const topY = y + Math.round(h * (hasMeta ? 0.16 : 0.28));
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(nameFit.text, textX, topY);

    const rowY = topY + nameFit.fontSize + (isBig ? 18 : 12);
    let nextX = textX;
    if (hasScheduleDots && item.schedule) {
      const dotsW = drawWeekdayDots(ctx, {
        x: nextX,
        y: rowY,
        schedule: item.schedule,
        colorRgb: color.rgb,
        dotSize: isBig ? 34 : 26,
        gap: 6,
        fontSize: isBig ? 18 : 14,
      });
      nextX += dotsW + 16;
    }

    if (item.target) {
      const targetText =
        hasScheduleDots ? formatTargetSummary(item.target) : formatHighlightSubline(item);
      ctx.font = `600 ${isBig ? 27 : 22}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#D4D4D8';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        truncateText(ctx, targetText, Math.max(0, contentRight - nextX)),
        nextX,
        rowY + (isBig ? 17 : 13),
      );
    }

    const streakY = y + h - (isBig ? 28 : 20) - pillH;
    drawStreakPill(ctx, streakLabel, textX + (pillH * 2.5), streakY, pillH, pillFont, pillIcon, color.hex, color.rgb);
    return;
  }

  // hero2 & squareHero2: crisp 2-3 row balanced hero with streak pill beside title
  const streakLeftX = drawStreakPill(
    ctx,
    streakLabel,
    contentRight,
    y + (isStatus ? 26 : 16),
    pillH,
    pillFont,
    pillIcon,
    color.hex,
    color.rgb,
  );
  const nameFit = fitFontSize(ctx, item.name, {
    maxWidth: Math.max(0, streakLeftX - textX - 14),
    maxSize: isStatus ? 42 : 32,
    minSize: isStatus ? 28 : 22,
    weight: 700,
  });
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = hasMeta ? 'top' : 'middle';
  ctx.fillText(
    nameFit.text,
    textX,
    hasMeta ? y + (isStatus ? 28 : 18) : y + h / 2,
  );

  if (hasScheduleDots && item.schedule) {
    const dotSize = isStatus ? 30 : 22;
    const dotsY = y + (isStatus ? 88 : 60);
    const dotsW = drawWeekdayDots(ctx, {
      x: textX,
      y: dotsY,
      schedule: item.schedule,
      colorRgb: color.rgb,
      dotSize,
      gap: 5,
      fontSize: isStatus ? 16 : 12,
    });
    if (item.target) {
      ctx.font = `600 ${isStatus ? 23 : 18}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#A1A1AA';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        truncateText(ctx, formatTargetSummary(item.target), Math.max(0, contentRight - (textX + dotsW + 14))),
        textX + dotsW + 14,
        dotsY + dotSize / 2 + 0.5,
      );
    }
  } else if (hasMeta) {
    ctx.font = `600 ${isStatus ? 25 : 20}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, formatHighlightSubline(item), availW), textX, y + (isStatus ? 84 : 58));
  }

  // Secondary progress bar on tall hero2 for strong visual rhythm
  if (isStatus && hasAdherence) {
    drawProgressBar(ctx, textX, y + h - 38, availW, 14, adherence, color.hex);
  } else if (hasAdherence) {
    drawProgressBar(ctx, textX, y + h - 22, availW, 9, adherence, color.hex);
  }
}

function drawActivityCard(
  ctx: CanvasRenderingContext2D,
  item: ShareHabitHighlight,
  bounds: { x: number; y: number; w: number; h: number; variant: ActivityVariant },
): void {
  const { x, y, w, h, variant } = bounds;
  if (
    variant === 'hero1' ||
    variant === 'hero2' ||
    variant === 'squareHero1' ||
    variant === 'squareHero2'
  ) {
    drawHeroActivityCard(ctx, item, { x, y, w, h, variant });
    return;
  }

  const color = getHabitColor(item.color);
  const hasIcon = Boolean(item.icon && item.icon.trim().length > 0);
  const subline = formatHighlightSubline(item);
  const hasAdherence = typeof item.adherence30d === 'number' && Number.isFinite(item.adherence30d);
  const adherence = hasAdherence ? Math.max(0, Math.min(100, Math.round(item.adherence30d ?? 0))) : 0;
  const isLegacy = !hasIcon && !subline && !hasAdherence;
  const streakLabel = `${item.currentStreak}d`;

  const cardRadius =
    variant === 'hero3'
      ? 24
      : variant === 'square2x4' || variant === 'grid2x6'
        ? 16
        : 20;
  drawCardBox(ctx, x, y, w, h, cardRadius, '#121216', 'rgba(255, 255, 255, 0.1)', 1.5);

  if (variant === 'hero3' || variant === 'hero4') {
    const isH3 = variant === 'hero3';
    const padX = isH3 ? 24 : 20;
    const iconBox = isH3 ? 76 : 66;
    const iconY = y + Math.round((h - iconBox) / 2);

    if (hasIcon) {
      drawIconMedallion(ctx, {
        x: x + padX,
        y: iconY,
        size: iconBox,
        radius: isH3 ? 20 : 17,
        icon: item.icon ?? 'flame',
        colorHex: color.hex,
        colorRgb: color.rgb,
        glow: isH3,
      });
    } else {
      drawCardBox(
        ctx,
        x + padX + Math.round((iconBox - 12) / 2),
        y + Math.round((h - 46) / 2),
        12,
        46,
        999,
        color.hex,
      );
    }

    const textX = x + padX + iconBox + 20;
    const rightEdge = x + w - padX;
    const pillH = isH3 ? 42 : 36;
    const pillFont = isH3 ? 24 : 21;
    const pillY = isLegacy ? y + Math.round((h - pillH) / 2) : y + (isH3 ? 18 : 14);
    const streakLeftX = drawStreakPill(
      ctx,
      streakLabel,
      rightEdge,
      pillY,
      pillH,
      pillFont,
      isH3 ? 20 : 17,
      color.hex,
      color.rgb,
    );

    const nameFit = fitFontSize(ctx, item.name, {
      maxWidth: Math.max(0, streakLeftX - textX - 16),
      maxSize: isH3 ? 38 : 32,
      minSize: isH3 ? 26 : 22,
      weight: 700,
    });
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    if (isLegacy) {
      ctx.textBaseline = 'middle';
      ctx.fillText(nameFit.text, textX, y + h / 2);
      return;
    }

    ctx.textBaseline = 'top';
    ctx.fillText(nameFit.text, textX, y + (isH3 ? 20 : 14));

    if (item.schedule?.kind === 'custom_days' && isH3) {
      const dotsW = drawWeekdayDots(ctx, {
        x: textX,
        y: y + 66,
        schedule: item.schedule,
        colorRgb: color.rgb,
        dotSize: 26,
        gap: 5,
        fontSize: 14,
      });
      if (item.target) {
        ctx.font = `600 22px ${FONT_FAMILY}`;
        ctx.fillStyle = '#A1A1AA';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          truncateText(ctx, formatTargetSummary(item.target), Math.max(0, rightEdge - (textX + dotsW + 12))),
          textX + dotsW + 12,
          y + 79,
        );
      }
    } else if (subline) {
      ctx.font = `500 ${isH3 ? 23 : 20}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#A1A1AA';
      ctx.fillText(truncateText(ctx, subline, rightEdge - textX), textX, y + (isH3 ? 66 : 54));
    }

    if (hasAdherence) {
      const pctFont = isH3 ? 24 : 21;
      ctx.font = `700 ${pctFont}px ${FONT_FAMILY}`;
      const pctW = Math.max(66, ctx.measureText('100%').width);
      const barH = isH3 ? 13 : 11;
      const barY = y + h - (isH3 ? 28 : 22) - Math.round(barH / 2);
      const barW = rightEdge - pctW - 14 - textX;
      drawProgressBar(ctx, textX, barY, barW, barH, adherence, color.hex);

      ctx.fillStyle = '#F4F4F5';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${adherence}%`, rightEdge, barY + barH / 2 + 0.5);
    }
    return;
  }

  if (variant === 'grid2x3' || variant === 'square2x2' || variant === 'grid2x4') {
    const isTallGrid = variant === 'grid2x3';
    const isSq2x2 = variant === 'square2x2';
    const padX = isTallGrid ? 20 : 16;
    const padTop = isTallGrid ? 18 : isSq2x2 ? 15 : 14;
    const iconBox = isTallGrid ? 58 : isSq2x2 ? 50 : 46;

    if (hasIcon) {
      const iconY = isLegacy ? y + Math.round((h - iconBox) / 2) : y + padTop;
      drawIconMedallion(ctx, {
        x: x + padX,
        y: iconY,
        size: iconBox,
        radius: Math.round(iconBox * 0.28),
        icon: item.icon ?? 'flame',
        colorHex: color.hex,
        colorRgb: color.rgb,
      });
    } else {
      drawCardBox(
        ctx,
        x + padX + Math.round((iconBox - 10) / 2),
        y + Math.round((h - 34) / 2),
        10,
        34,
        999,
        color.hex,
      );
    }

    const rightEdge = x + w - padX;
    const pillH = isTallGrid ? 36 : 32;
    const pillFont = isTallGrid ? 20 : isSq2x2 ? 18 : 17;
    const streakLeftX = drawStreakPill(
      ctx,
      streakLabel,
      rightEdge,
      isLegacy ? y + Math.round((h - pillH) / 2) : y + padTop,
      pillH,
      pillFont,
      isTallGrid ? 17 : 15,
      color.hex,
      color.rgb,
    );

    const textX = x + padX + iconBox + 14;
    const nameFit = fitFontSize(ctx, item.name, {
      maxWidth: Math.max(0, streakLeftX - textX - 10),
      maxSize: isTallGrid ? 28 : isSq2x2 ? 26 : 24,
      minSize: 19,
      weight: 700,
    });
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    if (isLegacy) {
      ctx.textBaseline = 'middle';
      ctx.fillText(nameFit.text, textX, y + h / 2);
      return;
    }

    ctx.textBaseline = 'top';
    ctx.fillText(nameFit.text, textX, y + padTop);

    if (subline) {
      ctx.font = `500 ${isTallGrid ? 19 : 17}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#A1A1AA';
      ctx.fillText(
        truncateText(ctx, subline, rightEdge - textX),
        textX,
        y + padTop + (isTallGrid ? 37 : 32),
      );
    }

    if (hasAdherence) {
      const pctFont = isTallGrid ? 21 : 19;
      ctx.font = `700 ${pctFont}px ${FONT_FAMILY}`;
      const pctW = Math.max(56, ctx.measureText('100%').width);
      const barH = isTallGrid ? 11 : 9;
      const barY = y + h - (isTallGrid ? 26 : 22);
      const barW = rightEdge - pctW - 10 - (x + padX);
      drawProgressBar(ctx, x + padX, barY, barW, barH, adherence, color.hex);

      ctx.fillStyle = '#F4F4F5';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${adherence}%`, rightEdge, barY + barH / 2 + 0.5);
    }
    return;
  }

  // Dense cards: grid2x6, square2x3, square2x4
  const isDenseStatus = variant === 'grid2x6';
  const isSq2x3 = variant === 'square2x3';
  const padX = isDenseStatus ? 14 : 12;
  const iconBox = isSq2x3 ? 44 : isDenseStatus ? 44 : 36;
  const iconY = y + Math.round((h - iconBox) / 2);

  if (hasIcon) {
    drawIconMedallion(ctx, {
      x: x + padX,
      y: iconY,
      size: iconBox,
      radius: 12,
      icon: item.icon ?? 'flame',
      colorHex: color.hex,
      colorRgb: color.rgb,
    });
  } else {
    drawCardBox(ctx, x + padX + 14, y + Math.round((h - 26) / 2), 8, 26, 999, color.hex);
  }

  const rightEdge = x + w - padX;
  const textX = x + padX + iconBox + 12;
  const topY = y + Math.round(h * (hasAdherence ? 0.31 : 0.5));

  const streakLeftX = drawStreakPill(
    ctx,
    streakLabel,
    rightEdge,
    topY - (isSq2x3 || isDenseStatus ? 14 : 12),
    isSq2x3 || isDenseStatus ? 28 : 24,
    isSq2x3 || isDenseStatus ? 16 : 14,
    isSq2x3 || isDenseStatus ? 14 : 12,
    color.hex,
    color.rgb,
  );

  const nameFit = fitFontSize(ctx, item.name, {
    maxWidth: Math.max(0, streakLeftX - textX - 8),
    maxSize: isSq2x3 || isDenseStatus ? 22 : 18,
    minSize: 16,
    weight: 700,
  });
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameFit.text, textX, topY + 0.5);

  if (hasAdherence) {
    const barCenterY = y + Math.round(h * 0.74);
    const pctFont = isSq2x3 || isDenseStatus ? 16 : 14;
    ctx.font = `700 ${pctFont}px ${FONT_FAMILY}`;
    const pctReserve = Math.max(46, ctx.measureText('100%').width);
    const barH = isSq2x3 || isDenseStatus ? 7 : 6;
    const barW = rightEdge - pctReserve - 8 - textX;
    drawProgressBar(ctx, textX, barCenterY - barH / 2, barW, barH, adherence, color.hex);

    ctx.fillStyle = '#E4E4E7';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${adherence}%`, rightEdge, barCenterY + 0.5);
  }
}

interface OverallSectionLayout {
  activitiesY: number;
  activitiesH: number;
  heatmapY: number;
  heatmapH: number;
  cols: number;
  cardH: number;
  rowGap: number;
  colGap: number;
  variant: ActivityVariant;
  shownItems: ShareHabitHighlight[];
}

function computeOverallSectionLayout(
  items: ShareHabitHighlight[],
  moreHabitsCount: number,
  mode: 'status' | 'square',
): OverallSectionLayout {
  if (mode === 'status') {
    const totalTop = 788;
    const totalBottom = 1784;
    const gap = 28;
    const headerH = 38;
    const n = items.length;

    if (n <= 1) {
      return {
        activitiesY: totalTop,
        activitiesH: 306,
        heatmapY: totalTop + 306 + gap,
        heatmapH: totalBottom - (totalTop + 306 + gap),
        cols: 1,
        cardH: 250,
        rowGap: 0,
        colGap: 0,
        variant: 'hero1',
        shownItems: items,
      };
    }
    if (n === 2) {
      const actH = 456;
      return {
        activitiesY: totalTop,
        activitiesH: actH,
        heatmapY: totalTop + actH + gap,
        heatmapH: totalBottom - (totalTop + actH + gap),
        cols: 1,
        cardH: 192,
        rowGap: 20,
        colGap: 0,
        variant: 'hero2',
        shownItems: items,
      };
    }
    if (n === 3) {
      const actH = 528;
      return {
        activitiesY: totalTop,
        activitiesH: actH,
        heatmapY: totalTop + actH + gap,
        heatmapH: totalBottom - (totalTop + actH + gap),
        cols: 1,
        cardH: 148,
        rowGap: 16,
        colGap: 0,
        variant: 'hero3',
        shownItems: items,
      };
    }
    if (n === 4) {
      const actH = 564;
      return {
        activitiesY: totalTop,
        activitiesH: actH,
        heatmapY: totalTop + actH + gap,
        heatmapH: totalBottom - (totalTop + actH + gap),
        cols: 1,
        cardH: 118,
        rowGap: 14,
        colGap: 0,
        variant: 'hero4',
        shownItems: items,
      };
    }
    if (n <= 6) {
      const actH = 574;
      return {
        activitiesY: totalTop,
        activitiesH: actH,
        heatmapY: totalTop + actH + gap - 2,
        heatmapH: totalBottom - (totalTop + actH + gap - 2),
        cols: 2,
        cardH: 166,
        rowGap: 14,
        colGap: 20,
        variant: 'grid2x3',
        shownItems: items,
      };
    }
    if (n <= 8) {
      const actH = 574;
      return {
        activitiesY: totalTop,
        activitiesH: actH,
        heatmapY: totalTop + actH + gap - 2,
        heatmapH: totalBottom - (totalTop + actH + gap - 2),
        cols: 2,
        cardH: 120,
        rowGap: 12,
        colGap: 20,
        variant: 'grid2x4',
        shownItems: items,
      };
    }
    const rows = Math.ceil(n / 2);
    const hasMore = moreHabitsCount > 0;
    const cardH = rows <= 5 ? 96 : hasMore ? 80 : 84;
    const rowGap = 10;
    const actH = headerH + rows * cardH + Math.max(0, rows - 1) * rowGap + (hasMore ? 30 : 10);
    const heatmapY = Math.min(1400, totalTop + actH + 20);
    return {
      activitiesY: totalTop,
      activitiesH: heatmapY - totalTop - 20,
      heatmapY,
      heatmapH: totalBottom - heatmapY,
      cols: 2,
      cardH,
      rowGap,
      colGap: 16,
      variant: 'grid2x6',
      shownItems: items,
    };
  }

  // Square (1:1) dynamic layout across y = 342..1046 (704px)
  const totalTop = 342;
  const totalBottom = 1046;
  const gap = 18;
  const n = items.length;

  if (n <= 1) {
    const actH = 218;
    return {
      activitiesY: totalTop,
      activitiesH: actH,
      heatmapY: totalTop + actH + gap,
      heatmapH: totalBottom - (totalTop + actH + gap),
      cols: 1,
      cardH: 180,
      rowGap: 0,
      colGap: 0,
      variant: 'squareHero1',
      shownItems: items,
    };
  }
  if (n === 2) {
    const actH = 304;
    return {
      activitiesY: totalTop,
      activitiesH: actH,
      heatmapY: totalTop + actH + gap,
      heatmapH: totalBottom - (totalTop + actH + gap),
      cols: 1,
      cardH: 126,
      rowGap: 14,
      colGap: 0,
      variant: 'squareHero2',
      shownItems: items,
    };
  }
  if (n <= 4) {
    const actH = 318;
    return {
      activitiesY: totalTop,
      activitiesH: actH,
      heatmapY: totalTop + actH + gap,
      heatmapH: totalBottom - (totalTop + actH + gap),
      cols: 2,
      cardH: 128,
      rowGap: 14,
      colGap: 14,
      variant: 'square2x2',
      shownItems: items,
    };
  }
  if (n <= 6) {
    const actH = 322;
    return {
      activitiesY: totalTop,
      activitiesH: actH,
      heatmapY: totalTop + actH + gap,
      heatmapH: totalBottom - (totalTop + actH + gap),
      cols: 2,
      cardH: 88,
      rowGap: 12,
      colGap: 14,
      variant: 'square2x3',
      shownItems: items,
    };
  }
  const hasOverflow = n > 8 || moreHabitsCount > 0;
  const actH = 324;
  return {
    activitiesY: totalTop,
    activitiesH: actH,
    heatmapY: totalTop + actH + gap,
    heatmapH: totalBottom - (totalTop + actH + gap),
    cols: 2,
    cardH: hasOverflow ? 62 : 66,
    rowGap: hasOverflow ? 8 : 10,
    colGap: 14,
    variant: 'square2x4',
    shownItems: items.slice(0, 8),
  };
}

function drawActivitiesSection(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  layout: OverallSectionLayout,
  x: number,
  w: number,
  compact: boolean,
): void {
  const items = payload.highlights ?? [];
  const extraMore = Math.max(0, payload.moreHabitsCount ?? 0);
  const totalActive = items.length + extraMore;

  ctx.font = `700 ${compact ? 17 : 21}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#E4E4E7';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('ACTIVE HABITS', x, layout.activitiesY);

  ctx.font = `600 ${compact ? 16 : 19}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${totalActive} ${totalActive === 1 ? 'HABIT' : 'HABITS'}`,
    x + w,
    layout.activitiesY + 1,
  );

  const cardsTopY = layout.activitiesY + (compact ? 30 : 38);
  const cardW = (w - (layout.cols - 1) * layout.colGap) / layout.cols;

  layout.shownItems.forEach((item, idx) => {
    const col = idx % layout.cols;
    const row = Math.floor(idx / layout.cols);
    drawActivityCard(ctx, item, {
      x: x + col * (cardW + layout.colGap),
      y: cardsTopY + row * (layout.cardH + layout.rowGap),
      w: cardW,
      h: layout.cardH,
      variant: layout.variant,
    });
  });

  const hiddenOnCard = items.length - layout.shownItems.length;
  if (hiddenOnCard > 0 || extraMore > 0) {
    const rows = Math.ceil(layout.shownItems.length / layout.cols);
    const gridBottom = cardsTopY + rows * layout.cardH + Math.max(0, rows - 1) * layout.rowGap;
    const noteText =
      hiddenOnCard > 0 && extraMore > 0
        ? `+${hiddenOnCard} more in link · +${extraMore} active`
        : hiddenOnCard > 0
          ? `+${hiddenOnCard} more in shared link`
          : `+${extraMore} more active ${extraMore === 1 ? 'habit' : 'habits'}`;

    ctx.font = `600 ${compact ? 15 : 18}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, noteText, w), x + w / 2, gridBottom + (compact ? 8 : 10));
  }
}

function drawPrivacySummaryCard(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  accentRgb: string,
  accentHex: string,
  bounds: { x: number; y: number; w: number; h: number; compact: boolean },
): void {
  const { x, y, w, h, compact } = bounds;
  drawCardBox(
    ctx,
    x,
    y,
    w,
    h,
    compact ? 24 : 30,
    '#121216',
    `rgba(${accentRgb}, 0.25)`,
    2,
  );

  const emblemRadius = compact ? 42 : 66;
  const emblemCx = x + (compact ? 94 : 148);
  const emblemCy = y + h / 2 - (compact ? 12 : 16);
  drawShieldEmblem(ctx, {
    cx: emblemCx,
    cy: emblemCy,
    radius: emblemRadius,
    accentHex,
    accentRgb,
  });

  const textX = x + (compact ? 190 : 284);
  const maxW = x + w - (compact ? 28 : 44) - textX;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${compact ? 16 : 21}px ${FONT_FAMILY}`;
  ctx.fillStyle = accentHex;
  ctx.fillText('PRIVATE SNAPSHOT', textX, y + (compact ? 42 : 96));

  const bestFit = fitFontSize(
    ctx,
    `${payload.stats.bestStreak} ${formatDaysWord(payload.stats.bestStreak)}`,
    {
      maxWidth: maxW,
      maxSize: compact ? 64 : 92,
      minSize: compact ? 42 : 60,
      weight: 700,
    },
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(bestFit.text, textX, y + (compact ? 70 : 134));

  ctx.font = `600 ${compact ? 19 : 25}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText('All-time best streak', textX, y + (compact ? 142 : 238));

  // Concise visual metric chips
  const chips = [
    { icon: 'calendar', text: `${payload.weeks}W`, color: '#22D3EE' },
    { icon: 'check', text: formatCompactNumber(payload.stats.totalCompletions), color: '#34D399' },
    { icon: 'award', text: `${payload.stats.badgesUnlocked}`, color: '#FBBF24' },
  ];
  let cx = textX;
  const chipY = y + h - (compact ? 56 : 94);
  const chipH = compact ? 36 : 48;
  chips.forEach((chip) => {
    ctx.font = `700 ${compact ? 18 : 22}px ${FONT_FAMILY}`;
    const cw = Math.min(maxW, (compact ? 48 : 60) + ctx.measureText(chip.text).width);
    drawCardBox(ctx, cx, chipY, cw, chipH, 999, '#1A1A21', 'rgba(255, 255, 255, 0.1)', 1.5);
    drawCanvasIcon(
      ctx,
      chip.icon,
      cx + (compact ? 12 : 16),
      chipY + (chipH - (compact ? 18 : 22)) / 2,
      compact ? 18 : 22,
      chip.color,
      2.2,
    );
    ctx.fillStyle = '#F4F4F5';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(chip.text, cx + (compact ? 36 : 46), chipY + chipH / 2 + 0.5);
    cx += cw + (compact ? 10 : 14);
  });
}

function drawMilestonesGrid(
  ctx: CanvasRenderingContext2D,
  bestStreak: number,
  accentRgb: string,
  accentHex: string,
  bounds: { x: number; y: number; w: number; h: number; compact: boolean },
): void {
  const { x, y, w, h, compact } = bounds;
  const unlockedCount = MILESTONES.filter((m) => bestStreak >= m.days).length;

  ctx.font = `700 ${compact ? 17 : 21}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#E4E4E7';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('MILESTONES', x, y);

  ctx.font = `700 ${compact ? 16 : 19}px ${FONT_FAMILY}`;
  ctx.fillStyle = unlockedCount > 0 ? accentHex : '#A1A1AA';
  ctx.textAlign = 'right';
  ctx.fillText(`${unlockedCount} / ${MILESTONES.length}`, x + w, y + 1);

  const gridTop = y + (compact ? 30 : 38);
  const gap = compact ? 14 : 16;
  const badgeW = (w - gap * 2) / 3;
  const badgeH = (h - (gridTop - y) - gap) / 2;

  MILESTONES.forEach((m, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const bx = x + col * (badgeW + gap);
    const by = gridTop + row * (badgeH + gap);
    const unlocked = bestStreak >= m.days;

    drawCardBox(
      ctx,
      bx,
      by,
      badgeW,
      badgeH,
      compact ? 18 : 22,
      unlocked ? `rgba(${accentRgb}, 0.16)` : '#121216',
      unlocked ? `rgba(${accentRgb}, 0.5)` : 'rgba(255, 255, 255, 0.09)',
      2,
    );

    const padX = compact ? 14 : 20;
    const padTop = compact ? 14 : 18;
    drawCanvasIcon(
      ctx,
      'award',
      bx + padX,
      by + padTop,
      compact ? 22 : 28,
      unlocked ? accentHex : '#52525B',
      2.3,
    );

    ctx.font = `700 ${compact ? 18 : 22}px ${FONT_FAMILY}`;
    ctx.fillStyle = unlocked ? accentHex : '#71717A';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`${m.days}d`, bx + badgeW - padX, by + padTop + 1);

    const titleFit = fitFontSize(ctx, m.title, {
      maxWidth: badgeW - padX * 2,
      maxSize: compact ? 22 : 26,
      minSize: compact ? 17 : 20,
      weight: 700,
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = unlocked ? '#FFFFFF' : '#A1A1AA';
    ctx.fillText(titleFit.text, bx + padX, by + (compact ? 46 : 60));

    ctx.font = `500 ${compact ? 15 : 18}px ${FONT_FAMILY}`;
    ctx.fillStyle = unlocked ? '#D4D4D8' : '#71717A';
    ctx.fillText(
      truncateText(ctx, m.subtitle, badgeW - padX * 2),
      bx + padX,
      by + (compact ? 72 : 96),
    );
  });
}

function drawNextMilestoneCard(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  accentRgb: string,
  accentHex: string,
  bounds: { x: number; y: number; w: number; h: number },
): void {
  const { x, y, w, h } = bounds;
  const next = getNextMilestone(payload.stats.bestStreak);
  drawCardBox(ctx, x, y, w, h, 26, '#121216', `rgba(${accentRgb}, 0.34)`, 2);

  const padX = 28;
  const medalSize = 72;
  drawIconMedallion(ctx, {
    x: x + padX,
    y: y + Math.round((h - medalSize) / 2),
    size: medalSize,
    radius: 20,
    icon: next ? 'award' : 'trophy',
    colorHex: next ? accentHex : '#FBBF24',
    colorRgb: next ? accentRgb : '251, 191, 36',
    glow: true,
  });

  const textX = x + padX + medalSize + 24;
  const rightEdge = x + w - padX;
  const availW = rightEdge - textX;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (next) {
    const remaining = Math.max(0, next.days - payload.stats.bestStreak);
    const pct = Math.max(0, Math.min(100, Math.round((payload.stats.bestStreak / next.days) * 100)));

    ctx.font = `700 18px ${FONT_FAMILY}`;
    ctx.fillStyle = accentHex;
    ctx.fillText('NEXT MILESTONE', textX, y + 20);

    const remainingText = `${remaining}d left`;
    ctx.font = `700 22px ${FONT_FAMILY}`;
    const remainingW = ctx.measureText(remainingText).width;
    ctx.fillStyle = '#E4E4E7';
    ctx.textAlign = 'right';
    ctx.fillText(remainingText, rightEdge, y + 48);

    const titleFit = fitFontSize(ctx, `${next.title} (${next.days}d)`, {
      maxWidth: availW - remainingW - 18,
      maxSize: 34,
      minSize: 24,
      weight: 700,
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(titleFit.text, textX, y + 44);

    const barY = y + 98;
    const pctW = Math.max(66, ctx.measureText('100%').width);
    drawProgressBar(ctx, textX, barY, availW - pctW - 14, 16, pct, accentHex);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillStyle = '#F4F4F5';
    ctx.fillText(`${pct}%`, rightEdge, barY + 8);
  } else {
    ctx.font = `700 18px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FBBF24';
    ctx.fillText('ALL MILESTONES MASTERED', textX, y + 28);

    const titleFit = fitFontSize(
      ctx,
      `Centurion · ${payload.stats.bestStreak} ${formatDaysWord(payload.stats.bestStreak)}`,
      { maxWidth: availW, maxSize: 36, minSize: 26, weight: 700 },
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(titleFit.text, textX, y + 60);
  }
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentRgb: string,
): void {
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, width, height);

  const topGlow = ctx.createRadialGradient(
    width * 0.15,
    height * 0.08,
    20,
    width * 0.15,
    height * 0.08,
    width * 0.85,
  );
  topGlow.addColorStop(0, `rgba(${accentRgb}, 0.22)`);
  topGlow.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  const bottomGlow = ctx.createRadialGradient(
    width * 0.85,
    height * 0.92,
    20,
    width * 0.85,
    height * 0.92,
    width * 0.75,
  );
  bottomGlow.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
  bottomGlow.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);
}

function drawStatusLayout(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  options: ShareCardRenderOptions,
): void {
  const padX = 48;
  const contentW = CARD_WIDTH - padX * 2;
  const accent = getHabitColor(payload.habit?.color ?? 'crimson');

  drawBackground(ctx, CARD_WIDTH, STATUS_HEIGHT, accent.rgb);

  // Unified top brand + URL + QR banner (Status safe zone y = 118..322)
  drawCombinedHeaderBanner(ctx, payload, options, accent.rgb, {
    x: padX,
    y: 118,
    w: contentW,
    h: 204,
    compact: false,
  });

  // Subject hero (y = 346..446)
  if (payload.scope === 'habit' && payload.habit) {
    const iconSize = 90;
    drawIconMedallion(ctx, {
      x: padX,
      y: 351,
      size: iconSize,
      radius: 24,
      icon: payload.habit.icon,
      colorHex: accent.hex,
      colorRgb: accent.rgb,
      glow: true,
    });

    const textX = padX + iconSize + 24;
    const textW = contentW - iconSize - 24;
    const nameFit = fitFontSize(ctx, payload.habit.name, {
      maxWidth: textW,
      maxSize: 50,
      minSize: 34,
      weight: 700,
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(nameFit.text, textX, 348);

    if (payload.habit.schedule.kind === 'custom_days') {
      const dotsW = drawWeekdayDots(ctx, {
        x: textX,
        y: 406,
        schedule: payload.habit.schedule,
        colorRgb: accent.rgb,
        dotSize: 30,
        gap: 6,
        fontSize: 16,
      });
      ctx.font = `600 25px ${FONT_FAMILY}`;
      ctx.fillStyle = '#A1A1AA';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        truncateText(
          ctx,
          formatTargetSummary(payload.habit.target),
          Math.max(0, textW - dotsW - 14),
        ),
        textX + dotsW + 14,
        421,
      );
    } else {
      ctx.font = `500 26px ${FONT_FAMILY}`;
      ctx.fillStyle = '#A1A1AA';
      ctx.fillText(
        truncateText(ctx, `Daily · ${formatTargetSummary(payload.habit.target)}`, textW),
        textX,
        408,
      );
    }
  } else {
    const headlineRaw = payload.displayName
      ? `${payload.displayName}'s Consistency`
      : 'Consistency Snapshot';
    const headlineFit = fitFontSize(ctx, headlineRaw, {
      maxWidth: contentW,
      maxSize: 54,
      minSize: 36,
      weight: 700,
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(headlineFit.text, padX, 348);

    const activeCount = (payload.highlights?.length ?? 0) + (payload.moreHabitsCount ?? 0);
    const subtitle =
      activeCount > 0
        ? `${payload.weeks} weeks · ${activeCount} active ${activeCount === 1 ? 'habit' : 'habits'}`
        : `${payload.weeks}-week consistency snapshot`;
    ctx.font = `500 26px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(truncateText(ctx, subtitle, contentW), padX, 410);
  }

  // Bold 2x2 Stat Grid (y = 468..760)
  const tiles = getStatTilesForPayload(payload, accent.hex);
  const tileGap = 20;
  const tileW = (contentW - tileGap) / 2;
  const tileH = 136;
  tiles.forEach((tile, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    drawLargeStatTile(
      ctx,
      padX + col * (tileW + tileGap),
      468 + row * (tileH + tileGap),
      tileW,
      tileH,
      tile,
    );
  });

  if (payload.scope === 'habit') {
    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 788,
      w: contentW,
      h: 472,
      compact: false,
    });
    drawMilestonesGrid(ctx, payload.stats.bestStreak, accent.rgb, accent.hex, {
      x: padX,
      y: 1288,
      w: contentW,
      h: 328,
      compact: false,
    });
    drawNextMilestoneCard(ctx, payload, accent.rgb, accent.hex, {
      x: padX,
      y: 1638,
      w: contentW,
      h: 146,
    });
    return;
  }

  if (payload.highlights && payload.highlights.length > 0) {
    const layout = computeOverallSectionLayout(
      payload.highlights,
      payload.moreHabitsCount ?? 0,
      'status',
    );
    drawActivitiesSection(ctx, payload, layout, padX, contentW, false);
    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: layout.heatmapY,
      w: contentW,
      h: layout.heatmapH,
      compact: false,
    });
  } else {
    drawPrivacySummaryCard(ctx, payload, accent.rgb, accent.hex, {
      x: padX,
      y: 788,
      w: contentW,
      h: 412,
      compact: false,
    });
    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 1228,
      w: contentW,
      h: 556,
      compact: false,
    });
  }
}

function drawSquareLayout(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  options: ShareCardRenderOptions,
): void {
  const padX = 44;
  const contentW = CARD_WIDTH - padX * 2;
  const accent = getHabitColor(payload.habit?.color ?? 'crimson');

  drawBackground(ctx, CARD_WIDTH, SQUARE_HEIGHT, accent.rgb);

  // Unified header (y = 32..176)
  drawCombinedHeaderBanner(ctx, payload, options, accent.rgb, {
    x: padX,
    y: 32,
    w: contentW,
    h: 144,
    compact: true,
  });

  // Subject row (y = 186..226)
  if (payload.scope === 'habit' && payload.habit) {
    const iconSize = 36;
    drawIconMedallion(ctx, {
      x: padX,
      y: 187,
      size: iconSize,
      radius: 10,
      icon: payload.habit.icon,
      colorHex: accent.hex,
      colorRgb: accent.rgb,
    });

    const subline = `${payload.habit.schedule.kind === 'daily' ? 'Daily' : formatScheduleLabel(payload.habit.schedule)} · ${formatTargetSummary(payload.habit.target)}`;
    ctx.font = `600 18px ${FONT_FAMILY}`;
    const metaW = Math.min(360, ctx.measureText(subline).width);
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, subline, 360), padX + contentW, 205);

    const textX = padX + iconSize + 14;
    const nameFit = fitFontSize(ctx, payload.habit.name, {
      maxWidth: contentW - iconSize - 14 - metaW - 18,
      maxSize: 30,
      minSize: 22,
      weight: 700,
    });
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(nameFit.text, textX, 205);
  } else {
    const activeCount = (payload.highlights?.length ?? 0) + (payload.moreHabitsCount ?? 0);
    const meta = activeCount > 0 ? `${payload.weeks}W · ${activeCount} habits` : `${payload.weeks}W view`;
    ctx.font = `600 19px ${FONT_FAMILY}`;
    const metaW = ctx.measureText(meta).width;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta, padX + contentW, 205);

    const headlineRaw = payload.displayName
      ? `${payload.displayName}'s Consistency`
      : 'Consistency Snapshot';
    const headlineFit = fitFontSize(ctx, headlineRaw, {
      maxWidth: contentW - metaW - 20,
      maxSize: 31,
      minSize: 22,
      weight: 700,
    });
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(headlineFit.text, padX, 205);
  }

  // 4-Column Stat Strip (y = 234..326)
  const tiles = getStatTilesForPayload(payload, accent.hex);
  const gap = 14;
  const tileW = (contentW - gap * 3) / 4;
  tiles.forEach((tile, idx) => {
    drawCompactStatTile(ctx, padX + idx * (tileW + gap), 234, tileW, 92, tile);
  });

  if (payload.scope === 'habit') {
    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 342,
      w: contentW,
      h: 450,
      compact: true,
    });
    drawMilestonesGrid(ctx, payload.stats.bestStreak, accent.rgb, accent.hex, {
      x: padX,
      y: 810,
      w: contentW,
      h: 236,
      compact: true,
    });
    return;
  }

  if (payload.highlights && payload.highlights.length > 0) {
    const layout = computeOverallSectionLayout(
      payload.highlights,
      payload.moreHabitsCount ?? 0,
      'square',
    );
    drawActivitiesSection(ctx, payload, layout, padX, contentW, true);
    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: layout.heatmapY,
      w: contentW,
      h: layout.heatmapH,
      compact: true,
    });
  } else {
    drawPrivacySummaryCard(ctx, payload, accent.rgb, accent.hex, {
      x: padX,
      y: 342,
      w: contentW,
      h: 242,
      compact: true,
    });
    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 602,
      w: contentW,
      h: 444,
      compact: true,
    });
  }
}

export function getShareCardDimensions(aspectRatio: ShareCardRenderOptions['aspectRatio']): {
  width: number;
  height: number;
} {
  return aspectRatio === 'status'
    ? { width: CARD_WIDTH, height: STATUS_HEIGHT }
    : { width: CARD_WIDTH, height: SQUARE_HEIGHT };
}

/** Renders the complete Share Card onto an HTMLCanvasElement. Returns false if 2D context is unavailable. */
export function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  payload: ShareSnapshotPayload,
  options: ShareCardRenderOptions,
): boolean {
  const { width, height } = getShareCardDimensions(options.aspectRatio);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  if (options.aspectRatio === 'status') {
    drawStatusLayout(ctx, payload, options);
  } else {
    drawSquareLayout(ctx, payload, options);
  }
  return true;
}

export function exportShareCardPngBlob(
  payload: ShareSnapshotPayload,
  options: ShareCardRenderOptions,
  sourceCanvas?: HTMLCanvasElement | null,
): Promise<Blob | null> {
  const canvas = sourceCanvas ?? document.createElement('canvas');
  if (!sourceCanvas) {
    const rendered = renderShareCardToCanvas(canvas, payload, options);
    if (!rendered) return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
