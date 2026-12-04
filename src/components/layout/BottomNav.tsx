import { CalendarCheck2, Flame, SlidersHorizontal } from 'lucide-react';
import type { AppTab } from '../../state/HabitContext';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: { id: AppTab; label: string; Icon: typeof CalendarCheck2 }[] = [
  { id: 'today', label: 'Today', Icon: CalendarCheck2 },
  { id: 'progress', label: 'Progress', Icon: Flame },
  { id: 'settings', label: 'Library', Icon: SlidersHorizontal },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/8 bg-[#09090B]/92 backdrop-blur-xl pb-safe"
    >
      <div className="mx-auto grid max-w-lg grid-cols-3 px-3 py-1.5">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl px-3 py-1.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-white/[0.07] text-white'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Icon
                className={`h-5 w-5 transition-colors ${
                  active ? 'text-[#FF4D5A]' : 'text-zinc-500'
                }`}
                aria-hidden="true"
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
