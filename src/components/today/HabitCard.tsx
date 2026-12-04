import { useEffect, useState, type CSSProperties } from 'react';
import { Check, ChevronDown, ChevronUp, Flame, Minus, Plus } from 'lucide-react';
import {
  formatScheduleLabel,
  getCompletionRatio,
  isHabitCompletedOn,
  type HabitStats,
} from '../../domain/streaks';
import type { Habit, HabitLogEntry } from '../../types/habit';
import { getHabitColor } from '../../utils/colors';
import { HabitIcon } from '../../utils/icons';
import {
  formatCompactNumber,
  formatExactNumber,
  getSliderStep,
} from '../../utils/numbers';

interface HabitCardProps {
  habit: Habit;
  entry?: HabitLogEntry;
  stats: HabitStats;
  isScheduled: boolean;
  onToggleBoolean: () => void;
  onIncrementNumeric: (delta: number) => void;
  onSetNumericValue: (value: number) => void;
  onOpenDetails: () => void;
}

export function HabitCard({
  habit,
  entry,
  stats,
  isScheduled,
  onToggleBoolean,
  onIncrementNumeric,
  onSetNumericValue,
  onOpenDetails,
}: HabitCardProps) {
  const color = getHabitColor(habit.color);
  const ratio = getCompletionRatio(habit, entry);
  const completed = isHabitCompletedOn(habit, entry);
  const currentValue = entry?.value ?? 0;

  const [trayOpen, setTrayOpen] = useState(false);
  const [draftInput, setDraftInput] = useState(() => String(currentValue));

  useEffect(() => {
    setDraftInput(String(currentValue));
  }, [currentValue]);

  const numericTarget = habit.target.kind === 'numeric' ? habit.target : null;
  const sliderMax = numericTarget ? Math.max(numericTarget.target, currentValue) : 1;
  const sliderStep = numericTarget
    ? getSliderStep(numericTarget.target, numericTarget.step)
    : 1;

  const commitDraftInput = () => {
    const trimmed = draftInput.trim();
    if (trimmed === '') {
      onSetNumericValue(0);
      setDraftInput('0');
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(0, parsed);
      onSetNumericValue(clamped);
      setDraftInput(String(clamped));
    } else {
      setDraftInput(String(currentValue));
    }
  };

  const handleDraftChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^0-9]/g, '');
    setDraftInput(digitsOnly);
    if (digitsOnly !== '') {
      const parsed = Number.parseInt(digitsOnly, 10);
      if (!Number.isNaN(parsed)) {
        onSetNumericValue(parsed);
      }
    }
  };

  const cardStyle = {
    '--habit-accent': color.hex,
    borderColor: completed ? `rgba(${color.rgb}, 0.35)` : 'rgba(255, 255, 255, 0.08)',
  } as CSSProperties;

  return (
    <article
      style={cardStyle}
      className="relative overflow-hidden rounded-2xl border bg-[#121216] transition-colors"
    >
      {/* Left accent indicator */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1 transition-opacity"
        style={{
          backgroundColor: color.hex,
          opacity: completed ? 1 : 0.32,
        }}
      />

      <div className="flex items-center justify-between gap-3 py-3.5 pl-4 pr-3.5">
        {/* Tappable body opens Habit Detail Sheet */}
        <button
          type="button"
          onClick={onOpenDetails}
          className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none group"
        >
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors"
            style={{
              backgroundColor: completed
                ? `rgba(${color.rgb}, 0.2)`
                : `rgba(${color.rgb}, 0.11)`,
              color: color.hex,
            }}
          >
            <HabitIcon icon={habit.icon} className="h-5 w-5" color={color.hex} />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-semibold text-white group-hover:text-zinc-200">
              {habit.name}
            </h3>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
              {numericTarget ? (
                <span className="tabular-nums text-zinc-300">
                  {formatExactNumber(currentValue)} / {formatExactNumber(numericTarget.target)}{' '}
                  {numericTarget.unit}
                </span>
              ) : (
                <span>{formatScheduleLabel(habit.schedule)}</span>
              )}
              {stats.currentStreak > 0 && (
                <span
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.2 text-[11px] font-semibold tabular-nums"
                  style={{
                    backgroundColor: `rgba(${color.rgb}, 0.14)`,
                    color: color.hex,
                  }}
                >
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  {stats.currentStreak}d
                </span>
              )}
              {!isScheduled && (
                <span className="rounded bg-white/[0.06] px-1.5 py-0.2 text-[10px] font-medium text-zinc-400">
                  Off-day{completed ? ' bonus' : ''}
                </span>
              )}
            </div>
          </div>
        </button>

        {/* Unified Right Action Zone */}
        <div className="shrink-0">
          {habit.target.kind === 'boolean' ? (
            <button
              type="button"
              onClick={onToggleBoolean}
              aria-label={
                completed
                  ? `Mark ${habit.name} incomplete`
                  : `Mark ${habit.name} complete`
              }
              aria-pressed={completed}
              style={
                completed
                  ? {
                      backgroundColor: color.hex,
                      borderColor: color.hex,
                    }
                  : undefined
              }
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-all active:scale-95 ${
                completed
                  ? 'animate-pop-check text-zinc-950 shadow-lg'
                  : 'border-white/15 bg-white/[0.03] text-zinc-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <Check
                className={`h-5 w-5 stroke-[2.75] transition-opacity ${
                  completed ? 'opacity-100' : 'opacity-35'
                }`}
                aria-hidden="true"
              />
            </button>
          ) : (
            numericTarget && (
              <div className="flex items-center rounded-xl border border-white/10 bg-[#1A1A21] p-0.5">
                <button
                  type="button"
                  disabled={currentValue <= 0}
                  onClick={() => onIncrementNumeric(-numericTarget.step)}
                  aria-label={`Decrease ${habit.name} by ${numericTarget.step}`}
                  className="flex h-10 w-8 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/[0.08] disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setTrayOpen((o) => !o)}
                  aria-expanded={trayOpen}
                  aria-label={`Open quick input for ${habit.name}`}
                  className="flex h-10 min-w-[3.1rem] items-center justify-center gap-0.5 rounded-lg px-1.5 text-xs font-semibold tabular-nums text-white hover:bg-white/[0.06] transition-colors"
                >
                  <span style={completed ? { color: color.hex } : undefined}>
                    {formatCompactNumber(currentValue)}
                  </span>
                  {trayOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onIncrementNumeric(numericTarget.step)}
                  aria-label={`Increase ${habit.name} by ${numericTarget.step}`}
                  style={
                    completed
                      ? { backgroundColor: `rgba(${color.rgb}, 0.22)`, color: color.hex }
                      : undefined
                  }
                  className="flex h-10 w-8 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/[0.1] active:scale-95 transition-all"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          )}
        </div>
      </div>

      {/* Expandable Precision Numeric Tray (Slider + Type Value + Incrementer) */}
      {numericTarget && trayOpen && (
        <div className="border-t border-white/8 bg-[#16161C] px-4 py-3.5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-400 tabular-nums">
              Progress: <strong className="text-white">{Math.round(ratio * 100)}%</strong>{' '}
              ({formatExactNumber(currentValue)} / {formatExactNumber(numericTarget.target)}{' '}
              {numericTarget.unit})
            </span>
            <button
              type="button"
              onClick={() => setTrayOpen(false)}
              className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-400 hover:bg-white/[0.08] hover:text-white"
            >
              Done
            </button>
          </div>

          <input
            type="range"
            min={0}
            max={sliderMax}
            step={sliderStep}
            value={currentValue}
            aria-label={`${habit.name} slider`}
            onChange={(e) => onSetNumericValue(Number(e.target.value))}
            className="sparta-slider w-full cursor-pointer"
            style={{
              background: `linear-gradient(to right, ${color.hex} ${Math.min(
                100,
                (currentValue / sliderMax) * 100,
              )}%, rgba(255,255,255,0.12) ${Math.min(
                100,
                (currentValue / sliderMax) * 100,
              )}%)`,
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label={`${habit.name} exact value`}
                value={draftInput}
                onChange={(e) => handleDraftChange(e.target.value)}
                onBlur={commitDraftInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitDraftInput();
                    setTrayOpen(false);
                  }
                }}
                className="h-9 w-24 rounded-xl border border-white/12 bg-[#0E0E12] px-3 text-sm font-semibold tabular-nums text-white focus:border-white/35 focus:outline-none"
              />
              <span className="text-xs text-zinc-400">{numericTarget.unit}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentValue <= 0}
                onClick={() => onIncrementNumeric(-numericTarget.step)}
                className="h-9 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-xs font-semibold tabular-nums text-zinc-300 hover:bg-white/[0.1] disabled:opacity-35"
              >
                -{formatCompactNumber(numericTarget.step)}
              </button>
              <button
                type="button"
                onClick={() => onIncrementNumeric(numericTarget.step)}
                className="h-9 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-xs font-semibold tabular-nums text-zinc-200 hover:bg-white/[0.1]"
              >
                +{formatCompactNumber(numericTarget.step)}
              </button>
              {currentValue < numericTarget.target ? (
                <button
                  type="button"
                  onClick={() => onSetNumericValue(numericTarget.target)}
                  style={{
                    backgroundColor: `rgba(${color.rgb}, 0.18)`,
                    borderColor: `rgba(${color.rgb}, 0.4)`,
                    color: color.hex,
                  }}
                  className="h-9 rounded-xl border px-3 text-xs font-semibold tabular-nums hover:opacity-90"
                >
                  Hit {formatCompactNumber(numericTarget.target)}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onSetNumericValue(0)}
                  className="h-9 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 text-xs font-medium text-zinc-400 hover:text-white"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unified bottom progress bar across all cards */}
      <div className="h-[3px] w-full bg-white/[0.05]">
        <div
          className="h-full transition-[width] duration-300 ease-out"
          style={{
            width: `${Math.round(ratio * 100)}%`,
            backgroundColor: color.hex,
          }}
        />
      </div>
    </article>
  );
}
