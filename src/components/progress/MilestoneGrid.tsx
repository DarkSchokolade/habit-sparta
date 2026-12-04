import { Award, Lock } from 'lucide-react';
import { MILESTONES, getNextMilestone } from '../../domain/streaks';
import type { HabitColorId } from '../../types/habit';
import { getHabitColor } from '../../utils/colors';

interface MilestoneGridProps {
  bestStreak: number;
  colorId: HabitColorId;
}

export function MilestoneGrid({ bestStreak, colorId }: MilestoneGridProps) {
  const color = getHabitColor(colorId);
  const nextMilestone = getNextMilestone(bestStreak);

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
      {MILESTONES.map((milestone) => {
        const unlocked = bestStreak >= milestone.days;
        const isNext = nextMilestone?.days === milestone.days;
        const remaining = milestone.days - bestStreak;

        return (
          <div
            key={milestone.days}
            style={
              unlocked
                ? {
                    borderColor: `rgba(${color.rgb}, 0.42)`,
                    backgroundColor: `rgba(${color.rgb}, 0.1)`,
                  }
                : undefined
            }
            className={`rounded-2xl border p-3 transition-colors ${
              unlocked
                ? ''
                : 'border-white/8 bg-[#18181E]/60 opacity-75'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-xl"
                style={
                  unlocked
                    ? { backgroundColor: `rgba(${color.rgb}, 0.2)`, color: color.hex }
                    : { backgroundColor: 'rgba(255,255,255,0.05)', color: '#71717A' }
                }
              >
                {unlocked ? (
                  <Award className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </div>
              <span
                className="text-xs font-bold tabular-nums"
                style={{ color: unlocked ? color.hex : '#71717A' }}
              >
                {milestone.days}d
              </span>
            </div>

            <p
              className={`mt-2.5 text-sm font-semibold ${
                unlocked ? 'text-white' : 'text-zinc-400'
              }`}
            >
              {milestone.title}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {unlocked
                ? milestone.subtitle
                : isNext
                  ? `${remaining} session${remaining === 1 ? '' : 's'} to unlock`
                  : milestone.subtitle}
            </p>
          </div>
        );
      })}
    </div>
  );
}
