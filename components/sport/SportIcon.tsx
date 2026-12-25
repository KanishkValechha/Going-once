import type { ReactNode } from 'react';
import type { Sport } from '@/convex/lib/sports';
import { cn } from '@/lib/utils';

/** Drawn to sit beside the Lucide icons: 24px box, 2px round strokes. */
const SHAPES: Record<Sport, ReactNode> = {
  volleyball: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 12c-1.2-3.6-.8-7 1-9.9M12 12c3.7-.8 7 .1 9.6 2.4M12 12c-2.5 2.8-5.6 4.2-9.1 4.1" />
      <path d="M6.9 3.4c-.9 3.6-.4 7.2 1.5 10.6M21.4 8.7c-3.6-1-7.1-.6-10.4 1.2M9.8 21.8c2.7-2.4 4.3-5.6 4.7-9.5" />
    </>
  ),
  cricket: (
    <>
      <path d="m14.6 9.4 5.9-5.9" />
      <path d="M12.7 7.5 16.5 11.3 8.3 19.6a2.2 2.2 0 0 1-3.1 0l-.8-.8a2.2 2.2 0 0 1 0-3.1z" />
      <circle cx="18" cy="18" r="3" />
    </>
  ),
  football: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="m12 7.6 4.2 3-1.6 4.9H9.4l-1.6-4.9z" />
      <path d="M12 7.6V2.3M16.2 10.6l5.2-1.6M14.6 15.5l3.2 4.4M9.4 15.5l-3.2 4.4M7.8 10.6 2.6 9" />
    </>
  ),
  basketball: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2v20M2 12h20M5 4.9c3.6 4 3.6 10.2 0 14.2M19 4.9c-3.6 4-3.6 10.2 0 14.2" />
    </>
  ),
  // A raider stretching for the line.
  kabaddi: (
    <>
      <circle cx="16.5" cy="5" r="2.2" />
      <path d="m13.8 9.2-4.6 3.3-5.4-1.2M13.8 9.2l1.6 5 4.8 1.6M9.2 12.5l1.4 4.2-4.8 3.6" />
      <path d="M2 22h20" />
    </>
  ),
  // A whistle: something is being played, we just don't know what.
  other: (
    <>
      <circle cx="8.5" cy="14.5" r="6" />
      <path d="M8.5 8.5H21v3.6h-7.1" />
      <circle cx="8.5" cy="14.5" r="1.6" />
      <path d="M12.5 5.5V3M16.5 5.5 17.6 3.4" />
    </>
  ),
};

export function SportIcon({ sport, className }: { sport: Sport; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('size-6 shrink-0', className)}
    >
      {SHAPES[sport]}
    </svg>
  );
}
