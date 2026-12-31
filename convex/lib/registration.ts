import { ConvexError, Infer, v } from 'convex/values';

/**
 * Rules for the public player registration form. Pure functions with no
 * database access, so the browser runs the same checks as the server.
 *
 * Name and phone are always asked for, because an organizer can't list or
 * contact someone without them. Everything else is up to the organizer.
 */

const fieldModeValidator = v.union(v.literal('off'), v.literal('optional'), v.literal('required'));
export type FieldMode = Infer<typeof fieldModeValidator>;

const customFieldValidator = v.object({
  // Stable across edits, so renaming a question never detaches its answers.
  id: v.string(),
  label: v.string(),
  type: v.union(
    v.literal('text'),
    v.literal('textarea'),
    v.literal('number'),
    v.literal('date'),
    v.literal('select'),
    v.literal('multiselect'),
    v.literal('checkbox'),
  ),
  required: v.boolean(),
  helpText: v.optional(v.string()),
  // Only for `select` and `multiselect`.
  options: v.optional(v.array(v.string())),
});
export type CustomField = Infer<typeof customFieldValidator>;

/** Whether players answer from a list of choices. */
export const hasOptions = (type: CustomField['type']) => type === 'select' || type === 'multiselect';

const roleFieldValidator = v.object({
  mode: fieldModeValidator,
  // Empty means the player types their role freely.
  options: v.array(v.string()),
});

/** The part of a form the organizer edits and saves as one unit. */
export const formConfigFields = {
  description: v.optional(v.string()),
  closesAt: v.optional(v.number()),
  maxPlayers: v.optional(v.number()),
  // In rupees. Absent means free. Unrelated to auction points.
  feeAmount: v.optional(v.number()),
  // Where the fee goes. One of the two is enough.
  upiId: v.optional(v.string()),
  upiPhone: v.optional(v.string()),
  payeeName: v.optional(v.string()),
  utrMode: fieldModeValidator,
  screenshotMode: fieldModeValidator,
  photoMode: fieldModeValidator,
  roleField: roleFieldValidator,
  customFields: v.array(customFieldValidator),
};
export const formConfigValidator = v.object(formConfigFields);
export type FormConfig = Infer<typeof formConfigValidator>;

/** One custom answer as the player submits it. Only `multiselect` may hold several values. */
export const answerInputValidator = v.object({ fieldId: v.string(), values: v.array(v.string()) });
export type AnswerInput = Infer<typeof answerInputValidator>;

/** An answer as stored. The label is copied so later form edits can't change what was asked. */
export const storedAnswerValidator = v.object({ fieldId: v.string(), label: v.string(), value: v.string() });
type StoredAnswer = Infer<typeof storedAnswerValidator>;

export const LIMITS = {
  customFields: 20,
  options: 30,
  label: 120,
  option: 60,
  helpText: 200,
  description: 2000,
  name: 80,
  role: 60,
  text: 200,
  textarea: 1000,
  // What UPI allows in a single everyday payment.
  fee: 100_000,
  maxPlayers: 1000,
  // Sign-ups waiting for review. The form is public, so cap how far a script could fill it.
  pending: 1000,
  // Convex caps a bytes value at 1MB. The browser shrinks images to fit.
  imageBytes: 900_000,
} as const;

export const DEFAULT_CONFIG: FormConfig = {
  utrMode: 'optional',
  screenshotMode: 'required',
  photoMode: 'optional',
  roleField: { mode: 'optional', options: [] },
  customFields: [],
};

/** One question on the player's form: a fixed one, or one the organizer added. */
export type FieldKey = 'name' | 'phone' | 'role' | 'photo' | 'utr' | 'screenshot' | `answer:${string}`;
export const answerField = (id: string): FieldKey => `answer:${id}`;

/** Something to put right, and the question it is about if there is one. */
export type Problem = { message: string; field?: FieldKey };

/**
 * A problem to show the person using the form. Convex hides plain `Error`
 * messages in production, but passes `ConvexError` data through. Only name a
 * `field` for the player's form, because every other screen expects plain text.
 */
export function fail(message: string, field?: FieldKey): never {
  throw new ConvexError(field ? { message, field } : message);
}

/** Read back what `fail` threw. */
export function problemIn(error: ConvexError<string | Problem>): Problem {
  return typeof error.data === 'string' ? { message: error.data } : error.data;
}

/** Collapse whitespace so " A.  Sharma " and "A. Sharma" are the same name. */
function cleanText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

// Numbers copied from contacts and chats often carry invisible formatting characters.
const SEPARATORS = /[\s()+.\p{Cf}\p{Pd}]/gu;

/** Ten-digit Indian mobile number without +91 or a leading 0, or null if it isn't one. */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(SEPARATORS, '').replace(/^(?:0{0,2}91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** Twelve-digit UPI reference number, or null if it isn't one. */
export function normalizeUtr(value: string): string | null {
  const digits = value.replace(SEPARATORS, '');
  return /^\d{12}$/.test(digits) ? digits : null;
}

/** An entry fee UPI can take, in whole paise. */
export function isFee(amount: number): boolean {
  const isWholePaise = Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6;
  return amount >= 1 && amount <= LIMITS.fee && isWholePaise;
}

export function isUpiId(value: string): boolean {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/.test(value);
}

/** What to put right about where the fee goes, or null. Nothing filled in is the problem of the QR code, the easiest way. */
export function payToProblem({
  upiId,
  upiPhone,
}: Pick<FormConfig, 'upiId' | 'upiPhone'>): { field: 'qr' | 'upiId' | 'upiPhone'; text: string } | null {
  if (upiId?.trim() && !isUpiId(upiId.trim())) {
    return { field: 'upiId', text: "That UPI ID doesn't look right. It should look like name@bank." };
  }
  if (upiPhone?.trim() && !normalizePhone(upiPhone)) {
    return { field: 'upiPhone', text: 'The phone number for UPI must be a 10-digit Indian mobile number.' };
  }
  if (!upiId?.trim() && !upiPhone?.trim()) {
    return { field: 'qr', text: 'Add your QR code, UPI ID or phone number, so players know where to pay.' };
  }
  return null;
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function checkLength(value: string, max: number, what: string) {
  if (value.length > max) fail(`${what} is too long. Keep it under ${max} characters.`);
}

function cleanOptions(options: string[], what: string): string[] {
  const cleaned = [...new Set(options.map(cleanText).filter(Boolean))];
  if (cleaned.length > LIMITS.options) fail(`${what} can have at most ${LIMITS.options} options.`);
  for (const option of cleaned) checkLength(option, LIMITS.option, `An option in ${what}`);
  return cleaned;
}

/** Validate and tidy an organizer's form settings. Throws a readable error if anything is wrong. */
export function cleanConfig(config: FormConfig): FormConfig {
  const description = config.description?.trim() || undefined;
  if (description) checkLength(description, LIMITS.description, 'The description');

  const { maxPlayers, feeAmount, closesAt } = config;
  if (
    maxPlayers !== undefined &&
    !(Number.isInteger(maxPlayers) && maxPlayers >= 1 && maxPlayers <= LIMITS.maxPlayers)
  ) {
    fail(`The player limit must be a whole number from 1 to ${LIMITS.maxPlayers}.`);
  }
  if (closesAt !== undefined && !Number.isFinite(closesAt)) fail("The closing time isn't valid.");

  const upiId = config.upiId?.trim() || undefined;
  const payeeName = config.payeeName ? cleanText(config.payeeName) || undefined : undefined;
  const payTo = payToProblem(config);
  // Without a fee there is nothing to pay, so nothing is missing.
  if (payTo && (payTo.field !== 'qr' || feeAmount !== undefined)) fail(payTo.text);
  if (payeeName) checkLength(payeeName, LIMITS.name, 'The payee name');
  if (feeAmount !== undefined) {
    if (!isFee(feeAmount)) {
      fail('The entry fee must be from ₹1 to ₹1,00,000. Leave it empty if entry is free.');
    }
  }

  if (config.customFields.length > LIMITS.customFields) {
    fail(`A form can have at most ${LIMITS.customFields} custom questions.`);
  }
  const ids = new Set<string>();
  const customFields = config.customFields.map((field) => {
    const label = cleanText(field.label);
    if (!label) fail('Every custom question needs a title.');
    checkLength(label, LIMITS.label, 'A question title');
    if (!field.id || field.id.length > 64 || ids.has(field.id))
      fail('Two questions share the same id. Remove one and add it again.');
    ids.add(field.id);
    const helpText = field.helpText?.trim() || undefined;
    if (helpText) checkLength(helpText, LIMITS.helpText, 'A help text');
    const options = hasOptions(field.type) ? cleanOptions(field.options ?? [], `"${label}"`) : undefined;
    if (options && options.length === 0) fail(`Add at least one option to "${label}".`);
    return { id: field.id, label, type: field.type, required: field.required, helpText, options };
  });

  return {
    description,
    closesAt,
    maxPlayers,
    feeAmount,
    upiId,
    upiPhone: normalizePhone(config.upiPhone ?? '') ?? undefined,
    payeeName,
    utrMode: config.utrMode,
    screenshotMode: config.screenshotMode,
    photoMode: config.photoMode,
    roleField: { mode: config.roleField.mode, options: cleanOptions(config.roleField.options, 'Role') },
    customFields,
  };
}

function howToAnswer(type: CustomField['type']): string {
  if (type === 'checkbox') return 'tick';
  return hasOptions(type) ? 'pick an option for' : 'fill in';
}

/** Check one custom answer and return its display text, or null if it was left blank. */
function cleanAnswer(field: CustomField, input: string[]): string | null {
  const values = input.map((value) => value.trim()).filter(Boolean);
  if (values.length === 0) {
    if (field.required) fail(`Please ${howToAnswer(field.type)} "${field.label}".`);
    return null;
  }
  if (field.type === 'multiselect') {
    if (values.some((value) => !field.options?.includes(value)))
      fail(`Pick from the listed options for "${field.label}".`);
    // One per line. Options can hold commas, but never a line break.
    return [...new Set(values)].join('\n');
  }
  if (values.length > 1) fail(`"${field.label}" takes a single answer.`);
  const [value] = values;
  switch (field.type) {
    case 'text':
      checkLength(value, LIMITS.text, `"${field.label}"`);
      return value;
    case 'textarea':
      checkLength(value, LIMITS.textarea, `"${field.label}"`);
      return value;
    case 'number':
      if (value.length > 30 || !Number.isFinite(Number(value))) fail(`"${field.label}" must be a number.`);
      return value;
    case 'date':
      if (!isRealDate(value)) fail(`"${field.label}" must be a date.`);
      return value;
    case 'select':
      if (!field.options?.includes(value)) fail(`Pick one of the listed options for "${field.label}".`);
      return value;
    case 'checkbox':
      return 'Yes';
  }
}

/** Whether the form has no room for another sign-up. The page and the server both go by this, so nobody pays for a spot they can't get. */
export function isFull(form: { maxPlayers?: number; pendingCount: number; approvedCount: number }): boolean {
  if (form.pendingCount >= LIMITS.pending) return true;
  return form.maxPlayers !== undefined && form.pendingCount + form.approvedCount >= form.maxPlayers;
}

/** Which images the form asks for. A payment screenshot only makes sense when there is a fee. */
export function imagesAsked(form: FormConfig) {
  return {
    photo: form.photoMode !== 'off',
    screenshot: form.feeAmount !== undefined && form.screenshotMode !== 'off',
  };
}

/** What a player sends in, minus the image bytes. */
type SubmissionInput = {
  name: string;
  phone: string;
  role?: string;
  utr?: string;
  answers: AnswerInput[];
  hasPhoto: boolean;
  hasScreenshot: boolean;
};

/** Check every question, so one try can point out everything that is wrong. Problems are in the order of the form. */
function readSubmission(form: FormConfig, input: SubmissionInput) {
  const problems: Problem[] = [];
  function read<T>(field: FieldKey, rule: () => T): T | undefined {
    try {
      return rule();
    } catch (e) {
      if (!(e instanceof ConvexError)) throw e;
      problems.push({ message: String(e.data), field });
    }
  }

  const name = read('name', () => {
    const name = cleanText(input.name);
    if (!name) fail('Please enter your name.');
    checkLength(name, LIMITS.name, 'Your name');
    return name;
  });
  const phone = read(
    'phone',
    () => normalizePhone(input.phone) ?? fail('Please enter a valid 10-digit mobile number.'),
  );
  const role = read('role', () => {
    const { mode, options } = form.roleField;
    const role = mode === 'off' ? undefined : cleanText(input.role ?? '') || undefined;
    if (mode === 'required' && !role) fail(options.length > 0 ? 'Please pick your role.' : 'Please enter your role.');
    if (role) {
      checkLength(role, LIMITS.role, 'Your role');
      if (options.length > 0 && !options.includes(role)) fail('Please pick one of the listed roles.');
    }
    return role;
  });
  read('photo', () => {
    if (form.photoMode === 'required' && !input.hasPhoto) fail('Please add your photo.');
  });

  const answers: StoredAnswer[] = [];
  for (const field of form.customFields) {
    const value = read(answerField(field.id), () =>
      cleanAnswer(field, input.answers.find((answer) => answer.fieldId === field.id)?.values ?? []),
    );
    if (value) answers.push({ fieldId: field.id, label: field.label, value });
  }

  let utr: string | undefined;
  if (form.feeAmount !== undefined) {
    utr = read('utr', () => {
      const typedUtr = form.utrMode === 'off' ? '' : (input.utr ?? '').trim();
      if (!typedUtr && form.utrMode !== 'required') return undefined;
      return normalizeUtr(typedUtr) ?? fail('Please enter the 12-digit UTR number from your UPI app.');
    });
    read('screenshot', () => {
      if (form.screenshotMode === 'required' && !input.hasScreenshot) fail('Please add your payment screenshot.');
    });
  }

  return { problems, name, phone, role, answers, utr };
}

/** Everything a player still has to put right, first question first. Empty means the server's own rules are met. */
export function findProblems(form: FormConfig, input: SubmissionInput): Problem[] {
  return readSubmission(form, input).problems;
}

/** Validate a player's submission against the form and return exactly what should be stored. */
export function cleanSubmission(form: FormConfig, input: SubmissionInput) {
  const { problems, name, phone, role, answers, utr } = readSubmission(form, input);
  if (problems.length > 0) fail(problems[0].message, problems[0].field);
  // Both are always asked for, so with no problems they are there.
  return { name: name!, phone: phone!, role, answers, utr, feeAmount: form.feeAmount };
}
