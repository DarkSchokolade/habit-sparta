import { useMemo } from 'react';
import { Award, Calendar, CheckCircle2, Flame, Pencil, Trophy, X } from 'lucide-react';
import { buildHabitHeatmap } from '../../domain/heatmap';
import { calculateHabitStats, formatScheduleLabel } from '../../domain/streaks';
import { useHabits } from '../../state/HabitContext';
import { getHabitColor } from '../../utils/colors';
import { formatExactNumber } from '../../utils/numbers';
import { HabitIcon } from '../common/HabitIcon';
import { ConsistencyHeatmap } from './ConsistencyHeatmap';
import { MilestoneGrid } from './MilestoneGrid';

export function HabitDetailSheet() {
  const {
    habits,
    logs,
    todayKey,
    selectedHabitId,
    setSelectedHabitId,
    openEditModal,
  } = useHabits();

  const habit = useMemo(
    () => habits.find((h) => h.id === selectedHabitId) ?? null,
    [habits, selectedHabitId],
  );

  const stats = useMemo(
    () => (habit ? calculateHabitStats(habit, logs, todayKey) : null),
    [habit, logs, todayKey],
  );

  const heatmapWeeks = useMemo(
    () => (habit ? buildHabitHeatmap(habit, logs, todayKey, 24) : []),
    [habit, logs, todayKey],
  );

  if (!habit || !stats) return null;

  const color = getHabitColor(habit.color);
  const targetSummary =
    habit.target.kind === 'numeric'
      ? `${formatExactNumber(habit.target.target)} ${habit.target.unit}`
      : 'Check-in';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-habit-title"
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSelectedHabitId(null);
      }}
    >
      <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#121216] p-5 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: `rgba(${color.rgb}, 0.16)`,
                color: color.hex,
              }}
            >
              <HabitIcon icon={habit.icon} className="h-6 w-6" color={color.hex} />
            </div>
            <div className="min-w-0">
              <h2
                id="detail-habit-title"
                className="truncate text-lg font-semibold text-white"
              >
                {habit.name}
              </h2>
              <p className="text-xs text-zinc-400">
                {formatScheduleLabel(habit.schedule)} · {targetSummary}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openEditModal(habit)}
              aria-label={`Edit ${habit.name}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => setSelectedHabitId(null)}
              aria-label="Close habit details"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/8 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Stat Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <Flame className="h-3.5 w-3.5" style={{ color: color.hex }} aria-hidden="true" />
              Current Streak
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {stats.currentStreak}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">d</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <Trophy className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Best Streak
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {stats.bestStreak}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">d</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <Calendar className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              30d Rate
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {stats.adherence30d}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">%</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Total Done
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {stats.totalCompletions}
            </p>
          </div>
        </div>

        {/* Consistency Heatmap */}
        <section className="rounded-2xl border border-white/8 bg-[#18181E]/70 p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Consistency Heatmap (24 Weeks)
          </h3>
          <ConsistencyHeatmap
            weeks={heatmapWeeks}
            colorId={habit.color}
            mode="habit"
            unitLabel={habit.target.kind === 'numeric' ? habit.target.unit : 'check-in'}
          />
        </section>

        {/* Milestones */}
        <section>
          <div className="mb-3 flex items-center gap-2">
            <Award className="h-4 w-4" style={{ color: color.hex }} aria-hidden="true" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Milestone Badges
            </h3>
          </div>
          <MilestoneGrid bestStreak={stats.bestStreak} colorId={habit.color} />
        </section>
      </div>
    </div>
  );
}
