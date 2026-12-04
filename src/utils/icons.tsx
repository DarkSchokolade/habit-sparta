import {
  Apple,
  BookOpen,
  Brain,
  Code2,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Heart,
  Moon,
  Music,
  Shield,
  Sparkles,
  Sun,
  Timer,
  type LucideIcon,
} from 'lucide-react';

export interface HabitIconOption {
  id: string;
  label: string;
  Icon: LucideIcon;
}

export const HABIT_ICON_OPTIONS: HabitIconOption[] = [
  { id: 'flame', label: 'Flame', Icon: Flame },
  { id: 'footprints', label: 'Steps', Icon: Footprints },
  { id: 'droplets', label: 'Water', Icon: Droplets },
  { id: 'dumbbell', label: 'Workout', Icon: Dumbbell },
  { id: 'book', label: 'Read', Icon: BookOpen },
  { id: 'brain', label: 'Focus', Icon: Brain },
  { id: 'moon', label: 'Sleep', Icon: Moon },
  { id: 'code', label: 'Code', Icon: Code2 },
  { id: 'heart', label: 'Health', Icon: Heart },
  { id: 'apple', label: 'Nutrition', Icon: Apple },
  { id: 'timer', label: 'Timer', Icon: Timer },
  { id: 'sparkles', label: 'Clean', Icon: Sparkles },
  { id: 'sun', label: 'Morning', Icon: Sun },
  { id: 'music', label: 'Practice', Icon: Music },
  { id: 'shield', label: 'Discipline', Icon: Shield },
];

const ICON_LOOKUP: Record<string, LucideIcon> = Object.fromEntries(
  HABIT_ICON_OPTIONS.map((item) => [item.id, item.Icon]),
);

interface HabitIconProps {
  icon: string;
  className?: string;
  color?: string;
}

export function HabitIcon({ icon, className = 'h-4 w-4', color }: HabitIconProps) {
  const IconComponent = ICON_LOOKUP[icon];
  if (IconComponent) {
    return <IconComponent className={className} style={color ? { color } : undefined} aria-hidden="true" />;
  }
  return (
    <span className="inline-flex items-center justify-center text-base leading-none" aria-hidden="true">
      {icon || '🔥'}
    </span>
  );
}
