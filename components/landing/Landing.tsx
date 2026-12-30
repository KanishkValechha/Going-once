'use client';

import { ArrowDown } from 'lucide-react';
import { Logo, Watermark } from '@/components/brand/Logo';
import { BEATS, BID_STEPS, FINAL_BEATS, FINAL_STEPS, restingBid, restingFinal } from '@/components/landing/story';
import { AuctionStop } from '@/components/landing/AuctionStop';
import { FinalStop } from '@/components/landing/FinalStop';
import { MatchesStop } from '@/components/landing/MatchesStop';
import { Share } from '@/components/landing/Share';
import { Stop } from '@/components/landing/Stop';
import { HeaderWayIn, WayIn } from '@/components/landing/WayIn';
import { useCourt } from '@/components/landing/useCourt';
import { useMoves } from '@/components/landing/useMoves';
import type { WayInState } from '@/components/landing/useWayIn';
import s from './Landing.module.css';

/** The stops after the first screen, in page order. The page follows one tournament through one weekend. */
const CHAPTERS = ['Auction', 'Matches', 'Final', 'Live link'];

/** The home page: one court from top to bottom, and a ball that follows the scroll down it. */
export function Landing({ visitor }: { visitor: WayInState }) {
  const court = useCourt();
  const moves = useMoves(court);
  const { root, canvas, bar, chapters, caption, flat, stop, beat, chase, played, midway, covered } = court;
  const { goTo, playNext } = moves;
  /** Nothing plays out step by step. */
  const still = flat || court.reduced;
  const playedAt = (at: number) => (played.at === at ? played.step : null);

  const home = (
    <button type="button" className={s.home} aria-label="Going Once, back to the start" onClick={() => goTo(0)}>
      <span aria-hidden>
        <Logo className={s.logo} />
      </span>
    </button>
  );
  const wayIn = (
    <div className={s.actions}>
      <WayIn visitor={visitor} className={s.button} noteClassName={s.note} />
    </div>
  );

  return (
    <div ref={root} className={s.page} data-flat={flat || undefined} onFocus={moves.settle}>
      <button type="button" className={s.skip} onClick={moves.skip}>
        Skip to content
      </button>
      <canvas ref={canvas} className={s.canvas} aria-hidden onPointerDown={court.kick} />
      <div className={s.fade} aria-hidden />
      <p ref={caption} className={s.way} aria-hidden>
        {court.way}
      </p>
      {flat && (
        <div className={s.still} aria-hidden>
          <Watermark />
        </div>
      )}
      <header ref={bar} className={s.header} inert={covered > 1}>
        {home}
        <nav ref={chapters} className={s.nav} aria-label="On this page" inert={covered > 0}>
          {CHAPTERS.map((name, i) => (
            <button key={name} type="button" aria-current={i + 1 === stop || undefined} onClick={() => goTo(i + 1)}>
              {name}
            </button>
          ))}
        </nav>
        <div className={s.corner} data-on={midway || undefined}>
          <HeaderWayIn visitor={visitor} className={s.small} />
        </div>
      </header>
      <main className={s.main}>
        <Stop name="Start" className={s.hero}>
          <h1>
            <span>Host the</span> <span>whole</span> <span>tournament.</span>
          </h1>
          <p>
            Auction the players on Friday. Draw and score the matches on Saturday. Crown a champion on Sunday.{' '}
            <span className={s.extra}>Everyone follows on one live link.</span>
          </p>
          {wayIn}
          <button type="button" className={s.cue} onClick={() => goTo(1)}>
            <span>{flat ? 'See how it works' : 'Follow the ball'}</span> <ArrowDown aria-hidden />
          </button>
        </Stop>
        <AuctionStop
          beat={beat}
          still={still}
          playedStep={playedAt(1)}
          onNext={() => playNext(1, BEATS, BID_STEPS, restingBid)}
        />
        <MatchesStop court={court} moves={moves} />
        <FinalStop
          chase={chase}
          still={still}
          playedStep={playedAt(3)}
          onNext={() => playNext(3, FINAL_BEATS, FINAL_STEPS, restingFinal)}
        />
        <Stop name="Live link" className={s.link}>
          <p className={s.tag}>
            <b>All weekend</b> <span>Live</span>
          </p>
          <h2>
            <span>One link for</span> <span>the group chat.</span>
          </h2>
          <p className={s.long}>
            Send it once. Everyone sees each bid, score and result as it happens, from the stands or from home.
            No&nbsp;account&nbsp;needed.
          </p>
          <p className={s.short}>Live bids and scores. No account needed.</p>
          <p className={s.now}>
            <span>Know another organizer? {flat ? 'Send them this page' : 'The code opens this page'}</span>
            <span data-tiny>Know another organizer?</span>
          </p>
          <Share className={s.share} fieldClassName={s.copy} />
        </Stop>
      </main>
      <footer tabIndex={-1} aria-label="Get started" className={s.footer}>
        <h2>SOLD?</h2>
        <p className={s.last}>Then host your own tournament.</p>
        {wayIn}
        {home}
        <Watermark className={s.mark} />
      </footer>
    </div>
  );
}
