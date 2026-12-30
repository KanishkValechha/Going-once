import type { ReactNode } from 'react';
import s from './Landing.module.css';

/**
 * One stop of the page. Its section is as tall as the ball stays there, and its words stay pinned meanwhile. `leg` is
 * how much of it, in screens, is the way to the next stop: a whole screen unless given.
 */
export function Stop({
  name,
  className,
  leg,
  children,
}: {
  name: string;
  className: string;
  leg?: number;
  children: ReactNode;
}) {
  return (
    <section data-stop data-leg={leg} tabIndex={-1} aria-label={name} className={className}>
      <div className={s.track}>
        <div className={s.pin}>
          <div data-words className={s.words}>
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
