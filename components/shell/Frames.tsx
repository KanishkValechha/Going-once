'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import type { Tournament } from '@/types';
import { AppHeader } from '@/components/shell/AppHeader';
import { Band, PageBody, TitleBand } from '@/components/shell/Band';
import { LoadingNote } from '@/components/shell/LoadingNote';
import { WorkspaceShell } from '@/components/shell/TournamentNav';
import { SportProvider } from '@/components/sport/SportProvider';
import { Button } from '@/components/ui/button';

/*
  Pages before their data is in: the real header, the real band and the title if we know it. They are drawn on the
  server too, so a full load starts blue, and the page keeps its shape when it takes over.
*/

/** The dashboard around its list. Leave `action` out while you don't know if there is one, and its place is kept. */
export function DashboardFrame({ action, children }: { action?: ReactNode; children: ReactNode }) {
  return (
    <>
      <AppHeader />
      <Band art="mark" className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="display text-4xl sm:text-6xl">Your tournaments</h1>
        {action === undefined ? <span aria-hidden className="h-13" /> : action}
      </Band>
      <PageBody className="pb-16">{children}</PageBody>
    </>
  );
}

export function PeopleBand() {
  return (
    <Band art="mark">
      <h1 className="display text-4xl sm:text-6xl">People</h1>
      <p className="mt-3 max-w-lg text-lg text-white/90">
        Members see the tournaments they’re added to. Admins see every tournament and this page.
      </p>
    </Band>
  );
}

const TITLES: Record<string, string> = { squads: 'Squads', matches: 'Matches', table: 'Table', settings: 'Settings' };

/** Any page of a tournament, with whatever is already known about it. */
export function TournamentFrame({ id, tournament, live }: { id: string; tournament?: Tournament; live?: boolean }) {
  const place = usePathname().split('/')[3];
  const title = place && TITLES[place];
  const label = 'Opening tournament';
  // No court until we know the sport, so one game's lines never turn into another's.
  const art = tournament ? 'lines' : 'none';
  if (place === 'auction') {
    return (
      <AuctionFrame id={id}>
        <LoadingNote label={label} />
      </AuctionFrame>
    );
  }
  return (
    <SportProvider sport={tournament?.sport}>
      <WorkspaceShell id={id} name={tournament?.name} live={live}>
        {title ? <TabFrame title={title} label={label} art={art} /> : <HomeBand label={label} art={art} />}
      </WorkspaceShell>
    </SportProvider>
  );
}

/** Keeps the height of a line of text. */
const BLANK = '\u00a0';

/** What goes under the tabs while one of them loads: its title, and room for the line below it. */
export function TabFrame({ title, label, art }: { title: string; label: string; art?: 'lines' | 'none' }) {
  return (
    <>
      <TitleBand title={title} detail={BLANK} art={art} />
      <PageBody>
        <LoadingNote label={label} />
      </PageBody>
    </>
  );
}

/** As tall as the band on Home, with a one-line title, a line under it and a button. The title there depends on the data. */
function HomeBand({ label, art }: { label: string; art: 'lines' | 'none' }) {
  return (
    <Band art={art} className="pt-6 pb-9 sm:pt-12 sm:pb-16">
      <LoadingNote label={label} className="text-white" />
      <div aria-hidden>
        <p className="display -mt-7 text-4xl sm:text-6xl">{BLANK}</p>
        <p className="mt-3 text-lg">{BLANK}</p>
        <div className="mt-6 h-13" />
      </div>
    </Band>
  );
}

/** The auction console. It has no tabs, and its own shorter header. */
export function AuctionFrame({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div className="[--header:calc(3.5rem+env(safe-area-inset-top))] lg:[--header:calc(4rem+env(safe-area-inset-top))]">
      <header className="page-header relative z-10 pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center gap-1 px-2 lg:h-16 lg:px-6">
          <Button variant="court-ghost" size="icon" asChild className="lg:-ml-3">
            <Link href={`/admin/${id}`} prefetch aria-label="Back to the tournament">
              <ArrowLeft className="size-5" />
            </Link>
          </Button>
          <h1 className="heading text-lg lg:text-xl">Auction</h1>
        </div>
      </header>
      <main>
        <AuctionBlank>{children}</AuctionBlank>
      </main>
    </div>
  );
}

/** The console under its header, before we know who is up. */
export function AuctionBlank({ children }: { children: ReactNode }) {
  return (
    <>
      <Band art="none" className="sm:pt-10 sm:pb-14">
        <div aria-hidden className="h-36" />
      </Band>
      <PageBody>{children}</PageBody>
    </>
  );
}
