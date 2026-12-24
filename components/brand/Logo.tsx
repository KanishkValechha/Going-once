import { cn } from '@/lib/utils';

/**
 * The mark: a raised auction paddle that is also a bat, numbered 1 for
 * "going once". Drawn as one path, so the 1 is a hole and shows whatever is
 * behind it. Colour it with a text-* class.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="8 0 55 62"
      fill="currentColor"
      className={cn('h-8 w-auto shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path
        fillRule="evenodd"
        d="M43.8 5.51C55.95 10.92 60.9 23.63 55.86 34.96C52.12 43.36 44.26 47.75 35.46 47.33C33.85 47.27 32.5 48.09 31.89 49.46L28.23 57.69C27.09 60.24 24.18 61.36 21.62 60.22L17.97 58.59C15.41 57.45 14.3 54.55 15.44 51.99L19.1 43.77C19.71 42.4 19.41 40.85 18.29 39.69C12.1 33.43 10.09 24.65 13.84 16.25C18.88 4.92 31.65 0.1 43.8 5.51ZM35 11.5V11.5L27 15.6V23.6L33.5 21V37.5H43.5V11.5Z"
      />
    </svg>
  );
}

/** Mark plus name. `inline` keeps the name on one line for app headers. */
export function Logo({
  className,
  size = 'md',
  inline = false,
  markClassName = 'text-court',
}: {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  inline?: boolean;
  markClassName?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2 select-none', size === 'lg' && 'gap-3', className)}>
      <LogoMark
        className={cn(size === 'sm' && 'h-7', size === 'md' && 'h-9', size === 'lg' && 'h-14', markClassName)}
      />
      <span
        className={cn(
          'font-display font-black tracking-[-0.025em] [font-stretch:118%]',
          size === 'sm' && 'text-[0.95rem]',
          size === 'md' && 'text-lg',
          size === 'lg' && 'text-3xl',
          inline ? 'leading-none whitespace-nowrap' : 'leading-[0.88]',
        )}
      >
        Going{inline ? ' ' : <br />}Once
      </span>
    </span>
  );
}
