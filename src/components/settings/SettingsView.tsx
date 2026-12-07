import { useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatScheduleLabel } from '../../domain/streaks';
import { useHabits } from '../../state/HabitContext';
import {
  exportSnapshotAsJsonFile,
  parseAndValidateImportJson,
} from '../../storage/localStorageAdapter';
import type { ImportValidationResult } from '../../storage/repository';
import { getHabitColor } from '../../utils/colors';
import { formatCompactNumber } from '../../utils/numbers';
import { STARTER_PRESETS } from '../../utils/presets';
import { HabitIcon } from '../common/HabitIcon';
import { DeleteConfirmPanel } from '../habits/DeleteConfirmPanel';

export function SettingsView() {
  const {
    activeHabits,
    pausedHabits,
    reorderHabit,
    openEditModal,
    setSelectedHabitId,
    pauseHabit,
    resumeHabit,
    deleteHabit,
    applyPresetHabits,
    getSnapshot,
    importSnapshot,
    resetAllData,
  } = useHabits();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] =
    useState<Extract<ImportValidationResult, { ok: true }> | null>(null);
  const [backupMessage, setBackupMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeNames = new Set(activeHabits.map((h) => h.name.trim().toLowerCase()));
  const pausedByName = new Map(
    pausedHabits.map((h) => [h.name.trim().toLowerCase(), h]),
  );

  const handleExport = () => {
    exportSnapshotAsJsonFile(getSnapshot());
    setBackupMessage({
      type: 'success',
      text: 'JSON backup downloaded.',
    });
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseAndValidateImportJson(text);
      if (!result.ok) {
        setImportPreview(null);
        setBackupMessage({ type: 'error', text: result.error });
        return;
      }
      setBackupMessage(null);
      setImportPreview(result);
    } catch {
      setBackupMessage({ type: 'error', text: 'Could not read the selected file.' });
    }
  };

  const confirmImport = () => {
    if (!importPreview) return;
    importSnapshot(importPreview.data);
    setBackupMessage({
      type: 'success',
      text: `Restored ${importPreview.summary.habitCount} habits and ${importPreview.summary.logCount} check-ins.`,
    });
    setImportPreview(null);
  };

  return (
    <div className="space-y-5">
      {/* Active Habits Order & Editing */}
      <section className="rounded-2xl border border-white/8 bg-[#121216] p-4">
        <h2 className="text-sm font-semibold text-white">Your Active Habits</h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Reorder your Today checklist or tap edit to customize targets and schedules.
        </p>

        {activeHabits.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
            No active habits yet. Add one below from presets or tap New above.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {activeHabits.map((habit, index) => {
              const color = getHabitColor(habit.color);
              return (
                <div
                  key={habit.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#18181E] p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: `rgba(${color.rgb}, 0.14)`,
                        color: color.hex,
                      }}
                    >
                      <HabitIcon icon={habit.icon} className="h-4 w-4" color={color.hex} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {habit.name}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {formatScheduleLabel(habit.schedule)}
                        {habit.target.kind === 'numeric'
                          ? ` · ${formatCompactNumber(habit.target.target)} ${habit.target.unit}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => reorderHabit(habit.id, 'up')}
                      aria-label={`Move ${habit.name} up`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/8 hover:text-white disabled:opacity-25 disabled:pointer-events-none"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={index === activeHabits.length - 1}
                      onClick={() => reorderHabit(habit.id, 'down')}
                      aria-label={`Move ${habit.name} down`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/8 hover:text-white disabled:opacity-25 disabled:pointer-events-none"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(habit)}
                      aria-label={`Edit ${habit.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/8 hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => pauseHabit(habit.id)}
                      aria-label={`Pause ${habit.name}`}
                      title="Pause habit (keeps history)"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-amber-500/15 hover:text-amber-300"
                    >
                      <Pause className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Starter Presets Library */}
      <section className="rounded-2xl border border-white/8 bg-[#121216] p-4">
        <h2 className="text-sm font-semibold text-white">Starter Presets</h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Add ready-made habits anytime and customize them to fit your routine.
        </p>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {STARTER_PRESETS.map((preset) => {
            const key = preset.draft.name.trim().toLowerCase();
            const added = activeNames.has(key);
            const pausedMatch = !added ? pausedByName.get(key) : undefined;
            const color = getHabitColor(preset.draft.color);
            return (
              <button
                key={preset.id}
                type="button"
                disabled={added}
                onClick={() => {
                  if (pausedMatch) {
                    resumeHabit(pausedMatch.id);
                  } else {
                    applyPresetHabits([preset]);
                  }
                }}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#18181E] p-3 text-left transition-colors hover:border-white/18 disabled:opacity-50"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{
                      backgroundColor: `rgba(${color.rgb}, 0.14)`,
                      color: color.hex,
                    }}
                  >
                    <HabitIcon icon={preset.draft.icon} className="h-4 w-4" color={color.hex} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">
                      {preset.draft.name}
                    </p>
                    <p className="truncate text-[11px] text-zinc-400">
                      {pausedMatch ? 'Paused · Tap to resume' : preset.tagline}
                    </p>
                  </div>
                </div>

                {added ? (
                  <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                ) : pausedMatch ? (
                  <Play className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                ) : (
                  <Plus className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* JSON Backup & Transfer */}
      <section className="rounded-2xl border border-white/8 bg-[#121216] p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Backup &amp; Device Transfer</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            All data lives locally on this device. Export JSON to back up or move
            between your phone and PC.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-4 text-xs font-semibold text-white hover:bg-white/[0.1]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-4 text-xs font-semibold text-white hover:bg-white/[0.1]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              void handleFilePick(e);
            }}
            className="hidden"
            aria-label="Select backup JSON file"
          />
        </div>

        {backupMessage && (
          <p
            role={backupMessage.type === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-3 py-2 text-xs ${
              backupMessage.type === 'error'
                ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {backupMessage.text}
          </p>
        )}

        {importPreview && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2.5">
            <p className="text-xs text-amber-100">
              Ready to restore{' '}
              <strong>{importPreview.summary.habitCount} habits</strong> (
              {importPreview.summary.activeHabitCount} active) and{' '}
              <strong>{importPreview.summary.logCount} check-ins</strong>. This
              replaces your current local data.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={confirmImport}
                className="h-9 rounded-lg bg-white px-3 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
              >
                Confirm Restore
              </button>
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="h-9 rounded-lg px-3 text-xs font-medium text-zinc-300 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Paused Habits */}
      {pausedHabits.length > 0 && (
        <section aria-label="Paused habits" className="rounded-2xl border border-white/8 bg-[#121216] p-4">
          <h2 className="text-sm font-semibold text-white">
            Paused Habits ({pausedHabits.length})
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Heatmaps, logs, and milestone badges stay preserved. Tap a habit to inspect progress or resume.
          </p>
          <div className="mt-3 space-y-2">
            {pausedHabits.map((habit) => {
              const color = getHabitColor(habit.color);
              const isConfirming = confirmDeleteId === habit.id;
              return (
                <div
                  key={habit.id}
                  className="rounded-xl border border-white/8 bg-[#18181E] p-2.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedHabitId(habit.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left group"
                    >
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg opacity-85"
                        style={{
                          backgroundColor: `rgba(${color.rgb}, 0.14)`,
                          color: color.hex,
                        }}
                      >
                        <HabitIcon icon={habit.icon} className="h-4 w-4" color={color.hex} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-200 group-hover:text-white">
                          {habit.name}
                        </p>
                        <p className="truncate text-[11px] text-zinc-400">
                          {formatScheduleLabel(habit.schedule)}
                          {habit.target.kind === 'numeric'
                            ? ` · ${formatCompactNumber(habit.target.target)} ${habit.target.unit}`
                            : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => resumeHabit(habit.id)}
                        aria-label={`Resume ${habit.name}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Resume
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId((prev) => (prev === habit.id ? null : habit.id))
                        }
                        aria-label={`Delete ${habit.name} permanently`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isConfirming && (
                    <DeleteConfirmPanel
                      habitName={habit.name}
                      onConfirm={() => {
                        deleteHabit(habit.id);
                        setConfirmDeleteId(null);
                      }}
                      onCancel={() => setConfirmDeleteId(null)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Install PWA Tips */}
      <section className="rounded-2xl border border-white/8 bg-[#121216] p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300">
            <Smartphone className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="text-xs leading-relaxed text-zinc-400">
            <p className="font-semibold text-white">Install on Phone (PWA)</p>
            <p className="mt-1">
              <strong className="text-zinc-300">Android Chrome:</strong> Tap the
              browser menu and choose <em>Install app</em>.{' '}
              <strong className="text-zinc-300">iPhone Safari:</strong> Tap{' '}
              <em>Share</em> then <em>Add to Home Screen</em>.
            </p>
          </div>
        </div>
      </section>

      {/* Reset Local Data */}
      <section className="rounded-2xl border border-white/8 bg-[#121216] p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Clear Local Data</h2>
            <p className="text-xs text-zinc-400">
              Permanently erase all habits and logs on this browser.
            </p>
          </div>
          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  resetAllData();
                  setConfirmReset(false);
                }}
                className="h-9 rounded-xl bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-600"
              >
                Confirm Erase
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-9 rounded-xl px-2.5 text-xs text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
