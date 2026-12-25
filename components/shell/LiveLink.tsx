'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { Check, Copy, ExternalLink, Pause, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { renderSVG } from 'uqr';
import { api } from '@/convex/_generated/api';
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
import { buildLiveUrl, buildRegisterUrl } from '@/helpers/live';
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
  const [busy, setBusy] = useState(false);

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

  async function toggle() {
    setBusy(true);
    const ok = onAir
      ? await attempt(() => pause({ tournamentId: id }), 'Could not go off air')
      : await attempt(() => setLive({ tournamentId: id }), 'Could not go on air');
    setBusy(false);
    if (ok) toast.success(onAir ? 'Off air. Nothing was lost.' : 'You’re on air. The live link is open.');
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

      {viewable && <ShareLink token={tournament.viewerToken} name={tournament.name} />}

      {!onAir && !blocker && places?.full && <FinishOneFirst places={places} />}
      {!onAir && (blocker || !places?.full) && (
        <div className="flex flex-col gap-3">
          <Button variant="ball" size="lg" disabled={busy || !!blocker || !places} onClick={() => void toggle()}>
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
        <Button variant="ghost" disabled={busy} onClick={() => void toggle()} className="self-start">
          <Pause /> {busy ? 'Going off air…' : 'Go off air'}
        </Button>
      )}
    </>
  );
}

const LINKS = {
  live: { build: buildLiveUrl, invite: (name: string) => `Follow ${name} live`, open: 'Open live screen' },
  registration: { build: buildRegisterUrl, invite: (name: string) => `Sign up for ${name}`, open: 'Open the form' },
};

/** QR code, copy, native share and open, for one public link. */
export function ShareLink({ token, name, kind = 'live' }: { token: string; name: string; kind?: keyof typeof LINKS }) {
  const [copied, setCopied] = useState(false);
  const link = LINKS[kind];
  const url = link.build(token);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  async function copy() {
    if (!(await attempt(() => navigator.clipboard.writeText(url), 'Could not copy. Long-press the link instead.')))
      return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function share() {
    try {
      await navigator.share({ title: name, text: link.invite(name), url });
    } catch {
      // The person closed the share sheet; nothing to report.
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div
        role="img"
        aria-label={`QR code for the ${name} ${kind} link`}
        className="mx-auto size-44 shrink-0 overflow-hidden rounded-lg border border-border bg-white p-1.5 sm:mx-0 [&>svg]:size-full"
        dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 1, blackColor: '#0a1b3d' }) }}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-muted-foreground max-sm:text-center">
          Scan it at the venue, or send the link to your group.
        </p>
        {canShare && (
          <Button onClick={() => void share()}>
            <Share2 /> Share link
          </Button>
        )}
        <Button variant={canShare ? 'secondary' : 'default'} onClick={() => void copy()}>
          {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy link'}
        </Button>
        <Button variant="secondary" asChild>
          <a href={url} target="_blank" rel="noreferrer">
            <ExternalLink /> {link.open}
          </a>
        </Button>
      </div>
    </div>
  );
}
