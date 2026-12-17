import { cn } from '@/utils/cn';

/**
 * Clean bento card container.
 */
export function Card({ children, className, ...props }) {
  return (
    <div
      className={cn(
        'rounded-[28px] border border-[#E2DFD3] bg-white p-5 sm:p-6',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * Card heading.
 */
export function CardTitle({ children, className, ...props }) {
  return (
    <h3
      className={cn('text-lg font-bold tracking-tight text-[#111315]', className)}
      {...props}
    >
      {children}
    </h3>
  );
}

/**
 * Card supporting copy.
 */
export function CardDescription({ children, className, ...props }) {
  return (
    <p
      className={cn('mt-1.5 text-xs leading-relaxed text-[#5E5D58] sm:text-sm', className)}
      {...props}
    >
      {children}
    </p>
  );
}
