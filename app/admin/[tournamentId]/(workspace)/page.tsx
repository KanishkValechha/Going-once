'use client';

import Link from 'next/link';
import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import { CourtLines } from '@/components/brand/CourtLines';
import { ShareLink } from '@/components/shell/LiveLink';
import { useTournament } from '@/components/shell/TournamentContext';
import { FinishTournament } from '@/components/settings/FinishTournament';
import { LiveBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatAmount } from '@/helpers/format';
import { derivePhase, isAuctionDone, nextStep, type Progress } from '@/helpers/tournament';
import { cn } from '@/lib/utils';

export default function TournamentHome() {
  const { id, tournament, progress } = useTournament();
  const next = nextStep(progress, id, tournament.rosterSize);
  const allPlayed = derivePhase(progress) === 'completed';

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      <section className="court rounded-xl p-5 sm:p-8">
        <CourtLines />
        {progress.liveMatchCount > 0 && <LiveBadge className="mb-3">On now</LiveBadge>}
        <h1 className="display text-3xl sm:text-5xl">{next.title}</h1>
        <p className="mt-2 max-w-md text-lg text-white/90">{next.detail}</p>
        <Button variant="ball" size="lg" asChild className="mt-6 max-sm:w-full">
          <Link href={next.href}>
            {next.cta} <ArrowRight />
          </Link>
        </Button>
      </section>

      <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-[1.25fr_1fr]">
        <RunOrder />
        <div className="flex flex-col gap-5 sm:gap-6">
          <LiveLinkCard />
          {allPlayed && tournament.status !== 'completed' && (
            <Card>
              <CardHeader>
                <CardTitle>All matches played</CardTitle>
              </CardHeader>
              <CardContent>
                <FinishTournament />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

type Stage = { title: string; detail: string; href: string; done: boolean };

function stages(p: Progress, base: string, rosterSize: number): Stage[] {
  const needed = p.teamCount * rosterSize;
  const auctionStarted = p.soldCount > 0;
  const drawn = p.matchCount > 0;
  const allPlayed = p.playableCount > 0 && p.finalsCount === p.playableCount;
  return [
    {
      title: 'Squads',
      detail:
        p.teamCount === 0 && p.playerCount === 0
          ? 'No teams or players yet'
          : `${p.teamCount} ${p.teamCount === 1 ? 'team' : 'teams'}, ${p.playerCount} ${p.playerCount === 1 ? 'player' : 'players'}`,
      href: `${base}/squads`,
      done: p.teamCount >= 2 && (p.playerCount >= needed || auctionStarted || drawn),
    },
    {
      title: 'Auction',
      detail: auctionStarted
        ? `${p.soldCount} of ${p.playerCount} sold for ${formatAmount(p.spent)}`
        : drawn
          ? 'Skipped'
          : 'Not started',
      href: `${base}/auction`,
      done: isAuctionDone(p, rosterSize),
    },
    {
      title: 'Matches',
      detail: drawn
        ? `${p.finalsCount} of ${p.playableCount} played${p.liveMatchCount ? `, ${p.liveMatchCount} on now` : ''}`
        : 'Not drawn yet',
      href: `${base}/matches`,
      done: allPlayed,
    },
    {
      title: 'Table',
      detail: allPlayed ? 'Final' : drawn ? 'Updates after every result' : 'Fills in once matches are played',
      href: `${base}/table`,
      done: allPlayed,
    },
  ];
}

/** The four stages as links, each with its own running count. */
function RunOrder() {
  const { id, tournament, progress } = useTournament();
  const list = stages(progress, `/admin/${id}`, tournament.rosterSize);
  const current = list.findIndex((s) => !s.done);

  return (
    <Card className="overflow-hidden">
      <ol className="divide-y divide-border">
        {list.map((s, i) => (
          <li key={s.title}>
            <Link
              href={s.href}
              aria-current={i === current ? 'step' : undefined}
              className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3 transition-colors -outline-offset-3 hover:bg-background sm:px-5"
            >
              <span
                className={cn(
                  'figure flex size-9 shrink-0 items-center justify-center rounded-full text-lg',
                  s.done
                    ? 'bg-positive-tint text-positive'
                    : i === current
                      ? 'bg-court text-white'
                      : 'bg-surface-2 text-muted-foreground',
                )}
              >
                {s.done ? <Check className="size-5" strokeWidth={3} aria-label="Done" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="heading block text-lg">{s.title}</span>
                <span className="block text-muted-foreground">{s.detail}</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function LiveLinkCard() {
  const { tournament } = useTournament();
  const open = tournament.status !== 'draft';
  return (
    <Card>
      <CardHeader>
        <CardTitle>Live link</CardTitle>
      </CardHeader>
      <CardContent>
        {open ? (
          <ShareLink token={tournament.viewerToken} name={tournament.name} />
        ) : (
          <p className="text-muted-foreground">
            Closed for now. Tap Off air at the top when you’re ready, and anyone with the link can follow without
            signing in.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
