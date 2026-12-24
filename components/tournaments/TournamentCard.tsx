'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { Tournament } from '@/types';
import { SportIcon } from '@/components/sport/SportIcon';
import { SPORTS } from '@/convex/lib/sports';
import { LiveBadge } from '@/components/ui/badge';
import { PHASE_LABEL, PHASE_ORDER, derivePhase, isFinished, nextStep, type Progress } from '@/helpers/tournament';
import { cn } from '@/lib/utils';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One tournament on the dashboard. The whole card opens it, and its home screen has the next step. */
export function TournamentCard({ tournament: t }: { tournament: Tournament & Progress }) {
  const played = derivePhase(t);
  const phase = isFinished(t) ? 'completed' : played;
  const stage = PHASE_ORDER.indexOf(phase);
  const finished = phase === 'completed';
  const detail = finished
    ? played === 'completed'
      ? `All ${plural(t.playableCount, 'match', 'matches')} played.`
      : 'Finished before every match was played.'
    : phase === 'setup'
      ? // "You need at least two" makes no sense here without the teams or players it refers to.
        `${plural(t.teamCount, 'team')}, ${plural(t.playerCount, 'player')} so far.`
      : nextStep(t, t._id, t.rosterSize).detail;

  return (
    <Link
      href={`/admin/${t._id}`}
      className="flex flex-col rounded-xl border border-input bg-card p-4 transition-colors hover:border-court hover:bg-court-tint"
    >
      <span className="flex items-start justify-between gap-3">
        <h3 className="heading text-xl">{t.name}</h3>
        {t.liveMatchCount > 0 ? (
          <LiveBadge className="mt-0.5">Match on</LiveBadge>
        ) : (
          <ChevronRight className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        )}
      </span>
      <span className="mt-1.5 flex items-center gap-1.5 font-semibold">
        {t.sport && t.sport !== 'other' && (
          <>
            <SportIcon sport={t.sport} className="size-5 text-muted-foreground" />
            <span className="font-normal text-muted-foreground">{SPORTS[t.sport].label},</span>
          </>
        )}
        <span className={finished ? 'text-positive' : 'text-court'}>{PHASE_LABEL[phase].toLowerCase()}</span>
      </span>
      {!finished && (
        <span className="mt-2.5 grid grid-cols-4 gap-1" role="img" aria-label={`Stage ${stage + 1} of 4`}>
          {PHASE_ORDER.map((p, i) => (
            <span key={p} className={cn('h-1.5 rounded-full', i <= stage ? 'bg-court' : 'bg-surface-2')} />
          ))}
        </span>
      )}
      <span className="mt-2 text-muted-foreground">{detail}</span>
    </Link>
  );
}
