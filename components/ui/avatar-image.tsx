import { initials } from '@/helpers/format';
import { cn } from '@/lib/utils';

/** A player's photo, or their initials when there isn't one. */
function AvatarImage({ src, name, className }: { src?: string | null; name: string; className?: string }) {
  const base = 'size-11 shrink-0 overflow-hidden rounded-lg bg-court-tint object-cover';
  if (src) return <img loading="lazy" src={src} alt="" className={cn(base, className)} />;
  return (
    <span aria-hidden className={cn(base, 'figure flex items-center justify-center text-base text-court', className)}>
      {initials(name)}
    </span>
  );
}

export { AvatarImage };
