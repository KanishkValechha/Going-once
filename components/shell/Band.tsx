import type { ReactNode } from 'react';
import { CourtLines } from '@/components/brand/CourtLines';
import { Watermark } from '@/components/brand/Logo';
import { cn } from '@/lib/utils';

/**
 * The blue top of every screen, carrying on from the header: what this page is
 * and what is happening right now. Everything below it is white.
 */
export function Band({
  children,
  art = 'lines',
  className,
}: {
  children: ReactNode;
  /** `lines` for a tournament, in its own sport. `mark` for pages outside one. */
  art?: 'lines' | 'mark' | 'none';
  className?: string;
}) {
  return (
    <section className="court">
      {art === 'lines' && <CourtLines />}
      {art === 'mark' && <Watermark />}
      <div className={cn('mx-auto w-full max-w-6xl px-4 pt-4 pb-7 sm:px-6 sm:pt-8 sm:pb-10', className)}>
        {children}
      </div>
    </section>
  );
}

/** The white part of a screen, under its <Band>. */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10', className)}>{children}</div>;
}
