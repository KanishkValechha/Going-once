import { ArrowDown } from 'lucide-react';
import s from './Landing.module.css';

/** Beside the first step of the auction and the final, which only play as the page scrolls. Gone after that. */
export const More = () => (
  <span className={s.more} aria-hidden>
    Keep scrolling <ArrowDown />
  </span>
);

/** How far a stop has played, and a button that plays its next step for anyone who isn't scrolling. */
export function Steps({
  step,
  lines,
  next,
  still,
  playedStep,
  onNext,
}: {
  step: number;
  /** What each step says. */
  lines: string[];
  /** What the button calls the next step. */
  next: string;
  /** Nothing plays out step by step, so there are no steps to count. */
  still: boolean;
  /** The step the button just played, to read out. */
  playedStep: number | null;
  onNext: () => void;
}) {
  return (
    <>
      {!still && (
        <>
          <div className={s.progress} aria-hidden>
            <i style={{ width: `${((step + 1) / lines.length) * 100}%` }} />
          </div>
          <button type="button" className={s.next} onClick={onNext}>
            {step < lines.length - 1 ? next : 'Play it again'}
          </button>
        </>
      )}
      <p className="sr-only" aria-live="polite">
        {playedStep === step ? lines[step] : ''}
      </p>
    </>
  );
}
