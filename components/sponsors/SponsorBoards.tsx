'use client';

import { useEffect, useState } from 'react';
import { SponsorBoard } from '@/components/sponsors/SponsorBoard';
import { useSponsors, type Sponsor } from '@/components/sponsors/SponsorsProvider';
import { inRows } from '@/helpers/inRows';
import { isDark } from '@/helpers/logo';
import { cn } from '@/lib/utils';

const TURN_MS = 8000;

/**
 * The boards along the edge of the pitch. They stand where the court ends, on every page that has one: the title
 * sponsor over the others on a phone, and one row `--sponsors` tall on a wide screen.
 */
export function SponsorBoards({ className }: { className?: string }) {
  const sponsors = useSponsors();
  const title = sponsors.find((s) => s.isTitle);
  const others = sponsors.filter((s) => !s.isTitle);
  if (sponsors.length === 0) return null;
  const wideRows = inRows(others, 4);
  return (
    <section
      aria-label="Sponsors"
      className={cn('flex flex-col gap-[3px] bg-ink py-[3px] lg:h-(--sponsors) lg:flex-row', className)}
    >
      {title && (
        <div className="relative h-24 min-w-0 lg:h-full lg:flex-3">
          <TitleTab color={title.logoColor} />
          <SponsorBoard sponsor={title} />
        </div>
      )}
      {others.length > 0 && (
        <div
          style={{ flexGrow: 2 * Math.max(...wideRows.map((row) => row.length)) }}
          className={cn('min-w-0 lg:h-full lg:basis-0', title ? 'h-17' : 'h-24')}
        >
          <TakingTurns rows={inRows(others, 2)} className="lg:hidden" />
          <TakingTurns rows={wideRows} className="max-lg:hidden" />
        </div>
      )}
    </section>
  );
}

/** Says who the title sponsor is, on a tab that stands on their board, so the logo keeps the board to itself. */
function TitleTab({ color = '#ffffff' }: { color?: string }) {
  return (
    <p
      style={{ backgroundColor: color }}
      className={cn(
        'absolute bottom-full left-1/2 -translate-x-1/2 rounded-t-lg px-4 pt-1 text-sm leading-tight font-semibold whitespace-nowrap tv:px-5 tv:pt-1.5 tv:text-xl tv:leading-tight',
        isDark(color) ? 'text-white' : 'text-ink',
      )}
    >
      Title sponsor
    </p>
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
      {rows.map((row, index) => (
        <ul
          key={index}
          className={cn(
            'flex min-h-0 min-w-0 [grid-area:1/1]',
            index === now && 'z-1',
            index !== now && index !== before && 'invisible',
          )}
        >
          {row.map((sponsor, column) => (
            <li
              key={sponsor._id}
              style={{ animationDelay: `${column * 90}ms` }}
              className={cn(
                'min-w-0 flex-1 border-r-[3px] border-ink last:border-r-0',
                turn > 0 && index === now && 'animate-board',
              )}
            >
              <SponsorBoard sponsor={sponsor} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
