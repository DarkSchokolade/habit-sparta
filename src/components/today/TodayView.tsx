import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Pause, Play, Plus, Sparkles } from 'lucide-react';
import {
  calculateHabitStats,
  formatScheduleLabel,
  isHabitCompletedOn,
  isHabitScheduledOn,
} from '../../domain/streaks';
import { useHabits } from '../../state/HabitContext';
import { makeLogKey } from '../../types/habit';
import { getHabitColor } from '../../utils/colors';
import { formatCompactNumber } from '../../utils/numbers';
import { SPARTAN_STARTER_PACK_IDS, STARTER_PRESETS } from '../../utils/presets';
import { HabitIcon } from '../common/HabitIcon';
import { DailyProgressCard } from './DailyProgressCard';
import { DateStrip } from './DateStrip';
import { HabitCard } from './HabitCard';

export function TodayView() {
  const {
    habits,
    activeHabits,
    pausedHabits,
    logs,
    todayKey,
    selectedDate,
    setSelectedDate,
    openCreateModal,
    setSelectedHabitId,
    setActiveTab,
    toggleBooleanHabit,
    incrementNumericHabit,
    setNumericHabitValue,
    resumeHabit,
    applyPresetHabits,
  } = useHabits();

  const [showOffDayHabits, setShowOffDayHabits] = useState(false);

  const statsMap = useMemo(() => {
    return new Map(
      activeHabits.map((h) => [h.id, calculateHabitStats(h, logs, todayKey)]),
    );
  }, [activeHabits, logs, todayKey]);

  const scheduledHabits = useMemo(
    () => activeHabits.filter((h) => isHabitScheduledOn(h, selectedDate)),
    [activeHabits, selectedDate],
  );

  const offDayHabits = useMemo(
    () => activeHabits.filter((h) => !isHabitScheduledOn(h, selectedDate)),
    [activeHabits, selectedDate],
  );

  const completedScheduledCount = useMemo(
    () =>
      scheduledHabits.filter((h) =>
        isHabitCompletedOn(h, logs[makeLogKey(h.id, selectedDate)]),
      ).length,
    [logs, scheduledHabits, selectedDate],
  );

  const activeStreakCount = useMemo(
    () =>
      Array.from(statsMap.values()).filter((s) => s.currentStreak > 0).length,
    [statsMap],
  );

  if (activeHabits.length === 0 && pausedHabits.length > 0) {
    return (
      <div className="space-y-4">
        <section className="rounded-3xl border border-white/10 bg-[#121216] p-6 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30">
            <Pause className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-white">
            All habits are paused
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
            Your check-ins, heatmaps, and milestone badges are safely preserved.
            Resume any habit below or inspect full history in Progress.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-xs font-semibold text-zinc-950 shadow-sm hover:bg-zinc-200 transition-colors"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              Create Habit
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('progress')}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] px-4 text-xs font-semibold text-zinc-200 hover:bg-white/[0.1] transition-colors"
            >
              View Progress
            </button>
          </div>
        </section>

        <section
          aria-label="Paused habits"
          className="rounded-3xl border border-white/8 bg-[#121216] p-4 space-y-2.5"
        >
          <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Paused Habits ({pausedHabits.length})
          </h3>
          <div className="space-y-2">
            {pausedHabits.map((habit) => {
              const color = getHabitColor(habit.color);
              return (
                <div
                  key={habit.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#18181E] p-3"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedHabitId(habit.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left group"
                  >
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `rgba(${color.rgb}, 0.14)`,
                        color: color.hex,
                      }}
                    >
                      <HabitIcon icon={habit.icon} className="h-4.5 w-4.5" color={color.hex} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white group-hover:text-zinc-200">
                        {habit.name}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        {formatScheduleLabel(habit.schedule)}
                        {habit.target.kind === 'numeric'
                          ? ` · ${formatCompactNumber(habit.target.target)} ${habit.target.unit}`
                          : ''}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => resumeHabit(habit.id)}
                    aria-label={`Resume ${habit.name}`}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Resume
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  if (activeHabits.length === 0) {
    const starterPack = STARTER_PRESETS.filter((p) =>
      (SPARTAN_STARTER_PACK_IDS as readonly string[]).includes(p.id),
    );

    return (
      <div className="space-y-5">
        <section className="rounded-3xl border border-white/10 bg-[#121216] p-6 text-center shadow-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF4D5A]/25 to-[#F59E0B]/20 text-[#FF4D5A] ring-1 ring-[#FF4D5A]/30">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-white">
            Create Your First Habit
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
            Track daily check-ins, custom weekdays like Mon/Wed/Fri, or numeric
            goals up to 10k+ steps — saved privately on your device.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-white px-5 text-sm font-semibold text-zinc-950 shadow-sm hover:bg-zinc-200 active:scale-[0.98] transition-all"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            Create Custom Habit
          </button>
        </section>

        <section
          aria-label="Starter presets"
          className="rounded-3xl border border-white/8 bg-[#121216] p-4"
        >
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <div>
              <h3 className="text-sm font-semibold text-white">
                1-Tap Starter Presets
              </h3>
              <p className="text-xs text-zinc-400">
                Add one individually or load a balanced routine in one tap.
              </p>
            </div>
            <button
              type="button"
              onClick={() => applyPresetHabits(starterPack)}
              className="shrink-0 rounded-xl border border-[#FF4D5A]/35 bg-[#FF4D5A]/15 px-3 py-2 text-xs font-semibold text-[#FF6B76] hover:bg-[#FF4D5A]/25 transition-colors"
            >
              Load Pack ({starterPack.length})
            </button>
          </div>

          <div className="space-y-2">
            {STARTER_PRESETS.map((preset) => {
              const color = getHabitColor(preset.draft.color);
              const goalLabel =
                preset.draft.target.kind === 'numeric'
                  ? `${formatCompactNumber(preset.draft.target.target)} ${preset.draft.target.unit}`
                  : formatScheduleLabel(preset.draft.schedule);

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPresetHabits([preset])}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#18181E] p-3 text-left hover:border-white/18 hover:bg-[#1E1E26] transition-all"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `rgba(${color.rgb}, 0.14)`,
                        color: color.hex,
                      }}
                    >
                      <HabitIcon icon={preset.draft.icon} className="h-4.5 w-4.5" color={color.hex} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {preset.draft.name}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        {goalLabel} · {preset.tagline}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-200">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <DateStrip
        todayKey={todayKey}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        habits={habits}
        logs={logs}
      />

      <DailyProgressCard
        completedCount={completedScheduledCount}
        totalScheduled={scheduledHabits.length}
        activeStreakCount={activeStreakCount}
        isToday={selectedDate === todayKey}
      />

      <section aria-label="Scheduled habits" className="space-y-2.5">
        {scheduledHabits.map((habit) => (
          <HabitCard
            key={habit.id}
            habit={habit}
            entry={logs[makeLogKey(habit.id, selectedDate)]}
            stats={statsMap.get(habit.id)!}
            isScheduled={true}
            onToggleBoolean={() => toggleBooleanHabit(habit.id, selectedDate)}
            onIncrementNumeric={(delta) =>
              incrementNumericHabit(habit.id, delta, selectedDate)
            }
            onSetNumericValue={(val) =>
              setNumericHabitValue(habit.id, val, selectedDate)
            }
            onOpenDetails={() => setSelectedHabitId(habit.id)}
          />
        ))}
      </section>

      {offDayHabits.length > 0 && (
        <section className="pt-1">
          <button
            type="button"
            onClick={() => setShowOffDayHabits((s) => !s)}
            className="flex w-full items-center justify-between rounded-xl border border-white/6 bg-white/[0.02] px-3.5 py-2.5 text-xs font-medium text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200 transition-colors"
          >
            <span>Off-day habits ({offDayHabits.length})</span>
            {showOffDayHabits ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>

          {showOffDayHabits && (
            <div className="mt-2.5 space-y-2.5">
              {offDayHabits.map((habit) => (
                <HabitCard
                  key={habit.id}
                  habit={habit}
                  entry={logs[makeLogKey(habit.id, selectedDate)]}
                  stats={statsMap.get(habit.id)!}
                  isScheduled={false}
                  onToggleBoolean={() => toggleBooleanHabit(habit.id, selectedDate)}
                  onIncrementNumeric={(delta) =>
                    incrementNumericHabit(habit.id, delta, selectedDate)
                  }
                  onSetNumericValue={(val) =>
                    setNumericHabitValue(habit.id, val, selectedDate)
                  }
                  onOpenDetails={() => setSelectedHabitId(habit.id)}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
