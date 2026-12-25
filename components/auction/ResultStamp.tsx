import { cn } from '@/lib/utils';

/**
 * The gavel comes down: a tilted SOLD or UNSOLD stamp for a `.court` panel.
 * Capitals sit high on their line, so the padding is uneven to centre them.
 */
export function ResultStamp({ sold, className }: { sold: boolean; className?: string }) {
  return (
    <p
      className={cn(
        'display inline-block animate-stamp rounded-lg px-[0.3em] pt-[0.205em] pb-[0.075em] text-6xl uppercase',
        sold ? 'bg-ball text-ink' : 'border-[0.07em] border-white text-white',
        className,
      )}
    >
      {sold ? 'Sold' : 'Unsold'}
    </p>
  );
}
