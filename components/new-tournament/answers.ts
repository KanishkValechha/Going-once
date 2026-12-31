import type { TournamentFormat } from '@/types';
import { draftOf, readDraft, type RulesDraft } from '@/components/sport/RulesFields';
import { SPORTS, rulesProblem, type Sport } from '@/convex/lib/sports';
import { formatAmount } from '@/helpers/format';

/** What has been answered so far. Numbers stay as typed until the tournament is created. */
export type Answers = {
  name: string;
  sport: Sport | null;
  rules: RulesDraft;
  format: TournamentFormat;
  purse: string;
  squad: string;
  bidStep: string;
};

export type Step = 'name' | 'sport' | 'rules' | 'format' | 'auction';

/** What a new tournament opens every player at. */
export const OPENING_BID = 100;

export const BLANK: Answers = {
  name: '',
  sport: null,
  rules: draftOf(SPORTS.other.rules),
  format: 'round_robin',
  purse: '10000',
  squad: String(SPORTS.other.squad),
  bidStep: '100',
};

/** The questions in order. Football and the like have no match rules to set. */
export function stepsFor(sport: Sport | null): Step[] {
  const hasRules = sport === 'other' || (sport !== null && SPORTS[sport].rules.kind !== 'points');
  return hasRules ? ['name', 'sport', 'rules', 'format', 'auction'] : ['name', 'sport', 'format', 'auction'];
}

/** Picking a sport fills in its usual rules and squad size. */
export function sportDefaults(sport: Sport): Partial<Answers> {
  return { sport, rules: draftOf(SPORTS[sport].rules), squad: String(SPORTS[sport].squad) };
}

const isWhole = (n: number) => Number.isSafeInteger(n) && n > 0;

/** What has to change before going on, or null when the answer is fine. */
export function problemWith(step: Step, answers: Answers): string | null {
  if (step === 'name') return answers.name.trim() ? null : 'Give your tournament a name.';
  if (step === 'sport') return answers.sport ? null : 'Pick a sport first.';
  if (step === 'rules') {
    const problem = rulesProblem(readDraft(answers.rules));
    return problem && `${problem}.`;
  }
  if (step === 'auction') return auctionProblem(answers)?.text ?? null;
  return null;
}

/** The auction number to change, and why. */
export function auctionProblem(answers: Answers): { field: 'purse' | 'squad' | 'bidStep'; text: string } | null {
  if (!isWhole(Number(answers.purse))) return { field: 'purse', text: 'Use a whole number for the purse, like 10000.' };
  if (!isWhole(Number(answers.squad)))
    return { field: 'squad', text: 'Use a whole number for the squad size, like 11.' };
  if (!isWhole(Number(answers.bidStep)))
    return { field: 'bidStep', text: 'Use a whole number for the bid step, like 100.' };
  const cheapest = Number(answers.squad) * OPENING_BID;
  if (Number(answers.purse) >= cheapest) return null;
  return {
    field: 'purse',
    text: `A squad of ${answers.squad} costs at least ${formatAmount(cheapest)}, because every player opens at ${OPENING_BID}. Raise the purse or shrink the squad.`,
  };
}

const KEY = 'new-tournament';

/** Stored answers that a tournament is being created from. */
const sending = new Set<string>();

/** Answers from before a reload, or from before leaving with the browser's back button. */
export function loadAnswers(): Answers {
  const stored = sessionStorage.getItem(KEY);
  // Coming back while they are on their way must not send them twice. A reload may have stopped them, so it has them again.
  return stored === null || sending.has(stored) ? BLANK : (JSON.parse(stored) as Answers);
}

/**
 * Call this when the stored answers are sent, and what it returns once they have made a tournament or failed. That drops
 * them if they made one, but not newer ones. If they failed they are there to try again.
 */
export function startSending() {
  const sent = sessionStorage.getItem(KEY)!;
  sending.add(sent);
  return (isCreated: boolean) => {
    sending.delete(sent);
    if (isCreated && sessionStorage.getItem(KEY) === sent) forgetAnswers();
  };
}

export function storeAnswers(answers: Answers) {
  sessionStorage.setItem(KEY, JSON.stringify(answers));
}

export function forgetAnswers() {
  sessionStorage.removeItem(KEY);
}
