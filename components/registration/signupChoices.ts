import { ConvexError } from 'convex/values';
import { cleanConfig, isFee, LIMITS, type CustomField, type FormConfig } from '@/convex/lib/registration';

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
  /** What players pick their role from. Without any they type it. */
  roles: string[];
  /** The organizer's own questions. */
  questions: CustomField[];
  feeAmount: string;
  upiId: string;
  payeeName: string;
};

/** Where every form starts: only what the server needs to list and reach a player. */
export const NAME_AND_NUMBER: SignupChoices = {
  asks: [],
  roles: [],
  questions: [],
  feeAmount: '',
  upiId: '',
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

/** The form behind the choices. Whatever was ticked, players have to answer. */
export function toFormConfig({ asks, roles, questions, feeAmount, upiId, payeeName }: SignupChoices): FormConfig {
  const has = (key: ChoiceKey) => asks.includes(key);
  return {
    photoMode: has('photo') ? 'required' : 'off',
    roleField: { mode: has('role') ? 'required' : 'off', options: roles },
    customFields: [...(has('age') ? [AGE] : []), ...(has('shirt') ? [SHIRT] : []), ...questions],
    utrMode: 'optional',
    screenshotMode: 'required',
    ...(has('fee') && { feeAmount: Number(feeAmount), upiId, payeeName }),
  };
}

/** What to change before players can be asked for money, and in which field. */
export function feeProblem(choices: SignupChoices): { field: 'feeAmount' | 'upiId'; text: string } | null {
  if (!isFee(Number(choices.feeAmount))) return { field: 'feeAmount', text: 'Enter a fee from ₹1 to ₹1,00,000.' };
  try {
    cleanConfig(toFormConfig(choices));
    return null;
  } catch (e) {
    if (e instanceof ConvexError) return { field: 'upiId', text: String(e.data) };
    throw e;
  }
}
