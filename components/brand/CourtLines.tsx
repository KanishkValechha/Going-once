'use client';

import type { ReactNode } from 'react';
import { useSport } from '@/components/sport/SportProvider';
import type { Sport } from '@/convex/lib/sports';
import { cn } from '@/lib/utils';

/**
 * Real markings for each playing area, in a 400 by 400 box pinned to the bottom
 * right of the panel. Long lines run far past the box so they reach the edges
 * of wide or tall panels.
 */
const LINES: Record<Sport, ReactNode> = {
  // The net where it meets the sideline, with an attack line beside it.
  volleyball: (
    <>
      <path d="M-4000 372H4000" />
      <path d="M262-4000V372" />
      <path d="M352-4000V388M364-4000V388" />
      <path d="M340 388H376" strokeWidth={8} />
    </>
  ),
  // The boundary rope and the inner ring, cut by the corner of the panel.
  cricket: (
    <>
      <circle cx="430" cy="430" r="330" />
      <circle cx="430" cy="430" r="205" strokeDasharray="22 16" />
      <path d="M340 372 372 340M326 358 358 326" />
    </>
  ),
  football: (
    <>
      <path d="M-4000 372H372V-4000" />
      <path d="M150 372V252H372" />
      <path d="M210 252a70 70 0 0 1 162-28" />
      <path d="M372 330a42 42 0 0 0-42 42" />
    </>
  ),
  // Three-point line, the key and the hoop.
  basketball: (
    <>
      <path d="M-4000 372H4000" />
      <path d="M60 372V300a160 160 0 0 1 320 0v72" />
      <path d="M165 372V212H275V372" />
      <path d="M165 212a55 55 0 0 1 110 0" />
      <circle cx="220" cy="338" r="14" />
    </>
  ),
  // End line, bonus line, baulk line, and the lobby down the side.
  kabaddi: (
    <>
      <path d="M-4000 372H372V-4000" />
      <path d="M300-4000V318M214-4000V318" />
      <path d="M-4000 318H372" />
    </>
  ),
  // A sports hall floor, where one game's lines run over another's.
  other: (
    <>
      <path d="M-4000 372H372V-4000" />
      <path d="M130 372a150 150 0 0 1 242-118" />
      <path d="M318 372V-1200" strokeDasharray="22 16" />
    </>
  ),
};

/** Floor markings, in a slightly lighter blue, behind a `.court` panel, drawn for the sport being played. */
export function CourtLines({
  sport,
  className,
}: {
  /** Only needed to override the tournament's own sport. */
  sport?: Sport;
  className?: string;
}) {
  const current = useSport();
  return (
    <svg
      aria-hidden
      viewBox="0 0 400 400"
      preserveAspectRatio="xMaxYMax meet"
      fill="none"
      stroke="var(--court-line)"
      strokeWidth={6}
      className={cn(
        // Smaller screens have no corner that text doesn't reach, so the lines start at `lg`.
        'pointer-events-none absolute right-0 bottom-0 -z-10 size-72 overflow-visible max-lg:hidden xl:size-96',
        className,
      )}
    >
      {LINES[sport ?? current]}
    </svg>
  );
}

/** The middle of each court, in a 500 by 500 box as tall as the panel. */
const CENTRE: Record<Sport, ReactNode> = {
  // The net, with an attack line on each side.
  volleyball: <path d="M250 0V500M20 0V500M480 0V500" />,
  // The inner ring.
  cricket: <circle cx="250" cy="250" r="310" strokeDasharray="22 16" />,
  football: (
    <>
      <path d="M250 0V500" />
      <circle cx="250" cy="250" r="225" />
    </>
  ),
  basketball: (
    <>
      <path d="M250 0V500" />
      <circle cx="250" cy="250" r="205" />
      <circle cx="250" cy="250" r="235" />
    </>
  ),
  // The mid line, with a baulk line and a bonus line on each side.
  kabaddi: <path d="M250 0V500M20 0V500M-40 0V500M480 0V500M540 0V500" />,
  other: <path d="M250 0V500" strokeDasharray="22 16" />,
};

/**
 * Centre court, behind a scoreboard that has a team on each side. Whatever sits
 * in the middle needs a <CentreGap> so the centre line stops around it.
 */
export function CentreLines() {
  const sport = useSport();
  return (
    <svg
      aria-hidden
      viewBox="0 0 500 500"
      fill="none"
      stroke="var(--court-line)"
      strokeWidth={6}
      className="pointer-events-none absolute top-0 left-1/2 -z-10 aspect-square h-full -translate-x-1/2 overflow-visible max-lg:hidden"
    >
      {CENTRE[sport]}
    </svg>
  );
}

/** Each whole court from above, in a 300 by 400 box. */
const TILE: Record<Sport, ReactNode> = {
  // The net across the middle, with an attack line on each side.
  volleyball: <path d="M-200 200H500M-200 105H500M-200 295H500" />,
  // The boundary rope and the inner ring.
  cricket: (
    <>
      <circle cx="150" cy="200" r="186" />
      <circle cx="150" cy="200" r="128" strokeDasharray="20 14" />
    </>
  ),
  football: (
    <>
      <path d="M-200 200H500M60-200V64H240V-200M60 600V336H240V600" />
      <circle cx="150" cy="200" r="92" />
    </>
  ),
  // The key and the three-point arc at each end.
  basketball: (
    <>
      <path d="M-200 200H500M95-200V74H205V-200M95 600V326H205V600" />
      <path d="M34-200V62A122 122 0 0 0 266 62V-200M34 600V338A122 122 0 0 1 266 338V600" />
      <circle cx="150" cy="200" r="44" />
    </>
  ),
  // The mid line, with a baulk line and a bonus line on each side.
  kabaddi: <path d="M-200 200H500M-200 120H500M-200 84H500M-200 280H500M-200 316H500" />,
  other: (
    <>
      <path d="M-200 200H500" strokeDasharray="20 14" />
      <circle cx="150" cy="200" r="110" strokeDasharray="20 14" />
    </>
  ),
};

/** The court painted on the champion's yellow tile, so the prize belongs to the sport it was won in. */
export function TileLines() {
  const sport = useSport();
  return (
    <svg
      aria-hidden
      viewBox="0 0 300 400"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      stroke="var(--ball-deep)"
      strokeWidth={9}
      className="pointer-events-none absolute inset-0 -z-10 size-full"
    >
      {TILE[sport]}
    </svg>
  );
}

/** Interrupts the centre line behind the text of its `relative` parent. */
export function CentreGap() {
  return (
    <span aria-hidden className="absolute -inset-y-5 left-1/2 -z-10 w-8 -translate-x-1/2 bg-court max-lg:hidden" />
  );
}
