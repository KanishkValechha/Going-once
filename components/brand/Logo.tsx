import { G, LOGO_BOX, MARK_BOX, ONE, ONE_BOX, WORDS } from '@/components/brand/paths';
import { cn } from '@/lib/utils';

/**
 * `blue`: on court blue or ink, with the 1 in yellow. `white`: on a white page.
 * `mono`: one colour, taken from the text around it, for small sizes and for
 * yellow backgrounds.
 */
type Tone = 'blue' | 'white' | 'mono';

const FILLS: Record<Tone, { g: string; one: string; words: string }> = {
  blue: { g: '#fff', one: 'var(--ball)', words: '#fff' },
  white: { g: 'var(--court)', one: 'var(--ink)', words: 'var(--ink)' },
  mono: { g: 'currentColor', one: 'currentColor', words: 'currentColor' },
};

/** The G1 on its own: a G whose last stroke is the 1 in "going once" and in first place. */
export function LogoMark({ className, tone = 'blue' }: { className?: string; tone?: Tone }) {
  const fill = FILLS[tone];
  return (
    <svg viewBox={MARK_BOX} aria-hidden className={cn('h-8 w-auto shrink-0', className)}>
      <path fill={fill.g} d={G} />
      <path fill={fill.one} d={ONE} />
    </svg>
  );
}

/** The G1 with the name. Set the size with a height class. */
export function Logo({ className, tone = 'blue' }: { className?: string; tone?: Tone }) {
  const fill = FILLS[tone];
  return (
    <svg viewBox={LOGO_BOX} role="img" aria-label="Going Once" className={cn('h-10 w-auto shrink-0', className)}>
      <path fill={fill.g} d={G} />
      <path fill={fill.one} d={ONE} />
      <path fill={fill.words} d={WORDS} />
    </svg>
  );
}

/** The 1 cut out of the logo. Whoever is top of a table wears it. */
export function LogoOne({ className }: { className?: string }) {
  return (
    <svg viewBox={ONE_BOX} aria-hidden fill="currentColor" className={cn('h-[1em] w-auto', className)}>
      <path d={ONE} />
    </svg>
  );
}

/** A giant G1 running off the right of a blue panel that belongs to no one sport. */
export function Watermark({ className }: { className?: string }) {
  return (
    <svg
      viewBox={MARK_BOX}
      aria-hidden
      fill="var(--court-line)"
      className={cn(
        'pointer-events-none absolute top-1/2 -right-24 -z-10 h-[max(125%,30rem)] w-auto -translate-y-1/2',
        className,
      )}
    >
      <path d={G} />
      <path d={ONE} />
    </svg>
  );
}
