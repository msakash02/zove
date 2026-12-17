import { Link } from 'react-router-dom';
import { cn } from '@/utils/cn';

const VARIANT_CLASSES = {
  primary:
    'btn-silver font-semibold shadow-sm focus-visible:outline-white',
  secondary:
    'bg-[#202020] text-white border border-[#434240] hover:border-[#A6A6A6] hover:bg-[#282828] focus-visible:outline-white',
  outline:
    'border border-[#434240] bg-transparent text-white hover:bg-[#202020] focus-visible:outline-white',
  ghost:
    'text-[#A6A6A6] hover:bg-[#202020] hover:text-white focus-visible:outline-white',
};

const SIZE_CLASSES = {
  sm: 'min-h-10 px-4 py-2 text-sm',
  md: 'min-h-11 px-5 py-2.5 text-sm',
  lg: 'min-h-12 px-6 py-3 text-base',
};

/**
 * Mobile-friendly button supporting Silver gradient primary style, links, and Router navigation.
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
    'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors duration-150',
    'focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50',
    VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.primary,
    SIZE_CLASSES[size] ?? SIZE_CLASSES.md,
    className
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={classes} {...props}>
        {children}
      </a>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
