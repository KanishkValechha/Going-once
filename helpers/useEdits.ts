import { useState } from 'react';

/** The fields one person has changed in a form, and what each one held before they did. */
export type Edits<T> = { [K in keyof T]?: { mine: T[K]; was: T[K] } };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const keysOf = <T extends object>(value: T) => Object.keys(value) as (keyof T)[];

/** Records a change. Putting the saved value back means the field is untouched again. */
export function addEdits<T extends object>(saved: T, edits: Edits<T>, patch: Partial<T>): Edits<T> {
  const next = { ...edits };
  for (const key of keysOf(patch)) {
    const mine = patch[key] as T[typeof key];
    if (same(mine, saved[key])) delete next[key];
    else next[key] = { mine, was: edits[key] ? edits[key].was : saved[key] };
  }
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

/** Fields this person changed that somebody else has changed since. */
export function clashingFields<T extends object>(saved: T, edits: Edits<T>): (keyof T)[] {
  return keysOf(changedFields(saved, edits)).filter((key) => !same(edits[key]?.was, saved[key]));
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

/**
 * State for a form that others may save while it is open. Untouched fields follow
 * `saved`, the live data, and `changed` holds only what this person changed. Values
 * that only make sense together, like a team and a price, belong in one field.
 */
export function useEdits<T extends object>(saved: T) {
  const [edits, setEdits] = useState<Edits<T>>({});
  const changed = changedFields(saved, edits);
  return {
    form: { ...saved, ...changed } as T,
    set: (patch: Partial<T>) => setEdits((current) => addEdits(saved, current, patch)),
    changed,
    clashes: clashingFields(saved, edits),
    /** Call after a save when the form stays open. */
    markSaved: (sent: Partial<T>) => setEdits((current) => dropSent(current, sent)),
  };
}

/** How to name a field and its value when asking about a clash. */
export type FieldWords<T> = { [K in keyof T]: [label: string, show: (value: T[K]) => string] };

/** What to ask before a save replaces a change this person may not have noticed. */
export function clashPrompt<T extends object>(saved: T, form: T, clashes: (keyof T)[], words: FieldWords<T>) {
  const lines = clashes.map((key) => {
    const [label, show] = words[key];
    return `${label}: now ${show(saved[key])}, yours ${show(form[key])}.`;
  });
  return {
    title: 'Replace the newer change?',
    body: `This changed while you were editing. ${lines.join(' ')} To keep the newer change, cancel and open this again.`,
    action: 'Save mine',
    destructive: true,
  };
}
