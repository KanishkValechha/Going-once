'use client';

import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { Place } from '@/components/matches/StandingsTable';
import { TeamBib } from '@/components/teams/TeamBib';
import { LiveBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { addBall, formatOvers, isInningsOver, type Cricket } from '@/convex/lib/scoring';
import { formatAmount } from '@/helpers/format';
import { chaseLine } from '@/helpers/matches';
import { cn } from '@/lib/utils';

const BIDDERS = [
  { name: 'Riverside Royals', left: 6200 },
  { name: 'Hilltop Hawks', left: 4850 },
  { name: 'Strikers', left: 7100 },
  { name: 'Old Town Warriors', left: 1900 },
];

/** The auctioneer's team grid. It works: each tap is a bid. */
export function AuctionDemo() {
  const [bid, setBid] = useState(1200);
  const [leader, setLeader] = useState('Strikers');
  const next = bid + 100;

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="heading text-lg">Sam Okafor</p>
          <p className="text-muted-foreground">Next bid {formatAmount(next)}</p>
        </div>
        <p key={bid} className="figure animate-bid-pop text-5xl text-court">
          {formatAmount(bid)}
        </p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {BIDDERS.map((t) => {
          const leading = t.name === leader;
          const priced = next > t.left;
          return (
            <button
              key={t.name}
              type="button"
              disabled={priced || leading}
              onClick={() => {
                setBid(next);
                setLeader(t.name);
              }}
              className={cn(
                'flex min-h-16 items-center gap-2.5 rounded-lg border p-2.5 text-left transition-colors',
                leading ? 'border-court bg-court-tint' : 'border-border hover:border-court',
                priced && !leading && 'opacity-50',
              )}
            >
              <TeamBib name={t.name} size="md" className="max-[380px]:size-8 max-[380px]:text-xs" />
              <span className="min-w-0">
                <span className="block leading-tight font-semibold">{t.name}</span>
                <span className="block text-[0.9375rem] text-muted-foreground">
                  {leading ? 'Leading' : priced ? 'Out of budget' : `${formatAmount(t.left)} left`}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

type DemoSport = 'volleyball' | 'cricket' | 'football';

/** A match being scored from the sideline, in three sports. The buttons work. */
export function ScoreDemo() {
  const [sport, setSport] = useState<DemoSport>('volleyball');
  return (
    <Card className="p-4 sm:p-5">
      <Segmented
        label="Sport"
        value={sport}
        onChange={setSport}
        options={[
          { value: 'volleyball', label: 'Volleyball' },
          { value: 'cricket', label: 'Cricket' },
          { value: 'football', label: 'Football' },
        ]}
      />
      {sport === 'cricket' ? (
        <CricketDemo />
      ) : sport === 'volleyball' ? (
        <TapDemo key="volleyball" heading="Set 3, sets 1–1" start={{ a: 12, b: 9 }} />
      ) : (
        <TapDemo key="football" heading="Semifinal" start={{ a: 2, b: 1 }} />
      )}
    </Card>
  );
}

function TapDemo({ heading, start }: { heading: string; start: { a: number; b: number } }) {
  const [score, setScore] = useState(start);
  const sides = [
    { key: 'a' as const, name: 'Hilltop Hawks' },
    { key: 'b' as const, name: 'Riverside Royals' },
  ];
  return (
    <>
      <div className="mt-4 flex items-center justify-between">
        <p className="text-muted-foreground">{heading}</p>
        <LiveBadge />
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {sides.map((s) => (
          <div key={s.key} className="flex items-center gap-2 rounded-lg bg-surface-2 p-2.5 sm:gap-3">
            <TeamBib name={s.name} size="sm" />
            <p className="min-w-0 flex-1 leading-tight font-semibold">{s.name}</p>
            <button
              type="button"
              aria-label={`Take one off ${s.name}`}
              onClick={() => setScore((v) => ({ ...v, [s.key]: Math.max(0, v[s.key] - 1) }))}
              className="flex size-11 items-center justify-center rounded-lg border border-input/60 bg-surface text-muted-foreground"
            >
              <Minus className="size-5" />
            </button>
            <p aria-live="polite" className="figure w-11 text-center text-4xl">
              {score[s.key]}
            </p>
            <button
              type="button"
              aria-label={`Add one to ${s.name}`}
              onClick={() => setScore((v) => ({ ...v, [s.key]: Math.min(99, v[s.key] + 1) }))}
              className="flex size-11 items-center justify-center rounded-lg bg-court text-white hover:bg-court-deep"
            >
              <Plus className="size-5" />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

const CHASE: Cricket = {
  first: 'B',
  innings: 2,
  overs: 10,
  wickets: 10,
  a: { runs: 71, wickets: 3, balls: 44, log: ['1', '4'] },
  b: { runs: 96, wickets: 7, balls: 60, log: [] },
};

function CricketDemo() {
  const [game, setGame] = useState(CHASE);
  const over = isInningsOver(game);
  return (
    <>
      <div className="mt-4 flex items-center justify-between">
        <p className="text-muted-foreground">{chaseLine(game)}</p>
        <LiveBadge />
      </div>
      <div className="mt-3 flex items-center gap-3 rounded-lg bg-surface-2 p-2.5">
        <TeamBib name="Hilltop Hawks" size="sm" />
        <p className="min-w-0 flex-1 leading-tight font-semibold">
          Hilltop Hawks
          <span className="block font-normal text-muted-foreground tabular-nums">
            {formatOvers(game.a.balls)} overs
          </span>
        </p>
        <p aria-live="polite" className="figure text-4xl">
          {game.a.runs}/{game.a.wickets}
        </p>
      </div>
      <div className="mt-2 grid grid-cols-5 gap-2">
        {['0', '1', '4', '6', 'W'].map((code) => (
          <button
            key={code}
            type="button"
            disabled={over}
            aria-label={code === 'W' ? 'Wicket' : `${code} runs`}
            onClick={() => setGame((g) => ({ ...g, a: addBall(g.a, code) ?? g.a }))}
            className="figure h-12 rounded-lg border border-input/60 bg-surface text-xl disabled:opacity-40"
          >
            {code}
          </button>
        ))}
      </div>
    </>
  );
}

const ROWS = [
  { name: 'Riverside Royals', played: 3, net: 14, points: 6 },
  { name: 'Hilltop Hawks', played: 3, net: 6, points: 4 },
  { name: 'Strikers', played: 3, net: -5, points: 2 },
  { name: 'Old Town Warriors', played: 3, net: -15, points: 0 },
];

export function TableDemo() {
  return (
    <table className="w-full">
      <thead className="text-left text-[0.9375rem] text-muted-foreground">
        <tr className="border-b border-border *:py-2.5 *:font-semibold">
          <th scope="col">Team</th>
          <th scope="col" className="w-12 text-center">
            P
          </th>
          <th scope="col" className="w-14 text-center">
            Net
          </th>
          <th scope="col" className="w-16 text-right">
            Pts
          </th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map((r, i) => (
          <tr key={r.name} className="border-border not-last:border-b">
            <td className="py-2.5">
              <span className="flex items-center gap-3">
                <Place n={i + 1} first={i === 0} />
                <TeamBib name={r.name} size="sm" />
                <span className="font-semibold">{r.name}</span>
              </span>
            </td>
            <td className="text-center tabular-nums">{r.played}</td>
            <td className="text-center tabular-nums">{r.net > 0 ? `+${r.net}` : r.net}</td>
            <td className="figure text-right text-2xl">{r.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The live page on a spectator's phone, running off the bottom of its panel. */
export function LivePhone() {
  return (
    <div
      role="img"
      aria-label="The live page on a phone: Hilltop Hawks 18, Strikers 21, with the table underneath."
      className="mx-auto h-[30rem] w-full max-w-[21rem] overflow-hidden rounded-t-[2.75rem] border-x-[11px] border-t-[11px] border-ink bg-white text-ink lg:mr-6 lg:h-full lg:min-h-[32rem]"
    >
      <div className="bg-court px-5 pt-5 pb-6 text-white">
        <div className="flex items-center justify-between">
          <Logo className="h-9" />
          <span className="flex h-9 items-center rounded-lg border-2 border-white px-3 text-[0.9375rem] font-semibold">
            Share
          </span>
        </div>
        <p className="display mt-6 text-[1.75rem]">Sunday Volleyball League</p>
        <p className="mt-4 flex items-center gap-2 font-semibold">
          <LiveBadge onCourt /> Set 2
        </p>
        <div className="mt-3 grid grid-cols-2 items-end">
          <p className="font-bold">
            Hilltop Hawks
            <span className="figure mt-1 block text-[5.25rem] leading-[0.85] font-black!">18</span>
          </p>
          <p className="text-right font-bold">
            Strikers
            <span className="figure mt-1 block text-[5.25rem] leading-[0.85] font-black! text-ball">21</span>
          </p>
        </div>
      </div>
      <div className="px-5 pt-5">
        <p className="heading text-xl">Table</p>
        <ul className="mt-2 divide-y divide-border border-t border-border">
          {[
            ['Strikers', 6],
            ['Hilltop Hawks', 4],
            ['Riverside Royals', 2],
          ].map(([name, points], i) => (
            <li key={name} className="flex h-12 items-center gap-3 font-semibold">
              <Place n={i + 1} first={i === 0} />
              <span className="flex-1">{name}</span>
              <span className="figure text-xl">{points}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
