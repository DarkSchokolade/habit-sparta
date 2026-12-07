import { AlertTriangle } from 'lucide-react';

interface DeleteConfirmPanelProps {
  habitName: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Shared inline 2-step confirmation warning before permanently deleting a habit and its logs. */
export function DeleteConfirmPanel({
  habitName,
  onConfirm,
  onCancel,
}: DeleteConfirmPanelProps) {
  return (
    <div
      role="alertdialog"
      aria-label={`Confirm deleting ${habitName}`}
      className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 space-y-2.5"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-rose-100">
          Delete <strong>{habitName}</strong> permanently? All check-ins, heatmap
          history, and milestone badges will be erased.
        </p>
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-8 rounded-lg px-2.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="h-8 rounded-lg bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-600"
        >
          Confirm Delete
        </button>
      </div>
    </div>
  );
}
