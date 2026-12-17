import { cn } from '@/utils/cn';

const TONE_CLASSES = {
  gold: 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E6C15A]',
  neutral: 'border-[#434240] bg-[#202020] text-[#A6A6A6]',
  approved: 'border-green-500/40 bg-green-600/15 text-green-400',
  duplicate: 'border-red-500/40 bg-red-600/15 text-red-400',
};

/**
 * Compact status or category pill badge.
 */
export function Badge({ children, tone = 'gold', className, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide',
        TONE_CLASSES[tone] ?? TONE_CLASSES.gold,
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
