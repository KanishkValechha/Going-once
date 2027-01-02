import { draftOf, readDraft, type RulesDraft } from '@/components/sport/RulesFields';
import { feeProblem, NAME_AND_NUMBER, type SignupChoices } from '@/components/registration/signupChoices';
import type { Id } from '@/convex/_generated/dataModel';
import { amountProblem } from '@/convex/lib/amounts';
import { SPORTS, rulesProblem, type Sport } from '@/convex/lib/sports';
import { formatAmount } from '@/helpers/format';
import { kitFor } from '@/helpers/kit';
import type { PreparedLogo } from '@/helpers/prepareCrest';

/** What has been answered so far. Numbers stay as typed until the tournament is created. */
export type Answers = {
  name: string;
  logo: PreparedLogo | null;
  sport: Sport | null;
  rules: RulesDraft;
  purse: string;
  squad: string;
  bidStep: string;
  signup: SignupChoices;
};

export type Step = 'name' | 'sport' | 'rules' | 'auction' | 'signup' | 'fee';

/** What a new tournament opens every player at. */
export const OPENING_BID = 100;

export const BLANK: Answers = {
  name: '',
  logo: null,
  sport: null,
  rules: draftOf(SPORTS.other.rules),
  purse: '10000',
  squad: String(SPORTS.other.squad),
  bidStep: '100',
  signup: NAME_AND_NUMBER,
};

/** What the public pages will wear, going by the answers so far. */
export function kitOfAnswers({ name, logo }: Answers) {
  return kitFor(name.trim() || 'Your tournament', { logo: logo && { ...logo, url: logo.image }, pattern: null });
}

/** The questions in order. Football and the like have no match rules to set, and most tournaments no entry fee. */
export function stepsFor({ sport, signup }: Answers): Step[] {
  const hasRules = sport === 'other' || (sport !== null && SPORTS[sport].rules.kind !== 'points');
  const hasFee = signup.asks.includes('fee');
  return [
    'name',
    'sport',
    ...(hasRules ? (['rules'] as const) : []),
    'auction',
    'signup',
    ...(hasFee ? (['fee'] as const) : []),
  ];
}

/** Picking a sport fills in its usual rules and squad size. */
export function sportDefaults(sport: Sport): Partial<Answers> {
  return { sport, rules: draftOf(SPORTS[sport].rules), squad: String(SPORTS[sport].squad) };
}

/** The answer a question starts with, or null for one that somebody has to answer themselves. */
export function usualAnswer(step: Step, { sport }: Answers): Partial<Answers> | null {
  if (sport === null || (step !== 'rules' && step !== 'auction')) return null;
  const { rules, squad } = sportDefaults(sport);
  return step === 'rules' ? { rules } : { purse: BLANK.purse, squad, bidStep: BLANK.bidStep };
}

/** What has to change before going on, or null when the answer is fine. */
export function problemWith(step: Step, answers: Answers): string | null {
  if (step === 'name') return answers.name.trim() ? null : 'Give your tournament a name.';
  if (step === 'sport') return answers.sport ? null : 'Pick a sport first.';
  if (step === 'rules') {
    const problem = rulesProblem(readDraft(answers.rules));
    return problem && `${problem}.`;
  }
  if (step === 'auction') return auctionProblem(answers)?.text ?? null;
  if (step === 'fee') return feeProblem(answers.signup)?.text ?? null;
  return null;
}

/** Each auction number, and what the shared rules call it. */
const AMOUNTS = [
  { field: 'purse', amount: 'purse' },
  { field: 'squad', amount: 'squad' },
  { field: 'bidStep', amount: 'step' },
] as const;

/** The auction number to change, and why. */
export function auctionProblem(answers: Answers): { field: 'purse' | 'squad' | 'bidStep'; text: string } | null {
  for (const { field, amount } of AMOUNTS) {
    const problem = amountProblem(amount, Number(answers[field]));
    if (problem) return { field, text: `${problem}.` };
  }
  const cheapest = Number(answers.squad) * OPENING_BID;
  if (Number(answers.purse) >= cheapest) return null;
  return {
    field: 'purse',
    text: `A squad of ${answers.squad} costs at least ${formatAmount(cheapest)}, because every player opens at ${OPENING_BID}. Raise the purse or shrink the squad.`,
  };
}

const PREFIX = 'new-tournament:';

/**
 * The answers so far, by who is answering, because the next person can sign in on the same tab. They outlive the page they
 * are typed on, and session storage has a copy for a reload.
 */
const drafts = new Map<Id<'users'>, Answers>();

/** Answers that a tournament is being created from. */
const sending = new Set<Answers>();

/** Answers from before a reload, or from before leaving with the browser's back button. */
export function loadAnswers(userId: Id<'users'>): Answers {
  const answers = drafts.get(userId) ?? readCopy(userId);
  drafts.set(userId, answers);
  // Coming back while they are on their way must not send them twice. A reload may have stopped them, so it has them again.
  return sending.has(answers) ? BLANK : answers;
}

/**
 * Call this when the answers are sent, and what it returns once they have made a tournament or failed. That drops them if
 * they made one, but not newer ones. If they failed they are there to try again.
 */
export function startSending(userId: Id<'users'>, answers: Answers) {
  sending.add(answers);
  return (isCreated: boolean) => {
    sending.delete(answers);
    if (isCreated && drafts.get(userId) === answers) storeAnswers(userId, BLANK);
  };
}

export function storeAnswers(userId: Id<'users'>, answers: Answers) {
  drafts.set(userId, answers);
  try {
    sessionStorage.setItem(PREFIX + userId, JSON.stringify(answers));
  } catch {
    // Storage can be blocked in private windows. Only a reload needs it.
  }
}

function readCopy(userId: Id<'users'>): Answers {
  try {
    const copy = sessionStorage.getItem(PREFIX + userId);
    // One from before a deploy may not have every answer.
    if (copy === null) return BLANK;
    const answers = JSON.parse(copy) as Partial<Answers>;
    return { ...BLANK, ...answers, signup: { ...BLANK.signup, ...answers.signup } };
  } catch {
    return BLANK;
  }
}
