'use client';

import type { ReactNode } from 'react';
import { useSport } from '@/components/sport/SportProvider';
import type { Sport } from '@/convex/lib/sports';
import { cn } from '@/lib/utils';

type Variant = 'corner' | 'centre';

/**
 * Real markings for each playing area, in a 400 by 400 box pinned to the bottom
 * right of the panel. Long lines run far past the box so they reach the edges
 * of wide or tall panels.
 */
const LINES: Record<Sport, Record<Variant, ReactNode>> = {
  volleyball: {
    // The net where it meets the sideline, with an attack line beside it.
    corner: (
      <>
        <path d="M-4000 372H4000" />
        <path d="M222-4000V372" />
        <path d="M352-4000V388M364-4000V388" />
        <path d="M340 388H376" strokeWidth={8} />
      </>
    ),
    // Side on: net in the middle, an attack line each side.
    centre: (
      <>
        <path d="M-4000 14H4000M-4000 386H4000" />
        <path d="M274-4000V4000M286-4000V4000" />
        <path d="M190 14V386M370 14V386" />
      </>
    ),
  },
  cricket: {
    // The boundary rope and the inner ring, cut by the corner of the panel.
    corner: (
      <>
        <circle cx="430" cy="430" r="330" />
        <circle cx="430" cy="430" r="205" strokeDasharray="22 16" />
        <path d="M340 372 372 340M326 358 358 326" />
      </>
    ),
    // The pitch from above: creases, stumps and the inner ring.
    centre: (
      <>
        <ellipse cx="270" cy="200" rx="150" ry="180" strokeDasharray="22 16" />
        <path d="M238 76H302V324H238Z" />
        <path d="M222 108H318M222 292H318" />
        <path d="M262 90V98M270 90V98M278 90V98M262 302V310M270 302V310M278 302V310" />
      </>
    ),
  },
  football: {
    corner: (
      <>
        <path d="M-4000 372H372V-4000" />
        <path d="M150 372V252H372" />
        <path d="M210 252a70 70 0 0 1 162-28" />
        <path d="M372 330a42 42 0 0 0-42 42" />
      </>
    ),
    centre: (
      <>
        <path d="M280-4000V4000" />
        <circle cx="280" cy="200" r="92" />
        <circle cx="280" cy="200" r="5" fill="var(--court-line)" />
      </>
    ),
  },
  basketball: {
    // Three-point line, the key and the hoop.
    corner: (
      <>
        <path d="M-4000 372H4000" />
        <path d="M60 372V300a160 160 0 0 1 320 0v72" />
        <path d="M165 372V212H275V372" />
        <path d="M165 212a55 55 0 0 1 110 0" />
        <circle cx="220" cy="338" r="14" />
      </>
    ),
    centre: (
      <>
        <path d="M280-4000V4000" />
        <circle cx="280" cy="200" r="86" />
        <circle cx="280" cy="200" r="34" />
      </>
    ),
  },
  kabaddi: {
    // End line, bonus line, baulk line, and the lobby down the side.
    corner: (
      <>
        <path d="M-4000 372H372V-4000" />
        <path d="M300-4000V318M214-4000V318" />
        <path d="M-4000 318H372" />
      </>
    ),
    centre: (
      <>
        <path d="M280-4000V4000" strokeWidth={8} />
        <path d="M176 14V386M384 14V386" />
        <path d="M116 14V386" strokeDasharray="22 16" />
        <path d="M-4000 14H4000M-4000 386H4000" />
      </>
    ),
  },
  // A sports hall floor, where one game's lines run over another's.
  other: {
    corner: (
      <>
        <path d="M-4000 372H372V-4000" />
        <path d="M130 372a150 150 0 0 1 242-118" />
        <path d="M318 372V-1200" strokeDasharray="22 16" />
      </>
    ),
    centre: (
      <>
        <path d="M280-4000V4000" />
        <path d="M-4000 14H4000M-4000 386H4000" />
        <path d="M190 14V386M370 14V386" strokeDasharray="22 16" />
        <circle cx="280" cy="200" r="60" />
      </>
    ),
  },
};

/** Floor markings, in a slightly lighter blue, behind a `.court` panel, drawn for the sport being played. */
export function CourtLines({
  variant = 'corner',
  sport,
  className,
}: {
  variant?: Variant;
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
      className={cn('pointer-events-none absolute inset-0 -z-10 size-full', className)}
    >
      {LINES[sport ?? current][variant]}
    </svg>
  );
}
