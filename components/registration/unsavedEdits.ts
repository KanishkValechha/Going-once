'use client';

import { useEffect } from 'react';
import type { FormDraft } from '@/components/registration/FormEditor';
import type { Id } from '@/convex/_generated/dataModel';

/** `base` is the revision the edits started from, to notice if someone saved another since. */
type UnsavedEdits = { draft: FormDraft; base: number };

const PREFIX = 'form-edits:';

/**
 * Edits to a tournament's sign-up form that aren't saved yet. They stay with this browser tab, so another screen or a
 * reload doesn't lose them. Phones also reload a page by themselves after a look at another app.
 */
export function loadUnsavedEdits(id: Id<'tournaments'>): UnsavedEdits | null {
  const stored = sessionStorage.getItem(PREFIX + id);
  return stored === null ? null : (JSON.parse(stored) as UnsavedEdits);
}

export function storeUnsavedEdits(id: Id<'tournaments'>, edits: UnsavedEdits | null) {
  if (edits) sessionStorage.setItem(PREFIX + id, JSON.stringify(edits));
  else sessionStorage.removeItem(PREFIX + id);
}

/** Closing the tab does lose them, so the browser asks first. Lives in the root layout, to work on every screen. */
export function UnsavedEditsWarning() {
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (Object.keys(sessionStorage).some((key) => key.startsWith(PREFIX))) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  return null;
}
