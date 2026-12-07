import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { isHabitActiveOn, isHabitCompletedOn, isHabitScheduledOn } from '../../domain/streaks';
import { makeLogKey, type DateKey, type Habit, type HabitLogEntry } from '../../types/habit';
import { WEEKDAY_LETTER, addDays, diffDays, formatDisplayDate, parseDateKey } from '../../utils/dates';

interface DateStripProps {
  todayKey: DateKey;
  selectedDate: DateKey;
  onSelectDate: (date: DateKey) => void;
  habits: Habit[];
  logs: Record<string, HabitLogEntry>;
}

export function DateStrip({
  todayKey,
  selectedDate,
  onSelectDate,
  habits,
  logs,
}: DateStripProps) {
  const [paging, setPaging] = useState<{ forSelectedDate: DateKey; offsetWeeks: number }>({
    forSelectedDate: selectedDate,
    offsetWeeks: 0,
  });

  // Follow external date jumps (e.g. header "Today") without an extra effect render.
  const windowOffsetWeeks =
    paging.forSelectedDate === selectedDate
      ? paging.offsetWeeks
      : -Math.floor(Math.max(0, diffDays(selectedDate, todayKey)) / 7);

  const windowEnd = useMemo(
    () => addDays(todayKey, windowOffsetWeeks * 7),
    [todayKey, windowOffsetWeeks],
  );

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(windowEnd, i - 6));
  }, [windowEnd]);

  const canGoForward = windowEnd < todayKey;

  return (
    <section aria-label="Date selector" className="rounded-2xl border border-white/8 bg-[#121216] p-3">
      <div className="mb-2.5 flex items-center justify-between px-1">
        <span className="text-sm font-semibold text-white">
          {formatDisplayDate(selectedDate, todayKey)}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setPaging({ forSelectedDate: selectedDate, offsetWeeks: windowOffsetWeeks - 1 })
            }
            aria-label="Previous 7 days"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/8 bg-white/[0.03] text-zinc-400 hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={() =>
              setPaging({
                forSelectedDate: selectedDate,
                offsetWeeks: Math.min(0, windowOffsetWeeks + 1),
              })
            }
            aria-label="Next 7 days"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/8 bg-white/[0.03] text-zinc-400 hover:bg-white/[0.08] hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {days.map((dateKey) => {
          const parsed = parseDateKey(dateKey);
          const weekdayLetter = WEEKDAY_LETTER[parsed.getDay()];
          const dayNum = parsed.getDate();
          const isSelected = dateKey === selectedDate;
          const isToday = dateKey === todayKey;

          const scheduled = habits.filter(
            (h) =>
              isHabitActiveOn(h, dateKey, logs[makeLogKey(h.id, dateKey)]) &&
              isHabitScheduledOn(h, dateKey),
          );
          const completedCount = scheduled.filter((h) =>
            isHabitCompletedOn(h, logs[makeLogKey(h.id, dateKey)]),
          ).length;

          const allDone = scheduled.length > 0 && completedCount === scheduled.length;
          const someDone = completedCount > 0 && !allDone;

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => onSelectDate(dateKey)}
              aria-label={dateKey}
              aria-pressed={isSelected}
              className={`flex flex-col items-center justify-center rounded-xl py-2 transition-all ${
                isSelected
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : isToday
                    ? 'border border-[#FF4D5A]/45 bg-[#1A1A21] text-white hover:bg-white/[0.08]'
                    : 'bg-[#18181E]/70 text-zinc-400 hover:bg-white/[0.07] hover:text-zinc-200'
              }`}
            >
              <span
                className={`text-[10px] font-medium uppercase ${
                  isSelected ? 'text-zinc-600' : 'text-zinc-500'
                }`}
              >
                {weekdayLetter}
              </span>
              <span className="mt-0.5 text-sm font-semibold tabular-nums">
                {dayNum}
              </span>
              <span className="mt-1 h-1.5 w-1.5 rounded-full" style={{
                backgroundColor: allDone
                  ? isSelected
                    ? '#059669'
                    : '#10B981'
                  : someDone
                    ? isSelected
                      ? '#D97706'
                      : '#F59E0B'
                    : 'transparent',
              }} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
