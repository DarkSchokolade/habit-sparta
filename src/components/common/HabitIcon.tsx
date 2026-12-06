import { ICON_LOOKUP } from '../../utils/icons';

interface HabitIconProps {
  icon: string;
  className?: string;
  color?: string;
}

export function HabitIcon({ icon, className = 'h-4 w-4', color }: HabitIconProps) {
  const IconComponent = ICON_LOOKUP[icon];
  if (IconComponent) {
    return (
      <IconComponent
        className={className}
        style={color ? { color } : undefined}
        aria-hidden="true"
      />
    );
  }
  return (
    <span
      className="inline-flex items-center justify-center text-base leading-none"
      aria-hidden="true"
    >
      {icon || '🔥'}
    </span>
  );
}
