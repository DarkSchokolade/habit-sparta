import { useEffect, useMemo, useRef, useState } from 'react';
import type { HeatmapCell, HeatmapWeek } from '../../domain/heatmap';
import { getHabitColor, getHeatmapCellColor } from '../../utils/colors';
import { formatFullDate } from '../../utils/dates';
import { formatExactNumber } from '../../utils/numbers';
import type { DateKey, HabitColorId } from '../../types/habit';

interface ConsistencyHeatmapProps {
  weeks: HeatmapWeek[];
  colorId: HabitColorId;
  mode: 'habit' | 'overall';
  unitLabel?: string;
  formatStatusOverride?: (cell: HeatmapCell) => string;
}

const ROW_LABELS = ['', 'M', '', 'W', '', 'F', ''];

export function ConsistencyHeatmap({
  weeks,
  colorId,
  mode,
  unitLabel = 'units',
  formatStatusOverride,
}: ConsistencyHeatmapProps) {
  const color = getHabitColor(colorId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [selectedDate, setSelectedDate] = useState<DateKey | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [weeks.length]);

  const selectedCell = useMemo(() => {
    if (selectedDate) {
      for (const week of weeks) {
        const match = week.cells.find((c) => c.date === selectedDate && !c.isFuture);
        if (match) return match;
      }
    }
    for (let w = weeks.length - 1; w >= 0; w--) {
      for (let d = weeks[w].cells.length - 1; d >= 0; d--) {
        const cell = weeks[w].cells[d];
        if (!cell.isFuture) return cell;
      }
    }
    return null;
  }, [selectedDate, weeks]);

  const formatCellStatus = (cell: HeatmapCell): string => {
    if (formatStatusOverride) return formatStatusOverride(cell);
    if (cell.isFuture) return 'Upcoming';
    if (cell.isBeforeCreation) return 'Before tracking started';
    if (mode === 'overall') {
      if (cell.isPaused) return 'All habits paused';
      if ((cell.scheduledCount ?? 0) === 0) {
        return cell.isBonus
          ? `${cell.completedCount ?? 1} bonus habit completed`
          : 'Rest day';
      }
      return `${cell.completedCount ?? 0} of ${cell.scheduledCount ?? 0} scheduled completed`;
    }
    if (cell.isPaused) return 'Paused';
    if (cell.target > 1) {
      const base = `${formatExactNumber(cell.value)} / ${formatExactNumber(cell.target)} ${unitLabel}`;
      return cell.isBonus ? `${base} (Bonus off-day)` : base;
    }
    if (cell.completed) {
      return cell.isBonus ? 'Completed (Bonus off-day)' : 'Completed';
    }
    return cell.scheduled ? 'Missed scheduled day' : 'Off-day';
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        {/* Weekday labels aligned to 7 rows */}
        <div className="mt-5 grid grid-rows-7 gap-[3px] text-[10px] font-medium text-zinc-500">
          {ROW_LABELS.map((lbl, idx) => (
            <span
              key={idx}
              className="flex h-3.5 w-3 items-center justify-center leading-none"
            >
              {lbl}
            </span>
          ))}
        </div>

        <div
          ref={scrollRef}
          className="no-scrollbar flex-1 overflow-x-auto pb-1"
        >
          <div className="inline-flex gap-[3px]">
            {weeks.map((week) => (
              <div key={week.startDate} className="flex flex-col gap-[3px]">
                <div className="h-4 text-[10px] font-medium text-zinc-500 leading-none">
                  {week.monthLabel ?? ''}
                </div>
                <div className="grid grid-rows-7 gap-[3px]">
                  {week.cells.map((cell) => {
                    const isSelected = selectedCell?.date === cell.date;
                    const bg = cell.isPaused
                      ? 'rgba(255, 255, 255, 0.025)'
                      : getHeatmapCellColor(
                          color.rgb,
                          cell.level,
                          cell.isFuture,
                        );
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        disabled={cell.isFuture}
                        onClick={() => setSelectedDate(cell.date)}
                        aria-label={`${formatFullDate(cell.date)}: ${formatCellStatus(cell)}`}
                        style={{ backgroundColor: bg }}
                        className={`h-3.5 w-3.5 rounded-[3px] transition-transform focus:outline-none ${
                          cell.isFuture
                            ? 'cursor-default opacity-40'
                            : cell.isPaused
                              ? 'cursor-pointer border border-dashed border-white/15 hover:scale-110'
                              : 'cursor-pointer hover:scale-110'
                        } ${isSelected ? 'ring-1.5 ring-white' : ''}`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Inline readout + intensity legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-2.5 text-xs">
        <div className="min-w-0 text-zinc-300">
          {selectedCell ? (
            <span>
              <strong className="font-semibold text-white">
                {formatFullDate(selectedCell.date)}
              </strong>
              {' · '}
              <span className="text-zinc-400">{formatCellStatus(selectedCell)}</span>
            </span>
          ) : (
            <span className="text-zinc-500">Tap any square to inspect</span>
          )}
        </div>

        <div className="flex items-center gap-1 text-[10px] text-zinc-500">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className="h-2.5 w-2.5 rounded-[2px]"
              style={{ backgroundColor: getHeatmapCellColor(color.rgb, lvl) }}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
