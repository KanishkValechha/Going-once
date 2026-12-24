'use client';

import { useState } from 'react';
import { useQuery } from 'convex/react';
import { ListOrdered, Network, Shirt, Swords } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { Logo } from '@/components/brand/Logo';
import { LiveAuction } from '@/components/live/LiveAuction';
import { LiveSquads } from '@/components/live/LiveSquads';
import { ShareButton } from '@/components/live/ShareButton';
import { BracketTree } from '@/components/matches/BracketTree';
import { ChampionBanner } from '@/components/matches/ChampionBanner';
import { MatchBand } from '@/components/matches/LiveScore';
import { MatchList } from '@/components/matches/MatchList';
import { useScorePad } from '@/components/matches/ScorePad';
import { Standings } from '@/components/matches/StandingsTable';
import { FullScreenSpinner, GateScreen } from '@/components/shell/Gate';
import { SportProvider } from '@/components/sport/SportProvider';
import { TeamsProvider } from '@/components/teams/TeamsProvider';
import { LiveBadge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { findChampion, matchTally, type BracketView } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/** What everyone with the link sees: the auction, then the matches, then who won. */
export function LiveScreen({ token }: { token: string }) {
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

  const name = info.tournamentName ?? 'Tournament';
  const auction = info.phase === 'auction';
  return (
    <SportProvider sport={info.sport}>
      <TeamsProvider teams={board.teams}>
        <div className="flex min-h-dvh flex-col">
          <header className="court pt-[env(safe-area-inset-top)]">
            <div
              className={cn(
                'mx-auto flex flex-wrap items-center gap-x-6 gap-y-2 px-4 pt-4 pb-2 sm:px-6 lg:pt-6 lg:pb-4',
                // The auction stage runs edge to edge, the matches don't.
                !auction && 'max-w-[1600px]',
              )}
            >
              <Logo className="h-10 sm:h-12" />
              <ShareButton name={name} className="ml-auto lg:order-last" />
              {/* The player is the headline during an auction, so the tournament steps back. */}
              {auction && (
                <h1 className="flex items-center gap-2.5 text-lg font-semibold max-lg:w-full max-lg:pt-1 lg:ml-2 lg:text-2xl">
                  <LiveBadge onCourt /> {name}
                </h1>
              )}
            </div>
          </header>
          {auction ? (
            <LiveAuction token={token} />
          ) : (
            <MatchPhase token={token} name={name} final={info.phase === 'completed'} />
          )}
        </div>
      </TeamsProvider>
    </SportProvider>
  );
}

type LiveTab = 'matches' | 'table' | 'squads';

function MatchPhase({ token, name, final }: { token: string; name: string; final: boolean }) {
  const result = useQuery(api.live.bracket, { token });
  const canScore = !!useQuery(api.live.scorerAccess, { token });
  const data = result?.valid && result.bracket ? result : null;
  const { openMatch, pad } = useScorePad(data);
  // Until someone picks a tab, show the scores, then the result once it's over.
  const [picked, setPicked] = useState<LiveTab | null>(null);
  const tab = picked ?? (final ? 'table' : 'matches');

  if (result === undefined) return <Spinner label="Loading matches" className="flex-1" />;
  if (!data) return null;

  const onSelect = canScore ? openMatch : undefined;
  const champion = findChampion(data);
  const { done, total } = matchTally(data.matches);
  const knockoutOnly = data.standings.length === 0;
  const tabs = [
    { value: 'matches' as const, label: 'Matches', icon: Swords },
    { value: 'table' as const, label: knockoutOnly ? 'Bracket' : 'Table', icon: knockoutOnly ? Network : ListOrdered },
    { value: 'squads' as const, label: 'Squads', icon: Shirt },
  ];

  return (
    <>
      <MatchBand
        title={name}
        detail={final ? `All ${total} matches played.` : `${done} of ${total} matches played.`}
        matches={data.matches}
        onSelect={onSelect}
        className="max-w-[1600px]"
      >
        {champion && <ChampionBanner {...champion} />}
      </MatchBand>
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 pt-6 pb-28 sm:px-6 lg:pt-10 lg:pb-12">
        <Segmented
          label="Show"
          className="mb-8 hidden lg:flex"
          value={tab === 'squads' ? 'squads' : 'scores'}
          onChange={(v) => setPicked(v === 'squads' ? 'squads' : 'matches')}
          options={[
            { value: 'scores', label: knockoutOnly ? 'Matches and bracket' : 'Matches and table' },
            { value: 'squads', label: 'Squads' },
          ]}
        />
        {tab === 'squads' ? <LiveSquads token={token} /> : <Scores data={data} tab={tab} onSelect={onSelect} />}
      </main>
      {pad}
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
function Scores({
  data,
  tab,
  onSelect,
}: {
  data: BracketView;
  tab: 'matches' | 'table';
  onSelect?: Parameters<typeof MatchList>[0]['onSelect'];
}) {
  const knockoutOnly = data.standings.length === 0;
  const hasBracket = data.matches.some((m) => m.stage === 'knockout');
  return (
    <div
      className={cn(
        'grid gap-8 lg:gap-16',
        knockoutOnly ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'lg:grid-cols-2',
      )}
    >
      <div className={cn('min-w-0', tab !== 'matches' && 'max-lg:hidden')}>
        {onSelect && (
          <p className="mb-5 rounded-lg bg-court-tint px-3 py-2.5 text-court">
            You can update scores here. Tap a match to start.
          </p>
        )}
        <MatchList matches={data.matches} onSelect={onSelect} />
      </div>
      <div className={cn('flex min-w-0 flex-col gap-10', tab !== 'table' && 'max-lg:hidden')}>
        {!knockoutOnly && (
          <section aria-label="Table">
            <h2 className="heading mb-2 text-2xl">{data.standings.length > 1 ? 'Groups' : 'Table'}</h2>
            <Standings data={data} />
          </section>
        )}
        {hasBracket && (
          <section aria-label="Knockout bracket">
            <h2 className="heading mb-3 text-2xl">{knockoutOnly ? 'Bracket' : 'Knockout'}</h2>
            <BracketTree matches={data.matches} onSelect={onSelect} />
          </section>
        )}
      </div>
    </div>
  );
}
