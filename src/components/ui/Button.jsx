import { Link } from 'react-router-dom';
import { cn } from '@/utils/cn';

const VARIANT_CLASSES = {
  primary:
    'btn-silver font-semibold shadow-sm focus-visible:outline-[#111315]',
  secondary:
    'bg-white text-[#111315] border border-[#E2DFD3] hover:bg-[#EFECE2] focus-visible:outline-[#111315]',
  outline:
    'border border-[#D5D1C5] bg-transparent text-[#111315] hover:bg-black/5 focus-visible:outline-[#111315]',
  ghost:
    'text-[#5E5D58] hover:bg-black/5 hover:text-[#111315] focus-visible:outline-[#111315]',
};

const SIZE_CLASSES = {
  sm: 'min-h-10 px-4 py-2 text-xs font-semibold',
  md: 'min-h-11 px-5 py-2.5 text-sm font-semibold',
  lg: 'min-h-12 px-6 py-3 text-sm font-semibold',
};

/**
 * Pill-friendly mobile button matching the reference UI's dark-ink & white aesthetic.
 */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  href,
  to,
  className,
  type = 'button',
  ...props
}) {
  const classes = cn(
    'inline-flex items-center justify-center gap-2 rounded-full transition-colors duration-150',
    'focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-45',
    VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.primary,
    SIZE_CLASSES[size] ?? SIZE_CLASSES.md,
    className
  );

  if (href) {
    return (
      <a href={href} className={classes} {...props}>
        {children}
      </a>
    );
  }

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
