import { LEG } from '@/components/landing/scroll';
import { More, Steps } from '@/components/landing/Steps';
import { Stop } from '@/components/landing/Stop';
import s from './Landing.module.css';

const CHASE = ['Royals need 10 from 4 balls', 'Four! Royals need 6 from 3', 'Six! Royals win the final'];
/** The same three moments for someone who can't see the phone and the big screen. */
const SCORES = [
  'Royals 88 for 5 after 9.2 overs, chasing 97.',
  'Royals 92 for 5 after 9.3 overs, chasing 97.',
  'Royals 98 for 5, Hawks 97. Royals win by 5 wickets.',
];

export function FinalStop({
  chase,
  still,
  playedStep,
  onNext,
}: {
  chase: number;
  still: boolean;
  playedStep: number | null;
  onNext: () => void;
}) {
  return (
    <Stop name="Final" className={s.final} leg={LEG}>
      <p className={s.tag}>
        <b>Sunday</b> <span>The final</span>
      </p>
      <h2>
        <span>One phone</span> <span>runs the final.</span>
      </h2>
      <p className={s.long}>
        Tap the score as it happens. The big screen and every fan’s phone change with it, right up to the winning run.
      </p>
      <p className={s.short}>Tap the score. Every screen changes with it.</p>
      <p className={s.now}>
        <span>{CHASE[chase]}</span> {!still && chase === 0 && <More />}
      </p>
      <p className="sr-only">Sample match. {SCORES[chase]}</p>
      <Steps step={chase} lines={CHASE} next="Next ball" still={still} playedStep={playedStep} onNext={onNext} />
    </Stop>
  );
}
