import { v, type Infer } from 'convex/values';

/**
 * What changes from sport to sport. Shared by the backend and the app, so keep
 * it free of server imports.
 */
export const sportValidator = v.union(
  v.literal('volleyball'),
  v.literal('cricket'),
  v.literal('football'),
  v.literal('basketball'),
  v.literal('kabaddi'),
  v.literal('other'),
);
export type Sport = Infer<typeof sportValidator>;

/** How a match is scored. The three kinds cover every sport we list. */
export const rulesValidator = v.union(
  // One running number per team: goals, baskets, raid points.
  v.object({ kind: v.literal('points') }),
  // First to `setPoints` with a two-point lead takes a set.
  v.object({
    kind: v.literal('sets'),
    bestOf: v.number(),
    setPoints: v.number(),
    lastSetPoints: v.number(),
  }),
  // One innings each, limited by overs and wickets.
  v.object({ kind: v.literal('innings'), overs: v.number(), wickets: v.number() }),
);
export type Rules = Infer<typeof rulesValidator>;

type Preset = {
  label: string;
  /** Default squad size: a starting side plus a few substitutes. */
  squad: number;
  rules: Rules;
  /** Table points for a win. A draw is always 1. */
  winPoints: number;
  /** Quick-add buttons on the score pad, after the big +1. */
  steps: number[];
  roles: string[];
  /** How a level knockout match gets decided. */
  decider: { question: string; result: string; how: string };
};

export const SPORT_ORDER: Sport[] = ['volleyball', 'cricket', 'football', 'basketball', 'kabaddi', 'other'];

const TIEBREAK = { question: 'Who won the tiebreak?', result: 'win the tiebreak', how: 'on a tiebreak' };

export const SPORTS: Record<Sport, Preset> = {
  volleyball: {
    label: 'Volleyball',
    squad: 8,
    rules: { kind: 'sets', bestOf: 3, setPoints: 25, lastSetPoints: 15 },
    winPoints: 2,
    steps: [],
    roles: ['Setter', 'Outside hitter', 'Opposite', 'Middle blocker', 'Libero', 'All-rounder'],
    decider: TIEBREAK,
  },
  cricket: {
    label: 'Cricket',
    squad: 11,
    rules: { kind: 'innings', overs: 10, wickets: 10 },
    winPoints: 2,
    steps: [],
    roles: ['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper'],
    decider: { question: 'Who won the super over?', result: 'win the super over', how: 'after a super over' },
  },
  football: {
    label: 'Football',
    squad: 11,
    rules: { kind: 'points' },
    winPoints: 3,
    steps: [],
    roles: ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'],
    decider: { question: 'Who won on penalties?', result: 'win on penalties', how: 'on penalties' },
  },
  basketball: {
    label: 'Basketball',
    squad: 8,
    rules: { kind: 'points' },
    winPoints: 2,
    steps: [2, 3],
    roles: ['Guard', 'Forward', 'Centre'],
    decider: TIEBREAK,
  },
  kabaddi: {
    label: 'Kabaddi',
    squad: 10,
    rules: { kind: 'points' },
    winPoints: 2,
    steps: [2, 3],
    roles: ['Raider', 'Defender', 'All-rounder'],
    decider: {
      question: 'Who won the tiebreaker raids?',
      result: 'win the tiebreaker',
      how: 'on tiebreaker raids',
    },
  },
  other: {
    label: 'Another sport',
    squad: 8,
    rules: { kind: 'points' },
    winPoints: 2,
    steps: [2, 3],
    roles: [],
    decider: TIEBREAK,
  },
};

/** Tournaments made before sports existed keep plain points and 2 for a win. */
export function rulesOf(t: { sport?: Sport; rules?: Rules; winPoints?: number }) {
  const sport = t.sport ?? 'other';
  return {
    sport,
    rules: t.rules ?? SPORTS[sport].rules,
    winPoints: t.winPoints ?? SPORTS[sport].winPoints,
  };
}

const whole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

/** Why these rules can't be used, or null when they are fine. */
export function rulesProblem(rules: Rules): string | null {
  if (rules.kind === 'sets') {
    if (![1, 3, 5].includes(rules.bestOf)) return 'A match is one set, best of 3 or best of 5';
    if (!whole(rules.setPoints, 1, 99) || !whole(rules.lastSetPoints, 1, 99)) {
      return 'Points in a set must be a whole number from 1 to 99';
    }
  }
  if (rules.kind === 'innings') {
    if (!whole(rules.overs, 1, 50)) return 'Overs must be a whole number from 1 to 50';
    if (!whole(rules.wickets, 1, 10)) return 'Wickets must be a whole number from 1 to 10';
  }
  return null;
}

/** "Best of 3 sets to 25, last set to 15". */
export function describeRules(rules: Rules): string {
  if (rules.kind === 'sets') {
    if (rules.bestOf === 1) return `One set to ${rules.setPoints}`;
    const last = rules.lastSetPoints === rules.setPoints ? '' : `, last set to ${rules.lastSetPoints}`;
    return `Best of ${rules.bestOf} sets to ${rules.setPoints}${last}`;
  }
  if (rules.kind === 'innings') {
    return `${rules.overs} ${rules.overs === 1 ? 'over' : 'overs'} a side, ${rules.wickets} ${rules.wickets === 1 ? 'wicket' : 'wickets'}`;
  }
  return 'Highest score wins';
}
