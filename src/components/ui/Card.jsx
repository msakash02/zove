import { cn } from '@/utils/cn';

/**
 * Surface card styled with #202020 fill and #434240 border.
 */
export function Card({ children, className, ...props }) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#434240] bg-[#202020] p-5 sm:p-6',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * Card heading in primary white (#FFFFFF).
 */
export function CardTitle({ children, className, ...props }) {
  return (
    <h3
      className={cn('text-lg font-semibold tracking-tight text-white', className)}
      {...props}
    >
      {children}
    </h3>
  );
}

/**
 * Card body text in secondary gray (#A6A6A6).
 */
export function CardDescription({ children, className, ...props }) {
  return (
    <p
      className={cn('mt-2 text-sm leading-relaxed text-[#A6A6A6]', className)}
      {...props}
    >
      {children}
    </p>
  );
}
