import { cn } from '@/utils/cn';

const TONE_CLASSES = {
  gold: 'border-[#E2DFD3] bg-[#F6DC74] text-[#111315]',
  neutral: 'border-[#E2DFD3] bg-white text-[#5E5D58]',
  approved: 'border-green-600/30 bg-[#16A34A]/15 text-[#15803D]',
  duplicate: 'border-red-600/30 bg-[#DC2626]/15 text-[#B91C1C]',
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
