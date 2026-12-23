import { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Flame,
  Pause,
  Pencil,
  Play,
  Share2,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { buildHabitHeatmap } from '../../domain/heatmap';
import { calculateHabitStats, formatScheduleLabel } from '../../domain/streaks';
import { useHabits } from '../../state/HabitContext';
import type { Habit, HabitLogEntry, DateKey } from '../../types/habit';
import { getHabitColor } from '../../utils/colors';
import { formatExactNumber } from '../../utils/numbers';
import { HabitIcon } from '../common/HabitIcon';
import { DeleteConfirmPanel } from '../habits/DeleteConfirmPanel';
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
    openShareHabit,
    pauseHabit,
    resumeHabit,
    deleteHabit,
  } = useHabits();

  const habit = useMemo(
    () => habits.find((h) => h.id === selectedHabitId) ?? null,
    [habits, selectedHabitId],
  );

  if (!habit) return null;

  return (
    <HabitDetailContent
      key={habit.id}
      habit={habit}
      logs={logs}
      todayKey={todayKey}
      onClose={() => setSelectedHabitId(null)}
      onEdit={() => openEditModal(habit)}
      onShare={() => openShareHabit(habit.id)}
      onPause={() => pauseHabit(habit.id)}
      onResume={() => resumeHabit(habit.id)}
      onDelete={() => deleteHabit(habit.id)}
    />
  );
}

interface HabitDetailContentProps {
  habit: Habit;
  logs: Record<string, HabitLogEntry>;
  todayKey: DateKey;
  onClose: () => void;
  onEdit: () => void;
  onShare: () => void;
  onPause: () => void;
  onResume: () => void;
  onDelete: () => void;
}

function HabitDetailContent({
  habit,
  logs,
  todayKey,
  onClose,
  onEdit,
  onShare,
  onPause,
  onResume,
  onDelete,
}: HabitDetailContentProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const stats = useMemo(
    () => calculateHabitStats(habit, logs, todayKey),
    [habit, logs, todayKey],
  );

  const heatmapWeeks = useMemo(
    () => buildHabitHeatmap(habit, logs, todayKey, 24),
    [habit, logs, todayKey],
  );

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
        if (e.target === e.currentTarget) onClose();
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
              <div className="flex items-center gap-2 min-w-0">
                <h2
                  id="detail-habit-title"
                  className="truncate text-lg font-semibold text-white"
                >
                  {habit.name}
                </h2>
                {habit.archived && (
                  <span className="shrink-0 rounded-md border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                    Paused
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400">
                {formatScheduleLabel(habit.schedule)} · {targetSummary}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onShare}
              aria-label={`Share ${habit.name}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
            >
              <Share2 className="h-3.5 w-3.5" style={{ color: color.hex }} aria-hidden="true" />
              Share
            </button>
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${habit.name}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </button>
            <button
              type="button"
              onClick={onClose}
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

        {/* Lifecycle Actions (Pause/Resume & Delete) */}
        <section className="border-t border-white/8 pt-4 space-y-3">
          {confirmDelete ? (
            <DeleteConfirmPanel
              habitName={habit.name}
              onConfirm={onDelete}
              onCancel={() => setConfirmDelete(false)}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {habit.archived ? (
                <button
                  type="button"
                  onClick={onResume}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Resume Habit
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPause}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08] transition-colors"
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pause Habit
                </button>
              )}

              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Delete ${habit.name} permanently`}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
