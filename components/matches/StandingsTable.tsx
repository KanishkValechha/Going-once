'use client';

import { TeamBib } from '@/components/teams/TeamBib';
import { matchTally, type BracketView, type StandingGroup } from '@/helpers/matches';
import { cn } from '@/lib/utils';

/** Every league or group table in a tournament, with the scoring rule underneath. */
export function Standings({ data, onSheet = false }: { data: BracketView; onSheet?: boolean }) {
  const groups = data.standings.filter((g) => g.rows.length > 0);
  const qualify = data.bracket.format === 'groups_knockout' ? (data.bracket.advancePerGroup ?? 0) : 0;
  const tally = matchTally(data.matches.filter((m) => m.stage === 'group'));
  if (groups.length === 0) return null;
  return (
    <div className="@container flex flex-col gap-6">
      <div className={cn('grid gap-6', groups.length > 1 && (onSheet ? 'grid-cols-2' : '@4xl:grid-cols-2'))}>
        {groups.map((g) => (
          <StandingsTable
            key={g.groupIndex}
            group={g}
            title={groups.length > 1 ? g.label : null}
            qualify={qualify}
            data={data}
          />
        ))}
      </div>
      <div className="flex flex-col gap-1 text-muted-foreground">
        <p className="font-semibold text-foreground">
          {tally.complete ? 'Final positions.' : `After ${tally.done} of ${tally.total} matches.`}{' '}
          {!tally.complete && (
            <span className="font-normal text-muted-foreground">Live matches count once they finish.</span>
          )}
        </p>
        <p>
          {tableRule(data)}
          {qualify > 0 && ` The top ${qualify === 1 ? 'team goes' : `${qualify} go`} through.`}
        </p>
      </div>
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

const NUM = 'w-9 px-0 text-center tabular-nums';
const DIFF = 'px-0 text-center text-muted-foreground tabular-nums';
/** Won, drawn and lost only appear once the table itself has room for them. */
const WIDE = cn(NUM, 'hidden @md:table-cell');

function StandingsTable({
  group,
  title,
  qualify,
  data: { rules },
}: {
  group: StandingGroup;
  title: string | null;
  qualify: number;
  data: BracketView;
}) {
  const inSets = rules.kind === 'sets' && rules.bestOf > 1;
  const nrr = rules.kind === 'innings';
  const started = group.rows.some((r) => r.played > 0);
  return (
    <section className="@container min-w-0">
      {title && <h3 className="heading mb-2 text-lg">{title}</h3>}
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        <table className="w-full table-fixed border-collapse">
          <caption className="sr-only">{title ?? 'League table'}</caption>
          <thead>
            <tr className="h-10 border-b border-border text-[0.9375rem] text-muted-foreground">
              <th scope="col" className="w-10 font-semibold">
                <span className="sr-only">Position</span>
              </th>
              <th scope="col" className="text-left font-semibold">
                Team
              </th>
              <Head abbr="Played" short="P" className={NUM} />
              <Head abbr="Won" short="W" className={WIDE} />
              {rules.kind !== 'sets' && <Head abbr={nrr ? 'Tied' : 'Drawn'} short={nrr ? 'T' : 'D'} className={WIDE} />}
              <Head abbr="Lost" short="L" className={WIDE} />
              {inSets && <Head abbr="Set difference" short="Sets" className="w-12 px-0 text-center" />}
              {inSets ? (
                <Head abbr="Point difference" short="+/−" className="hidden w-12 px-0 text-center @md:table-cell" />
              ) : nrr ? (
                <Head abbr="Net run rate" short="NRR" className="w-16 px-0 text-center" />
              ) : (
                <Head abbr="Score difference" short="+/−" className="w-12 px-0 text-center" />
              )}
              <Head abbr="Points" short="Pts" className="w-14 pr-3 pl-0 text-right" />
            </tr>
          </thead>
          <tbody>
            {group.rows.map((r, i) => {
              const leads = started && i === 0;
              const through = started && i < qualify;
              return (
                <tr
                  key={r.teamId}
                  className={cn(
                    'h-14 border-b border-border last:border-0',
                    leads && 'bg-court-tint',
                    // The cut-off between going through and going home.
                    qualify > 0 && i === qualify - 1 && 'border-b-2 border-b-court',
                  )}
                >
                  <td className="text-center">
                    <span
                      className={cn(
                        'figure inline-flex size-7 items-center justify-center rounded-sm text-lg',
                        leads ? 'bg-ball text-ink' : through ? 'text-court' : 'text-muted-foreground',
                      )}
                    >
                      {i + 1}
                    </span>
                  </td>
                  <th scope="row" className="pr-2 text-left font-semibold">
                    <span className="flex items-center gap-2.5">
                      <TeamBib id={r.teamId} name={r.name} size="sm" />
                      <span className="line-clamp-2 min-w-0 leading-tight wrap-anywhere">{r.name}</span>
                    </span>
                  </th>
                  <td className={NUM}>{r.played}</td>
                  <td className={WIDE}>{r.win}</td>
                  {rules.kind !== 'sets' && <td className={WIDE}>{r.draw}</td>}
                  <td className={WIDE}>{r.loss}</td>
                  {inSets && <td className={DIFF}>{signed(r.setDiff)}</td>}
                  <td className={cn(DIFF, inSets && 'hidden @md:table-cell')}>{signed(r.net, nrr ? 3 : 0)}</td>
                  <td className="figure pr-3 text-right text-2xl">{r.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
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
