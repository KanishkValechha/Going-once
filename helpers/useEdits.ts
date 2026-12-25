import { useLayoutEffect, useRef, useState } from 'react';

/** The fields one person has changed in a form, and what each one held before they did. */
export type Edits<T> = { [K in keyof T]?: { mine: T[K]; was: T[K] } };

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Names are saved without the spaces around them. */
const trimmed = (value: unknown) => JSON.stringify(value, (_, v: unknown) => (typeof v === 'string' ? v.trim() : v));
const keysOf = <T extends object>(value: T) => Object.keys(value) as (keyof T)[];

export function addEdits<T extends object>(saved: T, edits: Edits<T>, patch: Partial<T>): Edits<T> {
  const next = { ...edits };
  for (const key of keysOf(patch)) {
    const edit = edits[key];
    next[key] = { mine: patch[key] as T[typeof key], was: edit ? edit.was : saved[key] };
  }
  return next;
}

/**
 * Forgets edits that match what is saved, so those fields follow the live data again.
 * Not the ones in `sending`: the saved value is about to change under them.
 */
export function dropMatching<T extends object>(saved: T, edits: Edits<T>, sending: Partial<T> = {}): Edits<T> {
  const matching = keysOf(edits).filter((key) => !(key in sending) && same(edits[key]?.mine, saved[key]));
  if (matching.length === 0) return edits;
  const next = { ...edits };
  for (const key of matching) delete next[key];
  return next;
}

/** Only what this person changed, which is all a save may send. */
export function changedFields<T extends object>(saved: T, edits: Edits<T>): Partial<T> {
  const changed: Partial<T> = {};
  for (const key of keysOf(edits)) {
    const edit = edits[key];
    if (edit && !same(edit.mine, saved[key])) changed[key] = edit.mine;
  }
  return changed;
}

/** What is left to save after `sent` went through: anything typed while it was on its way. */
export function dropSent<T extends object>(edits: Edits<T>, sent: Partial<T>): Edits<T> {
  const next = { ...edits };
  for (const key of keysOf(sent)) {
    const edit = edits[key];
    if (!edit) continue;
    if (same(edit.mine, sent[key])) delete next[key];
    else next[key] = { mine: edit.mine, was: sent[key] as T[typeof key] };
  }
  return next;
}

/** Fields this person changed that somebody else has changed since. */
export function clashingFields<T extends object>(saved: T, edits: Edits<T>): (keyof T)[] {
  return keysOf(changedFields(saved, edits)).filter((key) => {
    const now = trimmed(saved[key]);
    return now !== trimmed(edits[key]?.was) && now !== trimmed(edits[key]?.mine);
  });
}

/** How to name a field and its value when asking about a clash. */
export type FieldWords<T> = { [K in keyof T]: [label: string, show: (value: T[K]) => string] };

/** What to ask when somebody else has changed the same fields since. Null when nobody has. */
export function clashPrompt<T extends object>(saved: T, edits: Edits<T>, words: FieldWords<T>) {
  const mine = changedFields(saved, edits);
  const lines = clashingFields(saved, edits).map((key) => {
    const [label, show] = words[key];
    return `${label}: now ${show(saved[key])}, yours ${show(mine[key] as T[typeof key])}.`;
  });
  if (lines.length === 0) return null;
  return {
    title: 'Replace the newer change?',
    body: `This changed while you were editing. ${lines.join(' ')} To keep the newer one, cancel and enter it.`,
    action: 'Save mine',
    destructive: true,
  };
}

type Prompt = NonNullable<ReturnType<typeof clashPrompt>>;
type Snapshot<T> = { saved: T; edits: Edits<T>; words: FieldWords<T> };

/**
 * Asks about clashes, and again if another one turns up while the question is open.
 * Resolves to what to save, or null if the person backs out or the form is gone.
 */
export async function resolveClashes<T extends object>(
  latest: () => Snapshot<T> | null,
  ask: (prompt: Prompt) => Promise<boolean>,
): Promise<{ saved: T; form: T; changed: Partial<T> } | null> {
  let agreed: unknown = null;
  for (;;) {
    const now = latest();
    if (!now) return null;
    const changed = changedFields(now.saved, now.edits);
    const prompt = clashPrompt(now.saved, now.edits, now.words);
    // Compared by value, because two teams can share a name.
    const clash = clashingFields(now.saved, now.edits).map((key) => [key, now.saved[key], changed[key]]);
    if (!prompt || same(clash, agreed)) return { saved: now.saved, form: { ...now.saved, ...changed }, changed };
    if (!(await ask(prompt))) return null;
    agreed = clash;
  }
}

/**
 * State for a form that others may save while it is open. Untouched fields follow
 * `saved`, the live data. Values that only make sense together, like a team and a
 * price, belong in one field. `words` name the fields when asking about a clash.
 */
export function useEdits<T extends object>(saved: T, words: NoInfer<FieldWords<T>>) {
  const [stored, setStored] = useState<Edits<T>>({});
  const [sending, setSending] = useState<Partial<T>>({});
  const edits = dropMatching(saved, stored, sending);
  if (edits !== stored) setStored(edits);

  const latest = useRef<Snapshot<T> | null>(null);
  useLayoutEffect(() => {
    latest.current = { saved, edits, words };
    return () => {
      latest.current = null;
    };
  });

  const changed = changedFields(saved, edits);
  return {
    form: { ...saved, ...changed } as T,
    changed,
    set: (patch: Partial<T>) => setStored((current) => addEdits(saved, current, patch)),
    /** Call before saving, and save what it returns. Pass `useConfirm()` as `ask`. */
    resolve: (ask: (prompt: Prompt) => Promise<boolean>) => resolveClashes(() => latest.current, ask),
    /** Runs a save in a form that stays open after it, keeping what is typed meanwhile. */
    send: async (sent: Partial<T>, save: () => Promise<boolean>) => {
      setSending(sent);
      const ok = await save();
      setSending({});
      if (ok) setStored((current) => dropSent(current, sent));
      return ok;
    },
  };
}
