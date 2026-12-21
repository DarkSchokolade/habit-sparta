import { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Flame,
  Plus,
  Shield,
  SlidersHorizontal,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import type { HeatmapCell } from '../../domain/heatmap';
import {
  highlightToHabitDraft,
  isImportableHighlight,
  reconstructShareHeatmapWeeks,
  toHabitDraftFromShareTemplate,
  type ImportableShareHabitHighlight,
} from '../../domain/share';
import {
  MILESTONES,
  formatScheduleLabel,
  getUnlockedMilestones,
} from '../../domain/streaks';
import { useHabits } from '../../state/HabitContext';
import type { Habit, HabitDraft, HabitTarget } from '../../types/habit';
import type { ShareSnapshotPayload } from '../../types/share';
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

function formatTargetSummary(target: HabitTarget): string {
  return target.kind === 'numeric'
    ? `${formatExactNumber(target.target)} ${target.unit}`
    : 'Check-in';
}

export function SharedSnapshotModal() {
  const {
    incomingShare,
    dismissIncomingShare,
    trySharedHabit,
    importSharedHabits,
    habits,
  } = useHabits();

  if (!incomingShare) return null;

  const shareKey = [
    incomingShare.scope,
    incomingShare.endDateKey,
    incomingShare.weeks,
    incomingShare.displayName ?? '',
    incomingShare.habit?.name ?? '',
    incomingShare.highlights?.map((item) => item.name).join('|') ?? '',
  ].join(':');

  return (
    <SharedSnapshotDialog
      key={shareKey}
      incomingShare={incomingShare}
      habits={habits}
      onDismiss={dismissIncomingShare}
      onTryHabit={trySharedHabit}
      onImportHabits={importSharedHabits}
    />
  );
}

interface SharedSnapshotDialogProps {
  incomingShare: ShareSnapshotPayload;
  habits: Habit[];
  onDismiss: () => void;
  onTryHabit: (draft: HabitDraft) => void;
  onImportHabits: (drafts: HabitDraft[]) => { added: number; resumed: number; skipped: number };
}

function SharedSnapshotDialog({
  incomingShare,
  habits,
  onDismiss,
  onTryHabit,
  onImportHabits,
}: SharedSnapshotDialogProps) {
  const [deselectedNames, setDeselectedNames] = useState<Set<string>>(() => new Set());

  const weeks = useMemo(
    () => reconstructShareHeatmapWeeks(incomingShare),
    [incomingShare],
  );

  const isHabitShare = incomingShare.scope === 'habit' && Boolean(incomingShare.habit);
  const accent = getHabitColor(incomingShare.habit?.color ?? 'crimson');
  const unlockedBadges = isHabitShare
    ? getUnlockedMilestones(incomingShare.stats.bestStreak)
    : [];
  const hasExistingHabits = habits.length > 0;

  const classifiedHighlights = useMemo(() => {
    const raw = incomingShare.highlights ?? [];
    const statusByName = new Map<string, 'active' | 'paused'>();
    for (const habit of habits) {
      const normalized = habit.name.trim().toLowerCase();
      if (!normalized) continue;
      if (!statusByName.has(normalized) || !habit.archived) {
        statusByName.set(normalized, habit.archived ? 'paused' : 'active');
      }
    }

    const seenNames = new Set<string>();
    return raw.map((item) => {
      const key = item.name.trim().toLowerCase();
      const isDuplicate = Boolean(key && seenNames.has(key));
      if (key) seenNames.add(key);

      const status: 'active' | 'paused' | 'new' = (key ? statusByName.get(key) : undefined) ?? 'new';
      const importableItem: ImportableShareHabitHighlight | null = isImportableHighlight(item)
        ? item
        : null;
      const selectable = importableItem !== null && status !== 'active' && !isDuplicate;
      return {
        item,
        key,
        status,
        importableItem,
        selectable,
      };
    });
  }, [incomingShare.highlights, habits]);

  const importableCount = classifiedHighlights.filter((entry) => entry.importableItem !== null).length;
  const selectableEntries = classifiedHighlights.filter((entry) => entry.selectable);
  const selectableCount = selectableEntries.length;
  const selectedEntries = selectableEntries.filter((entry) => !deselectedNames.has(entry.key));
  const selectedCount = selectedEntries.length;

  const toggleSelection = (normalizedName: string) => {
    setDeselectedNames((prev) => {
      const next = new Set(prev);
      if (next.has(normalizedName)) {
        next.delete(normalizedName);
      } else {
        next.add(normalizedName);
      }
      return next;
    });
  };

  const handleImport = () => {
    const drafts: HabitDraft[] = [];
    for (const entry of selectedEntries) {
      if (entry.importableItem) {
        drafts.push(highlightToHabitDraft(entry.importableItem));
      }
    }
    if (drafts.length === 0) return;
    onImportHabits(drafts);
  };

  const targetSummary = incomingShare.habit
    ? formatTargetSummary(incomingShare.habit.target)
    : 'Check-in';

  const importButtonLabel =
    selectableCount === 0
      ? 'All On Your Board'
      : selectedCount === 0
        ? 'Select Habits to Import'
        : selectedCount === selectableCount
          ? `Import All (${selectableCount})`
          : `Import Selected (${selectedCount})`;

  const importDisabled = selectableCount === 0 || selectedCount === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shared-snapshot-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div className="w-full max-w-xl max-h-[94dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#121216] p-4 sm:p-5 shadow-2xl space-y-3.5">
        {/* Combined Compact Brand + View-Only Header */}
        <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-white/8 bg-[#18181E]/90 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF4D5A] to-[#F59E0B] text-white shadow-sm">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-white">Habit Sparta</span>
                <span className="rounded-md border border-white/12 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                  Shared · View Only
                </span>
              </div>
              <p className="truncate text-[11px] text-zinc-400">
                Local-first · Offline PWA · No sign-up
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close shared progress"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/8 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Subject Header */}
        {isHabitShare && incomingShare.habit ? (
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: `rgba(${accent.rgb}, 0.16)`,
                color: accent.hex,
              }}
            >
              <HabitIcon
                icon={incomingShare.habit.icon}
                className="h-5 w-5"
                color={accent.hex}
              />
            </div>
            <div className="min-w-0">
              <h2
                id="shared-snapshot-title"
                className="truncate text-lg font-semibold leading-tight text-white"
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
            <h2
              id="shared-snapshot-title"
              className="text-lg font-semibold leading-tight text-white"
            >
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

        {/* Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-2.5 sm:p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <Flame className="h-3.5 w-3.5 shrink-0" style={{ color: accent.hex }} aria-hidden="true" />
              <span className="truncate">{isHabitShare ? 'Current Streak' : 'Top Streak'}</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-white">
              {incomingShare.stats.primaryStreak}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">d</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-2.5 sm:p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <span className="truncate">Best Streak</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-white">
              {incomingShare.stats.bestStreak}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">d</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-2.5 sm:p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              {isHabitShare ? (
                <Calendar className="h-3.5 w-3.5 shrink-0 text-cyan-400" aria-hidden="true" />
              ) : (
                <TrendingUp className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
              )}
              <span className="truncate">30d Rate</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-white">
              {incomingShare.stats.adherence30d}
              <span className="ml-0.5 text-xs font-normal text-zinc-500">%</span>
            </p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-[#18181E] p-2.5 sm:p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
              <span className="truncate">{isHabitShare ? 'Total Done' : 'Check-ins'}</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-white">
              {formatCompactNumber(incomingShare.stats.totalCompletions)}
            </p>
          </div>
        </div>

        {/* Prominent Shared Activities (Overall Share, ABOVE Heatmap) */}
        {!isHabitShare && classifiedHighlights.length > 0 && (
          <section className="space-y-2" aria-labelledby="shared-activities-heading">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="shared-activities-heading"
                className="text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Shared Habits ({classifiedHighlights.length})
              </h3>
              {importableCount > 0 && (
                <span className="text-[11px] font-medium text-zinc-400 tabular-nums">
                  {selectableCount > 0 ? `${selectedCount} selected` : 'All on your board'}
                </span>
              )}
            </div>

            <div className="space-y-2">
              {classifiedHighlights.map(({ item, key, status, importableItem, selectable }, index) => {
                const itemColor = getHabitColor(item.color);
                const isChecked = selectable && !deselectedNames.has(key);
                const scheduleParts: string[] = [];
                if (item.schedule) scheduleParts.push(formatScheduleLabel(item.schedule));
                if (item.target) scheduleParts.push(formatTargetSummary(item.target));
                const metaText = scheduleParts.join(' · ');
                const adherence =
                  item.adherence30d !== undefined
                    ? Math.max(0, Math.min(100, item.adherence30d))
                    : undefined;

                return (
                  <div
                    key={`${key || item.name}-${index}`}
                    className={`flex items-center gap-2.5 rounded-2xl border p-2.5 sm:p-3 transition-colors ${
                      status === 'active'
                        ? 'border-white/6 bg-[#18181E]/55'
                        : 'border-white/8 bg-[#18181E]'
                    }`}
                  >
                    {importableItem && (
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={!selectable}
                        onChange={() => {
                          if (selectable) toggleSelection(key);
                        }}
                        aria-label={`Select ${item.name}`}
                        className="h-4 w-4 shrink-0 rounded accent-[#FF4D5A] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    )}

                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `rgba(${itemColor.rgb}, 0.16)`,
                        color: itemColor.hex,
                      }}
                    >
                      {item.icon ? (
                        <HabitIcon
                          icon={item.icon}
                          className="h-4 w-4"
                          color={itemColor.hex}
                        />
                      ) : (
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: itemColor.hex }}
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                        <span className="truncate text-sm font-semibold leading-tight text-white">
                          {item.name}
                        </span>
                        {status === 'active' && (
                          <span className="shrink-0 rounded-md border border-emerald-500/30 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            On board
                          </span>
                        )}
                        {status === 'paused' && (
                          <span className="shrink-0 rounded-md border border-amber-500/30 bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            {importableItem ? 'Paused · will resume' : 'Paused'}
                          </span>
                        )}
                      </div>

                      {metaText && (
                        <p className="truncate text-[11px] leading-tight text-zinc-400">
                          {metaText}
                        </p>
                      )}

                      {adherence !== undefined && (
                        <div className="flex items-center gap-1.5" aria-hidden="true">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${adherence}%`,
                                backgroundColor: itemColor.hex,
                              }}
                            />
                          </div>
                          <span className="text-[10px] font-medium text-zinc-500">30d</span>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right tabular-nums leading-tight">
                        <div
                          className="text-xs font-bold"
                          style={{ color: itemColor.hex }}
                        >
                          {item.currentStreak}d
                        </div>
                        {adherence !== undefined && (
                          <div className="text-[11px] text-zinc-400">{adherence}%</div>
                        )}
                      </div>

                      {importableItem && (
                        <button
                          type="button"
                          onClick={() => onTryHabit(highlightToHabitDraft(importableItem))}
                          aria-label={`Customize ${item.name}`}
                          title={`Customize ${item.name}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1] hover:text-white transition-colors"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {incomingShare.moreHabitsCount && incomingShare.moreHabitsCount > 0 ? (
              <p className="px-1 text-[11px] text-zinc-400">
                +{incomingShare.moreHabitsCount} more active{' '}
                {incomingShare.moreHabitsCount === 1 ? 'habit' : 'habits'} not included in link
              </p>
            ) : null}
          </section>
        )}

        {/* Heatmap */}
        <section className="rounded-2xl border border-white/8 bg-[#18181E]/70 p-3.5 sm:p-4">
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

        {/* Badges (Single-Habit Share) */}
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

        {/* Compact Bottom Action Bar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-3">
          {!isHabitShare && importableCount > 0 && (
            <button
              type="button"
              disabled={importDisabled}
              onClick={handleImport}
              className="inline-flex h-11 flex-1 min-w-[175px] items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-zinc-400 transition-colors"
            >
              {!importDisabled && <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />}
              {importButtonLabel}
            </button>
          )}

          {isHabitShare && incomingShare.habit && (
            <button
              type="button"
              onClick={() => {
                if (incomingShare.habit) {
                  onTryHabit(toHabitDraftFromShareTemplate(incomingShare.habit));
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
            onClick={onDismiss}
            className={`inline-flex h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold transition-colors ${
              isHabitShare || importableCount > 0
                ? 'border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12]'
                : 'flex-1 bg-white text-zinc-950 hover:bg-zinc-200'
            }`}
          >
            {hasExistingHabits ? 'Back to My Habits' : 'Start My Own Habits'}
          </button>
        </div>
      </div>
    </div>
  );
}
