import { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Flame,
  Pause,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { buildOverallHeatmap } from '../../domain/heatmap';
import {
  calculateHabitStats,
  formatScheduleLabel,
  getUnlockedMilestones,
} from '../../domain/streaks';
import { useHabits } from '../../state/HabitContext';
import { getHabitColor } from '../../utils/colors';
import { HabitIcon } from '../common/HabitIcon';
import { ConsistencyHeatmap } from './ConsistencyHeatmap';

export function ProgressView() {
  const {
    habits,
    activeHabits,
    pausedHabits,
    logs,
    todayKey,
    setSelectedHabitId,
    setActiveTab,
    openCreateModal,
  } = useHabits();

  const [pausedCollapsed, setPausedCollapsed] = useState(false);

  const activeSummaries = useMemo(
    () =>
      activeHabits.map((habit) => ({
        habit,
        stats: calculateHabitStats(habit, logs, todayKey),
      })),
    [activeHabits, logs, todayKey],
  );

  const pausedSummaries = useMemo(
    () =>
      pausedHabits.map((habit) => ({
        habit,
        stats: calculateHabitStats(habit, logs, todayKey),
      })),
    [pausedHabits, logs, todayKey],
  );

  const overallWeeks = useMemo(
    () => buildOverallHeatmap(habits, logs, todayKey, 24),
    [habits, logs, todayKey],
  );

  const totals = useMemo(() => {
    let bestCurrent = 0;
    let bestEver = 0;
    let totalDone = 0;
    let totalBadges = 0;
    let adherenceSum = 0;
    let adherenceCount = 0;

    for (const { stats } of activeSummaries) {
      if (stats.currentStreak > bestCurrent) bestCurrent = stats.currentStreak;
    }

    for (const { stats } of [...activeSummaries, ...pausedSummaries]) {
      if (stats.bestStreak > bestEver) bestEver = stats.bestStreak;
      totalDone += stats.totalCompletions;
      totalBadges += getUnlockedMilestones(stats.bestStreak).length;
      if (stats.scheduledDays30d > 0) {
        adherenceSum += stats.adherence30d;
        adherenceCount += 1;
      }
    }

    return {
      bestCurrent,
      bestEver,
      totalDone,
      totalBadges,
      avgAdherence: adherenceCount > 0 ? Math.round(adherenceSum / adherenceCount) : 0,
    };
  }, [activeSummaries, pausedSummaries]);

  if (habits.length === 0) {
    return (
      <div className="rounded-3xl border border-white/10 bg-[#121216] p-6 text-center">
        <p className="text-base font-semibold text-white">No Progress Data Yet</p>
        <p className="mt-1.5 text-sm text-zinc-400">
          Add your first habit or load a starter preset to unlock streaks,
          milestone badges, and heatmaps.
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="h-10 rounded-xl border border-white/12 bg-white/[0.05] px-4 text-xs font-semibold text-zinc-200 hover:bg-white/[0.1]"
          >
            Browse Presets
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="h-10 rounded-xl bg-white px-4 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
          >
            Create Habit
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Stat Summary Grid */}
      <section aria-label="Overall progress stats" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl border border-white/8 bg-[#121216] p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Flame className="h-3.5 w-3.5 text-[#FF4D5A]" aria-hidden="true" />
            Top Active Streak
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">
            {totals.bestCurrent}
            <span className="ml-1 text-xs font-normal text-zinc-500">
              {totals.bestCurrent === 1 ? 'day' : 'days'}
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121216] p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            30d Consistency
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">
            {totals.avgAdherence}
            <span className="ml-0.5 text-xs font-normal text-zinc-500">%</span>
          </p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121216] p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            Total Check-ins
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">
            {totals.totalDone}
          </p>
        </div>

        <div className="rounded-2xl border border-white/8 bg-[#121216] p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Award className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            Badges Unlocked
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">
            {totals.totalBadges}
          </p>
        </div>
      </section>

      {/* Overall Consistency Heatmap */}
      <section
        aria-label="Overall consistency heatmap"
        className="rounded-2xl border border-white/8 bg-[#121216] p-4"
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Overall Consistency Heatmap
            </h2>
            <p className="text-xs text-zinc-400">
              Combined scheduled habit completion across the last 24 weeks
            </p>
          </div>
        </div>

        <ConsistencyHeatmap
          weeks={overallWeeks}
          colorId="crimson"
          mode="overall"
        />
      </section>

      {/* Per-Habit Breakdown */}
      {activeSummaries.length > 0 && (
        <section aria-label="Habit streaks and milestones" className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Habit Breakdown (Tap for Heatmap &amp; Badges)
            </h2>
          </div>

          {activeSummaries.map(({ habit, stats }) => {
            const color = getHabitColor(habit.color);
            const unlocked = getUnlockedMilestones(stats.bestStreak);

            return (
              <button
                key={habit.id}
                type="button"
                onClick={() => setSelectedHabitId(habit.id)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#121216] p-3.5 text-left hover:border-white/18 hover:bg-[#17171D] transition-all"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: `rgba(${color.rgb}, 0.14)`,
                      color: color.hex,
                    }}
                  >
                    <HabitIcon icon={habit.icon} className="h-5 w-5" color={color.hex} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {habit.name}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {formatScheduleLabel(habit.schedule)} · {stats.adherence30d}% 30d ·{' '}
                      {unlocked.length} badge{unlocked.length === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right tabular-nums">
                    <p
                      className="flex items-center justify-end gap-1 text-sm font-bold"
                      style={{ color: stats.currentStreak > 0 ? color.hex : '#A1A1AA' }}
                    >
                      <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                      {stats.currentStreak}d
                    </p>
                    <p className="flex items-center justify-end gap-1 text-[11px] text-zinc-500">
                      <Trophy className="h-3 w-3" aria-hidden="true" />
                      Best {stats.bestStreak}d
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* Paused Habits Breakdown (Preserved History) */}
      {pausedSummaries.length > 0 && (
        <section aria-label="Paused habit history" className="space-y-2.5">
          <button
            type="button"
            onClick={() => setPausedCollapsed((c) => !c)}
            aria-expanded={!pausedCollapsed}
            className="flex w-full items-center justify-between rounded-xl border border-white/6 bg-white/[0.02] px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200 transition-colors"
          >
            <span className="flex items-center gap-1.5">
              <Pause className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Paused Habits ({pausedSummaries.length})
            </span>
            {pausedCollapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {!pausedCollapsed && (
            <div className="space-y-2.5">
              {pausedSummaries.map(({ habit, stats }) => {
                const color = getHabitColor(habit.color);
                const unlocked = getUnlockedMilestones(stats.bestStreak);

                return (
                  <button
                    key={habit.id}
                    type="button"
                    onClick={() => setSelectedHabitId(habit.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#121216]/85 p-3.5 text-left hover:border-white/18 hover:bg-[#17171D] transition-all"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl opacity-80"
                        style={{
                          backgroundColor: `rgba(${color.rgb}, 0.14)`,
                          color: color.hex,
                        }}
                      >
                        <HabitIcon icon={habit.icon} className="h-5 w-5" color={color.hex} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-200">
                            {habit.name}
                          </p>
                          <span className="shrink-0 rounded-md border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                            Paused
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          {formatScheduleLabel(habit.schedule)} · {stats.totalCompletions} done ·{' '}
                          {unlocked.length} badge{unlocked.length === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-right tabular-nums">
                        <p className="flex items-center justify-end gap-1 text-xs font-semibold text-zinc-300">
                          <Trophy className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                          Best {stats.bestStreak}d
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
