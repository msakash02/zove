import { cn } from '@/utils/cn';

/**
 * Standardized heading block for page sections using #FFFFFF and #A6A6A6 typography.
 */
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  className,
}) {
  const isCentered = align === 'center';

  return (
    <div
      className={cn(
        'max-w-2xl',
        isCentered ? 'mx-auto text-center' : 'text-left',
        className
      )}
    >
      {eyebrow ? (
        <p className="text-xs font-semibold tracking-wider text-[#D4AF37] uppercase">
          {eyebrow}
        </p>
      ) : null}
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
        {title}
      </h2>
      {description ? (
        <p className="mt-3 text-sm leading-relaxed text-[#A6A6A6] sm:text-base">
          {description}
        </p>
      ) : null}
    </div>
  );
}
