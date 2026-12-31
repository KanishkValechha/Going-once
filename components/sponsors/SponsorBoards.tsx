'use client';

import { useEffect, useState } from 'react';
import { inRows } from '@/components/sponsors/inRows';
import { SponsorBoard } from '@/components/sponsors/SponsorBoard';
import { useSponsors, type Sponsor } from '@/components/sponsors/SponsorsProvider';
import { cn } from '@/lib/utils';

const TURN_MS = 8000;

/**
 * The boards along the edge of the pitch. They stand where the court ends, on every page that has one: the title
 * sponsor over the others on a phone, and one row `--sponsors` tall on a wide screen.
 */
export function SponsorBoards({ className }: { className?: string }) {
  const sponsors = useSponsors();
  const title = sponsors.filter((s) => s.isTitle);
  const others = sponsors.filter((s) => !s.isTitle);
  if (sponsors.length === 0) return null;
  // One sponsor alone gets the whole edge, repeated the way a real ground does it.
  const across = (row: Sponsor[]) => (sponsors.length === 1 ? [row[0], row[0], row[0]] : row);
  const wideRows = inRows(others, 4).map(across);
  return (
    <section
      aria-label="Sponsors"
      className={cn('flex flex-col gap-[3px] bg-ink py-[3px] lg:h-(--sponsors) lg:flex-row', className)}
    >
      {title.length > 0 && (
        <div className="h-24 min-w-0 lg:h-full lg:flex-3">
          <TakingTurns rows={[title]} className="lg:hidden" />
          <TakingTurns rows={[across(title)]} className="max-lg:hidden" />
        </div>
      )}
      {others.length > 0 && (
        <div
          style={{ flexGrow: 2 * Math.max(...wideRows.map((row) => row.length)) }}
          className={cn('min-w-0 lg:h-full lg:basis-0', title.length > 0 ? 'h-17' : 'h-24')}
        >
          <TakingTurns rows={inRows(others, 2)} className="lg:hidden" />
          <TakingTurns rows={wideRows} className="max-lg:hidden" />
        </div>
      )}
    </section>
  );
}

/** One row of boards. With more than one, each row rolls up over the last, board by board. */
function TakingTurns({ rows, className }: { rows: Sponsor[][]; className: string }) {
  const [turn, setTurn] = useState(0);
  const waiting = rows.length > 1;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setTurn((t) => t + 1), TURN_MS);
    return () => clearInterval(timer);
  }, [waiting]);

  const now = turn % rows.length;
  const before = (turn - 1) % rows.length;
  return (
    <div className={cn('grid size-full', className)}>
      {rows.map((row, i) => (
        <ul
          key={i}
          className={cn('flex min-h-0 min-w-0 [grid-area:1/1]', i === now ? 'z-1' : i !== before && 'invisible')}
        >
          {row.map((s, place) => (
            <li
              key={place}
              aria-hidden={row.indexOf(s) < place}
              style={{ animationDelay: `${place * 90}ms` }}
              className={cn(
                'min-w-0 flex-1 border-r-[3px] border-ink last:border-r-0',
                turn > 0 && i === now && 'animate-board',
              )}
            >
              <SponsorBoard sponsor={s} label={s.isTitle && place === 0 ? 'Title sponsor' : undefined} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
