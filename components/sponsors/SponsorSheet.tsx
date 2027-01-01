'use client';

import type { ReactNode } from 'react';
import { SponsorLogo } from '@/components/sponsors/SponsorLogo';
import { useSponsors } from '@/components/sponsors/SponsorsProvider';
import { inRows } from '@/helpers/inRows';
import { cn } from '@/lib/utils';

/**
 * The sponsors at once on white, for a picture that is saved and for the big screen between players. Everything in it
 * is in `em`, so the text size sets the size of the logos.
 */
export function SponsorSheet({ only, className }: { only?: 'title' | 'others'; className?: string }) {
  const sponsors = useSponsors();
  const title = only === 'others' ? undefined : sponsors.find((s) => s.isTitle);
  const others = only === 'title' ? [] : sponsors.filter((s) => !s.isTitle);
  if (!title && others.length === 0) return null;
  return (
    <section
      aria-label="Sponsors"
      className={cn('flex flex-col items-center gap-[0.9em] bg-surface text-center text-foreground', className)}
    >
      {title && (
        <div>
          <Label>Title sponsor</Label>
          <SponsorLogo sponsor={title} box={[22, 7]} />
        </div>
      )}
      {others.length > 0 && (
        <div className={cn('w-full', title && 'border-t border-border pt-[0.8em]')}>
          <Label>{others.length === 1 ? 'Sponsor' : 'Sponsors'}</Label>
          <div className="flex flex-col gap-[0.6em]">
            {inRows(others, 4).map((row) => (
              <ul key={row[0]._id} className="flex items-center justify-center gap-x-[0.9em]">
                {row.map((sponsor) => (
                  <li key={sponsor._id}>
                    <SponsorLogo sponsor={sponsor} box={others.length > 3 ? [7, 4.2] : [9.5, 4.2]} />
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

function Label({ children }: { children: ReactNode }) {
  return <p className="mb-[0.4em] font-semibold text-muted-foreground">{children}</p>;
}
