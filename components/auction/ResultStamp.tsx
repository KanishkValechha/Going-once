import { cn } from '@/lib/utils';

/** The gavel comes down: a tilted SOLD or UNSOLD stamp for a `.court` panel. */
export function ResultStamp({ sold, className }: { sold: boolean; className?: string }) {
  return (
    <p
      className={cn(
        'display inline-block animate-stamp rounded-lg px-[0.3em] py-[0.14em] text-6xl uppercase',
        sold ? 'bg-ball text-ink' : 'border-[0.07em] border-white text-white',
        className,
      )}
    >
      {sold ? 'Sold' : 'Unsold'}
    </p>
  );
}
