'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { Check, ExternalLink, Pause } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/convex/_generated/api';
import { useBusy } from '@/components/auction/useBusy';
import { ShareOptions } from '@/components/share/ShareOptions';
import { FinishOneFirst } from '@/components/tournaments/FinishOneFirst';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { MAX_ON_AIR } from '@/convex/lib/limits';
import { attempt } from '@/helpers/errors';
import { shareTournament } from '@/helpers/share';
import { derivePhase } from '@/helpers/tournament';
import { cn } from '@/lib/utils';
import { useTournament } from './TournamentContext';

/**
 * "On air" means the public link works. It is separate from which stage the
 * tournament is in, so it gets its own control in every tournament header.
 */
export function LiveLinkButton({ onCourt = false }: { onCourt?: boolean }) {
  const { tournament } = useTournament();
  const onAir = tournament.status === 'live';
  // A finished tournament is closed, but its link keeps working, so it isn't "off air".
  const over = tournament.status === 'completed';
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          // Lit up like a studio sign: solid while on air, an outline while off.
          variant={onCourt && !onAir ? 'on-court' : 'secondary'}
          className={cn(onCourt && onAir && 'border-white')}
          aria-label={onAir ? 'On air. Share live link' : over ? 'Finished. Share the results' : 'Off air. Go on air'}
        >
          {over ? (
            <Check />
          ) : (
            <span
              aria-hidden
              className={cn(
                'size-2.5 rounded-full',
                onAir ? 'bg-live' : onCourt ? 'border-2 border-white' : 'bg-input',
              )}
            />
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
  const needed = tournament.rosterSize * progress.teamCount;
  const blocker =
    progress.teamCount < 2
      ? 'Add at least two teams first.'
      : progress.playerCount < needed
        ? `Add ${needed - progress.playerCount} more players first, so ${progress.teamCount} teams can fill squads of ${tournament.rosterSize}. You can also lower the squad size in Settings.`
        : null;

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
          {blocker ? (
            <p className="text-warning">{blocker}</p>
          ) : (
            <p className="text-muted-foreground">Up to {MAX_ON_AIR} tournaments can be on air at once.</p>
          )}
        </div>
      )}
      {onAir && (
        <Button variant="ghost" disabled={closing} onClick={() => void goOffAir()} className="self-start">
          <Pause /> {closing ? 'Going off air…' : 'Go off air'}
        </Button>
      )}
    </>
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
