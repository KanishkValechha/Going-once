import { ONE, ONE_BOX } from '@/components/brand/paths';
import { cn } from '@/lib/utils';
import { TEAMS } from './sampleTeams';

/** A team's bib with one letter on it, drawn around its middle. */
export function Token({
  team,
  x,
  y,
  size = 24,
  faint = false,
}: {
  team: number;
  x: number;
  y: number;
  size?: number;
  /** Out of the tournament. */
  faint?: boolean;
}) {
  const { letter, bib } = TEAMS[team];
  const half = size / 2;
  return (
    <g style={{ transform: `translate(${x}px, ${y}px)` }} className="transition-transform duration-500">
      {/* Solid underneath, so no line shows through a faint one. */}
      <rect x={-half} y={-half} width={size} height={size} rx={5} className="fill-court" />
      <g className={cn('transition-opacity duration-300', faint && 'opacity-35')}>
        <rect x={-half} y={-half} width={size} height={size} rx={5} fill="#fff" />
        <rect x={-half + 1.5} y={-half + 1.5} width={size - 3} height={size - 3} rx={3.5} fill={bib.bg} />
        <ellipse cy={-half} rx={size * 0.22} ry={size * 0.16} className="fill-court" />
        <text y={size * 0.32} textAnchor="middle" fill={bib.fg} className="figure" style={{ fontSize: size * 0.66 }}>
          {letter}
        </text>
      </g>
    </g>
  );
}

/** The 1 from the logo, for whoever ends up on top. It waits until they are there. */
export function FirstPlace({ x, y }: { x: number; y: number }) {
  return (
    <g className="animate-late">
      <rect x={x - 10} y={y - 10} width={20} height={20} rx={4} className="fill-ball" />
      <svg x={x - 6} y={y - 6} width={12} height={12} viewBox={ONE_BOX}>
        <path d={ONE} className="fill-ink" />
      </svg>
    </g>
  );
}

/** Teams in a circle, with a line for every match played so far. The round being played stands out. */
export function Ring({
  teams,
  rounds,
  played,
  x,
  y,
  radius,
  size,
}: {
  teams: number[];
  rounds: [number, number][][];
  played: number;
  x: number;
  y: number;
  radius: number;
  size?: number;
}) {
  const at = (team: number) => ringSpot(teams.indexOf(team), teams.length, x, y, radius);
  // A second match between the same two teams gets its own line beside the first.
  const firstLeg = teams.length - 1;
  return (
    <>
      {rounds.slice(0, played).map((pairs, round) =>
        pairs.map(([home, away]) => {
          const [from, to] = [at(home), at(away)];
          const length = Math.hypot(to.x - from.x, to.y - from.y);
          const gap = rounds.length > firstLeg ? (round < firstLeg ? -1.75 : 1.75) : 0;
          const [dx, dy] = [((from.y - to.y) / length) * gap, ((to.x - from.x) / length) * gap];
          return (
            <line
              key={`${round}-${home}`}
              x1={from.x + dx}
              y1={from.y + dy}
              x2={to.x + dx}
              y2={to.y + dy}
              pathLength={1}
              strokeDasharray={1}
              className={cn(
                'animate-draw transition-[stroke] duration-300',
                round === played - 1 ? 'stroke-white stroke-3' : 'stroke-white/45 stroke-[1.5]',
              )}
            />
          );
        }),
      )}
      {teams.map((team) => (
        <Token key={team} team={team} {...at(team)} size={size} />
      ))}
    </>
  );
}

export function ringSpot(index: number, count: number, x: number, y: number, radius: number) {
  const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
  return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius };
}
