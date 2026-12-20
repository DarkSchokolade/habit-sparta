import { reconstructShareHeatmapWeeks } from '../../domain/share';
import { MILESTONES, formatScheduleLabel } from '../../domain/streaks';
import type { ShareCardRenderOptions, ShareSnapshotPayload } from '../../types/share';
import { getHabitColor, getHeatmapCellColor } from '../../utils/colors';
import { formatFullDate, formatMonthDay } from '../../utils/dates';
import { formatCompactNumber } from '../../utils/numbers';
import { generateQrMatrix } from '../../utils/qr';
import { drawCanvasIcon } from './canvasIcons';

const CARD_WIDTH = 1080;
const FONT_FAMILY = 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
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
): void {
  drawCardBox(ctx, x, y, boxSize, boxSize, 18, '#FFFFFF');
  const qr = generateQrMatrix(url);
  const quiet = Math.round(boxSize * 0.1);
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

  ctx.font = `700 14px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('SCAN TO TRY', x + boxSize / 2, labelY);
}

function drawStatTile(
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
    compact?: boolean;
  },
): void {
  const { x, y, w, h, label, value, suffix, icon, iconColor, compact } = params;
  drawCardBox(ctx, x, y, w, h, compact ? 22 : 26, '#121216', 'rgba(255, 255, 255, 0.09)', 2);

  const padX = compact ? 22 : 28;
  const topY = y + (compact ? 22 : 26);
  const iconSize = compact ? 20 : 24;
  drawCanvasIcon(ctx, icon, x + padX, topY, iconSize, iconColor, 2.2);

  ctx.font = `600 ${compact ? 17 : 20}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + padX + iconSize + 10, topY + iconSize / 2 + 1);

  const valY = y + (compact ? 62 : 76);
  ctx.font = `700 ${compact ? 38 : 48}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';
  ctx.fillText(value, x + padX, valY);

  if (suffix) {
    const valWidth = ctx.measureText(value).width;
    ctx.font = `500 ${compact ? 18 : 22}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#71717A';
    ctx.fillText(suffix, x + padX + valWidth + 8, valY + (compact ? 14 : 20));
  }
}

function drawHeatmapCard(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  accentRgb: string,
  bounds: { x: number; y: number; w: number; h: number; compact?: boolean },
): void {
  const { x, y, w, h, compact } = bounds;
  const weeks = reconstructShareHeatmapWeeks(payload);
  drawCardBox(ctx, x, y, w, h, compact ? 26 : 30, '#121216', 'rgba(255, 255, 255, 0.09)', 2);

  const padX = compact ? 32 : 40;
  const headerY = y + (compact ? 24 : 32);

  ctx.font = `700 ${compact ? 17 : 20}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('CONSISTENCY HEATMAP', x + padX, headerY);

  ctx.font = `600 ${compact ? 17 : 20}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#71717A';
  ctx.textAlign = 'right';
  ctx.fillText(`${payload.weeks} WEEKS`, x + w - padX, headerY);

  const labelColWidth = compact ? 24 : 30;
  const labelGap = compact ? 10 : 14;
  const availableGridWidth = w - padX * 2 - labelColWidth - labelGap;

  const isTwelve = payload.weeks === 12;
  const gap = isTwelve ? (compact ? 8 : 9) : 6;
  const maxCellByWidth = Math.floor((availableGridWidth - (weeks.length - 1) * gap) / weeks.length);
  const maxGridHeight = h - (compact ? 124 : 154);
  const maxCellByHeight = Math.floor((maxGridHeight - 6 * gap) / 7);
  const cellSize = Math.max(14, Math.min(isTwelve ? 38 : 31, maxCellByWidth, maxCellByHeight));

  const gridWidth = weeks.length * cellSize + (weeks.length - 1) * gap;
  const gridStartX =
    x + padX + labelColWidth + labelGap + Math.max(0, Math.floor((availableGridWidth - gridWidth) / 2));
  const monthY = headerY + (compact ? 38 : 48);
  const gridStartY = monthY + (compact ? 26 : 32);

  // Weekday labels (M, W, F)
  const rowLabels = ['', 'M', '', 'W', '', 'F', ''];
  ctx.font = `600 ${compact ? 15 : 17}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#71717A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let row = 0; row < 7; row++) {
    if (!rowLabels[row]) continue;
    const cy = gridStartY + row * (cellSize + gap) + cellSize / 2;
    ctx.fillText(rowLabels[row], gridStartX - labelGap - labelColWidth / 2, cy);
  }

  // Month labels + cells
  for (let wIdx = 0; wIdx < weeks.length; wIdx++) {
    const week = weeks[wIdx];
    const colX = gridStartX + wIdx * (cellSize + gap);

    if (week.monthLabel) {
      ctx.font = `600 ${compact ? 15 : 17}px ${FONT_FAMILY}`;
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
  const legendY = y + h - (compact ? 38 : 46);
  ctx.font = `500 ${compact ? 16 : 19}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Ending ${formatFullDate(payload.endDateKey)}`, x + padX, legendY);

  const boxSize = compact ? 15 : 18;
  const boxGap = 5;
  ctx.font = `500 ${compact ? 14 : 16}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#71717A';
  ctx.textAlign = 'right';
  const moreText = 'More';
  const moreW = ctx.measureText(moreText).width;
  const rightEdge = x + w - padX;
  ctx.fillText(moreText, rightEdge, legendY);

  const squaresEndX = rightEdge - moreW - 10;
  for (let lvl = 4; lvl >= 0; lvl--) {
    const sx = squaresEndX - (5 - lvl) * boxSize - (4 - lvl) * boxGap;
    const fill = getHeatmapCellColor(accentRgb, lvl as 0 | 1 | 2 | 3 | 4);
    drawCardBox(ctx, sx, legendY - boxSize / 2, boxSize, boxSize, 4, fill);
  }

  const squaresStartX = squaresEndX - 5 * boxSize - 4 * boxGap;
  ctx.fillText('Less', squaresStartX - 10, legendY);
}

function drawBrandHeader(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  x: number,
  y: number,
  width: number,
  compact: boolean,
): void {
  const badgeSize = compact ? 52 : 66;
  const grad = ctx.createLinearGradient(x, y, x + badgeSize, y + badgeSize);
  grad.addColorStop(0, '#FF4D5A');
  grad.addColorStop(1, '#F59E0B');

  fillRoundedRect(ctx, x, y, badgeSize, badgeSize, compact ? 14 : 18);
  ctx.fillStyle = grad;
  ctx.fill();

  const shieldSize = compact ? 28 : 36;
  drawCanvasIcon(
    ctx,
    'shield',
    x + (badgeSize - shieldSize) / 2,
    y + (badgeSize - shieldSize) / 2,
    shieldSize,
    '#FFFFFF',
    2.2,
  );

  const textX = x + badgeSize + (compact ? 16 : 20);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  if (payload.displayName) {
    ctx.font = `700 ${compact ? 24 : 30}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(truncateText(ctx, payload.displayName, width - 320), textX, y + 2);
    ctx.font = `600 ${compact ? 15 : 19}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText('HABIT SPARTA', textX, y + (compact ? 31 : 38));
  } else {
    ctx.font = `700 ${compact ? 26 : 32}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Habit Sparta', textX, y + 2);
    ctx.font = `500 ${compact ? 16 : 20}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText('Build relentless consistency', textX, y + (compact ? 32 : 40));
  }

  const pillText = `${payload.weeks}W · ${formatMonthDay(payload.endDateKey)}`;
  ctx.font = `600 ${compact ? 16 : 19}px ${FONT_FAMILY}`;
  const pillW = ctx.measureText(pillText).width + (compact ? 28 : 36);
  const pillH = compact ? 38 : 44;
  const pillX = x + width - pillW;
  const pillY = y + Math.round((badgeSize - pillH) / 2);
  drawCardBox(ctx, pillX, pillY, pillW, pillH, 999, '#18181E', 'rgba(255, 255, 255, 0.1)', 2);
  ctx.fillStyle = '#E4E4E7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2 + 1);
}

function drawFooterBanner(
  ctx: CanvasRenderingContext2D,
  options: ShareCardRenderOptions,
  accentRgb: string,
  bounds: { x: number; y: number; w: number; h: number; compact?: boolean },
): void {
  const { x, y, w, h, compact } = bounds;
  drawCardBox(
    ctx,
    x,
    y,
    w,
    h,
    compact ? 26 : 30,
    '#121216',
    `rgba(${accentRgb}, 0.35)`,
    2,
  );

  const padX = compact ? 32 : 40;
  const qrSize = compact ? 136 : 168;
  const qrX = x + w - padX - qrSize;
  const qrY = y + (compact ? 18 : 24);
  const textMaxW = options.showQrCode ? qrX - (x + padX) - 24 : w - padX * 2;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${compact ? 15 : 18}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#FF4D5A';
  ctx.fillText('START YOUR STREAK ON', x + padX, y + (compact ? 24 : 30));

  ctx.font = `700 ${compact ? 34 : 42}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Habit Sparta', x + padX, y + (compact ? 48 : 58));

  ctx.font = `500 ${compact ? 19 : 22}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A1A1AA';
  ctx.fillText(
    truncateText(ctx, 'Free · Local-first · Offline PWA · Zero sign-up', textMaxW),
    x + padX,
    y + (compact ? 94 : 112),
  );

  const cleanUrl = truncateText(ctx, options.displayUrl, textMaxW - 36);
  ctx.font = `600 ${compact ? 19 : 22}px ${FONT_FAMILY}`;
  const urlPillW = Math.min(textMaxW, ctx.measureText(cleanUrl).width + 36);
  const urlPillH = compact ? 42 : 48;
  const urlPillY = y + h - (compact ? 22 : 28) - urlPillH;
  drawCardBox(
    ctx,
    x + padX,
    urlPillY,
    urlPillW,
    urlPillH,
    14,
    '#1A1A21',
    'rgba(255, 255, 255, 0.1)',
    1.5,
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(cleanUrl, x + padX + 18, urlPillY + urlPillH / 2 + 1);

  if (options.showQrCode) {
    drawQrBox(ctx, options.inviteUrl, qrX, qrY, qrSize, qrY + qrSize + (compact ? 10 : 12));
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
        suffix: payload.stats.primaryStreak === 1 ? 'day' : 'days',
        icon: 'flame',
        iconColor: accentHex,
      },
      {
        label: 'BEST STREAK',
        value: `${payload.stats.bestStreak}`,
        suffix: payload.stats.bestStreak === 1 ? 'day' : 'days',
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
      suffix: payload.stats.primaryStreak === 1 ? 'day' : 'days',
      icon: 'flame',
      iconColor: '#FF4D5A',
    },
    {
      label: '30D CONSISTENCY',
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
  const height = 1920;
  const padX = 64;
  const contentW = CARD_WIDTH - padX * 2;
  const accent = getHabitColor(payload.habit?.color ?? 'crimson');

  drawBackground(ctx, CARD_WIDTH, height, accent.rgb);
  drawBrandHeader(ctx, payload, padX, 118, contentW, false);

  // Subject hero
  if (payload.scope === 'habit' && payload.habit) {
    const iconBoxSize = 94;
    drawCardBox(
      ctx,
      padX,
      236,
      iconBoxSize,
      iconBoxSize,
      24,
      `rgba(${accent.rgb}, 0.16)`,
      `rgba(${accent.rgb}, 0.42)`,
      2,
    );
    drawCanvasIcon(ctx, payload.habit.icon, padX + 22, 236 + 22, 50, accent.hex, 2.2);

    const textX = padX + iconBoxSize + 24;
    const textW = contentW - iconBoxSize - 24;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 46px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(truncateText(ctx, payload.habit.name, textW), textX, 242);

    const targetSummary =
      payload.habit.target.kind === 'numeric'
        ? `${formatCompactNumber(payload.habit.target.target)} ${payload.habit.target.unit}`
        : 'Daily Check-in';
    const subline = `${formatScheduleLabel(payload.habit.schedule)} · ${targetSummary}`;
    ctx.font = `500 25px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(truncateText(ctx, subline, textW), textX, 300);
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 48px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    const headline = payload.displayName
      ? `${payload.displayName}'s Consistency`
      : 'Consistency Snapshot';
    ctx.fillText(truncateText(ctx, headline, contentW), padX, 240);

    ctx.font = `500 26px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(`Combined habit consistency across ${payload.weeks} weeks`, padX, 304);
  }

  // 2x2 Stat Grid
  const tiles = getStatTilesForPayload(payload, accent.hex);
  const tileGap = 22;
  const tileW = (contentW - tileGap) / 2;
  const tileH = 136;
  tiles.forEach((tile, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    drawStatTile(ctx, {
      x: padX + col * (tileW + tileGap),
      y: 382 + row * (tileH + tileGap),
      w: tileW,
      h: tileH,
      ...tile,
      compact: false,
    });
  });

  // Heatmap Card
  drawHeatmapCard(ctx, payload, accent.rgb, {
    x: padX,
    y: 706,
    w: contentW,
    h: 492,
    compact: false,
  });

  // Middle Badges / Highlights Section
  if (payload.scope === 'habit') {
    ctx.font = `700 20px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('MILESTONE BADGES', padX, 1236);

    const badgeGap = 18;
    const badgeW = (contentW - badgeGap * 2) / 3;
    const badgeH = 104;
    MILESTONES.forEach((m, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const bx = padX + col * (badgeW + badgeGap);
      const by = 1274 + row * (badgeH + badgeGap);
      const unlocked = payload.stats.bestStreak >= m.days;

      drawCardBox(
        ctx,
        bx,
        by,
        badgeW,
        badgeH,
        22,
        unlocked ? `rgba(${accent.rgb}, 0.14)` : '#121216',
        unlocked ? `rgba(${accent.rgb}, 0.45)` : 'rgba(255, 255, 255, 0.08)',
        2,
      );

      drawCanvasIcon(
        ctx,
        'award',
        bx + 20,
        by + 20,
        26,
        unlocked ? accent.hex : '#52525B',
        2.2,
      );
      ctx.font = `700 20px ${FONT_FAMILY}`;
      ctx.fillStyle = unlocked ? accent.hex : '#71717A';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`${m.days}d`, bx + badgeW - 20, by + 22);

      ctx.font = `600 21px ${FONT_FAMILY}`;
      ctx.fillStyle = unlocked ? '#FFFFFF' : '#71717A';
      ctx.textAlign = 'left';
      ctx.fillText(truncateText(ctx, m.title, badgeW - 40), bx + 20, by + 60);
    });
  } else if (payload.highlights && payload.highlights.length > 0) {
    ctx.font = `700 20px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('ACTIVE HABIT HIGHLIGHTS', padX, 1236);

    const chipGap = 18;
    const chipW = (contentW - chipGap) / 2;
    const chipH = 104;
    payload.highlights.slice(0, 4).forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = padX + col * (chipW + chipGap);
      const cy = 1274 + row * (chipH + chipGap);
      const itemColor = getHabitColor(item.color);

      drawCardBox(ctx, cx, cy, chipW, chipH, 22, '#121216', 'rgba(255, 255, 255, 0.08)', 2);
      drawCardBox(ctx, cx + 22, cy + 38, 16, 28, 8, itemColor.hex);

      ctx.font = `600 24px ${FONT_FAMILY}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, item.name, chipW - 140), cx + 52, cy + chipH / 2);

      ctx.font = `700 24px ${FONT_FAMILY}`;
      ctx.fillStyle = itemColor.hex;
      ctx.textAlign = 'right';
      ctx.fillText(`${item.currentStreak}d`, cx + chipW - 24, cy + chipH / 2);
    });
  } else {
    drawCardBox(ctx, padX, 1248, contentW, 232, 28, '#121216', 'rgba(255, 255, 255, 0.08)', 2);
    ctx.font = `700 20px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('ALL-TIME BEST STREAK', padX + 36, 1286);

    ctx.font = `700 62px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(
      `${payload.stats.bestStreak} ${payload.stats.bestStreak === 1 ? 'day' : 'days'}`,
      padX + 36,
      1326,
    );

    ctx.font = `500 23px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(
      'Private by default · Built day by day with zero tracking noise.',
      padX + 36,
      1418,
    );
  }

  // Branded App Intro Footer (above WhatsApp Status reply bar)
  drawFooterBanner(ctx, options, accent.rgb, {
    x: padX,
    y: 1546,
    w: contentW,
    h: 244,
    compact: false,
  });
}

function drawSquareLayout(
  ctx: CanvasRenderingContext2D,
  payload: ShareSnapshotPayload,
  options: ShareCardRenderOptions,
): void {
  const height = 1080;
  const padX = 52;
  const contentW = CARD_WIDTH - padX * 2;
  const accent = getHabitColor(payload.habit?.color ?? 'crimson');

  drawBackground(ctx, CARD_WIDTH, height, accent.rgb);
  drawBrandHeader(ctx, payload, padX, 42, contentW, true);

  // Compact Subject Row
  if (payload.scope === 'habit' && payload.habit) {
    const iconSize = 68;
    drawCardBox(
      ctx,
      padX,
      118,
      iconSize,
      iconSize,
      18,
      `rgba(${accent.rgb}, 0.16)`,
      `rgba(${accent.rgb}, 0.42)`,
      2,
    );
    drawCanvasIcon(ctx, payload.habit.icon, padX + 16, 118 + 16, 36, accent.hex, 2.2);

    const textX = padX + iconSize + 18;
    const textW = contentW - iconSize - 18;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 36px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(truncateText(ctx, payload.habit.name, textW), textX, 120);

    const targetSummary =
      payload.habit.target.kind === 'numeric'
        ? `${formatCompactNumber(payload.habit.target.target)} ${payload.habit.target.unit}`
        : 'Daily Check-in';
    ctx.font = `500 21px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(
      truncateText(ctx, `${formatScheduleLabel(payload.habit.schedule)} · ${targetSummary}`, textW),
      textX,
      163,
    );
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 38px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    const headline = payload.displayName
      ? `${payload.displayName}'s Consistency`
      : 'Consistency Snapshot';
    ctx.fillText(truncateText(ctx, headline, contentW), padX, 118);

    ctx.font = `500 22px ${FONT_FAMILY}`;
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(`Combined habit consistency across ${payload.weeks} weeks`, padX, 165);
  }

  // 4-Column Stat Strip
  const tiles = getStatTilesForPayload(payload, accent.hex);
  const gap = 16;
  const tileW = (contentW - gap * 3) / 4;
  tiles.forEach((tile, idx) => {
    drawStatTile(ctx, {
      x: padX + idx * (tileW + gap),
      y: 214,
      w: tileW,
      h: 112,
      ...tile,
      compact: true,
    });
  });

  // Heatmap Card
  drawHeatmapCard(ctx, payload, accent.rgb, {
    x: padX,
    y: 344,
    w: contentW,
    h: 382,
    compact: true,
  });

  // Compact Milestone / Highlight Strip
  if (payload.scope === 'habit') {
    const pillGap = 12;
    const pillW = (contentW - pillGap * 5) / 6;
    MILESTONES.forEach((m, idx) => {
      const px = padX + idx * (pillW + pillGap);
      const py = 744;
      const unlocked = payload.stats.bestStreak >= m.days;
      drawCardBox(
        ctx,
        px,
        py,
        pillW,
        62,
        16,
        unlocked ? `rgba(${accent.rgb}, 0.14)` : '#121216',
        unlocked ? `rgba(${accent.rgb}, 0.45)` : 'rgba(255, 255, 255, 0.08)',
        1.5,
      );
      ctx.font = `700 17px ${FONT_FAMILY}`;
      ctx.fillStyle = unlocked ? accent.hex : '#71717A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${m.days}d`, px + pillW / 2, py + 11);

      ctx.font = `600 14px ${FONT_FAMILY}`;
      ctx.fillStyle = unlocked ? '#FFFFFF' : '#71717A';
      ctx.fillText(truncateText(ctx, m.title, pillW - 14), px + pillW / 2, py + 34);
    });
  } else if (payload.highlights && payload.highlights.length > 0) {
    const items = payload.highlights.slice(0, 4);
    const chipGap = 14;
    const chipW = (contentW - chipGap * (items.length - 1)) / items.length;
    items.forEach((item, idx) => {
      const cx = padX + idx * (chipW + chipGap);
      const cy = 744;
      const itemColor = getHabitColor(item.color);
      drawCardBox(ctx, cx, cy, chipW, 62, 16, '#121216', 'rgba(255, 255, 255, 0.08)', 1.5);
      drawCardBox(ctx, cx + 14, cy + 20, 8, 22, 4, itemColor.hex);

      ctx.font = `600 17px ${FONT_FAMILY}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, item.name, chipW - 84), cx + 30, cy + 31);

      ctx.font = `700 17px ${FONT_FAMILY}`;
      ctx.fillStyle = itemColor.hex;
      ctx.textAlign = 'right';
      ctx.fillText(`${item.currentStreak}d`, cx + chipW - 14, cy + 31);
    });
  } else {
    drawCardBox(ctx, padX, 744, contentW, 62, 16, '#121216', 'rgba(255, 255, 255, 0.08)', 1.5);
    ctx.font = `600 19px ${FONT_FAMILY}`;
    ctx.fillStyle = '#D4D4D8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `Best Streak: ${payload.stats.bestStreak}d · ${payload.stats.badgesUnlocked} Badges Earned · 100% Local & Private`,
      padX + contentW / 2,
      775,
    );
  }

  // Footer
  drawFooterBanner(ctx, options, accent.rgb, {
    x: padX,
    y: 826,
    w: contentW,
    h: 204,
    compact: true,
  });
}

export function getShareCardDimensions(aspectRatio: ShareCardRenderOptions['aspectRatio']): {
  width: number;
  height: number;
} {
  return aspectRatio === 'status'
    ? { width: CARD_WIDTH, height: 1920 }
    : { width: CARD_WIDTH, height: 1080 };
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
