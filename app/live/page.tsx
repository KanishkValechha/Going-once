'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from 'convex/react';
import { ListOrdered, Network, Shirt, Swords } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { LogoMark } from '@/components/brand/Logo';
import { LiveAuction } from '@/components/live/LiveAuction';
import { LiveSquads } from '@/components/live/LiveSquads';
import { BracketTree } from '@/components/matches/BracketTree';
import { ChampionBanner } from '@/components/matches/ChampionBanner';
import { MatchList } from '@/components/matches/MatchList';
import { useScorePad } from '@/components/matches/ScorePad';
import { Standings } from '@/components/matches/StandingsTable';
import { FullScreenSpinner, GateScreen } from '@/components/shell/Gate';
import { SportProvider } from '@/components/sport/SportProvider';
import { TeamsProvider } from '@/components/teams/TeamsProvider';
import { LiveBadge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { findChampion, type BracketView } from '@/helpers/matches';
import { cn } from '@/lib/utils';

export default function LivePage() {
  return (
    <Suspense fallback={<FullScreenSpinner label="Connecting" />}>
      <LiveScreen />
    </Suspense>
  );
}

function LiveScreen() {
  const token = useSearchParams().get('token') ?? '';
  const info = useQuery(api.live.phase, { token });
  const board = useQuery(api.auction.liveBoard, { token });

  if (info === undefined || board === undefined) return <FullScreenSpinner label="Connecting" />;
  if (info.phase === 'invalid' || !board.valid) {
    return (
      <GateScreen
        title="Nothing on air here"
        body="The tournament may be paused, or the link has changed. Keep this page open and it will start by itself, or ask the organizer for a new link."
      />
    );
  }

  const final = info.phase === 'completed';
  return (
    <SportProvider sport={info.sport}>
      <TeamsProvider teams={board.teams}>
        <div className="flex min-h-dvh flex-col">
          <header className="sticky top-0 z-30 bg-court pt-[env(safe-area-inset-top)] text-white">
            <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4 sm:px-6">
              <LogoMark className="text-ball" title="Going Once" />
              <h1 className="heading line-clamp-2 min-w-0 flex-1 text-[0.9375rem] leading-[1.15] sm:line-clamp-1 sm:text-2xl">
                {info.tournamentName}
              </h1>
              {final ? <span className="rounded-sm bg-white/15 px-2 py-0.5 font-semibold">Final</span> : <LiveBadge />}
            </div>
          </header>
          {info.phase === 'auction' ? (
            <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-4 sm:px-6 sm:py-6">
              <LiveAuction token={token} />
            </main>
          ) : (
            <MatchPhase token={token} final={final} />
          )}
        </div>
      </TeamsProvider>
    </SportProvider>
  );
}

type LiveTab = 'matches' | 'table' | 'squads';

function MatchPhase({ token, final }: { token: string; final: boolean }) {
  const result = useQuery(api.live.bracket, { token });
  // Until someone picks a tab, show the scores, then the result once it's over.
  const [picked, setPicked] = useState<LiveTab | null>(null);
  const tab = picked ?? (final ? 'table' : 'matches');

  if (result === undefined) return <Spinner label="Loading matches" className="flex-1" />;
  if (!result.valid || !result.bracket) return null;

  const knockoutOnly = result.standings.length === 0;
  const tabs = [
    { value: 'matches' as const, label: 'Matches', icon: Swords },
    { value: 'table' as const, label: knockoutOnly ? 'Bracket' : 'Table', icon: knockoutOnly ? Network : ListOrdered },
    { value: 'squads' as const, label: 'Squads', icon: Shirt },
  ];

  return (
    <>
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 pt-5 pb-28 sm:px-6 lg:pb-12">
        <Segmented
          label="Show"
          className="mb-6 hidden lg:flex"
          value={tab === 'squads' ? 'squads' : 'scores'}
          onChange={(v) => setPicked(v === 'squads' ? 'squads' : 'matches')}
          options={[
            { value: 'scores', label: knockoutOnly ? 'Matches and bracket' : 'Matches and table' },
            { value: 'squads', label: 'Squads' },
          ]}
        />
        {tab === 'squads' ? <LiveSquads token={token} /> : <Scores token={token} data={result} tab={tab} />}
      </main>
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-3">
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-current={t.value === tab ? 'page' : undefined}
              onClick={() => {
                setPicked(t.value);
                window.scrollTo({ top: 0 });
              }}
              className={cn(
                'relative flex h-16 flex-col items-center justify-center gap-1 text-[0.8125rem] font-semibold',
                t.value === tab ? 'text-court' : 'text-muted-foreground',
              )}
            >
              {t.value === tab && (
                <span aria-hidden className="absolute inset-x-6 top-0 h-[3px] rounded-b-full bg-court" />
              )}
              <t.icon className="size-[1.375rem]" strokeWidth={t.value === tab ? 2.5 : 2} aria-hidden />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}

/** Matches and table: one at a time on phones, side by side on a big screen. */
function Scores({ token, data, tab }: { token: string; data: BracketView; tab: 'matches' | 'table' }) {
  const canScore = !!useQuery(api.live.scorerAccess, { token });
  const { openMatch, pad } = useScorePad(data);
  const onSelect = canScore ? openMatch : undefined;
  const champion = findChampion(data);
  const knockoutOnly = data.standings.length === 0;
  const hasBracket = data.matches.some((m) => m.stage === 'knockout');

  return (
    <div className="flex flex-col gap-6">
      {champion && (
        <div className={cn(tab === 'matches' && 'max-lg:hidden')}>
          <ChampionBanner {...champion} />
        </div>
      )}
      <div
        className={cn(
          'grid gap-8 lg:gap-10',
          knockoutOnly ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'lg:grid-cols-2',
        )}
      >
        <div className={cn('min-w-0', tab !== 'matches' && 'max-lg:hidden')}>
          {canScore && (
            <p className="mb-5 rounded-lg bg-court-tint px-3 py-2.5 text-court">
              You can update scores here. Tap a match to start.
            </p>
          )}
          <MatchList matches={data.matches} onSelect={onSelect} />
        </div>
        <div className={cn('flex min-w-0 flex-col gap-8', tab !== 'table' && 'max-lg:hidden')}>
          {!knockoutOnly && (
            <section aria-label="Table">
              <h2 className="heading mb-3 text-xl">{data.standings.length > 1 ? 'Groups' : 'Table'}</h2>
              <Standings data={data} />
            </section>
          )}
          {hasBracket && (
            <section aria-label="Knockout bracket">
              <h2 className="heading mb-3 text-xl">{knockoutOnly ? 'Bracket' : 'Knockout'}</h2>
              <BracketTree matches={data.matches} onSelect={onSelect} />
            </section>
          )}
        </div>
      </div>
      {pad}
    </div>
  );
}
