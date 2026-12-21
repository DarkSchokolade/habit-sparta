import { reconstructShareHeatmapWeeks } from '../../domain/share';
import { MILESTONES, formatScheduleLabel, getNextMilestone } from '../../domain/streaks';
import type { HabitTarget } from '../../types/habit';
import type {
  ShareCardRenderOptions,
  ShareHabitHighlight,
  ShareSnapshotPayload,
} from '../../types/share';
import { getHabitColor, getHeatmapCellColor } from '../../utils/colors';
import { formatFullDate, formatMonthDay } from '../../utils/dates';
import { formatCompactNumber } from '../../utils/numbers';
import { generateQrMatrix } from '../../utils/qr';
import { drawCanvasIcon } from './canvasIcons';

const CARD_WIDTH = 1080;
const STATUS_HEIGHT = 1920;
const SQUARE_HEIGHT = 1080;
const FONT_FAMILY =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

type ActivityVariant =
  | 'tall'
  | 'full'
  | 'compactRow'
  | 'denseGrid'
  | 'squareSingle'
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

function formatHighlightSubline(item: ShareHabitHighlight): string {
  const parts: string[] = [];
  if (item.schedule) {
    parts.push(formatScheduleLabel(item.schedule));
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

function drawQrBox(
  ctx: CanvasRenderingContext2D,
  url: string,
  x: number,
  y: number,
  boxSize: number,
  labelY: number,
  labelFontSize: number,
): void {
  drawCardBox(ctx, x, y, boxSize, boxSize, 14, '#FFFFFF');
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
  ctx.fillText(truncateText(ctx, 'SCAN TO TRY', boxSize + 18), x + boxSize / 2, labelY);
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
    compact ? 24 : 28,
    '#121216',
    `rgba(${accentRgb}, 0.36)`,
    2,
  );

  const padIn = compact ? 22 : 26;
  const qrSize = compact ? 94 : 114;
  const qrX = x + w - padIn - qrSize;
  const qrY = y + (compact ? 11 : 15);

  if (options.showQrCode) {
    const divX = qrX - (compact ? 20 : 24);
    ctx.beginPath();
    ctx.moveTo(divX, y + (compact ? 16 : 20));
    ctx.lineTo(divX, y + h - (compact ? 16 : 20));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawQrBox(
      ctx,
      options.inviteUrl,
      qrX,
      qrY,
      qrSize,
      qrY + qrSize + (compact ? 7 : 8),
      compact ? 12 : 13,
    );
  }

  const leftRightEdge = options.showQrCode ? qrX - (compact ? 40 : 48) : x + w - padIn;
  const leftW = leftRightEdge - (x + padIn);

  const badgeSize = compact ? 48 : 58;
  const badgeX = x + padIn;
  const badgeY = y + (compact ? 16 : 22);
  const grad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeSize, badgeY + badgeSize);
  grad.addColorStop(0, '#FF4D5A');
  grad.addColorStop(1, '#F59E0B');

  fillRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, compact ? 13 : 16);
  ctx.fillStyle = grad;
  ctx.fill();

  const shieldSize = compact ? 26 : 32;
  drawCanvasIcon(
    ctx,
    'shield',
    badgeX + (badgeSize - shieldSize) / 2,
    badgeY + (badgeSize - shieldSize) / 2,
    shieldSize,
    '#FFFFFF',
    2.2,
  );

  const textX = badgeX + badgeSize + (compact ? 16 : 18);
  const textMaxW = Math.max(0, leftRightEdge - textX);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (payload.displayName) {
    const tagText = 'HABIT SPARTA';
    ctx.font = `700 ${compact ? 11 : 13}px ${FONT_FAMILY}`;
    const tagPadX = compact ? 9 : 10;
    const tagW = ctx.measureText(tagText).width + tagPadX * 2;
    const tagH = compact ? 22 : 25;
    const tagGap = compact ? 10 : 12;

    const nameFontSize = compact ? 26 : 30;
    ctx.font = `700 ${nameFontSize}px ${FONT_FAMILY}`;
    const maxNameW = Math.max(0, textMaxW - tagW - tagGap);
    const displayText = truncateText(ctx, payload.displayName, maxNameW);
    const nameWidth = ctx.measureText(displayText).width;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(displayText, textX, y + (compact ? 14 : 20));

    const tagX = textX + nameWidth + tagGap;
    const tagY = y + (compact ? 17 : 24);
    if (tagX + tagW <= leftRightEdge) {
      drawCardBox(
        ctx,
        tagX,
        tagY,
        tagW,
        tagH,
        999,
        'rgba(255, 77, 90, 0.14)',
        'rgba(255, 77, 90, 0.4)',
        1.5,
      );
      ctx.font = `700 ${compact ? 11 : 13}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#FF6B76';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, tagX + tagW / 2, tagY + tagH / 2 + 0.5);
    }
  } else {
    ctx.font = `700 ${compact ? 28 : 32}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(truncateText(ctx, 'Habit Sparta', textMaxW), textX, y + (compact ? 14 : 20));
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `500 ${compact ? 16 : 19}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText(
    truncateText(ctx, 'Free · Offline · Local-first', textMaxW),
    textX,
    y + (compact ? 48 : 59),
  );

  // Compact URL pill
  const pillH = compact ? 36 : 44;
  const pillY = y + (compact ? 80 : 98);
  const dotRadius = compact ? 4 : 4.5;
  const innerPadLeft = compact ? 28 : 34;
  const innerPadRight = compact ? 16 : 20;

  ctx.font = `600 ${compact ? 16 : 18}px ${FONT_FAMILY}`;
  const cleanUrl = truncateText(
    ctx,
    options.displayUrl,
    Math.max(0, leftW - innerPadLeft - innerPadRight),
  );
  const urlW = ctx.measureText(cleanUrl).width;
  const pillW = Math.min(leftW, innerPadLeft + urlW + innerPadRight);

  drawCardBox(
    ctx,
    badgeX,
    pillY,
    pillW,
    pillH,
    compact ? 12 : 14,
    '#1A1A21',
    'rgba(255, 255, 255, 0.12)',
    1.5,
  );

  ctx.beginPath();
  ctx.arc(badgeX + (compact ? 15 : 18), pillY + pillH / 2, dotRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#FF4D5A';
  ctx.fill();

  ctx.fillStyle = '#E4E4E7';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cleanUrl, badgeX + innerPadLeft, pillY + pillH / 2 + 0.5);
}

function drawCompactStatTile(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
    value: string;
    suffix?: string;
    icon: string;
    iconColor: string;
    compact: boolean;
  },
): void {
  const { x, y, w, h, label, value, suffix, icon, iconColor, compact } = params;
  drawCardBox(
    ctx,
    x,
    y,
    w,
    h,
    compact ? 16 : 20,
    '#121216',
    'rgba(255, 255, 255, 0.09)',
    1.5,
  );

  const padX = compact ? 15 : 18;
  const topY = y + (compact ? 11 : 17);
  const iconSize = compact ? 16 : 18;
  drawCanvasIcon(ctx, icon, x + padX, topY, iconSize, iconColor, 2.2);

  const labelX = x + padX + iconSize + (compact ? 7 : 8);
  const labelMaxW = Math.max(0, x + w - padX - labelX);
  ctx.font = `700 ${compact ? 12 : 14}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, label, labelMaxW), labelX, topY + iconSize / 2 + 0.5);

  const valY = y + (compact ? 33 : 48);
  const valFontSize = compact ? 30 : 36;
  ctx.font = `700 ${valFontSize}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';

  const maxRowW = Math.max(0, w - padX * 2);
  let suffixW = 0;
  if (suffix) {
    ctx.font = `500 ${compact ? 15 : 17}px ${FONT_FAMILY}`;
    suffixW = ctx.measureText(suffix).width + 6;
    ctx.font = `700 ${valFontSize}px ${FONT_FAMILY}`;
  }
  const safeVal = truncateText(ctx, value, Math.max(0, maxRowW - suffixW));
  ctx.fillText(safeVal, x + padX, valY);

  if (suffix) {
    const valWidth = ctx.measureText(safeVal).width;
    ctx.font = `500 ${compact ? 15 : 17}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#71717A';
    ctx.fillText(suffix, x + padX + valWidth + 6, valY + (compact ? 11 : 15));
  }
}

function getStatTilesForPayload(
  payload: ShareSnapshotPayload,
  accentHex: string,
): Array<{
  label: string;
  value: string;
  suffix?: string;
  icon: string;
  iconColor: string;
}> {
  if (payload.scope === 'habit') {
    return [
      {
        label: 'CURRENT STREAK',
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
    },
    {
      label: 'CHECK-INS',
      value: formatCompactNumber(payload.stats.totalCompletions),
      icon: 'check',
      iconColor: '#22D399',
    },
    {
      label: 'BADGES',
      value: `${payload.stats.badgesUnlocked}`,
      icon: 'award',
      iconColor: '#FBBF24',
    },
  ];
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
    compact ? 24 : 28,
    '#121216',
    'rgba(255, 255, 255, 0.09)',
    2,
  );

  const padX = compact ? 28 : 36;
  const headerTopY = y + (compact ? 20 : 26);

  ctx.font = `700 ${compact ? 15 : 18}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const pillH = compact ? 28 : 34;
  const headerCenterY = headerTopY + pillH / 2 - 4;
  ctx.fillText('CONSISTENCY HEATMAP', x + padX, headerCenterY);

  // Moved date-range pill cleanly into heatmap header row
  const pillText = `${payload.weeks}W · ${formatMonthDay(payload.endDateKey)}`;
  ctx.font = `600 ${compact ? 14 : 16}px ${FONT_FAMILY}`;
  const pillW = ctx.measureText(pillText).width + (compact ? 22 : 28);
  const pillX = x + w - padX - pillW;
  const pillY = headerCenterY - pillH / 2;
  drawCardBox(ctx, pillX, pillY, pillW, pillH, 999, '#1A1A21', 'rgba(255, 255, 255, 0.12)', 1.5);
  ctx.fillStyle = '#E4E4E7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);

  const labelColWidth = compact ? 22 : 28;
  const labelGap = compact ? 8 : 12;
  const availableGridWidth = w - padX * 2 - labelColWidth - labelGap;

  const isTwelve = payload.weeks === 12;
  const gap = isTwelve ? (compact ? 7 : 9) : 6;
  const maxCellByWidth = Math.floor(
    (availableGridWidth - (weeks.length - 1) * gap) / weeks.length,
  );
  const monthRowOffset = pillY + pillH + (compact ? 14 : 18);
  const monthToGrid = compact ? 20 : 25;
  const legendY = y + h - (compact ? 28 : 38);
  const legendClearTop = legendY - (compact ? 22 : 28);
  const availableGridHeight = Math.max(100, legendClearTop - (monthRowOffset + monthToGrid));
  const maxCellByHeight = Math.floor((availableGridHeight - 6 * gap) / 7);
  const cellCap = isTwelve ? (h >= 540 ? 44 : 38) : 31;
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

  // Weekday labels (M, W, F)
  const rowLabels = ['', 'M', '', 'W', '', 'F', ''];
  ctx.font = `600 ${compact ? 13 : 16}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#71717A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let row = 0; row < 7; row++) {
    if (!rowLabels[row]) continue;
    const cy = gridStartY + row * (cellSize + gap) + cellSize / 2;
    ctx.fillText(rowLabels[row], gridStartX - labelGap - labelColWidth / 2, cy);
  }

  // Month labels + heatmap cells
  for (let wIdx = 0; wIdx < weeks.length; wIdx++) {
    const week = weeks[wIdx];
    const colX = gridStartX + wIdx * (cellSize + gap);

    if (week.monthLabel) {
      ctx.font = `600 ${compact ? 13 : 16}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#71717A';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(week.monthLabel, colX, monthY);
    }

    for (let dIdx = 0; dIdx < week.cells.length; dIdx++) {
      const cell = week.cells[dIdx];
      const cellY = gridStartY + dIdx * (cellSize + gap);
      const radius = Math.max(4, Math.round(cellSize * 0.22));
      const fill = cell.isPaused
        ? 'rgba(255, 255, 255, 0.025)'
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
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      } else {
        drawCardBox(ctx, colX, cellY, cellSize, cellSize, radius, fill);
      }
    }
  }

  // Bottom readout + intensity legend
  const boxSize = compact ? 14 : 17;
  const boxGap = 5;
  ctx.font = `500 ${compact ? 13 : 15}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#71717A';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const moreText = 'More';
  const moreW = ctx.measureText(moreText).width;
  const lessW = ctx.measureText('Less').width;
  const rightEdge = x + w - padX;
  ctx.fillText(moreText, rightEdge, legendY);

  const squaresEndX = rightEdge - moreW - 10;
  for (let lvl = 4; lvl >= 0; lvl--) {
    const sx = squaresEndX - (5 - lvl) * boxSize - (4 - lvl) * boxGap;
    const fill = getHeatmapCellColor(accentRgb, lvl as 0 | 1 | 2 | 3 | 4);
    drawCardBox(ctx, sx, legendY - boxSize / 2, boxSize, boxSize, 4, fill);
  }

  const squaresStartX = squaresEndX - 5 * boxSize - 4 * boxGap;
  ctx.fillStyle = '#71717A';
  ctx.fillText('Less', squaresStartX - 10, legendY);

  const endingMaxW = Math.max(0, squaresStartX - 10 - lessW - 20 - (x + padX));
  ctx.font = `500 ${compact ? 14 : 17}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.fillText(
    truncateText(ctx, `Ending ${formatFullDate(payload.endDateKey)}`, endingMaxW),
    x + padX,
    legendY,
  );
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
  const gap = 5;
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
    `rgba(${colorRgb}, 0.14)`,
    `rgba(${colorRgb}, 0.38)`,
    1.5,
  );
  drawCanvasIcon(
    ctx,
    'flame',
    px + padX,
    y + (height - iconSize) / 2,
    iconSize,
    colorHex,
    2.2,
  );
  ctx.fillStyle = colorHex;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + padX + iconSize + gap, y + height / 2 + 0.5);
  return px;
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
  drawCardBox(ctx, x, y, safeW, h, 999, 'rgba(255, 255, 255, 0.09)');
  if (clamped > 0 && safeW > 0) {
    const fillW = Math.min(safeW, Math.max(h, (safeW * clamped) / 100));
    drawCardBox(ctx, x, y, fillW, h, 999, colorHex);
  }
}

function drawActivityCard(
  ctx: CanvasRenderingContext2D,
  item: ShareHabitHighlight,
  bounds: { x: number; y: number; w: number; h: number; variant: ActivityVariant },
): void {
  const { x, y, w, h, variant } = bounds;
  const color = getHabitColor(item.color);
  const hasIcon = Boolean(item.icon && item.icon.trim().length > 0);
  const subline = formatHighlightSubline(item);
  const hasAdherence = typeof item.adherence30d === 'number' && Number.isFinite(item.adherence30d);
  const adherence = hasAdherence ? Math.max(0, Math.min(100, Math.round(item.adherence30d ?? 0))) : 0;
  const isLegacy = !hasIcon && !subline && !hasAdherence;
  const streakLabel = `${item.currentStreak}d`;

  const cardRadius =
    variant === 'tall' || variant === 'squareSingle'
      ? 24
      : variant === 'square2x4'
        ? 14
        : variant === 'square2x3'
          ? 16
          : 20;
  drawCardBox(ctx, x, y, w, h, cardRadius, '#121216', 'rgba(255, 255, 255, 0.09)', 1.5);

  if (variant === 'tall' || variant === 'full' || variant === 'squareSingle') {
    const isTall = variant === 'tall';
    const isFull = variant === 'full';
    const padX = isFull ? 20 : isTall ? 24 : 22;
    const iconBox = isFull ? 54 : isTall ? 64 : 60;
    const iconY = y + Math.round((h - iconBox) / 2);

    if (hasIcon) {
      drawCardBox(
        ctx,
        x + padX,
        iconY,
        iconBox,
        iconBox,
        isFull ? 15 : 18,
        `rgba(${color.rgb}, 0.16)`,
        `rgba(${color.rgb}, 0.4)`,
        1.5,
      );
      const glyph = Math.round(iconBox * 0.52);
      drawCanvasIcon(
        ctx,
        item.icon ?? 'flame',
        x + padX + (iconBox - glyph) / 2,
        iconY + (iconBox - glyph) / 2,
        glyph,
        color.hex,
        2.2,
      );
    } else {
      const pillW = isFull ? 10 : 12;
      const pillH = Math.round(iconBox * 0.72);
      drawCardBox(
        ctx,
        x + padX + Math.round((iconBox - pillW) / 2),
        y + Math.round((h - pillH) / 2),
        pillW,
        pillH,
        999,
        color.hex,
      );
    }

    const textX = x + padX + iconBox + (isFull ? 18 : 20);
    const rightEdge = x + w - padX;
    const pillH = isFull ? 34 : isTall ? 38 : 36;
    const pillFont = isFull ? 18 : isTall ? 20 : 19;
    const pillY = isLegacy ? y + Math.round((h - pillH) / 2) : y + (isFull ? 16 : 20);
    const streakLeftX = drawStreakPill(
      ctx,
      streakLabel,
      rightEdge,
      pillY,
      pillH,
      pillFont,
      isFull ? 15 : 17,
      color.hex,
      color.rgb,
    );

    ctx.textAlign = 'left';
    const nameFont = isFull ? 24 : isTall ? 28 : 26;
    ctx.font = `700 ${nameFont}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    if (isLegacy) {
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, item.name, streakLeftX - textX - 18), textX, y + h / 2);
      return;
    }

    ctx.textBaseline = 'top';
    ctx.fillText(
      truncateText(ctx, item.name, streakLeftX - textX - 18),
      textX,
      y + (isFull ? 18 : isTall ? 24 : 22),
    );

    if (subline) {
      ctx.font = `500 ${isFull ? 17 : isTall ? 19 : 18}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#A1A1AA';
      ctx.fillText(
        truncateText(ctx, subline, rightEdge - textX),
        textX,
        y + (isFull ? 53 : isTall ? 62 : 60),
      );
    }

    if (hasAdherence) {
      const pctText = `${adherence}%`;
      const pctFont = isFull ? 17 : isTall ? 19 : 18;
      ctx.font = `700 ${pctFont}px ${FONT_FAMILY}`;
      const pctW = Math.max(54, ctx.measureText('100%').width);
      const barH = isFull ? 8 : isTall ? 10 : 9;
      const barY = y + (isFull ? 78 : isTall ? 98 : 90);
      const barW = rightEdge - pctW - 14 - textX;
      drawProgressBar(ctx, textX, barY, barW, barH, adherence, color.hex);

      ctx.fillStyle = '#E4E4E7';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(pctText, rightEdge, barY + barH / 2 + 0.5);
    }
    return;
  }

  if (variant === 'compactRow') {
    const padX = 16;
    const iconBox = 46;
    const iconY = y + Math.round((h - iconBox) / 2);
    if (hasIcon) {
      drawCardBox(
        ctx,
        x + padX,
        iconY,
        iconBox,
        iconBox,
        13,
        `rgba(${color.rgb}, 0.16)`,
        `rgba(${color.rgb}, 0.4)`,
        1.5,
      );
      drawCanvasIcon(ctx, item.icon ?? 'flame', x + padX + 11, iconY + 11, 24, color.hex, 2.2);
    } else {
      drawCardBox(ctx, x + padX + 18, y + Math.round((h - 32) / 2), 10, 32, 999, color.hex);
    }

    const rightEdge = x + w - padX;
    const streakLeftX = drawStreakPill(
      ctx,
      streakLabel,
      rightEdge,
      y + Math.round((h - 34) / 2),
      34,
      17,
      15,
      color.hex,
      color.rgb,
    );

    let textRightLimit = streakLeftX - 18;
    if (hasAdherence) {
      ctx.font = `700 17px ${FONT_FAMILY}`;
      const pctReserve = Math.max(52, ctx.measureText('100%').width);
      const pctRightX = streakLeftX - 18;
      ctx.fillStyle = '#E4E4E7';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${adherence}%`, pctRightX, y + h / 2 + 0.5);

      const barW = 176;
      const barX = pctRightX - pctReserve - 10 - barW;
      drawProgressBar(ctx, barX, y + Math.round((h - 8) / 2), barW, 8, adherence, color.hex);
      textRightLimit = barX - 20;
    }

    const textX = x + padX + iconBox + 16;
    const maxTextW = Math.max(0, textRightLimit - textX);
    ctx.textAlign = 'left';
    if (subline) {
      ctx.font = `700 21px ${FONT_FAMILY}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'top';
      ctx.fillText(truncateText(ctx, item.name, maxTextW), textX, y + 15);

      ctx.font = `500 15px ${FONT_FAMILY}`;
      ctx.fillStyle = '#A1A1AA';
      ctx.fillText(truncateText(ctx, subline, maxTextW), textX, y + 44);
    } else {
      ctx.font = `700 21px ${FONT_FAMILY}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, item.name, maxTextW), textX, y + h / 2 + 0.5);
    }
    return;
  }

  if (variant === 'denseGrid' || variant === 'square2x2' || variant === 'square2x3') {
    const is2x2 = variant === 'square2x2';
    const is2x3 = variant === 'square2x3';
    const padX = is2x2 ? 16 : 14;
    const padTop = is2x3 ? 11 : is2x2 ? 16 : 13;
    const iconBox = is2x2 ? 50 : is2x3 ? 40 : 44;

    if (hasIcon) {
      const iconY = isLegacy ? y + Math.round((h - iconBox) / 2) : y + padTop;
      drawCardBox(
        ctx,
        x + padX,
        iconY,
        iconBox,
        iconBox,
        is2x3 ? 11 : 13,
        `rgba(${color.rgb}, 0.16)`,
        `rgba(${color.rgb}, 0.4)`,
        1.5,
      );
      const glyph = Math.round(iconBox * 0.54);
      drawCanvasIcon(
        ctx,
        item.icon ?? 'flame',
        x + padX + (iconBox - glyph) / 2,
        iconY + (iconBox - glyph) / 2,
        glyph,
        color.hex,
        2.2,
      );
    } else {
      const pillH = Math.round(iconBox * 0.68);
      drawCardBox(
        ctx,
        x + padX + Math.round((iconBox - 8) / 2),
        isLegacy ? y + Math.round((h - pillH) / 2) : y + padTop + Math.round((iconBox - pillH) / 2),
        8,
        pillH,
        999,
        color.hex,
      );
    }

    const rightEdge = x + w - padX;
    const pillH = is2x3 ? 26 : is2x2 ? 32 : 30;
    const pillFont = is2x3 ? 14 : is2x2 ? 16 : 15;
    const pillY = isLegacy ? y + Math.round((h - pillH) / 2) : y + padTop;
    const streakLeftX = drawStreakPill(
      ctx,
      streakLabel,
      rightEdge,
      pillY,
      pillH,
      pillFont,
      is2x3 ? 12 : 14,
      color.hex,
      color.rgb,
    );

    const textX = x + padX + iconBox + (is2x3 ? 12 : 14);
    ctx.textAlign = 'left';
    if (isLegacy) {
      ctx.font = `700 ${is2x3 ? 18 : is2x2 ? 21 : 19}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, item.name, streakLeftX - textX - 10), textX, y + h / 2);
      return;
    }

    ctx.font = `700 ${is2x3 ? 18 : is2x2 ? 21 : 19}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, item.name, streakLeftX - textX - 10), textX, y + padTop);

    if (subline) {
      ctx.font = `500 ${is2x3 ? 13 : is2x2 ? 15 : 14}px ${FONT_FAMILY}`;
      ctx.fillStyle = '#A1A1AA';
      ctx.fillText(
        truncateText(ctx, subline, rightEdge - textX),
        textX,
        y + padTop + (is2x3 ? 28 : is2x2 ? 36 : 33),
      );
    }

    if (hasAdherence) {
      const pctFont = is2x3 ? 14 : is2x2 ? 17 : 15;
      ctx.font = `700 ${pctFont}px ${FONT_FAMILY}`;
      const pctReserve = Math.max(is2x3 ? 42 : 48, ctx.measureText('100%').width);
      const barH = is2x3 ? 6 : is2x2 ? 9 : 7;
      const barY = y + h - (is2x3 ? 19 : is2x2 ? 29 : 23);
      const barW = rightEdge - pctReserve - 10 - (x + padX);
      drawProgressBar(ctx, x + padX, barY, barW, barH, adherence, color.hex);

      ctx.fillStyle = '#E4E4E7';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${adherence}%`, rightEdge, barY + barH / 2 + 0.5);
    }
    return;
  }

  // square2x4 (slim compact card: 62..68px tall, 485px wide)
  const padX = 12;
  const iconBox = 36;
  const iconY = y + Math.round((h - iconBox) / 2);
  if (hasIcon) {
    drawCardBox(
      ctx,
      x + padX,
      iconY,
      iconBox,
      iconBox,
      10,
      `rgba(${color.rgb}, 0.16)`,
      `rgba(${color.rgb}, 0.4)`,
      1.5,
    );
    drawCanvasIcon(ctx, item.icon ?? 'flame', x + padX + 8, iconY + 8, 20, color.hex, 2.2);
  } else {
    drawCardBox(ctx, x + padX + 14, y + Math.round((h - 24) / 2), 8, 24, 999, color.hex);
  }

  const rightEdge = x + w - padX;
  const textX = x + padX + iconBox + 12;

  if (!hasAdherence) {
    const streakLeftX = drawStreakPill(
      ctx,
      streakLabel,
      rightEdge,
      y + Math.round((h - 26) / 2),
      26,
      13,
      12,
      color.hex,
      color.rgb,
    );
    ctx.font = `700 16px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, item.name, streakLeftX - textX - 8), textX, y + h / 2 + 0.5);
    return;
  }

  const topCenterY = y + Math.round(h * 0.3);
  const bottomCenterY = y + Math.round(h * 0.74);

  const streakLeftX = drawStreakPill(
    ctx,
    streakLabel,
    rightEdge,
    topCenterY - 12,
    24,
    13,
    11,
    color.hex,
    color.rgb,
  );
  ctx.font = `700 16px ${FONT_FAMILY}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, item.name, streakLeftX - textX - 8), textX, topCenterY + 0.5);

  ctx.font = `700 13px ${FONT_FAMILY}`;
  const pctReserve = Math.max(40, ctx.measureText('100%').width);
  const barW = rightEdge - pctReserve - 8 - textX;
  drawProgressBar(ctx, textX, bottomCenterY - 2.5, barW, 5, adherence, color.hex);

  ctx.fillStyle = '#E4E4E7';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${adherence}%`, rightEdge, bottomCenterY + 0.5);
}

function drawActivitiesSection(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  bounds: { x: number; y: number; w: number; h: number; mode: 'status' | 'square' },
): void {
  const { x, y, w, h, mode } = bounds;
  const items = payload.highlights ?? [];
  const extraMore = Math.max(0, payload.moreHabitsCount ?? 0);
  const totalActive = items.length + extraMore;

  ctx.font = `700 ${mode === 'square' ? 14 : 17}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('ACTIVE HABITS', x, y);

  ctx.font = `600 ${mode === 'square' ? 13 : 15}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#71717A';
  ctx.textAlign = 'right';
  const countLabel = `${totalActive} ${totalActive === 1 ? 'HABIT' : 'HABITS'}`;
  ctx.fillText(countLabel, x + w, y + 1);

  const cardsTopY = y + (mode === 'square' ? 26 : 32);

  let cols = 1;
  let cardH = 128;
  let rowGap = 16;
  let colGap = 14;
  let variant: ActivityVariant = 'tall';
  let shownItems: ShareHabitHighlight[] = items;

  if (mode === 'status') {
    if (items.length <= 4) {
      cols = 1;
      cardH = 128;
      rowGap = 16;
      variant = 'tall';
    } else if (items.length <= 6) {
      cols = 1;
      cardH = 102;
      rowGap = 12;
      variant = 'full';
    } else if (items.length <= 8) {
      cols = 1;
      cardH = 76;
      rowGap = 10;
      variant = 'compactRow';
    } else {
      cols = 2;
      colGap = 14;
      const rows = Math.ceil(items.length / 2);
      rowGap = 12;
      cardH = extraMore > 0 && rows >= 6 ? 98 : rows >= 6 ? 102 : 106;
      if (rows <= 5) rowGap = 14;
      variant = 'denseGrid';
    }
  } else {
    if (items.length <= 2) {
      cols = 1;
      cardH = 120;
      rowGap = 14;
      variant = 'squareSingle';
    } else if (items.length <= 4) {
      cols = 2;
      colGap = 14;
      cardH = extraMore > 0 ? 128 : 136;
      rowGap = 14;
      variant = 'square2x2';
    } else if (items.length <= 6) {
      cols = 2;
      colGap = 14;
      cardH = extraMore > 0 ? 84 : 90;
      rowGap = 12;
      variant = 'square2x3';
    } else {
      cols = 2;
      colGap = 14;
      shownItems = items.slice(0, 8);
      const hasOverflow = items.length > 8 || extraMore > 0;
      cardH = hasOverflow ? 62 : 68;
      rowGap = hasOverflow ? 8 : 10;
      variant = 'square2x4';
    }
  }

  const totalRows = Math.ceil(shownItems.length / cols);
  const gridHeight = totalRows * cardH + Math.max(0, totalRows - 1) * rowGap;
  const hiddenOnCard = items.length - shownItems.length;
  const noteReserved = hiddenOnCard > 0 || extraMore > 0 ? (mode === 'square' ? 24 : 30) : 0;
  const availH = Math.max(gridHeight, h - (cardsTopY - y) - noteReserved);
  const centerSparse =
    (mode === 'status' && items.length <= 3) || (mode === 'square' && items.length === 1);
  const startY = centerSparse
    ? cardsTopY + Math.floor((availH - gridHeight) / 2)
    : cardsTopY;
  const cardW = (w - (cols - 1) * colGap) / cols;

  shownItems.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    drawActivityCard(ctx, item, {
      x: x + col * (cardW + colGap),
      y: startY + row * (cardH + rowGap),
      w: cardW,
      h: cardH,
      variant,
    });
  });

  if (hiddenOnCard > 0 || extraMore > 0) {
    let noteText: string;
    if (hiddenOnCard > 0 && extraMore > 0) {
      noteText = `+${hiddenOnCard} more in shared link · +${extraMore} more active`;
    } else if (hiddenOnCard > 0) {
      noteText = `+${hiddenOnCard} more in shared link`;
    } else {
      noteText = `+${extraMore} more active ${extraMore === 1 ? 'habit' : 'habits'}`;
    }

    const noteY = Math.min(y + h - (mode === 'square' ? 10 : 12), startY + gridHeight + (mode === 'square' ? 14 : 18));
    ctx.font = `600 ${mode === 'square' ? 14 : 16}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, noteText, w), x + w / 2, noteY);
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
    compact ? 24 : 28,
    '#121216',
    'rgba(255, 255, 255, 0.09)',
    2,
  );

  const padX = compact ? 28 : 40;
  const topY = y + (compact ? 24 : 36);

  // Privacy pill top-right
  const privacyText = 'PRIVATE · HABITS HIDDEN';
  ctx.font = `700 ${compact ? 12 : 14}px ${FONT_FAMILY}`;
  const pillW = ctx.measureText(privacyText).width + (compact ? 36 : 42);
  const pillH = compact ? 28 : 34;
  const pillX = x + w - padX - pillW;
  drawCardBox(
    ctx,
    pillX,
    topY - 2,
    pillW,
    pillH,
    999,
    `rgba(${accentRgb}, 0.12)`,
    `rgba(${accentRgb}, 0.35)`,
    1.5,
  );
  drawCanvasIcon(
    ctx,
    'shield',
    pillX + 11,
    topY - 2 + (pillH - (compact ? 14 : 16)) / 2,
    compact ? 14 : 16,
    accentHex,
    2.2,
  );
  ctx.fillStyle = '#E4E4E7';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(privacyText, pillX + (compact ? 30 : 33), topY - 2 + pillH / 2 + 0.5);

  ctx.font = `700 ${compact ? 15 : 19}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ALL-TIME BEST STREAK', x + padX, topY - 2 + pillH / 2 + 0.5);

  const bestLabel = `${payload.stats.bestStreak} ${formatDaysWord(payload.stats.bestStreak)}`;
  ctx.font = `700 ${compact ? 62 : 90}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';
  ctx.fillText(
    truncateText(ctx, bestLabel, w - padX * 2),
    x + padX,
    y + (compact ? 74 : 152),
  );

  ctx.font = `500 ${compact ? 18 : 24}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText(
    truncateText(
      ctx,
      'Private by default · Built day by day with zero tracking noise.',
      w - padX * 2,
    ),
    x + padX,
    y + (compact ? 152 : 266),
  );

  // Clean metric footer row inside privacy card
  const dividerY = y + h - (compact ? 70 : 126);
  ctx.beginPath();
  ctx.moveTo(x + padX, dividerY);
  ctx.lineTo(x + w - padX, dividerY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const metrics = [
    { label: 'WINDOW', value: `${payload.weeks} weeks` },
    { label: 'CHECK-INS', value: formatCompactNumber(payload.stats.totalCompletions) },
    { label: 'BADGES', value: `${payload.stats.badgesUnlocked} earned` },
  ];
  const colW = (w - padX * 2) / metrics.length;
  metrics.forEach((m, idx) => {
    const mx = x + padX + idx * colW;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${compact ? 12 : 14}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#71717A';
    ctx.fillText(m.label, mx, dividerY + (compact ? 14 : 26));

    ctx.font = `700 ${compact ? 19 : 26}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#E4E4E7';
    ctx.fillText(truncateText(ctx, m.value, colW - 16), mx, dividerY + (compact ? 34 : 52));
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

  ctx.font = `700 ${compact ? 14 : 18}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('MILESTONE BADGES', x, y);

  ctx.font = `600 ${compact ? 13 : 16}px ${FONT_FAMILY}`;
  ctx.fillStyle = unlockedCount > 0 ? accentHex : '#71717A';
  ctx.textAlign = 'right';
  ctx.fillText(`${unlockedCount} / ${MILESTONES.length} UNLOCKED`, x + w, y + 1);

  const gridTop = y + (compact ? 28 : 38);
  const gap = compact ? 14 : 18;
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
      unlocked ? `rgba(${accentRgb}, 0.14)` : '#121216',
      unlocked ? `rgba(${accentRgb}, 0.46)` : 'rgba(255, 255, 255, 0.08)',
      1.5,
    );

    const padX = compact ? 14 : 20;
    const padTop = compact ? 12 : 22;
    drawCanvasIcon(
      ctx,
      'award',
      bx + padX,
      by + padTop,
      compact ? 20 : 26,
      unlocked ? accentHex : '#52525B',
      2.2,
    );

    ctx.font = `700 ${compact ? 15 : 19}px ${FONT_FAMILY}`;
    ctx.fillStyle = unlocked ? accentHex : '#71717A';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`${m.days}d`, bx + badgeW - padX, by + padTop + 1);

    ctx.textAlign = 'left';
    ctx.font = `700 ${compact ? 17 : 22}px ${FONT_FAMILY}`;
    ctx.fillStyle = unlocked ? '#FFFFFF' : '#A1A1AA';
    ctx.fillText(
      truncateText(ctx, m.title, badgeW - padX * 2),
      bx + padX,
      by + (compact ? 40 : 68),
    );

    ctx.font = `500 ${compact ? 13 : 16}px ${FONT_FAMILY}`;
    ctx.fillStyle = unlocked ? '#D4D4D8' : '#71717A';
    ctx.fillText(
      truncateText(ctx, m.subtitle, badgeW - padX * 2),
      bx + padX,
      by + (compact ? 62 : 102),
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
  drawCardBox(
    ctx,
    x,
    y,
    w,
    h,
    28,
    '#121216',
    `rgba(${accentRgb}, 0.28)`,
    2,
  );

  const padX = 36;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (next) {
    const remaining = Math.max(0, next.days - payload.stats.bestStreak);
    const pct = Math.max(0, Math.min(100, Math.round((payload.stats.bestStreak / next.days) * 100)));

    ctx.font = `700 16px ${FONT_FAMILY}`;
    ctx.fillStyle = accentHex;
    ctx.fillText('NEXT MILESTONE', x + padX, y + 30);

    const remainingText = `${remaining} ${formatDaysWord(remaining)} to go`;
    ctx.font = `600 19px ${FONT_FAMILY}`;
    const remainingW = ctx.measureText(remainingText).width;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'right';
    ctx.fillText(remainingText, x + w - padX, y + 68);

    ctx.textAlign = 'left';
    ctx.font = `700 32px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(
      truncateText(ctx, `${next.title} (${next.days}d)`, w - padX * 2 - remainingW - 24),
      x + padX,
      y + 58,
    );

    drawProgressBar(ctx, x + padX, y + 122, w - padX * 2, 14, pct, accentHex);

    ctx.textAlign = 'left';
    ctx.font = `500 18px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(
      truncateText(ctx, next.subtitle, w - padX * 2 - 120),
      x + padX,
      y + 154,
    );

    ctx.textAlign = 'right';
    ctx.font = `700 18px ${FONT_FAMILY}`;
    ctx.fillStyle = '#E4E4E7';
    ctx.fillText(`${pct}%`, x + w - padX, y + 154);
  } else {
    drawCanvasIcon(ctx, 'trophy', x + padX, y + 54, 48, '#FBBF24', 2.2);
    ctx.font = `700 16px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FBBF24';
    ctx.fillText('ALL MILESTONES MASTERED', x + padX + 68, y + 48);

    ctx.font = `700 32px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(
      truncateText(
        ctx,
        `Centurion achieved · ${payload.stats.bestStreak} ${formatDaysWord(payload.stats.bestStreak)} best`,
        w - padX * 2 - 68,
      ),
      x + padX + 68,
      y + 78,
    );

    ctx.font = `500 19px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(
      'Relentless consistency across every milestone badge.',
      x + padX + 68,
      y + 126,
    );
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
  topGlow.addColorStop(0, `rgba(${accentRgb}, 0.2)`);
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
  bottomGlow.addColorStop(0, 'rgba(245, 158, 11, 0.12)');
  bottomGlow.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);
}

function drawStatusLayout(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  options: ShareCardRenderOptions,
): void {
  const padX = 56;
  const contentW = CARD_WIDTH - padX * 2;
  const accent = getHabitColor(payload.habit?.color ?? 'crimson');

  drawBackground(ctx, CARD_WIDTH, STATUS_HEIGHT, accent.rgb);

  // Unified space-saving top header banner (WhatsApp Status safe zone y = 124)
  drawCombinedHeaderBanner(ctx, payload, options, accent.rgb, {
    x: padX,
    y: 124,
    w: contentW,
    h: 168,
    compact: false,
  });

  // Subject hero (y = 312..392)
  if (payload.scope === 'habit' && payload.habit) {
    const iconBoxSize = 78;
    drawCardBox(
      ctx,
      padX,
      312,
      iconBoxSize,
      iconBoxSize,
      20,
      `rgba(${accent.rgb}, 0.16)`,
      `rgba(${accent.rgb}, 0.42)`,
      2,
    );
    drawCanvasIcon(ctx, payload.habit.icon, padX + 18, 312 + 18, 42, accent.hex, 2.2);

    const textX = padX + iconBoxSize + 20;
    const textW = contentW - iconBoxSize - 20;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 40px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(truncateText(ctx, payload.habit.name, textW), textX, 314);

    const subline = `${formatScheduleLabel(payload.habit.schedule)} · ${formatTargetSummary(payload.habit.target)}`;
    ctx.font = `500 22px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(truncateText(ctx, subline, textW), textX, 364);
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 42px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    const headline = payload.displayName
      ? `${payload.displayName}'s Consistency`
      : 'Consistency Snapshot';
    ctx.fillText(truncateText(ctx, headline, contentW), padX, 312);

    ctx.font = `500 22px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(
      truncateText(ctx, `Combined habit consistency across ${payload.weeks} weeks`, contentW),
      padX,
      364,
    );
  }

  // Single horizontal 4-column stat strip (y = 412..516)
  const tiles = getStatTilesForPayload(payload, accent.hex);
  const tileGap = 14;
  const tileW = (contentW - tileGap * 3) / 4;
  tiles.forEach((tile, idx) => {
    drawCompactStatTile(ctx, {
      x: padX + idx * (tileW + tileGap),
      y: 412,
      w: tileW,
      h: 104,
      ...tile,
      compact: false,
    });
  });

  if (payload.scope === 'habit') {
    // Heatmap card
    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 544,
      w: contentW,
      h: 580,
      compact: false,
    });

    // All 6 milestone badges (3x2 grid)
    drawMilestonesGrid(ctx, payload.stats.bestStreak, accent.rgb, accent.hex, {
      x: padX,
      y: 1164,
      w: contentW,
      h: 358,
      compact: false,
    });

    // Next milestone progress card (ends at y = 1766, safe above Status reply bar)
    drawNextMilestoneCard(ctx, payload, accent.rgb, accent.hex, {
      x: padX,
      y: 1562,
      w: contentW,
      h: 204,
    });
    return;
  }

  // Overall card
  if (payload.highlights && payload.highlights.length > 0) {
    drawActivitiesSection(ctx, payload, {
      x: padX,
      y: 536,
      w: contentW,
      h: 728,
      mode: 'status',
    });

    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 1286,
      w: contentW,
      h: 480,
      compact: false,
    });
  } else {
    drawPrivacySummaryCard(ctx, payload, accent.rgb, accent.hex, {
      x: padX,
      y: 556,
      w: contentW,
      h: 524,
      compact: false,
    });

    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 1114,
      w: contentW,
      h: 652,
      compact: false,
    });
  }
}

function drawSquareLayout(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  options: ShareCardRenderOptions,
): void {
  const padX = 48;
  const contentW = CARD_WIDTH - padX * 2;
  const accent = getHabitColor(payload.habit?.color ?? 'crimson');

  drawBackground(ctx, CARD_WIDTH, SQUARE_HEIGHT, accent.rgb);

  // Unified space-saving top header banner (y = 38..174)
  drawCombinedHeaderBanner(ctx, payload, options, accent.rgb, {
    x: padX,
    y: 38,
    w: contentW,
    h: 136,
    compact: true,
  });

  // Compact single-line subject row (y = 183..213)
  if (payload.scope === 'habit' && payload.habit) {
    const iconSize = 30;
    drawCardBox(
      ctx,
      padX,
      183,
      iconSize,
      iconSize,
      9,
      `rgba(${accent.rgb}, 0.16)`,
      `rgba(${accent.rgb}, 0.42)`,
      1.5,
    );
    drawCanvasIcon(ctx, payload.habit.icon, padX + 6, 183 + 6, 18, accent.hex, 2.2);

    const subline = `${formatScheduleLabel(payload.habit.schedule)} · ${formatTargetSummary(payload.habit.target)}`;
    ctx.font = `500 16px ${FONT_FAMILY}`;
    const metaW = Math.min(340, ctx.measureText(subline).width);
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, subline, 340), padX + contentW, 198);

    const textX = padX + iconSize + 12;
    ctx.font = `700 24px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(
      truncateText(ctx, payload.habit.name, contentW - iconSize - 12 - metaW - 20),
      textX,
      198,
    );
  } else {
    const meta = `${payload.weeks}-week combined view`;
    ctx.font = `500 16px ${FONT_FAMILY}`;
    const metaW = ctx.measureText(meta).width;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta, padX + contentW, 198);

    const headline = payload.displayName
      ? `${payload.displayName}'s Consistency`
      : 'Consistency Snapshot';
    ctx.font = `700 24px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(truncateText(ctx, headline, contentW - metaW - 20), padX, 198);
  }

  // 4-Column Stat Strip (y = 222..294)
  const tiles = getStatTilesForPayload(payload, accent.hex);
  const gap = 14;
  const tileW = (contentW - gap * 3) / 4;
  tiles.forEach((tile, idx) => {
    drawCompactStatTile(ctx, {
      x: padX + idx * (tileW + gap),
      y: 222,
      w: tileW,
      h: 72,
      ...tile,
      compact: true,
    });
  });

  if (payload.scope === 'habit') {
    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 316,
      w: contentW,
      h: 476,
      compact: true,
    });

    drawMilestonesGrid(ctx, payload.stats.bestStreak, accent.rgb, accent.hex, {
      x: padX,
      y: 814,
      w: contentW,
      h: 222,
      compact: true,
    });
    return;
  }

  // Overall card
  if (payload.highlights && payload.highlights.length > 0) {
    drawActivitiesSection(ctx, payload, {
      x: padX,
      y: 304,
      w: contentW,
      h: 332,
      mode: 'square',
    });

    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 652,
      w: contentW,
      h: 384,
      compact: true,
    });
  } else {
    drawPrivacySummaryCard(ctx, payload, accent.rgb, accent.hex, {
      x: padX,
      y: 316,
      w: contentW,
      h: 250,
      compact: true,
    });

    drawHeatmapCard(ctx, payload, accent.rgb, {
      x: padX,
      y: 586,
      w: contentW,
      h: 450,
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
