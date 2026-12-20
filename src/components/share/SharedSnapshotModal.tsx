import { useMemo } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Flame,
  Plus,
  Shield,
  Sparkles,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import type { HeatmapCell } from '../../domain/heatmap';
import {
  reconstructShareHeatmapWeeks,
  toHabitDraftFromShareTemplate,
} from '../../domain/share';
import {
  MILESTONES,
  formatScheduleLabel,
  getUnlockedMilestones,
} from '../../domain/streaks';
import { useHabits } from '../../state/HabitContext';
import { getHabitColor } from '../../utils/colors';
import { formatFullDate } from '../../utils/dates';
import { formatCompactNumber, formatExactNumber } from '../../utils/numbers';
import { HabitIcon } from '../common/HabitIcon';
import { ConsistencyHeatmap } from '../progress/ConsistencyHeatmap';

function formatSharedCellStatus(cell: HeatmapCell): string {
  if (cell.isFuture) return 'Upcoming';
  if (cell.isBeforeCreation) return 'Before tracking started';
  if (cell.isPaused) return 'Paused';
  if (cell.isBonus) return 'Off-day bonus completed';
  switch (cell.level) {
    case 4:
      return '100% completed';
    case 3:
      return 'Strong progress (66%+)';
    case 2:
      return 'Partial progress (33%+)';
    case 1:
      return 'Started (<33%)';
    default:
      return 'No activity logged';
  }
}

export function SharedSnapshotModal() {
  const { incomingShare, dismissIncomingShare, trySharedHabit, habits } = useHabits();

  const weeks = useMemo(
    () => (incomingShare ? reconstructShareHeatmapWeeks(incomingShare) : []),
    [incomingShare],
  );

  if (!incomingShare) return null;

  const isHabitShare = incomingShare.scope === 'habit' && Boolean(incomingShare.habit);
  const accent = getHabitColor(incomingShare.habit?.color ?? 'crimson');
  const unlockedBadges = isHabitShare
    ? getUnlockedMilestones(incomingShare.stats.bestStreak)
    : [];
  const hasExistingHabits = habits.length > 0;

  const targetSummary =
    incomingShare.habit?.target.kind === 'numeric'
      ? `${formatExactNumber(incomingShare.habit.target.target)} ${incomingShare.habit.target.unit}`
      : 'Check-in';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shared-snapshot-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismissIncomingShare();
      }}
    >
      <div className="w-full max-w-xl max-h-[94dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#121216] p-5 shadow-2xl space-y-4">
        {/* Top Brand + View-Only Badge */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF4D5A] to-[#F59E0B] text-white shadow-sm">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-white">Habit Sparta</span>
              <span className="rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                Shared · View Only
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissIncomingShare}
            aria-label="Close shared progress"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/8 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Subject Header */}
        {isHabitShare && incomingShare.habit ? (
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: `rgba(${accent.rgb}, 0.16)`,
                color: accent.hex,
              }}
            >
              <HabitIcon
                icon={incomingShare.habit.icon}
                className="h-6 w-6"
                color={accent.hex}
              />
            </div>
            <div className="min-w-0">
              <h2
                id="shared-snapshot-title"
                className="truncate text-lg font-semibold text-white"
              >
                {incomingShare.habit.name}
              </h2>
              <p className="text-xs text-zinc-400">
                {incomingShare.displayName ? `${incomingShare.displayName} · ` : ''}
                {formatScheduleLabel(incomingShare.habit.schedule)} · {targetSummary}
              </p>
            </div>
          </div>
        ) : (
          <div>
            <h2 id="shared-snapshot-title" className="text-lg font-semibold text-white">
              {incomingShare.displayName
                ? `${incomingShare.displayName}'s Consistency`
                : 'Shared Habit Consistency'}
            </h2>
            <p className="text-xs text-zinc-400">
              {incomingShare.weeks}-week snapshot ending{' '}
              {formatFullDate(incomingShare.endDateKey)}
            </p>
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <Flame className="h-3.5 w-3.5" style={{ color: accent.hex }} aria-hidden="true" />
              {isHabitShare ? 'Current Streak' : 'Top Streak'}
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {incomingShare.stats.primaryStreak}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">d</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <Trophy className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Best Streak
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {incomingShare.stats.bestStreak}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">d</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              {isHabitShare ? (
                <Calendar className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              ) : (
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              )}
              30d Rate
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {incomingShare.stats.adherence30d}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">%</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              {isHabitShare ? 'Total Done' : 'Check-ins'}
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-white">
              {formatCompactNumber(incomingShare.stats.totalCompletions)}
            </p>
          </div>
        </div>

        {/* Heatmap */}
        <section className="rounded-2xl border border-white/8 bg-[#18181E]/70 p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Consistency Heatmap ({incomingShare.weeks} Weeks)
          </h3>
          <ConsistencyHeatmap
            weeks={weeks}
            colorId={incomingShare.habit?.color ?? 'crimson'}
            mode={isHabitShare ? 'habit' : 'overall'}
            formatStatusOverride={formatSharedCellStatus}
          />
        </section>

        {/* Badges (Habit Share) or Highlights (Overall Share) */}
        {isHabitShare && (
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Award className="h-3.5 w-3.5" style={{ color: accent.hex }} aria-hidden="true" />
              <span>
                Unlocked Milestones ({unlockedBadges.length}/{MILESTONES.length})
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MILESTONES.map((m) => {
                const unlocked = incomingShare.stats.bestStreak >= m.days;
                return (
                  <span
                    key={m.days}
                    style={
                      unlocked
                        ? {
                            borderColor: `rgba(${accent.rgb}, 0.45)`,
                            backgroundColor: `rgba(${accent.rgb}, 0.14)`,
                            color: '#FFFFFF',
                          }
                        : undefined
                    }
                    className={`rounded-xl border px-2.5 py-1 text-xs font-medium ${
                      unlocked
                        ? ''
                        : 'border-white/8 bg-[#18181E]/60 text-zinc-500'
                    }`}
                  >
                    {m.days}d · {m.title}
                  </span>
                );
              })}
            </div>
          </section>
        )}

        {!isHabitShare && incomingShare.highlights && incomingShare.highlights.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Active Habit Highlights
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {incomingShare.highlights.map((item) => {
                const itemColor = getHabitColor(item.color);
                return (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#18181E] px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: itemColor.hex }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-xs font-medium text-white">
                        {item.name}
                      </span>
                    </div>
                    <span
                      className="shrink-0 text-xs font-bold tabular-nums"
                      style={{ color: itemColor.hex }}
                    >
                      {item.currentStreak}d
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* App Intro Box + CTAs */}
        <section className="rounded-2xl border border-[#FF4D5A]/25 bg-gradient-to-br from-[#FF4D5A]/10 via-[#18181E] to-[#F59E0B]/10 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#FF4D5A]" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-white">
                Build your own streak on Habit Sparta
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-300">
                Minimalist, 100% private &amp; offline-ready habit tracker stored locally on
                your device — no account or sign-up required.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isHabitShare && incomingShare.habit && (
              <button
                type="button"
                onClick={() => {
                  if (incomingShare.habit) {
                    trySharedHabit(toHabitDraftFromShareTemplate(incomingShare.habit));
                  }
                }}
                className="inline-flex h-11 flex-1 min-w-[160px] items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 transition-colors"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                Try This Habit
              </button>
            )}

            <button
              type="button"
              onClick={dismissIncomingShare}
              className={`inline-flex h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold transition-colors ${
                isHabitShare
                  ? 'border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12]'
                  : 'flex-1 bg-white text-zinc-950 hover:bg-zinc-200'
              }`}
            >
              {hasExistingHabits ? 'Back to My Habits' : 'Start My Own Habits'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
