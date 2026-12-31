'use client';

import { useEffect, useState } from 'react';
import { inRows, SponsorBoard } from '@/components/sponsors/SponsorBoard';
import { useSponsors, type Sponsor } from '@/components/sponsors/SponsorsProvider';
import { SPONSOR_SIZES } from '@/convex/lib/sponsors';
import { cn } from '@/lib/utils';

const TURN_MS = 8000;

/** How many boards of a size stand side by side, and how wide one is next to the other sizes. */
const LANES = {
  large: { phone: 1, wide: 2, weight: 3, height: 'h-24' },
  medium: { phone: 2, wide: 4, weight: 2, height: 'h-17' },
  small: { phone: 3, wide: 3, weight: 1.4, height: 'h-13' },
};

/**
 * The boards along the edge of the pitch. They stand where the court ends, on every page that has one: a row for each
 * size on a phone, and one row `--sponsors` tall on a wide screen.
 */
export function SponsorBoards({ className }: { className?: string }) {
  const sponsors = useSponsors();
  const lanes = SPONSOR_SIZES.map((size) => ({ size, list: sponsors.filter((s) => s.size === size) })).filter(
    ({ list }) => list.length > 0,
  );
  if (lanes.length === 0) return null;
  return (
    <section
      aria-label="Sponsors"
      className={cn('flex flex-col gap-[3px] bg-ink py-[3px] lg:h-(--sponsors) lg:flex-row', className)}
    >
      {lanes.map(({ size, list }) => {
        const { phone, wide, weight, height } = LANES[size];
        const phoneRows = inRows(list, phone);
        // One sponsor alone gets the whole edge, repeated the way a real ground does it.
        const wideRows = sponsors.length === 1 ? [[list[0], list[0], list[0]]] : inRows(list, wide);
        return (
          <div
            key={size}
            style={{ flexGrow: weight * Math.max(...wideRows.map((row) => row.length)) }}
            className={cn('min-w-0 lg:h-full lg:basis-0', lanes.length === 1 ? 'h-24' : height)}
          >
            <TakingTurns rows={phoneRows} className="lg:hidden" />
            <TakingTurns rows={wideRows} className="max-lg:hidden" />
          </div>
        );
      })}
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
              <SponsorBoard {...s} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
