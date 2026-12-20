import { useState, type FormEvent } from 'react';
import { Pause, Play, Trash2, X } from 'lucide-react';
import { useHabits } from '../../state/HabitContext';
import type { Habit, HabitColorId, HabitDraft, Weekday } from '../../types/habit';
import { HABIT_COLOR_LIST } from '../../utils/colors';
import { WEEKDAY_LETTER } from '../../utils/dates';
import { HABIT_ICON_OPTIONS } from '../../utils/icons';
import { suggestNumericStep } from '../../utils/numbers';
import {
  DEFAULT_NUMERIC_PRESET,
  NUMERIC_UNIT_PRESETS,
  type NumericUnitPreset,
} from '../../utils/presets';
import { HabitIcon } from '../common/HabitIcon';
import { DeleteConfirmPanel } from './DeleteConfirmPanel';

export function HabitFormModal() {
  const {
    formModal,
    closeFormModal,
    createHabit,
    updateHabit,
    pauseHabit,
    resumeHabit,
    deleteHabit,
  } = useHabits();

  if (!formModal?.open) return null;

  const dialogKey = formModal.editingHabit?.id
    ?? (formModal.prefillDraft ? `prefill:${formModal.prefillDraft.name}` : 'new');

  return (
    <HabitFormDialog
      key={dialogKey}
      editingHabit={formModal.editingHabit}
      prefillDraft={formModal.prefillDraft}
      closeFormModal={closeFormModal}
      createHabit={createHabit}
      updateHabit={updateHabit}
      pauseHabit={pauseHabit}
      resumeHabit={resumeHabit}
      deleteHabit={deleteHabit}
    />
  );
}

interface HabitFormDialogProps {
  editingHabit?: Habit;
  prefillDraft?: HabitDraft;
  closeFormModal: () => void;
  createHabit: (draft: HabitDraft) => Habit;
  updateHabit: (habitId: string, draft: HabitDraft) => void;
  pauseHabit: (habitId: string) => void;
  resumeHabit: (habitId: string) => void;
  deleteHabit: (habitId: string) => void;
}

function HabitFormDialog({
  editingHabit,
  prefillDraft,
  closeFormModal,
  createHabit,
  updateHabit,
  pauseHabit,
  resumeHabit,
  deleteHabit,
}: HabitFormDialogProps) {
  const initialSource = editingHabit ?? prefillDraft;
  const [name, setName] = useState(() => initialSource?.name ?? '');
  const [icon, setIcon] = useState(() => initialSource?.icon ?? 'flame');
  const [color, setColor] = useState<HabitColorId>(() => initialSource?.color ?? 'crimson');
  const [scheduleKind, setScheduleKind] = useState<'daily' | 'custom_days'>(
    () => initialSource?.schedule.kind ?? 'daily',
  );
  const [days, setDays] = useState<Weekday[]>(() =>
    initialSource?.schedule.kind === 'custom_days'
      ? [...initialSource.schedule.days]
      : [1, 3, 5],
  );
  const [targetKind, setTargetKind] = useState<'boolean' | 'numeric'>(
    () => initialSource?.target.kind ?? 'boolean',
  );
  const [targetText, setTargetText] = useState(() =>
    initialSource?.target.kind === 'numeric'
      ? String(initialSource.target.target)
      : String(DEFAULT_NUMERIC_PRESET.target),
  );
  const [unit, setUnit] = useState(() =>
    initialSource?.target.kind === 'numeric'
      ? initialSource.target.unit
      : DEFAULT_NUMERIC_PRESET.unit,
  );
  const [stepText, setStepText] = useState(() =>
    initialSource?.target.kind === 'numeric'
      ? String(initialSource.target.step)
      : String(DEFAULT_NUMERIC_PRESET.step),
  );
  const [stepTouched, setStepTouched] = useState(
    () => initialSource?.target.kind === 'numeric',
  );
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const toggleDay = (day: Weekday) => {
    setDays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleTargetTextChange = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    setTargetText(digits);
    if (!stepTouched && digits !== '') {
      const parsed = Number.parseInt(digits, 10);
      if (parsed > 0) {
        setStepText(String(suggestNumericStep(parsed)));
      }
    }
  };

  const applyNumericPreset = (preset: NumericUnitPreset) => {
    setTargetText(String(preset.target));
    setUnit(preset.unit);
    setStepText(String(preset.step));
    setStepTouched(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter a habit name.');
      return;
    }
    if (scheduleKind === 'custom_days' && days.length === 0) {
      setError('Pick at least one weekday for a custom schedule.');
      return;
    }

    let targetDraft: HabitDraft['target'] = { kind: 'boolean' };
    if (targetKind === 'numeric') {
      const parsedTarget = Number.parseInt(targetText, 10);
      const parsedStep = Number.parseInt(stepText, 10);
      if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
        setError('Numeric target must be at least 1.');
        return;
      }
      const cleanUnit = unit.trim() || 'units';
      const cleanStep =
        Number.isFinite(parsedStep) && parsedStep >= 1
          ? parsedStep
          : suggestNumericStep(parsedTarget);
      targetDraft = {
        kind: 'numeric',
        target: parsedTarget,
        unit: cleanUnit,
        step: cleanStep,
      };
    }

    const draft: HabitDraft = {
      name: trimmedName,
      icon: icon.trim() || 'flame',
      color,
      schedule:
        scheduleKind === 'daily'
          ? { kind: 'daily' }
          : { kind: 'custom_days', days },
      target: targetDraft,
    };

    if (editingHabit) {
      updateHabit(editingHabit.id, draft);
    } else {
      createHabit(draft);
    }
    closeFormModal();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeFormModal();
      }}
    >
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#121216] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="habit-modal-title" className="text-lg font-semibold text-white">
            {editingHabit ? 'Edit Habit' : 'New Habit'}
          </h2>
          <button
            type="button"
            onClick={closeFormModal}
            aria-label="Close modal"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/8 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Name */}
          <div>
            <label htmlFor="habit-name" className="mb-1.5 block text-xs font-medium text-zinc-400">
              Habit Name
            </label>
            <input
              id="habit-name"
              type="text"
              maxLength={48}
              placeholder="e.g., 10k Daily Steps or Read 20 mins"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11 w-full rounded-xl border border-white/10 bg-[#1A1A21] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
            />
          </div>

          {/* Icon + Custom Emoji */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Icon</span>
              <div className="flex items-center gap-1.5">
                <label htmlFor="custom-emoji" className="text-[11px] text-zinc-500">
                  Or emoji:
                </label>
                <input
                  id="custom-emoji"
                  type="text"
                  maxLength={4}
                  value={HABIT_ICON_OPTIONS.some((o) => o.id === icon) ? '' : icon}
                  placeholder="⚡"
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    setIcon(val || 'flame');
                  }}
                  className="h-7 w-12 rounded-lg border border-white/10 bg-[#1A1A21] text-center text-sm text-white focus:border-white/30 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {HABIT_ICON_OPTIONS.map((opt) => {
                const selected = icon === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setIcon(opt.id)}
                    aria-label={opt.label}
                    aria-pressed={selected}
                    className={`flex h-10 items-center justify-center rounded-xl border transition-colors ${
                      selected
                        ? 'border-white bg-white/[0.12] text-white'
                        : 'border-white/8 bg-[#1A1A21] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <HabitIcon icon={opt.id} className="h-4.5 w-4.5" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent Color */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-zinc-400">
              Accent Color
            </span>
            <div className="flex flex-wrap gap-2.5">
              {HABIT_COLOR_LIST.map((swatch) => {
                const selected = color === swatch.id;
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    aria-label={swatch.label}
                    aria-pressed={selected}
                    onClick={() => setColor(swatch.id)}
                    style={{ backgroundColor: swatch.hex }}
                    className={`h-8 w-8 rounded-full transition-transform ${
                      selected
                        ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#121216]'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Schedule */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-zinc-400">
              Schedule
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScheduleKind('daily')}
                className={`h-10 rounded-xl border text-xs font-semibold transition-colors ${
                  scheduleKind === 'daily'
                    ? 'border-white/25 bg-white text-zinc-950'
                    : 'border-white/8 bg-[#1A1A21] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                Every day
              </button>
              <button
                type="button"
                onClick={() => setScheduleKind('custom_days')}
                className={`h-10 rounded-xl border text-xs font-semibold transition-colors ${
                  scheduleKind === 'custom_days'
                    ? 'border-white/25 bg-white text-zinc-950'
                    : 'border-white/8 bg-[#1A1A21] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                Custom days
              </button>
            </div>

            {scheduleKind === 'custom_days' && (
              <div className="mt-2.5 grid grid-cols-7 gap-1.5">
                {WEEKDAY_LETTER.map((letter, idx) => {
                  const weekday = idx as Weekday;
                  const active = days.includes(weekday);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleDay(weekday)}
                      aria-pressed={active}
                      className={`h-10 rounded-xl border text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#FF4D5A] bg-[#FF4D5A]/20 text-white'
                          : 'border-white/8 bg-[#1A1A21] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Target Type */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-zinc-400">
              Goal Type
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTargetKind('boolean')}
                className={`h-10 rounded-xl border text-xs font-semibold transition-colors ${
                  targetKind === 'boolean'
                    ? 'border-white/25 bg-white text-zinc-950'
                    : 'border-white/8 bg-[#1A1A21] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                Check-in (Yes/No)
              </button>
              <button
                type="button"
                onClick={() => setTargetKind('numeric')}
                className={`h-10 rounded-xl border text-xs font-semibold transition-colors ${
                  targetKind === 'numeric'
                    ? 'border-white/25 bg-white text-zinc-950'
                    : 'border-white/8 bg-[#1A1A21] text-zinc-300 hover:bg-white/[0.06]'
                }`}
              >
                Numeric Target
              </button>
            </div>

            {targetKind === 'numeric' && (
              <div className="mt-3 space-y-3 rounded-2xl border border-white/8 bg-[#18181E] p-3.5">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label
                      htmlFor="numeric-target"
                      className="mb-1 block text-[11px] font-medium text-zinc-400"
                    >
                      Target
                    </label>
                    <input
                      id="numeric-target"
                      type="text"
                      inputMode="numeric"
                      value={targetText}
                      onChange={(e) => handleTargetTextChange(e.target.value)}
                      className="h-10 w-full rounded-xl border border-white/10 bg-[#0E0E12] px-3 text-sm font-semibold tabular-nums text-white focus:border-white/30 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="numeric-unit"
                      className="mb-1 block text-[11px] font-medium text-zinc-400"
                    >
                      Unit
                    </label>
                    <input
                      id="numeric-unit"
                      type="text"
                      maxLength={16}
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      className="h-10 w-full rounded-xl border border-white/10 bg-[#0E0E12] px-3 text-sm text-white focus:border-white/30 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="numeric-step"
                      className="mb-1 block text-[11px] font-medium text-zinc-400"
                    >
                      +/− Step
                    </label>
                    <input
                      id="numeric-step"
                      type="text"
                      inputMode="numeric"
                      value={stepText}
                      onChange={(e) => {
                        setStepTouched(true);
                        setStepText(e.target.value.replace(/[^0-9]/g, ''));
                      }}
                      className="h-10 w-full rounded-xl border border-white/10 bg-[#0E0E12] px-3 text-sm font-semibold tabular-nums text-white focus:border-white/30 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Numeric unit presets">
                  {NUMERIC_UNIT_PRESETS.map((preset) => {
                    const selected = unit === preset.unit;
                    return (
                      <button
                        key={preset.unit}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => applyNumericPreset(preset)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                          selected
                            ? 'bg-white text-zinc-950'
                            : 'bg-white/[0.05] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {preset.unit}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {error}
            </p>
          )}

          {editingHabit && confirmDelete ? (
            <div className="pt-2">
              <DeleteConfirmPanel
                habitName={editingHabit.name}
                onConfirm={() => {
                  deleteHabit(editingHabit.id);
                  closeFormModal();
                }}
                onCancel={() => setConfirmDelete(false)}
              />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 pt-2">
              {editingHabit ? (
                <div className="flex items-center gap-1.5">
                  {editingHabit.archived ? (
                    <button
                      type="button"
                      onClick={() => {
                        resumeHabit(editingHabit.id);
                        closeFormModal();
                      }}
                      title="Resume habit on Today checklist"
                      className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      Resume
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        pauseHabit(editingHabit.id);
                        closeFormModal();
                      }}
                      title="Pause habit (keeps history)"
                      className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-zinc-300 hover:bg-white/[0.08]"
                    >
                      <Pause className="h-4 w-4" aria-hidden="true" />
                      Pause
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label={`Delete ${editingHabit.name} permanently`}
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeFormModal}
                  className="h-11 rounded-xl px-4 text-sm font-medium text-zinc-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-11 rounded-xl bg-white px-5 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 active:scale-[0.98] transition-all"
                >
                  {editingHabit ? 'Save' : 'Create'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
