import { TEAMS, money } from '@/components/landing/kit';
import { BIDS } from '@/components/landing/story';
import { LEG } from '@/components/landing/scroll';
import { More, Steps } from '@/components/landing/Steps';
import { Stop } from '@/components/landing/Stop';
import s from './Landing.module.css';

const CALLS = BIDS.map(({ team, bid }, i) => {
  const { short } = TEAMS[team];
  return [`${short} open at`, `${short} go to`, `${short} jump in at`][i] + ` ${money(bid)}`;
});
const WINNER = BIDS[BIDS.length - 1];
CALLS.push(
  `${money(WINNER.bid)}, going once`,
  `${money(WINNER.bid)}, going twice`,
  `Priya goes to ${TEAMS[WINNER.team].name} for ${money(WINNER.bid)} points`,
);

export function AuctionStop({
  beat,
  still,
  playedStep,
  onNext,
}: {
  beat: number;
  still: boolean;
  playedStep: number | null;
  onNext: () => void;
}) {
  return (
    <Stop name="Auction" className={s.auction} leg={LEG}>
      <p className={s.tag}>
        <b>Friday</b> <span>The auction</span>
      </p>
      <h2>
        <span>Teams bid.</span> <span>You run the room.</span>
      </h2>
      <p className={s.long}>
        Every team gets the same points to spend. Tap the team that bids, and we make sure they can still fill their
        squad.
      </p>
      <p className={s.short}>Tap the team that bids. We do the math.</p>
      <p className={s.now}>
        <span>
          {beat === 0 && 'Priya Nair is up. '}
          {CALLS[beat]}
        </span>{' '}
        {!still && beat === 0 && <More />}
      </p>
      <Steps step={beat} lines={CALLS} next="Next call" still={still} playedStep={playedStep} onNext={onNext} />
    </Stop>
  );
}
