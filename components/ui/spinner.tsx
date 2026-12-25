import { cn } from '@/lib/utils';

/** A ball bouncing on a line. */
function Spinner({
  className,
  label = 'Loading',
  offline = false,
}: {
  className?: string;
  label?: string;
  /** For work that doesn't wait for live data. */
  offline?: boolean;
}) {
  return (
    <div
      role="status"
      className={cn('flex flex-col items-center justify-center gap-3 p-10 text-muted-foreground', className)}
    >
      <span aria-hidden className="flex h-7 w-9 flex-col items-center justify-end border-b-[3px] border-court">
        <span className="size-3 animate-bounce rounded-full bg-court" />
      </span>
      {/* The connection notice says why nothing is loading. */}
      <span className={cn(!offline && 'cut-off:invisible')}>{label}</span>
    </div>
  );
}

export { Spinner };
