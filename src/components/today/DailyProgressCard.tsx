import { CheckCircle2, Flame } from 'lucide-react';

interface DailyProgressCardProps {
  completedCount: number;
  totalScheduled: number;
  activeStreakCount: number;
  isToday: boolean;
}

export function DailyProgressCard({
  completedCount,
  totalScheduled,
  activeStreakCount,
  isToday,
}: DailyProgressCardProps) {
  const ratio = totalScheduled > 0 ? completedCount / totalScheduled : 0;
  const percent = Math.round(ratio * 100);
  const allDone = totalScheduled > 0 && completedCount === totalScheduled;

  const radius = 25;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - Math.min(1, ratio));

  return (
    <section
      aria-label="Daily progress summary"
      className="rounded-2xl border border-white/8 bg-[#121216] p-4"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="5.5"
              />
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke={allDone ? '#10B981' : '#FF4D5A'}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeOffset}
                className="transition-[stroke-dashoffset,stroke] duration-300 ease-out"
              />
            </svg>
            <span className="absolute text-xs font-bold tabular-nums text-white">
              {percent}%
            </span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <p className="text-base font-semibold text-white tabular-nums">
                {totalScheduled === 0
                  ? 'No habits scheduled'
                  : `${completedCount} / ${totalScheduled} done`}
              </p>
              {allDone && (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              )}
            </div>
            <p className="mt-0.5 text-xs text-zinc-400">
              {allDone
                ? isToday
                  ? 'All daily targets locked in.'
                  : 'Every scheduled habit completed.'
                : totalScheduled === 0
                  ? 'Rest day — tap off-day habits below for bonus logs.'
                  : `${totalScheduled - completedCount} left to lock in ${isToday ? 'today' : 'this day'}.`}
            </p>
          </div>
        </div>

        {activeStreakCount > 0 && (
          <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 tabular-nums">
            <Flame className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span>{activeStreakCount} active</span>
          </div>
        )}
      </div>
    </section>
  );
}
