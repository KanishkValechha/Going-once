'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation } from 'convex/react';
import { ArrowLeft, Ellipsis, RotateCcw, Shirt } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { LiveLinkButton } from '@/components/shell/LiveLink';
import { useTournament } from '@/components/shell/TournamentContext';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useScrolled } from '@/lib/useScrolled';
import { cn } from '@/lib/utils';
import { SquadsSheet } from './RosterSheet';
import { Kbd } from './Kbd';
import type { ConsoleState } from './types';
import { useBusy } from './useBusy';

/**
 * The console's only chrome: back, on-air control, squads and a few extras.
 * `clear` while a blue panel sits right behind it.
 */
export function ConsoleHeader({ state, clear }: { state: ConsoleState; clear: boolean }) {
  const scrolled = useScrolled();
  const { id, tournament } = useTournament();
  const [squadsOpen, setSquadsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const resetAuction = useMutation(api.auction.resetAuction);
  const confirm = useConfirm();
  const { run } = useBusy();

  async function restart() {
    setMoreOpen(false);
    const ok = await confirm({
      title: 'Restart the auction?',
      body: 'Every signed player goes back in the pool, including any you assigned by hand, and every team gets its points back. Teams and players are kept.',
      action: 'Restart auction',
      destructive: true,
    });
    if (!ok) return;
    if (await run(() => resetAuction({ tournamentId: id }), 'Could not restart the auction')) {
      toast.success('Auction restarted');
    }
  }

  return (
    <header
      data-scrolled={scrolled || !clear || undefined}
      className={cn(
        'page-header sticky top-0 z-30 pt-[env(safe-area-inset-top)]',
        // The blue half of the desktop console carries on behind it.
        clear && 'lg:bg-transparent',
      )}
    >
      <div className="flex h-14 items-center gap-1 px-2 lg:h-16 lg:px-6">
        <Button variant="court-ghost" size="icon" asChild className="lg:-ml-3">
          <Link href={`/admin/${id}`} prefetch aria-label={`Back to ${tournament.name}`}>
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <div className="flex min-w-0 flex-1 items-baseline gap-3">
          <h1 className="heading text-lg lg:text-xl">Auction</h1>
          <span className="hidden truncate text-white/85 lg:inline">{tournament.name}</span>
        </div>
        <ProgressText state={state} className="mr-3 hidden lg:block" />
        <Button variant="court-ghost" onClick={() => setSquadsOpen(true)} className="max-sm:size-11 max-sm:px-0">
          <Shirt className="max-sm:size-5" /> <span className="max-sm:sr-only">Squads</span>
        </Button>
        <LiveLinkButton onCourt />
        <Button variant="court-ghost" size="icon" aria-label="More" onClick={() => setMoreOpen(true)}>
          <Ellipsis className="size-5" />
        </Button>
      </div>

      <SquadsSheet
        open={squadsOpen}
        onOpenChange={setSquadsOpen}
        rosterSize={state.tournament.rosterSize}
        teams={state.teams.map((t) => ({
          id: t._id,
          name: t.name,
          remainingBudget: t.remainingBudget,
          members: t.roster.map((p) => ({ name: p.name, price: p.soldPrice })),
        }))}
      />

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Auction options</DialogTitle>
            <DialogDescription className="sr-only">Keyboard shortcuts and restarting the auction.</DialogDescription>
          </DialogHeader>
          <dl className="hidden grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5 lg:grid">
            {SHORTCUTS.map(([keys, what]) => (
              <div key={what} className="contents">
                <dt>
                  <Kbd>{keys}</Kbd>
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col items-start gap-1.5">
            <Button variant="destructive-quiet" onClick={() => void restart()} className="-ml-4">
              <RotateCcw /> Restart auction
            </Button>
            <p className="text-muted-foreground">Puts every signed player back in the pool and refunds every team.</p>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}

const SHORTCUTS = [
  ['1 to 9, 0', 'Bid for that team'],
  ['Space', 'Going once, going twice, sold'],
  ['U', 'Undo the last bid'],
  ['X', 'Mark the player unsold'],
  ['N', 'Next player'],
];

/** "2 of 6 squads full, 21 players left". */
export function ProgressText({ state, className }: { state: ConsoleState; className?: string }) {
  const { teamsFull, teamCount, rostersComplete, availablePlayers } = state;
  return (
    <p className={className}>
      <span className="font-semibold tabular-nums">
        {rostersComplete ? 'Every squad is full' : `${teamsFull} of ${teamCount} squads full`}
      </span>
      <span className="tabular-nums">, {availablePlayers} left in the pool</span>
    </p>
  );
}
