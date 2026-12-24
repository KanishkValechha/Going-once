'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { TeamBib } from '@/components/teams/TeamBib';
import { AvatarImage } from '@/components/ui/avatar-image';
import { formatAmount } from '@/helpers/format';
import { cn } from '@/lib/utils';

type Frame = {
  player: number;
  bid: number | null;
  team: string | null;
  /** 0 = bidding, 1 = going once, 2 = going twice, 3 = sold. */
  call: 0 | 1 | 2 | 3;
  hold: number;
};

const PLAYERS = [
  {
    name: 'Priya Nair',
    role: 'Setter',
    bids: [
      ['Hilltop Hawks', 400],
      ['Strikers', 700],
      ['Hilltop Hawks', 1100],
      ['Riverside Royals', 1250],
    ],
  },
  {
    name: 'Leo Fernandes',
    role: 'Fast bowler',
    bids: [
      ['Strikers', 300],
      ['Riverside Royals', 450],
      ['Strikers', 600],
    ],
  },
  {
    name: 'Grace Kim',
    role: 'Midfielder',
    bids: [
      ['Riverside Royals', 500],
      ['Hilltop Hawks', 900],
      ['Strikers', 1300],
      ['Hilltop Hawks', 1450],
    ],
  },
] as const;

const FRAMES: Frame[] = PLAYERS.flatMap((p, player) => {
  const bids = p.bids.map(([team, bid]) => ({ player, team, bid, call: 0 as const, hold: 1000 }));
  const last = bids[bids.length - 1];
  return [
    { player, team: null, bid: null, call: 0 as const, hold: 1100 },
    ...bids,
    { ...last, call: 1 as const, hold: 1100 },
    { ...last, call: 2 as const, hold: 1100 },
    { ...last, call: 3 as const, hold: 2600 },
  ];
});

const SOLD_FRAME = FRAMES.findIndex((f) => f.call === 3);
const CALLS = ['Going once', 'Going twice', 'Sold'] as const;

const REDUCED = '(prefers-reduced-motion: reduce)';
function useReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(REDUCED);
      media.addEventListener('change', notify);
      return () => media.removeEventListener('change', notify);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/**
 * One lot after another, from the opening bid to the gavel. Stops while it is
 * off screen, and shows a single sold lot when motion is reduced.
 */
export function DemoLot({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const frame = FRAMES[reduced ? SOLD_FRAME : index];
  const player = PLAYERS[frame.player];
  const sold = frame.call === 3;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let onScreen = false;
    const update = () => setPlaying(onScreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    });
    observer.observe(node);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (!playing || reduced) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % FRAMES.length), FRAMES[index].hold);
    return () => clearTimeout(timer);
  }, [playing, reduced, index]);

  return (
    <div
      ref={ref}
      role="img"
      aria-label="Demo of a live auction: bids come in, the auctioneer calls going once, going twice, and the player is sold."
      className={cn('rounded-3xl bg-ink p-5 text-white sm:p-7', className)}
    >
      <div className="flex items-center gap-3">
        <AvatarImage name={player.name} className="size-14 bg-white/14 text-xl text-white" />
        <div className="min-w-0">
          <p className="heading truncate text-xl sm:text-2xl">{player.name}</p>
          <p className="text-white/80">{player.role}</p>
        </div>
      </div>

      <div className="mt-6">
        <p className="text-white/80">{sold ? 'Sold for' : frame.bid === null ? 'Opening bid' : 'Current bid'}</p>
        <p
          key={`${frame.player}-${frame.bid}`}
          className="figure mt-1 animate-bid-pop font-black! text-[clamp(4.5rem,22vw,7.5rem)] text-ball lg:text-[7.5rem]"
        >
          {formatAmount(frame.bid ?? 100)}
        </p>
      </div>

      <div className="mt-5 flex h-12 items-center gap-3">
        {frame.team ? (
          <>
            <TeamBib name={frame.team} size="md" />
            <p className="text-lg font-semibold">{frame.team}</p>
          </>
        ) : (
          <p className="text-lg text-white/80">Waiting for the first bid</p>
        )}
      </div>

      <div className="relative mt-5 grid grid-cols-3 gap-1.5">
        {CALLS.map((label, i) => {
          const reached = frame.call > i;
          return (
            <span
              key={label}
              className={cn(
                'flex h-11 items-center justify-center rounded-lg text-[0.9375rem] font-semibold transition-colors duration-200 sm:text-base',
                reached ? 'bg-ball text-ink' : 'bg-white/12 text-white/75',
              )}
            >
              {label}
            </span>
          );
        })}
        {/* The stamp lands across the calls, so it never hides the price. */}
        {sold && (
          <span className="display absolute inset-x-0 -inset-y-2.5 flex animate-stamp items-center justify-center rounded-lg bg-ball text-4xl text-ink">
            SOLD
          </span>
        )}
      </div>
    </div>
  );
}
