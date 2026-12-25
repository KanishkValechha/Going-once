'use client';

import Link from 'next/link';
import { ChevronRight, Trophy } from 'lucide-react';
import type { Tournament } from '@/types';
import { SportIcon } from '@/components/sport/SportIcon';
import { SPORTS } from '@/convex/lib/sports';
import { LiveBadge } from '@/components/ui/badge';
import { derivePhase, isFinished, type Progress } from '@/helpers/tournament';
import { cn } from '@/lib/utils';

type Item = Tournament & Progress;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Where a tournament has got to, in a few words. */
function standing(t: Item): string {
  const played = derivePhase(t);
  if (played === 'completed' && t.playableCount === 1) return 'Match played';
  if (played === 'completed') return `All ${plural(t.playableCount, 'match', 'matches')} played`;
  if (isFinished(t)) return `Ended after ${plural(t.finalsCount, 'match', 'matches')}`;
  if (played === 'live') return `${t.finalsCount} of ${plural(t.playableCount, 'match', 'matches')} played`;
  if (played === 'auction') return `Auction, ${t.soldCount} of ${plural(t.playerCount, 'player')} sold`;
  return `Setting up, ${plural(t.teamCount, 'team')} and ${plural(t.playerCount, 'player')}`;
}

/** A tournament on air, as a card. The whole card opens it. */
export function TournamentCard({ tournament: t }: { tournament: Item }) {
  return (
    <Link
      href={`/admin/${t._id}`}
      prefetch
      className="flex items-start gap-3.5 rounded-xl border border-input bg-card p-4 transition-colors hover:border-court hover:bg-court-tint"
    >
      <Mark sport={t.sport} onAir />
      <span className="min-w-0 flex-1">
        <h3 className="heading text-xl">{t.name}</h3>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted-foreground">
          {t.liveMatchCount > 0 && <LiveBadge>{t.liveMatchCount} live</LiveBadge>}
          {standing(t)}
        </span>
      </span>
      <ChevronRight className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

/** A tournament off air or finished, as one line in a `.ruled` list. */
export function TournamentRow({ tournament: t }: { tournament: Item }) {
  return (
    <Link
      href={`/admin/${t._id}`}
      prefetch
      className="ruled-row flex min-h-18 items-center gap-3.5 py-3 transition-colors -outline-offset-3 hover:bg-court-tint"
    >
      <Mark sport={t.sport} />
      <span className="min-w-0 flex-1">
        <h3 className="leading-snug font-semibold sm:text-lg">{t.name}</h3>
        <span className="block text-muted-foreground">{standing(t)}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function Mark({ sport, onAir = false }: { sport: Tournament['sport']; onAir?: boolean }) {
  return (
    <span
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-lg',
        onAir ? 'bg-court text-ball' : 'bg-court-tint text-court',
      )}
    >
      {sport ? <SportIcon sport={sport} className="size-6" /> : <Trophy className="size-6" aria-hidden />}
      {sport && <span className="sr-only">{SPORTS[sport].label}</span>}
    </span>
  );
}
