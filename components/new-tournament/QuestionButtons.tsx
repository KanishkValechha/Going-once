import { ArrowLeft } from 'lucide-react';
import { Kbd } from '@/components/auction/Kbd';
import { Button } from '@/components/ui/button';
import { ignoreSecondTap } from '@/helpers/doubleTap';
import { cn } from '@/lib/utils';

/** Under the question, or stuck to the bottom of a screen too low for both. On a phone they stay above the keyboard. */
export function QuestionButtons({
  busy,
  isLast,
  onBack,
  onSkip,
}: {
  busy: boolean;
  isLast: boolean;
  /** Left out on the first question. */
  onBack?: () => void;
  /** Goes past this question with the usual answer. Left out where there isn't one. */
  onSkip?: () => void;
}) {
  return (
    <div
      ref={stayAboveKeyboard}
      // The next question has its buttons in the same place. After Enter, which has no `detail`, a tap is meant.
      onClick={(event) => event.detail > 0 && ignoreSecondTap()}
      className="pb-safe sticky bottom-0 z-10 -mx-4 flex gap-2 border-t border-border bg-background px-4 pt-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:mt-4 lg:items-center lg:border-0 lg:px-0 lg:py-3"
    >
      {onBack && (
        <Button variant="secondary" size="lg" aria-label="Back" disabled={busy} onClick={onBack} className="w-13 px-0">
          <ArrowLeft />
        </Button>
      )}
      <Button
        type="submit"
        variant="ball"
        size="lg"
        disabled={busy}
        // The longer label only fits beside Skip on a small phone with less room around it.
        className={cn('max-lg:order-last max-lg:flex-1', isLast && 'max-sm:px-3')}
      >
        {isLast ? (busy ? 'Creating…' : 'Create tournament') : 'Next'}
        <Kbd className="border-ink/40 text-ink">↵</Kbd>
      </Button>
      {onSkip && (
        <Button
          variant="secondary"
          size="lg"
          disabled={busy}
          onClick={onSkip}
          className={isLast ? 'max-sm:px-3' : 'max-lg:flex-1'}
        >
          Skip
        </Button>
      )}
    </div>
  );
}

/** A phone's keyboard covers the page instead of shrinking it, so the bar has to be moved out from under it. */
function stayAboveKeyboard(bar: HTMLElement | null) {
  const view = window.visualViewport;
  if (!bar || !view) return;
  const lift = () => {
    // Zooming in shrinks the view too.
    const covered = view.scale > 1 ? 0 : document.documentElement.clientHeight - view.height - view.offsetTop;
    bar.style.bottom = `${Math.max(0, covered)}px`;
  };
  view.addEventListener('resize', lift);
  view.addEventListener('scroll', lift);
  return () => {
    view.removeEventListener('resize', lift);
    view.removeEventListener('scroll', lift);
  };
}
