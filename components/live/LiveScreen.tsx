'use client';

import { useState, type ReactNode } from 'react';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { ListOrdered, Network, Shirt, Swords } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import { Logo } from '@/components/brand/Logo';
import { Crest } from '@/components/kit/Crest';
import { KitProvider } from '@/components/kit/KitProvider';
import { LiveAuction } from '@/components/live/LiveAuction';
import { LiveSquads, type Board } from '@/components/live/LiveSquads';
import { BracketTree } from '@/components/matches/BracketTree';
import { ChampionBanner } from '@/components/matches/ChampionBanner';
import { MatchBand } from '@/components/matches/LiveScore';
import { MatchList, UpNextStrip } from '@/components/matches/MatchList';
import { useScorePad } from '@/components/matches/ScorePad';
import { isWideTable, Standings } from '@/components/matches/StandingsTable';
import { ShareButton } from '@/components/share/ShareButton';
import { GateScreen } from '@/components/shell/Gate';
import { SponsorBoards } from '@/components/sponsors/SponsorBoards';
import { SponsorsProvider, useSponsors } from '@/components/sponsors/SponsorsProvider';
import { SportProvider } from '@/components/sport/SportProvider';
import { TeamsProvider } from '@/components/teams/TeamsProvider';
import { LiveBadge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/segmented';
import { lineFit, nameFit } from '@/helpers/fit';
import { kitFor } from '@/helpers/kit';
import { findChampion, matchTally, playedLine, type BracketView } from '@/helpers/matches';
import { shareTournament, type Shareable } from '@/helpers/share';
import { cn } from '@/lib/utils';

/** What the server already looked up. Anything missing is loaded here instead. */
type First = {
  board?: FunctionReturnType<typeof api.auction.liveBoard>;
  ticker?: FunctionReturnType<typeof api.auction.liveTicker>;
  bracket?: FunctionReturnType<typeof api.live.bracket>;
  kit?: FunctionReturnType<typeof api.kit.live>;
  scorer?: FunctionReturnType<typeof api.live.scorerAccess>;
  sponsors?: FunctionReturnType<typeof api.sponsors.live>;
};

/**
 * What everyone with the link sees: the auction, then the matches, then who won.
 *
 * It follows every stage the whole time, not only the one on screen. Convex sends the changes from one moment
 * together, so the next stage arrives complete and the projector never waits in between.
 */
export function LiveScreen({ token, startOnTable, ...props }: { token: string; startOnTable: boolean; first: First }) {
  // Kept from the first time. The server can answer again while the page is open, and know less.
  const [first] = useState(props.first);
  const board = useQuery(api.auction.liveBoard, { token }) ?? first.board;
  const ticker = useQuery(api.auction.liveTicker, { token }) ?? first.ticker;
  const liveBracket = useQuery(api.live.bracket, { token });
  const bracket = liveBracket ?? first.bracket;
  const liveKit = useQuery(api.kit.live, { token });
  const kit = liveKit === undefined ? first.kit : liveKit;
  const scorer = useQuery(api.live.scorerAccess, { token });
  const sponsors = useQuery(api.sponsors.live, { token }) ?? first.sponsors;
  // Null is an answer here: this person may not score.
  const canScore = !!(scorer === undefined ? first.scorer : scorer);

  if (!board || !ticker || !bracket || !sponsors || kit === undefined) return <LiveFrame />;
  if (!bracket.valid || !board.valid || !kit) {
    return (
      <GateScreen
        title="Nothing on air here"
        body="The tournament may be paused, or the link has changed. Keep this page open and it will start by itself, or ask the organizer for a new link."
      />
    );
  }

  const matches = bracket.bracket ? bracket : null;
  const name = bracket.tournamentName;
  const closed = bracket.status === 'completed';
  return (
    <SportProvider sport={bracket.sport}>
      <TeamsProvider teams={board.teams}>
        <SponsorsProvider sponsors={sponsors}>
          <KitProvider
            kit={kitFor(name, kit)}
            // On a phone the name has a row of its own in the header, when it is up there.
            className="flex min-h-dvh flex-col [--header:calc(4.5rem+env(safe-area-inset-top))] lg:[--header:6rem] max-lg:has-data-header-name:[--header:calc(6.5rem+env(safe-area-inset-top))]"
          >
            {!matches ? (
              <>
                {/* The player is the headline during an auction, so the tournament steps back. */}
                <LiveHeader name={name} isAuction share={shareTournament({ name, token, closed })} />
                <LiveAuction ticker={ticker} board={board} />
              </>
            ) : (
              <MatchPhase
                token={token}
                name={name}
                data={matches}
                board={board}
                canScore={canScore}
                connected={liveBracket !== undefined}
                final={bracket.phase === 'completed'}
                closed={closed}
                startOnTable={startOnTable}
              />
            )}
          </KitProvider>
        </SponsorsProvider>
      </TeamsProvider>
    </SportProvider>
  );
}

/** The top of the page and nothing else, for when the page is here before its data. */
function LiveFrame() {
  return (
    <div className="court min-h-dvh">
      <header className="flex h-(--header) items-center px-4 pt-[env(safe-area-inset-top)] sm:px-6 lg:h-24 lg:px-10">
        <Logo className="h-10 sm:h-12" />
      </header>
      <p role="status" className="animate-late px-4 text-lg cut-off:invisible sm:px-6 lg:px-10 lg:text-2xl">
        Connecting…
      </p>
    </div>
  );
}

/** The crest, what there is to do, and the name if it isn't the headline below. Clear, because the shirt is behind it. */
function LiveHeader({
  name,
  isAuction = false,
  share,
  actions,
}: {
  name?: string;
  /** The stage takes most of a wide screen and has the collar in its own middle. */
  isAuction?: boolean;
  share: Shareable;
  actions?: ReactNode;
}) {
  return (
    <header className="relative z-10 grid grid-cols-[1fr_auto] items-center px-4 pt-[env(safe-area-inset-top)] text-white [--ring:#ffffff] sm:px-6 lg:flex lg:h-24 lg:gap-5 lg:px-10">
      <div className="flex h-18 items-center">
        <Crest size="3.75rem" most={1.35} className="lg:hidden" />
        <Crest size="4.5rem" most={1.35} className="max-lg:hidden" />
      </div>
      {name && (
        <div
          data-header-name
          style={nameFit(name)}
          className="@container order-last col-span-2 flex h-8 min-w-0 items-center gap-2.5 lg:order-none lg:contents"
        >
          {isAuction && <LiveBadge onCourt className="lg:hidden" />}
          <h1
            style={lineFit(name)}
            className={cn(
              // One line on a phone. A long name gets smaller before it is cut off.
              'min-w-0 truncate text-[clamp(0.875rem,calc(var(--line-fit)*1.2),1.125rem)] font-semibold',
              'lg:line-clamp-2 lg:text-xl lg:leading-tight lg:text-balance lg:whitespace-normal xl:text-2xl tv:text-3xl',
              // Clear of the collar.
              isAuction ? 'lg:max-w-40 xl:max-w-64 tv:max-w-80' : 'lg:max-w-60 xl:max-w-88 tv:max-w-[34rem]',
            )}
          >
            {name}
          </h1>
        </div>
      )}
      <div className="ml-auto flex items-center gap-4">
        {actions}
        <ShareButton share={share} label="Share" variant="on-court" />
      </div>
    </header>
  );
}

type LiveTab = 'matches' | 'table' | 'squads';

function MatchPhase({
  token,
  name,
  data,
  board,
  canScore,
  connected,
  final,
  closed,
  startOnTable,
}: {
  token: string;
  name: string;
  data: BracketView;
  board: Board;
  canScore: boolean;
  /** The matches come from the live connection, not from the server's first answer. */
  connected: boolean;
  final: boolean;
  closed: boolean;
  startOnTable: boolean;
}) {
  const { openMatch, pad } = useScorePad(data, connected);
  // Until someone picks a tab, show the scores, then the result once it's over.
  const [picked, setPicked] = useState<LiveTab | null>(startOnTable ? 'table' : null);
  const tab = picked ?? (final ? 'table' : 'matches');

  const onSelect = canScore ? openMatch : undefined;
  const champion = findChampion(data);
  const { done, total } = matchTally(data.matches);
  const knockoutOnly = data.standings.length === 0;
  const tabs = [
    { value: 'matches' as const, label: 'Matches', icon: Swords },
    { value: 'table' as const, label: knockoutOnly ? 'Bracket' : 'Table', icon: knockoutOnly ? Network : ListOrdered },
    { value: 'squads' as const, label: 'Squads', icon: Shirt },
  ];

  const live = data.matches.some((m) => m.isLive);
  const sponsors = useSponsors();
  const hasTitle = sponsors.some((s) => s.isTitle);
  return (
    <>
      <LiveHeader
        // A score or a champion fills the band, so the name moves up here.
        name={live || champion ? name : undefined}
        share={shareTournament({ name, token, data, closed, view: tab === 'table' ? 'table' : undefined })}
        actions={
          <Segmented
            onCourt
            label="Show"
            className="hidden lg:flex"
            value={tab === 'squads' ? 'squads' : 'scores'}
            onChange={(v) => setPicked(v === 'squads' ? 'squads' : 'matches')}
            options={[
              { value: 'scores', label: knockoutOnly ? 'Matches and bracket' : 'Matches and table' },
              { value: 'squads', label: 'Squads' },
            ]}
          />
        }
      />
      <MatchBand
        stage
        title={name}
        detail={playedLine(final ? total : done, total)}
        matches={data.matches}
        onSelect={onSelect}
        // The boards take that room, except for what the shirt's hem and the title sponsor's tab need.
        className={cn(
          'max-w-none pt-2! lg:px-10 lg:pt-4!',
          sponsors.length === 0 || hasTitle || champion ? 'tv:pb-11' : 'tv:pb-7',
        )}
      >
        {champion && <ChampionBanner {...champion} stage />}
      </MatchBand>
      <SponsorBoards className="lg:[--sponsors:min(8.5rem,12.5dvh)]" />
      {/* On a projector everything below the score is a third bigger. */}
      <main className="w-full flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pt-10 lg:pb-12 tv:[zoom:1.3] tv:px-[1.9rem] tv:pt-7">
        {tab === 'squads' ? (
          <LiveSquads board={board} />
        ) : (
          <Scores data={data} tab={tab} onSelect={onSelect} over={!!champion} />
        )}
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

/**
 * Matches and table: one at a time on phones, side by side on a big screen.
 * Once a knockout is over the bracket leads, because the final is what people
 * came back for.
 */
function Scores({
  data,
  tab,
  onSelect,
  over,
}: {
  data: BracketView;
  tab: 'matches' | 'table';
  onSelect?: Parameters<typeof MatchList>[0]['onSelect'];
  over: boolean;
}) {
  const knockoutOnly = data.standings.length === 0;
  const knockout = data.matches.filter((m) => m.stage === 'knockout');
  const hasBracket = knockout.length > 0;
  const justFinal = knockout.length === 1;
  const fullWidth = over && hasBracket;
  const wideTable = !over && !knockoutOnly && isWideTable(data);

  const matches = (
    <div className={cn('min-w-0', tab !== 'matches' && 'max-lg:hidden')}>
      {onSelect && (
        <p className="mb-5 rounded-lg bg-court-tint px-3 py-2.5 text-court">
          You can update scores here. Tap a match to start.
        </p>
      )}
      <MatchList matches={data.matches} onSelect={onSelect} stripAbove={wideTable} />
    </div>
  );
  const table = !knockoutOnly && (
    <section aria-label="Table">
      <h2 className={cn('heading mb-2 text-2xl', wideTable && 'tv:sr-only')}>
        {data.standings.length > 1 ? 'Groups' : 'Table'}
      </h2>
      <Standings data={data} stage />
    </section>
  );
  const bracket = hasBracket && (
    // Once it's over the scores sit close to the names, and the last two rounds fit one projector screen.
    <section aria-label="Knockout bracket" className={cn(over && 'tv:max-w-6xl', over && justFinal && 'tv:[zoom:1.1]')}>
      <h2 className={cn('heading mb-3 text-2xl', over && 'tv:sr-only')}>{knockoutOnly ? 'Bracket' : 'Knockout'}</h2>
      <BracketTree matches={data.matches} onSelect={onSelect} stage={over} />
    </section>
  );

  return (
    <div
      className={cn(
        'grid gap-10 lg:gap-16',
        fullWidth
          ? 'grid-cols-1'
          : knockoutOnly
            ? 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'
            : ['lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]', wideTable && 'tv:grid-cols-1 tv:gap-10'],
      )}
    >
      <div className={cn('flex min-w-0 flex-col gap-10', wideTable && 'tv:gap-5', tab !== 'table' && 'max-lg:hidden')}>
        {wideTable && <UpNextStrip matches={data.matches} />}
        {over ? bracket : table}
        {over ? table : bracket}
      </div>
      {matches}
    </div>
  );
}
