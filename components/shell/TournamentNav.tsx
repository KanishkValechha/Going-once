'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, Gavel, House, ListOrdered, Settings, Shirt, Swords } from 'lucide-react';
import { useTournament } from '@/components/shell/TournamentContext';
import { LiveLinkButton } from '@/components/shell/LiveLink';
import { Button } from '@/components/ui/button';
import { useScrolled } from '@/lib/useScrolled';
import { cn } from '@/lib/utils';

/** The five places in a tournament, in the order you use them. */
const PLACES = [
  { segment: '', label: 'Home', icon: House },
  { segment: '/squads', label: 'Squads', icon: Shirt },
  { segment: '/auction', label: 'Auction', icon: Gavel },
  { segment: '/matches', label: 'Matches', icon: Swords },
  { segment: '/table', label: 'Table', icon: ListOrdered },
] as const;

function usePlaces() {
  const { id, progress } = useTournament();
  const pathname = usePathname();
  const base = `/admin/${id}`;
  return PLACES.map((p) => ({
    ...p,
    href: `${base}${p.segment}`,
    active: pathname === `${base}${p.segment}`,
    live: p.segment === '/matches' && progress.liveMatchCount > 0,
  }));
}

/** Top bar: back, tournament name, on-air control and settings, plus tabs on desktop. */
export function TournamentHeader() {
  const { id, tournament } = useTournament();
  const places = usePlaces();
  const settingsActive = usePathname().endsWith('/settings');
  const scrolled = useScrolled();

  return (
    <header
      data-scrolled={scrolled || undefined}
      className="page-header sticky top-0 z-30 pt-[env(safe-area-inset-top)]"
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-2 sm:pr-3 sm:pl-6">
        <Button variant="court-ghost" size="icon" asChild className="sm:-ml-3">
          <Link href="/admin" aria-label="All tournaments">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <Link href={`/admin/${id}`} className="flex min-h-11 min-w-0 flex-1 items-center rounded-lg">
          {/* Two smaller lines on phones, so longer names still fit beside the buttons. */}
          <span className="heading line-clamp-2 text-[0.9375rem] leading-[1.2] max-sm:font-bold max-sm:tracking-normal max-sm:[font-stretch:88%] sm:line-clamp-1 sm:text-xl">
            {tournament.name}
          </span>
        </Link>
        <LiveLinkButton onCourt />
        {/* Solid, so no court line shows through the icon. */}
        <Button
          variant="court-ghost"
          size="icon"
          asChild
          className={cn('hover:bg-court-deep', settingsActive ? 'bg-court-deep' : 'bg-court')}
        >
          <Link href={`/admin/${id}/settings`} aria-label="Settings" aria-current={settingsActive ? 'page' : undefined}>
            <Settings className="size-5" />
          </Link>
        </Button>
      </div>
      <nav aria-label="Tournament" className="mx-auto hidden max-w-6xl gap-1 px-6 md:flex">
        {places.map((p) => (
          <Link
            key={p.label}
            href={p.href}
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
export function TournamentTabBar() {
  const places = usePlaces();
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
