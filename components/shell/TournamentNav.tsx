'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, Gavel, House, ListOrdered, Settings, Shirt, Swords } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useScrolled } from '@/lib/useScrolled';
import { lineFit } from '@/helpers/fit';
import { cn } from '@/lib/utils';

type Where = { id: string; /** A match is being played. */ live?: boolean };
type HeaderProps = Where & {
  /** Left out until it is known. */ name?: string;
  /** Beside the settings. */ action?: ReactNode;
};

// Every route is dynamic, because the root layout reads the session. Next only fetches those before a tap when told to.
// Without `prefetch`, a tap does nothing until the server has answered.

/** The five places in a tournament, in the order you use them. */
const PLACES = [
  { segment: '', label: 'Home', icon: House },
  { segment: '/squads', label: 'Squads', icon: Shirt },
  { segment: '/auction', label: 'Auction', icon: Gavel },
  { segment: '/matches', label: 'Matches', icon: Swords },
  { segment: '/table', label: 'Table', icon: ListOrdered },
] as const;

function usePlaces({ id, live }: Where) {
  const pathname = usePathname();
  const base = `/admin/${id}`;
  return PLACES.map((p) => ({
    ...p,
    href: `${base}${p.segment}`,
    active: pathname === `${base}${p.segment}`,
    live: p.segment === '/matches' && !!live,
  }));
}

/**
 * The header and tabs around every tournament screen except the auction console, which takes the whole screen. It needs
 * no data but the id, so it can be up before the tournament is.
 */
export function WorkspaceShell({ children, ...header }: HeaderProps & { children: ReactNode }) {
  return (
    // The tab row makes this header taller from `md` up.
    <div className="[--header:calc(4rem+env(safe-area-inset-top))] md:[--header:calc(7rem+env(safe-area-inset-top))]">
      <TournamentHeader {...header} />
      <main tabIndex={-1} className="pb-28 outline-none md:pb-16">
        {children}
      </main>
      <TournamentTabBar id={header.id} live={header.live} />
    </div>
  );
}

/** Top bar: back, tournament name, on-air control and settings, plus tabs on desktop. */
function TournamentHeader({ id, name, live, action }: HeaderProps) {
  const places = usePlaces({ id, live });
  const settingsActive = usePathname().endsWith('/settings');
  const scrolled = useScrolled();

  return (
    <header
      data-scrolled={scrolled || undefined}
      className="page-header sticky top-0 z-30 pt-[env(safe-area-inset-top)]"
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-2 sm:pr-3 sm:pl-6">
        <Button variant="court-ghost" size="icon" asChild className="sm:-ml-3">
          <Link href="/admin" prefetch aria-label="All tournaments">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <div className="flex min-w-0 flex-1">
          {name && (
            <Link href={`/admin/${id}`} prefetch className="flex min-h-11 min-w-0 flex-1 items-center rounded-lg">
              {/* Two smaller lines on phones, so longer names still fit beside the buttons. */}
              <span
                style={lineFit(name)}
                className="heading line-clamp-2 text-[0.9375rem] leading-[1.2] max-sm:font-bold max-sm:tracking-normal max-sm:[font-stretch:88%] sm:line-clamp-1 sm:text-xl"
              >
                {name}
              </span>
            </Link>
          )}
        </div>
        {action}
        {/* Solid, so no court line shows through the icon. */}
        <Button
          variant="court-ghost"
          size="icon"
          asChild
          className={cn('hover:bg-court-deep', settingsActive ? 'bg-court-deep' : 'bg-court')}
        >
          <Link
            href={`/admin/${id}/settings`}
            prefetch
            aria-label="Settings"
            aria-current={settingsActive ? 'page' : undefined}
          >
            <Settings className="size-5" />
          </Link>
        </Button>
      </div>
      <nav aria-label="Tournament" className="mx-auto hidden max-w-6xl gap-1 px-6 md:flex">
        {places.map((p) => (
          <Link
            key={p.label}
            href={p.href}
            prefetch
            aria-current={p.active ? 'page' : undefined}
            className={cn(
              'flex h-12 items-center gap-2 border-b-[3px] px-3 font-semibold transition-colors',
              p.active ? 'border-white' : 'border-transparent text-white/85 hover:text-white',
            )}
          >
            <p.icon className="size-[1.15em]" aria-hidden />
            {p.label}
            {p.live && <LiveDot className="ring-2 ring-white" />}
          </Link>
        ))}
      </nav>
    </header>
  );
}

/** Thumb-reach tabs on phones. */
function TournamentTabBar(where: Where) {
  const places = usePlaces(where);
  return (
    <nav
      aria-label="Tournament"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {places.map((p) => (
          <Link
            key={p.label}
            href={p.href}
            prefetch
            aria-current={p.active ? 'page' : undefined}
            className={cn(
              'relative flex h-16 flex-col items-center justify-center gap-1 text-[0.8125rem] font-semibold transition-colors',
              p.active ? 'text-court' : 'text-muted-foreground',
            )}
          >
            {p.active && <span aria-hidden className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-court" />}
            <span className="relative">
              <p.icon className="size-[1.375rem]" strokeWidth={p.active ? 2.5 : 2} aria-hidden />
              {p.live && <LiveDot className="absolute -top-1 -right-1.5 ring-2 ring-surface" />}
            </span>
            {p.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn('size-2.5 rounded-full bg-live', className)}>
      <span className="sr-only">Match on now</span>
    </span>
  );
}
