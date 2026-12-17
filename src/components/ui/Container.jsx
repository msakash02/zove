import { cn } from '@/utils/cn';

/**
 * Mobile-first responsive content container.
 */
export function Container({ children, className, as: Component = 'div', ...props }) {
  return (
    <Component
      className={cn('mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8', className)}
      {...props}
    >
      {children}
    </Component>
  );
}
