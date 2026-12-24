'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { Tournament } from '@/types';
import { SportIcon } from '@/components/sport/SportIcon';
import { SPORTS } from '@/convex/lib/sports';
import { LiveBadge, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PHASE_LABEL, PHASE_ORDER, derivePhase, isFinished, nextStep, type Progress } from '@/helpers/tournament';
import { cn } from '@/lib/utils';

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/** One tournament on the dashboard: where it is and the way straight back in. */
export function TournamentCard({ tournament: t }: { tournament: Tournament & Progress }) {
  const played = derivePhase(t);
  const phase = isFinished(t) ? 'completed' : played;
  const early = phase !== played;
  const stage = PHASE_ORDER.indexOf(phase);
  const next = early
    ? {
        detail: 'Finished before every match was played.',
        cta: 'Open tournament',
        href: `/admin/${t._id}`,
      }
    : nextStep(t, t._id, t.rosterSize);

  return (
    <Card className="relative flex flex-col p-4 transition-colors hover:border-input sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="heading text-xl">
          {/* The whole card opens the tournament; the button below skips ahead. */}
          <Link href={`/admin/${t._id}`} className="after:absolute after:inset-0 after:rounded-xl">
            {t.name}
          </Link>
        </h2>
        {t.liveMatchCount > 0 ? (
          <LiveBadge className="mt-0.5">Match on</LiveBadge>
        ) : (
          t.status === 'live' && (
            <Badge className="mt-0.5" variant="court">
              On air
            </Badge>
          )
        )}
      </div>

      {t.sport && t.sport !== 'other' && (
        <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
          <SportIcon sport={t.sport} className="size-5" /> {SPORTS[t.sport].label}
        </p>
      )}

      <div className="mt-4" role="img" aria-label={`Stage ${stage + 1} of 4: ${PHASE_LABEL[phase]}`}>
        <div className="grid grid-cols-4 gap-1">
          {PHASE_ORDER.map((p, i) => (
            <span
              key={p}
              className={cn(
                'h-1.5 rounded-full',
                phase === 'completed' ? 'bg-positive' : i <= stage ? 'bg-court' : 'bg-surface-2',
              )}
            />
          ))}
        </div>
        <p className={cn('mt-2 font-semibold', phase === 'completed' ? 'text-positive' : 'text-court')}>
          {PHASE_LABEL[phase]}
        </p>
      </div>

      <p className="mt-0.5 mb-4 text-muted-foreground">
        {/* "You need at least two" makes no sense here without the teams or players it refers to. */}
        {phase === 'setup' ? `${plural(t.teamCount, 'team')}, ${plural(t.playerCount, 'player')} so far.` : next.detail}
      </p>
      <Button variant="secondary" asChild className="relative z-10 mt-auto self-start">
        <Link href={next.href}>
          {next.cta} <ArrowRight />
        </Link>
      </Button>
    </Card>
  );
}
