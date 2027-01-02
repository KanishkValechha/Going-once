'use client';

import { LogoOne } from '@/components/brand/Logo';
import { useSponsors } from '@/components/sponsors/SponsorsProvider';
import { TeamBib } from '@/components/teams/TeamBib';
import { lineFit } from '@/helpers/fit';
import { type BracketView, type StandingGroup } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/** More teams than this and one table no longer fits under the score on a projector. */
const PROJECTOR_ROWS = 4;

/** Whether a projector needs the whole width for the tables. */
export const isWideTable = (data: BracketView) =>
  data.standings.length > 1 || data.standings.some((g) => g.rows.length > PROJECTOR_ROWS);

/**
 * Every league or group table in a tournament, with the scoring rule underneath.
 * `stage` splits a long league into two halves on a projector, where nobody can scroll.
 */
export function Standings({
  data,
  onSheet = false,
  stage = false,
}: {
  data: BracketView;
  onSheet?: boolean;
  stage?: boolean;
}) {
  const hasBoards = useSponsors().length > 0;
  const groups = data.standings.filter((g) => g.rows.length > 0);
  const qualify = data.bracket.format === 'groups_knockout' ? (data.bracket.advancePerGroup ?? 0) : 0;
  if (groups.length === 0) return null;
  const rows = groups[0].rows.length;
  const split = stage && groups.length === 1 && rows > PROJECTOR_ROWS;
  const half = Math.ceil(rows / 2);
  // Several scores leave a projector less room underneath, and so does one with the sponsors' boards below it.
  const dense = stage && data.matches.filter((m) => m.isLive).length > (hasBoards ? 0 : 1);
  return (
    <div className="@container flex flex-col gap-6">
      {split && (
        <div className="hidden grid-cols-2 gap-x-14 tv:grid">
          <StandingsTable group={groups[0]} title={null} qualify={qualify} data={data} to={half} dense={half > 3} />
          <StandingsTable group={groups[0]} title={null} qualify={qualify} data={data} from={half} dense={half > 3} />
        </div>
      )}
      <div
        className={cn(
          'grid gap-6',
          split && 'tv:hidden',
          groups.length > 1 && (onSheet ? 'grid-cols-2' : '@4xl:grid-cols-2'),
        )}
      >
        {groups.map((g) => (
          <StandingsTable
            key={g.groupIndex}
            group={g}
            title={groups.length > 1 ? g.label : null}
            qualify={qualify}
            data={data}
            dense={dense}
          />
        ))}
      </div>
      <p className="text-muted-foreground">
        {tableRule(data)}
        {qualify > 0 && ` The top ${qualify === 1 ? 'team goes' : `${qualify} go`} through.`}
        {data.matches.some((m) => m.stage === 'group' && m.isLive) && ' Live matches count once they finish.'}
      </p>
    </div>
  );
}

/** How this sport splits level teams, in one line. */
function tableRule({ rules, winPoints }: BracketView): string {
  const win = `${winPoints} ${winPoints === 1 ? 'point' : 'points'} for a win`;
  if (rules.kind === 'innings') return `${win}, 1 for a tie. Level teams are split by net run rate (NRR).`;
  if (rules.kind === 'points') return `${win}, 1 for a draw. Level teams are split by score difference.`;
  return rules.bestOf === 1
    ? `${win}. Level teams are split by point difference.`
    : `${win}. Level teams are split by set difference, then point difference.`;
}

const signed = (n: number, digits = 0) => {
  const text = Math.abs(n).toFixed(digits);
  return Number(text) === 0 ? text : n > 0 ? `+${text}` : `−${text}`;
};

const NUM = 'w-8 @md:w-11 @4xl:w-20 px-0 text-center tabular-nums';
const DIFF = 'px-0 text-center text-muted-foreground tabular-nums';
/** Won, drawn and lost only appear once the table itself has room for them. */
const WIDE = cn(NUM, 'hidden @md:table-cell');

function StandingsTable({
  group,
  title,
  qualify,
  data: { rules },
  from = 0,
  to,
  dense = false,
}: {
  group: StandingGroup;
  title: string | null;
  qualify: number;
  data: BracketView;
  /** Show only some of the rows. */
  from?: number;
  to?: number;
  /** Shorter rows on a projector. */
  dense?: boolean;
}) {
  const inSets = rules.kind === 'sets' && rules.bestOf > 1;
  const nrr = rules.kind === 'innings';
  const started = group.rows.some((r) => r.played > 0);
  return (
    <section className="@container min-w-0">
      {title && <h3 className="heading mb-1 text-xl">{title}</h3>}
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">{title ?? 'League table'}</caption>
        <thead>
          <tr className="h-10 border-b border-border text-[0.9375rem] text-muted-foreground">
            <th scope="col" className="w-11 font-semibold">
              <span className="sr-only">Position</span>
            </th>
            <th scope="col" className="text-left font-semibold">
              Team
            </th>
            <Head abbr="Played" short="P" className={NUM} />
            <Head abbr="Won" short="W" className={WIDE} />
            {rules.kind !== 'sets' && <Head abbr={nrr ? 'Tied' : 'Drawn'} short={nrr ? 'T' : 'D'} className={WIDE} />}
            <Head abbr="Lost" short="L" className={WIDE} />
            {inSets && (
              <Head abbr="Set difference" short="Sets ±" className="w-12 px-0 text-center @md:w-14 @4xl:w-24" />
            )}
            {inSets ? (
              <Head abbr="Point difference" short="Pts ±" className="w-12 px-0 text-center @md:w-14 @4xl:w-24" />
            ) : nrr ? (
              <Head abbr="Net run rate" short="NRR" className="w-16 px-0 text-center @4xl:w-28" />
            ) : (
              <Head abbr="Score difference" short="Diff" className="w-12 px-0 text-center @4xl:w-24" />
            )}
            <Head abbr="Points" short="Pts" className="w-10 @md:w-14 @4xl:w-20 px-0 text-right" />
          </tr>
        </thead>
        <tbody>
          {group.rows.slice(from, to).map((r, index) => {
            const i = from + index;
            const leads = started && i === 0;
            const through = started && i < qualify;
            return (
              <tr
                key={r.teamId}
                className={cn(
                  'border-b border-border @lg:text-lg',
                  'h-14 @lg:h-16',
                  dense && 'tv:h-11!',
                  // The cut-off between going through and going home.
                  qualify > 0 && i === qualify - 1 && 'border-b-2 border-b-court',
                )}
              >
                <td>
                  <Place n={i + 1} first={leads} through={through} />
                </td>
                <th scope="row" className="pr-2 text-left font-semibold">
                  <span className="flex items-center gap-2.5">
                    <TeamBib id={r.teamId} name={r.name} size="sm" />
                    <span
                      style={lineFit(r.name)}
                      className="line-clamp-2 min-w-0 leading-tight wrap-anywhere @xl:text-xl"
                    >
                      {r.name}
                    </span>
                  </span>
                </th>
                <td className={NUM}>{r.played}</td>
                <td className={WIDE}>{r.win}</td>
                {rules.kind !== 'sets' && <td className={WIDE}>{r.draw}</td>}
                <td className={WIDE}>{r.loss}</td>
                {inSets && <td className={DIFF}>{signed(r.setDiff)}</td>}
                <td className={DIFF}>{signed(r.net, nrr ? 3 : 0)}</td>
                <td className="figure text-right text-2xl font-black! @lg:text-3xl">{r.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** A position in the table. First place gets the 1 from the logo. */
export function Place({ n, first, through = false }: { n: number; first: boolean; through?: boolean }) {
  return (
    <span
      className={cn(
        'figure flex size-8 shrink-0 items-center justify-center text-xl font-black!',
        first ? 'rounded-[7px] bg-ball text-ink' : through ? 'text-court' : 'text-foreground',
      )}
    >
      {first ? (
        <>
          <LogoOne className="h-[1.125rem]" />
          <span className="sr-only">1</span>
        </>
      ) : (
        n
      )}
    </span>
  );
}

function Head({ abbr, short, className }: { abbr: string; short: string; className: string }) {
  return (
    <th scope="col" className={cn('font-semibold', className)}>
      <abbr title={abbr} className="no-underline">
        {short}
      </abbr>
    </th>
  );
}
