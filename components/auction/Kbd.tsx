import { cn } from '@/lib/utils';

/** A keyboard hint. Desktop only, since phones have no keys to press. */
export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      aria-hidden
      className={cn(
        'hidden h-6 min-w-6 shrink-0 items-center justify-center rounded-sm border border-input/60 px-1.5 font-sans text-[0.8125rem] font-semibold text-muted-foreground lg:inline-flex',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
