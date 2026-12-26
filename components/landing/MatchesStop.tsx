import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { GAMES, OWN, type Game } from '@/components/landing/story';
import { LEG } from '@/components/landing/scroll';
import { Stop } from '@/components/landing/Stop';
import type { useCourt } from '@/components/landing/useCourt';
import type { useMoves } from '@/components/landing/useMoves';
import s from './Landing.module.css';

type Court = ReturnType<typeof useCourt>;
type Side = { team: string; score: [string, string] };
/** Pairs are before and after the ball on the court scores. `ahead` is who leads: 0 for home, 1 for away. */
type BuiltIn = {
  name: string;
  how: string;
  home: Side;
  away: Side;
  note: [string, string];
  ahead?: [0 | 1 | null, 0 | 1];
  /** The same in one short line, for a phone on its side. */
  brief: string;
  /** Cricket marks the side batting instead, because the lower score isn't losing yet. */
  batting?: boolean;
};
const BUILT_IN: Record<Exclude<Game, 'custom'>, BuiltIn> = {
  cricket: {
    name: 'Cricket',
    how: 'Tap in each ball. The overs, wickets and run chase add up for you.',
    brief: 'Tap in each ball. We add it up.',
    home: { team: 'Strikers', score: ['71/3', '71/4'] },
    away: { team: 'Royals', score: ['96', '96'] },
    note: ['Strikers need 26 to win', 'Wicket! Strikers still need 26'],
    batting: true,
  },
  football: {
    name: 'Football',
    how: 'Tap in the goals. If a knockout ends level, pick who won on penalties.',
    brief: 'Level knockout? Pick who won on penalties.',
    home: { team: 'Strikers', score: ['1', '2'] },
    away: { team: 'Royals', score: ['1', '1'] },
    note: ['All square', 'Goal for Strikers'],
    ahead: [null, 0],
  },
  basketball: {
    name: 'Basketball',
    how: 'Add one, two or three points in a tap. Save the result and the table updates.',
    brief: 'One, two or three points at a time.',
    home: { team: 'Hawks', score: ['54', '56'] },
    away: { team: 'Strikers', score: ['55', '55'] },
    note: ['Hawks trail by one', 'Two points. Hawks lead'],
    ahead: [1, 0],
  },
};

const nameOf = (index: number) => {
  const name = GAMES[index];
  return name === 'custom' ? 'your own' : BUILT_IN[name].name;
};

function Score({ match, scored }: { match: BuiltIn; scored: boolean }) {
  return (
    <div className={s.score}>
      {[match.home, match.away].map(({ team, score }, side) => {
        const ahead = match.ahead?.[+scored];
        const changed = scored && score[0] !== score[1];
        return (
          <p key={team} data-behind={(ahead != null && ahead !== side) || undefined}>
            <span>
              {team}
              {match.batting && side === 0 && <em>Batting</em>}
            </span>
            <b key={score[+scored]} data-new={changed || undefined}>
              {score[+scored]}
            </b>
          </p>
        );
      })}
    </div>
  );
}

/** Where the visitor names their own sport, to see it on the court. */
function SportForm({
  sport,
  input,
  flat,
  onName,
  onDone,
}: {
  sport: string;
  input: RefObject<HTMLInputElement | null>;
  flat: boolean;
  onName: (name: string) => void;
  onDone: () => void;
}) {
  return (
    <form
      className={s.name}
      onSubmit={(e) => {
        e.preventDefault();
        // Done means done: the keyboard goes away and the court is there to see.
        input.current?.blur();
        onDone();
      }}
    >
      <label htmlFor="your-sport" className="sr-only">
        What do you play?
      </label>
      <div>
        <input
          ref={input}
          id="your-sport"
          value={sport}
          onChange={(e) => onName(e.target.value)}
          placeholder="What do you play?"
          maxLength={24}
          autoComplete="off"
          enterKeyHint="done"
          aria-describedby={flat ? undefined : 'sport-hint'}
        />
        {sport.trim() && (
          <button
            type="button"
            aria-label="Clear"
            onClick={() => {
              onName('');
              input.current?.focus({ preventScroll: true });
            }}
          >
            <X aria-hidden />
          </button>
        )}
      </div>
      {!flat && (
        <p id="sport-hint" className={s.how}>
          {sport.trim() ? 'On the court now, with your rules' : 'Type it and see it on the court'}
        </p>
      )}
    </form>
  );
}

/** Reads out the sport on screen and its score, once the page has settled on them. */
function useReadOut({ game, scored, stop, flat }: Court, typed: string, picked: RefObject<boolean>) {
  const [said, setSaid] = useState({ key: '', text: '' });
  /** The last sport read out in full. Its next score is read out on its own. */
  const told = useRef(-1);
  const key = `${game}.${game === OWN ? typed : +scored}`;
  const listening = stop === 2 || flat;
  useEffect(() => {
    if (!listening) return;
    const wait = window.setTimeout(() => {
      if (flat && !picked.current) return;
      const name = GAMES[game];
      let text = typed
        ? `${typed} ${flat ? 'can be scored' : 'is on the court,'} in points or sets`
        : 'Your own sport, in points or sets';
      if (name !== 'custom') {
        const { home, away, note, batting } = BUILT_IN[name];
        // A cricket score is said the way a scorer says it: 71 for 4.
        const [ours, theirs] = [home, away].map((side) => `${side.team} ${side.score[+scored].replace('/', ' for ')}`);
        const score = `${ours}${batting ? ', batting' : ''}, ${theirs}`;
        text = `${told.current === game ? '' : `${BUILT_IN[name].name}. `}${score}. ${note[+scored]}`;
      }
      told.current = game;
      setSaid({ key, text });
    }, 700);
    return () => window.clearTimeout(wait);
  }, [key, game, scored, typed, listening, flat, picked]);
  return listening && said.key === key ? said.text : '';
}

export function MatchesStop({
  court,
  moves: { showGame, stepGame, picked },
}: {
  court: Court;
  moves: ReturnType<typeof useMoves>;
}) {
  const { game, scored, flat, broken, kick } = court;
  const [sport, setSport] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const wantsInput = useRef(false);
  const readOut = useReadOut(court, sport.trim(), picked);

  useEffect(() => {
    if (game !== OWN || !wantsInput.current) return;
    wantsInput.current = false;
    input.current?.focus({ preventScroll: true });
  }, [game]);

  function showOwn(e: MouseEvent) {
    // On a phone the keyboard would cover the court, so typing waits for a tap.
    wantsInput.current = e.detail === 0 || window.matchMedia('(hover: hover)').matches;
    showGame(OWN);
  }
  function nameSport(name: string) {
    setSport(name);
    court.nameSport(name.trim());
  }

  const now = GAMES[game];
  const match = now === 'custom' ? null : BUILT_IN[now];
  return (
    <Stop name="Matches" className={s.matches} leg={LEG}>
      {match ? (
        <div key={now} className={s.sport}>
          <p className={s.tag}>
            {game === 0 ? (
              <>
                <b>Saturday</b> <span>Built in</span>
              </>
            ) : (
              'Also built in'
            )}
          </p>
          <h2 data-lift={/^[CV]/.test(match.name) || undefined}>{match.name}</h2>
          <Score match={match} scored={scored} />
          <p className={s.now}>{match.note[+scored]}</p>
          <p className={s.how}>{match.how}</p>
          <p className={s.brief}>{match.brief}</p>
        </div>
      ) : (
        <div key={now} data-own className={s.sport}>
          <p className={s.tag}>+ Any other sport</p>
          <h2>
            <span>If you can score it,</span> <span>you can host it.</span>
          </h2>
          <p className={s.how}>
            Volleyball and kabaddi are built in too. Change the rules of any sport, or bring your own and score it in
            points or sets.
          </p>
          <p className={s.brief}>Points or sets, any squad size.</p>
          {!broken && <SportForm sport={sport} input={input} flat={flat} onName={nameSport} onDone={kick} />}
        </div>
      )}
      <div className={s.picks}>
        <button
          type="button"
          className={s.step}
          aria-label={game > 0 ? `Previous sport, ${nameOf(game - 1)}` : 'Previous sport'}
          aria-disabled={game === 0}
          onClick={() => stepGame(-1)}
        >
          <ChevronLeft aria-hidden />
        </button>
        <button
          type="button"
          className={s.step}
          aria-label={game < OWN ? `Next sport, ${nameOf(game + 1)}` : 'Next sport'}
          aria-disabled={game === OWN}
          onClick={() => stepGame(1)}
        >
          <ChevronRight aria-hidden />
        </button>
        {game < OWN && (
          <button type="button" className={s.plus} onClick={showOwn}>
            + <b>Any other sport</b>
            <b data-tiny>Other</b>
          </button>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {readOut}
      </p>
    </Stop>
  );
}
