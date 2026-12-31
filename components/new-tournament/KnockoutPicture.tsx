import { knockoutRoundLabel, roundRobinRounds, seedSlots } from '@/convex/lib/seeding';
import { FirstPlace, Ring, Token, ringSpot } from './pictureParts';
import { ALL_TEAMS, knockoutRounds, tableAfter } from './sampleTeams';

type Spot = { x: number; y: number };

const TOP = 24;
const HEIGHT = 172;

/** Where a team stands in a round of the tree: halfway between the two places that lead there. */
const slotY = (slot: number, slots: number) => TOP + (HEIGHT / slots) * (slot + 0.5);

const COLUMNS = [42, 140, 236, 326];

/** Lose once and you're out: eight teams, then four, then two, then the winner. */
export function KnockoutPicture({ now }: { now: number }) {
  const rounds = knockoutRounds(seedSlots(ALL_TEAMS.length).map((seed) => seed - 1));
  return (
    <>
      <Tree rounds={rounds} columns={COLUMNS} played={now} />
      {ALL_TEAMS.map((team) => (
        <Journey
          key={team}
          team={team}
          spots={spotsOf(team, rounds, COLUMNS, now)}
          isOut={now > lastRound(team, rounds)}
        />
      ))}
      {now === rounds.length - 1 && <FirstPlace x={COLUMNS[3]} y={slotY(0, 1) - 24} />}
    </>
  );
}

const GROUPS = [0, 1].map((group) => ALL_TEAMS.filter((team) => team % 2 === group));
const GROUP_ROUNDS = GROUPS.map((teams) => roundRobinRounds(teams));
const GROUP_SPOT = { x: 52, radius: 29 };
const groupY = (group: number) => slotY(group, 2) + (group === 0 ? -3 : 3);

/** Two small leagues, whose best two each go into a knockout. */
export function GroupsPicture({ now }: { now: number }) {
  const groupRounds = GROUP_ROUNDS[0].length;
  const [groupA, groupB] = GROUPS.map((teams, i) =>
    tableAfter(teams, GROUP_ROUNDS[i].flat(), 1).map((row) => row.team),
  );
  // Winners first, then runners-up, the way the draw fills the knockout.
  const through = [groupA[0], groupB[0], groupA[1], groupB[1]];
  const rounds = knockoutRounds(seedSlots(through.length).map((seed) => through[seed - 1]));
  const columns = [156, 246, 324];
  // One moment for the best teams to walk over, before they play.
  const knockoutPlayed = now - groupRounds - 1;
  return (
    <>
      <ColumnLabel x={GROUP_SPOT.x}>Groups</ColumnLabel>
      {GROUPS.map((teams, i) => (
        <Ring key={i} teams={teams} rounds={GROUP_ROUNDS[i]} played={now} {...GROUP_SPOT} y={groupY(i)} size={20} />
      ))}
      <Tree rounds={rounds} columns={columns} played={knockoutPlayed} />
      {GROUPS.flatMap((teams, i) =>
        teams.map((team, place) => {
          const start = ringSpot(place, teams.length, GROUP_SPOT.x, groupY(i), GROUP_SPOT.radius);
          const isThrough = through.includes(team);
          const spots = isThrough && knockoutPlayed >= 0 ? spotsOf(team, rounds, columns, knockoutPlayed) : [];
          return (
            <Journey
              key={team}
              team={team}
              spots={[start, ...spots]}
              isOut={isThrough ? knockoutPlayed > lastRound(team, rounds) : knockoutPlayed >= 0}
            />
          );
        }),
      )}
      {knockoutPlayed === rounds.length - 1 && <FirstPlace x={columns[2]} y={slotY(0, 1) - 24} />}
    </>
  );
}

/** The last round a team plays in. The winner has a place past the final. */
const lastRound = (team: number, rounds: number[][]) => rounds.findLastIndex((teams) => teams.includes(team));

/** Every place a team has been in the tree so far. */
function spotsOf(team: number, rounds: number[][], columns: number[], played: number): Spot[] {
  return rounds
    .slice(0, played + 1)
    .filter((teams) => teams.includes(team))
    .map((teams, round) => ({ x: columns[round], y: slotY(teams.indexOf(team), teams.length) }));
}

/** A team that moves on from place to place, leaving a copy behind. It turns faint where it goes out. */
function Journey({ team, spots, isOut }: { team: number; spots: Spot[]; isOut: boolean }) {
  return (
    <>
      {spots.slice(0, -1).map((spot) => (
        <Token key={spot.x} team={team} {...spot} size={20} />
      ))}
      <Token team={team} {...spots[spots.length - 1]} size={20} faint={isOut} />
    </>
  );
}

/** The lines of the draw, with the name of each round above it. */
function Tree({ rounds, columns, played }: { rounds: number[][]; columns: number[]; played: number }) {
  return rounds.slice(0, -1).map((teams, round) => {
    const middle = (columns[round] + columns[round + 1]) / 2;
    return (
      <g key={round}>
        <ColumnLabel x={columns[round]}>{knockoutRoundLabel(teams.length)}</ColumnLabel>
        {teams.map((team, slot) => {
          const won = played > round && rounds[round + 1].includes(team);
          return (
            <path
              key={slot}
              d={`M${columns[round]} ${slotY(slot, teams.length)}H${middle}V${slotY(Math.floor(slot / 2), teams.length / 2)}H${columns[round + 1]}`}
              fill="none"
              className={won ? 'stroke-white stroke-[2.5]' : 'stroke-white/45 stroke-[1.5]'}
            />
          );
        })}
      </g>
    );
  });
}

function ColumnLabel({ x, children }: { x: number; children: string }) {
  return (
    <text x={x} y={12} textAnchor="middle" className="fill-white text-[0.8125rem] font-semibold">
      {children}
    </text>
  );
}
