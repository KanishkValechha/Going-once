'use client';

import Link from 'next/link';
import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { Band, PageBody } from '@/components/shell/Band';
import { ShareLiveLink } from '@/components/shell/LiveLink';
import { useTournament, useTournamentQuery } from '@/components/shell/TournamentContext';
import { useSponsors } from '@/components/sponsors/SponsorsProvider';
import { FinishTournament } from '@/components/settings/FinishTournament';
import { LiveBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatAmount } from '@/helpers/format';
import { liveLine } from '@/helpers/matches';
import { derivePhase, isAuctionDone, nextStep, type Progress } from '@/helpers/tournament';
import { cn } from '@/lib/utils';

export default function TournamentHome() {
  const { id, tournament, progress } = useTournament();
  const next = nextStep(progress, id, tournament.rosterSize);
  const allPlayed = derivePhase(progress) === 'completed';

  return (
    <>
      <Band className="pt-6 pb-9 sm:pt-12 sm:pb-16">
        <h1 className="display text-4xl sm:text-6xl">{next.title}</h1>
        {progress.liveMatchCount > 0 && <LiveMatches />}
        <p className="mt-3 max-w-md text-lg text-white/90">{next.detail}</p>
        <Button variant="ball" size="lg" asChild className="mt-6 max-sm:w-full">
          <Link href={next.href} prefetch>
            {next.cta} <ArrowRight />
          </Link>
        </Button>
      </Band>

      <PageBody className="grid items-start gap-10 pt-2 sm:pt-6 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
        <RunOrder />
        <div className="flex flex-col gap-10 lg:pt-4">
          <LiveLinkCard />
          <SponsorsCard />
          {allPlayed && tournament.status !== 'completed' && (
            <section>
              <h2 className="heading mb-4 text-2xl">All matches played</h2>
              <FinishTournament />
            </section>
          )}
        </div>
      </PageBody>
    </>
  );
}

/** Every match being played, with its score. */
function LiveMatches() {
  const { progress } = useTournament();
  const matches = useTournamentQuery(api.bracket.view)?.matches;
  const live = matches?.filter((m) => m.isLive);
  return (
    <ul aria-label="On now" className="mt-4 flex flex-col gap-2 text-lg font-semibold sm:text-xl">
      {/* Holds its place while the scores load. */}
      {(live ?? Array.from({ length: progress.liveMatchCount }, () => null)).map((m, i) => (
        <li key={m?._id ?? i} className="flex items-start gap-2.5 leading-snug">
          <LiveBadge onCourt className="mt-0.5" />
          {m && matches && <span className="min-w-0 tabular-nums">{liveLine(m, matches)}</span>}
        </li>
      ))}
    </ul>
  );
}

type Stage = { title: string; detail: string; note?: string; href: string; done: boolean };

function stages(p: Progress, base: string, rosterSize: number, signups: number): Stage[] {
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
      note: signups > 0 ? `${signups} ${signups === 1 ? 'sign-up' : 'sign-ups'} to review` : undefined,
      href: signups > 0 ? `${base}/squads?view=signups` : `${base}/squads`,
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
  const form = useTournamentQuery(api.registrationForms.get);
  const list = stages(progress, `/admin/${id}`, tournament.rosterSize, form?.pendingCount ?? 0);
  const current = list.findIndex((s) => !s.done);

  return (
    <ol className="ruled border-t-0!">
      {list.map((s, i) => (
        <li key={s.title}>
          <Link
            href={s.href}
            prefetch
            aria-current={i === current ? 'step' : undefined}
            className="ruled-row flex min-h-20 items-center gap-4 py-3 transition-colors -outline-offset-3 hover:bg-court-tint"
          >
            <span
              className={cn(
                'figure flex size-9 shrink-0 items-center justify-center rounded-lg text-xl',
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
              <span className="heading block text-xl">{s.title}</span>
              <span className="block text-muted-foreground">{s.detail}</span>
              {s.note && <span className="block font-semibold text-court">{s.note}</span>}
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ol>
  );
}

function LiveLinkCard() {
  const { tournament } = useTournament();
  const open = tournament.status !== 'draft';
  return (
    <section>
      <h2 className="heading mb-4 text-2xl">Live link</h2>
      {open ? (
        <ShareLiveLink />
      ) : (
        <p className="text-muted-foreground">
          Closed for now. Tap Off air at the top when you’re ready, and anyone with the link can follow without signing
          in.
        </p>
      )}
    </section>
  );
}

/** The way to them from here, because Settings is a long page. */
function SponsorsCard() {
  const { id } = useTournament();
  const sponsors = useSponsors();
  return (
    <section>
      <h2 className="heading mb-2 text-2xl">Sponsors</h2>
      <p className="mb-4 text-muted-foreground">
        {sponsors.length > 0
          ? sponsors.map((s) => s.name).join(', ')
          : 'Have any? Their logos show on the live page and the pictures you share.'}
      </p>
      <Button variant="secondary" asChild>
        <Link href={`/admin/${id}/settings#sponsors`} prefetch>
          {sponsors.length > 0 ? 'Edit sponsors' : 'Add sponsors'}
        </Link>
      </Button>
    </section>
  );
}
