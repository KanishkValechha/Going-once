'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import { Check, ExternalLink, Pause } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useBusy } from '@/components/auction/useBusy';
import { FitSquads } from '@/components/setup/FitSquads';
import { ShareOptions } from '@/components/share/ShareOptions';
import { FinishOneFirst } from '@/components/tournaments/FinishOneFirst';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { squadSizeThatFits } from '@/convex/lib/budget';
import { MAX_ON_AIR } from '@/convex/lib/limits';
import { whyNotOnAir } from '@/convex/lib/onAir';
import { attempt } from '@/helpers/errors';
import { shareTournament } from '@/helpers/share';
import { derivePhase, isSettingUp } from '@/helpers/tournament';
import { cn } from '@/lib/utils';
import { useTournament } from './TournamentContext';

/**
 * "On air" means the public link works. It is separate from which stage the
 * tournament is in, so it gets its own control in every tournament header.
 */
export function LiveLinkButton() {
  const { tournament } = useTournament();
  const onAir = tournament.status === 'live';
  // A finished tournament is closed, but its link keeps working, so it isn't "off air".
  const over = tournament.status === 'completed';
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          // Lit up like a studio sign: solid while on air, an outline while off.
          variant={onAir ? 'secondary' : 'on-court'}
          className={cn(onAir && 'border-white')}
          aria-label={onAir ? 'On air. Share live link' : over ? 'Finished. Share the results' : 'Off air. Go on air'}
        >
          {over ? (
            <Check />
          ) : (
            <span aria-hidden className={cn('size-2.5 rounded-full', onAir ? 'bg-live' : 'border-2 border-white')} />
          )}
          {onAir ? 'On air' : over ? 'Finished' : 'Off air'}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <LiveLinkPanel />
      </DialogContent>
    </Dialog>
  );
}

function LiveLinkPanel() {
  const { id, tournament, progress } = useTournament();
  const setLive = useMutation(api.tournaments.setLive);
  const pause = useMutation(api.tournaments.pause);
  const { busy, run } = useBusy();
  const [closing, setClosing] = useState(false);

  const onAir = tournament.status === 'live';
  const places = useQuery(api.tournaments.onAir, onAir ? 'skip' : {});
  // Finished tournaments keep showing their final table on the same link.
  const viewable = onAir || tournament.status === 'completed';
  const blocker = whyNotOnAir(progress);
  const isPlayerUp = useQuery(api.auction.isPlayerUp, { tournamentId: id });

  async function goOnAir() {
    const ok = await run(() => setLive({ tournamentId: id }), 'Could not go on air');
    if (ok) toast.success('You’re on air. The live link is open.');
  }

  /** Not through `run`: closing the public link never waits for the auction, and is still wanted if it arrives late. */
  async function goOffAir() {
    setClosing(true);
    const ok = await attempt(() => pause({ tournamentId: id }), 'Could not go off air');
    setClosing(false);
    if (ok) toast.success('Off air. Nothing was lost.');
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{onAir ? 'You’re on air' : viewable ? 'The link is still open' : 'You’re off air'}</DialogTitle>
        <DialogDescription>
          {onAir
            ? 'Anyone with this link can follow along. No sign-in needed.'
            : viewable
              ? 'This tournament is closed, but its link keeps showing the latest results.'
              : 'Go on air to open the public link for players and spectators.'}
        </DialogDescription>
      </DialogHeader>

      {viewable && <ShareLiveLink />}

      {!onAir && !blocker && places?.full && <FinishOneFirst places={places} />}
      {!onAir && (blocker || !places?.full) && (
        <div className="flex flex-col gap-3">
          <Button variant="ball" size="lg" disabled={busy || !!blocker || !places} onClick={() => void goOnAir()}>
            {busy ? 'Going on air…' : 'Go on air'}
          </Button>
          {!blocker && isPlayerUp !== undefined && isSettingUp(progress, isPlayerUp) && <ShortSquads />}
          {blocker ? (
            <>
              <p className="text-warning">{blocker}.</p>
              <MissingLinks />
            </>
          ) : (
            <p className="text-muted-foreground">Up to {MAX_ON_AIR} tournaments can be on air at once.</p>
          )}
        </div>
      )}
      {onAir && (
        <Button variant="ghost" disabled={closing} onClick={() => void goOffAir()} className="-ml-4 self-start">
          <Pause /> {closing ? 'Going off air…' : 'Go off air'}
        </Button>
      )}
    </>
  );
}

/** Not a reason to wait, but worth knowing before the auction, because the last team to buy ends up short. */
function ShortSquads() {
  const { tournament, progress } = useTournament();
  const { teamCount, playerCount } = progress;
  const size = tournament.rosterSize;
  if (playerCount === 0 || playerCount >= teamCount * size) return null;
  const fits = squadSizeThatFits(size, progress);
  return (
    <>
      <p>
        {playerCount} {playerCount === 1 ? 'player' : 'players'} can’t fill {teamCount} squads of {size}. You can go on
        air anyway and add more later{fits && ', or make the squads smaller'}.
      </p>
      {fits && <FitSquads variant="secondary" squadSize={fits} />}
    </>
  );
}

/** Straight to what is missing. These close the panel, which is in a header that stays when the page under it changes. */
function MissingLinks() {
  const { id, progress } = useTournament();
  const links =
    progress.teamCount < 2
      ? [{ label: 'Add teams', to: 'squads' }]
      : [
          { label: 'Add players', to: 'squads?view=players' },
          { label: 'Draw matches', to: 'matches' },
        ];
  return (
    <div className="flex gap-2 *:flex-1">
      {links.map(({ label, to }) => (
        <DialogClose key={to} asChild>
          <Button variant="secondary" asChild>
            <Link href={`/admin/${id}/${to}`} prefetch>
              {label}
            </Link>
          </Button>
        </DialogClose>
      ))}
    </div>
  );
}

/** The live link and every way to send it. Once the last match is in, the message says who won. */
export function ShareLiveLink() {
  const { id, tournament, progress } = useTournament();
  const over = derivePhase(progress) === 'completed';
  const data = useQuery(api.bracket.view, over ? { tournamentId: id } : 'skip');
  const share = shareTournament({
    name: tournament.name,
    token: tournament.viewerToken,
    data,
    closed: tournament.status === 'completed',
  });
  return (
    <ShareOptions share={share}>
      <Button variant="secondary" asChild>
        <a href={share.url} target="_blank" rel="noreferrer">
          <ExternalLink /> Open live screen
        </a>
      </Button>
    </ShareOptions>
  );
}
