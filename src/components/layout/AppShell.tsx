import type { ReactNode } from 'react';
import { Award, CheckCircle2, Plus, Share2, Shield, X } from 'lucide-react';
import { useHabits } from '../../state/HabitContext';
import { getHabitColor } from '../../utils/colors';
import { BottomNav } from './BottomNav';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const {
    activeTab,
    setActiveTab,
    selectedDate,
    todayKey,
    setSelectedDate,
    openCreateModal,
    openShareHabit,
    milestoneToast,
    dismissMilestoneToast,
    noticeToast,
    dismissNoticeToast,
    storageError,
  } = useHabits();

  const containerWidth = activeTab === 'progress' ? 'max-w-3xl' : 'max-w-lg';
  const toastColor = milestoneToast ? getHabitColor(milestoneToast.color) : null;
  const isDevEnvironment = import.meta.env.VITE_APP_ENV === 'dev';

  return (
    <div className="min-h-dvh bg-[#09090B] text-[#F4F4F5] flex flex-col">
      <header className="sticky top-0 z-20 border-b border-white/8 bg-[#09090B]/90 backdrop-blur-xl">
        <div
          className={`mx-auto flex w-full ${containerWidth} items-center justify-between px-4 py-3`}
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF4D5A] to-[#F59E0B] text-white shadow-md shadow-[#FF4D5A]/20">
              <Shield className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-white leading-tight">
                  Habit Sparta
                </h1>
                {isDevEnvironment && (
                  <span
                    aria-label="Development environment"
                    className="rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 leading-none"
                  >
                    DEV
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 leading-tight">
                Build relentless consistency
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'today' && selectedDate !== todayKey && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.1] transition-colors"
              >
                Today
              </button>
            )}
            <button
              type="button"
              onClick={openCreateModal}
              aria-label="New habit"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-3.5 text-sm font-semibold text-zinc-950 shadow-sm hover:bg-zinc-200 active:scale-[0.98] transition-all"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              <span>New</span>
            </button>
          </div>
        </div>
      </header>

      {storageError && (
        <div
          role="alert"
          className={`mx-auto mt-3 w-full ${containerWidth} px-4`}
        >
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            {storageError}
          </div>
        </div>
      )}

      {milestoneToast && toastColor && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-16 z-40 mx-auto w-full max-w-md px-4 pointer-events-none"
        >
          <div
            className="animate-toast-enter pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border bg-[#121216]/95 px-4 py-3 shadow-2xl backdrop-blur-xl"
            style={{ borderColor: `rgba(${toastColor.rgb}, 0.45)` }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: `rgba(${toastColor.rgb}, 0.16)`,
                  color: toastColor.hex,
                }}
              >
                <Award className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Milestone Unlocked · {milestoneToast.milestone.days}d
                </p>
                <p className="truncate text-sm font-semibold text-white">
                  {milestoneToast.milestone.title} — {milestoneToast.habitName}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  openShareHabit(milestoneToast.habitId);
                  dismissMilestoneToast();
                }}
                aria-label={`Share ${milestoneToast.habitName} milestone`}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.08] px-2.5 text-xs font-semibold text-white hover:bg-white/[0.14] transition-colors"
              >
                <Share2 className="h-3.5 w-3.5" style={{ color: toastColor.hex }} aria-hidden="true" />
                <span>Share</span>
              </button>
              <button
                type="button"
                onClick={dismissMilestoneToast}
                aria-label="Dismiss milestone notification"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/8 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {!milestoneToast && noticeToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-16 z-40 mx-auto w-full max-w-md px-4 pointer-events-none"
        >
          <div className="animate-toast-enter pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-[#121216]/95 px-4 py-3 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-white leading-snug">
                {noticeToast}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissNoticeToast}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-white/8 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <main
        className={`mx-auto w-full ${containerWidth} flex-1 px-4 pt-4 pb-28`}
      >
        {children}
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}
