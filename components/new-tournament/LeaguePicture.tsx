import { roundRobinRounds } from '@/convex/lib/seeding';
import { FirstPlace, Ring, Token } from './pictureParts';
import { ALL_TEAMS, tableAfter } from './sampleTeams';

const ROUNDS = roundRobinRounds(ALL_TEAMS);
const ROW = 24;

/** Everybody meets everybody, round by round, while the table beside them fills in. */
export function LeaguePicture({ legs, now, winPoints }: { legs: 1 | 2; now: number; winPoints: number }) {
  const rounds = legs === 2 ? [...ROUNDS, ...ROUNDS] : ROUNDS;
  const table = tableAfter(ALL_TEAMS, rounds.slice(0, now).flat(), winPoints);
  const most = rounds.length * winPoints;
  const isOver = now > rounds.length;
  return (
    <>
      <Ring teams={ALL_TEAMS} rounds={rounds} played={now} x={94} y={100} radius={82} />
      {ALL_TEAMS.map((team) => {
        const place = table.findIndex((row) => row.team === team);
        const { points } = table[place];
        return (
          <g
            key={team}
            style={{ transform: `translate(232px, ${16 + place * ROW}px)` }}
            className="transition-transform duration-300"
          >
            {isOver && place === 0 && <FirstPlace x={-24} y={0} />}
            <Token team={team} x={0} y={0} size={20} />
            <rect
              x={16}
              y={-6}
              width={(points / most) * 74}
              height={12}
              rx={2}
              className="fill-white/35 transition-[width] duration-300"
            />
            <text x={122} y={6} textAnchor="end" className="figure fill-white text-[1.125rem]">
              {points}
            </text>
          </g>
        );
      })}
    </>
  );
}
