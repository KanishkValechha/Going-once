import type { ReactNode } from 'react';
import { CentreLines, CourtLines } from '@/components/brand/CourtLines';
import { Watermark } from '@/components/brand/Logo';
import { cn } from '@/lib/utils';

/**
 * The blue top of every screen, carrying on from the header: what this page is
 * and what is happening right now. Everything below it is white.
 */
export function Band({
  children,
  art = 'lines',
  artClassName,
  className,
}: {
  children: ReactNode;
  /** `lines` for a tournament, in its own sport. `centre` behind a scoreboard. `mark` for pages outside one. */
  art?: 'lines' | 'centre' | 'mark' | 'none';
  artClassName?: string;
  className?: string;
}) {
  return (
    <section data-band className="court under-header">
      {art === 'lines' && <CourtLines className={artClassName} />}
      {art === 'centre' && <CentreLines />}
      {art === 'mark' && <Watermark className={artClassName} />}
      <div className={cn('mx-auto w-full max-w-6xl px-4 pt-4 pb-7 sm:px-6 sm:pt-8 sm:pb-10', className)}>
        {children}
      </div>
    </section>
  );
}

/** A <Band> with a page title, and one live fact beside it. The right-hand corner stays clear for the court lines. */
export function TitleBand({ title, detail, aside }: { title: string; detail?: ReactNode; aside?: ReactNode }) {
  return (
    <Band className="flex flex-col gap-5 sm:flex-row sm:items-end sm:gap-16">
      <div>
        <h1 className="display text-4xl sm:text-6xl">{title}</h1>
        {detail && <p className="mt-2 text-lg text-white/90 sm:mt-3">{detail}</p>}
      </div>
      {aside && <div className="min-w-0 sm:max-w-md">{aside}</div>}
    </Band>
  );
}

/** The white part of a screen, under its <Band>. */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10', className)}>{children}</div>;
}
