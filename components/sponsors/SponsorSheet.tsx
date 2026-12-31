'use client';

import { inRows } from '@/components/sponsors/inRows';
import { SponsorLogo } from '@/components/sponsors/SponsorLogo';
import { useSponsors } from '@/components/sponsors/SponsorsProvider';
import { cn } from '@/lib/utils';

/**
 * Every sponsor at once on white, for a picture that is saved and for the big screen between players. Everything in it
 * is in `em`, so the text size sets the size of the logos.
 */
export function SponsorSheet({ withoutTitle, className }: { withoutTitle?: boolean; className?: string }) {
  const sponsors = useSponsors();
  const title = withoutTitle ? undefined : sponsors.find((s) => s.isTitle);
  const others = sponsors.filter((s) => !s.isTitle);
  if (!title && others.length === 0) return null;
  return (
    <section
      aria-label="Sponsors"
      className={cn('flex flex-col items-center gap-[1em] bg-surface text-center text-foreground', className)}
    >
      {title && (
        <div>
          <p className="mb-[0.5em] font-semibold text-muted-foreground">Title sponsor</p>
          <SponsorLogo sponsor={title} box={[24, 7.5]} />
        </div>
      )}
      {others.length > 0 && (
        <div className={cn('w-full', title && 'border-t border-border pt-[1em]')}>
          <p className="mb-[0.5em] font-semibold text-muted-foreground">
            {others.length === 1 ? 'Sponsor' : 'Sponsors'}
          </p>
          <div className="flex flex-col gap-[0.6em]">
            {inRows(others, 4).map((row) => (
              <ul key={row[0]._id} className="flex items-center justify-center gap-x-[1.1em]">
                {row.map((s) => (
                  <li key={s._id}>
                    <SponsorLogo sponsor={s} box={others.length > 3 ? [7.4, 3.3] : [9.5, 4.2]} />
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
