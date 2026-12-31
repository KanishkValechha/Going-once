import { isFee, LIMITS, payToProblem, type CustomField, type FormConfig } from '@/convex/lib/registration';
import { SPORTS, type Sport } from '@/convex/lib/sports';

/** What a new form can ask with one tap. The full editor has the rest. */
export const CHOICES = [
  { key: 'role', label: 'Playing role' },
  { key: 'photo', label: 'Photo' },
  { key: 'age', label: 'Age' },
  { key: 'shirt', label: 'T-shirt size' },
  { key: 'fee', label: 'Entry fee' },
] as const;
export type ChoiceKey = (typeof CHOICES)[number]['key'];

/** The form as it is being put together. The fee stays as typed until the form is made. */
export type SignupChoices = {
  asks: ChoiceKey[];
  /** What players pick their role from, once the organizer changed it. Without any they type it. */
  roles: string[] | null;
  /** The organizer's own questions. */
  questions: CustomField[];
  feeAmount: string;
  upiId: string;
  upiPhone: string;
  payeeName: string;
};

/** Where every form starts: only what the server needs to list and reach a player. */
export const NAME_AND_NUMBER: SignupChoices = {
  asks: [],
  roles: null,
  questions: [],
  feeAmount: '',
  upiId: '',
  upiPhone: '',
  payeeName: '',
};

const AGE: CustomField = { id: 'age', label: 'Age', type: 'number', required: true };
export const SHIRT: CustomField = {
  id: 'shirt',
  label: 'T-shirt size',
  type: 'select',
  required: true,
  options: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
};

/** How many of their own questions fit beside these two. */
export const MAX_QUESTIONS = LIMITS.customFields - 2;

/** The sport's own roles, until the organizer changes them. */
export const rolesOf = ({ roles }: SignupChoices, sport: Sport) => roles ?? SPORTS[sport].roles;

/** The form behind the choices. Whatever was ticked, players have to answer. */
export function toFormConfig(choices: SignupChoices, sport: Sport): FormConfig {
  const { asks, questions, feeAmount, upiId, upiPhone, payeeName } = choices;
  const has = (key: ChoiceKey) => asks.includes(key);
  return {
    photoMode: has('photo') ? 'required' : 'off',
    roleField: { mode: has('role') ? 'required' : 'off', options: rolesOf(choices, sport) },
    customFields: [...(has('age') ? [AGE] : []), ...(has('shirt') ? [SHIRT] : []), ...questions],
    utrMode: 'optional',
    screenshotMode: 'required',
    ...(has('fee') && { feeAmount: Number(feeAmount), upiId, upiPhone, payeeName }),
  };
}

/** What to change before players can be asked for money, and in which field. */
export function feeProblem(choices: SignupChoices) {
  if (!isFee(Number(choices.feeAmount))) {
    return { field: 'feeAmount', text: 'Enter a fee from ₹1 to ₹1,00,000.' } as const;
  }
  return payToProblem(choices);
}
