'use client';

import { useEffect } from 'react';
import type { FormDraft } from '@/components/registration/FormEditor';
import type { Id } from '@/convex/_generated/dataModel';

/** `base` is the revision the edits started from, to notice if someone saved another since. */
type UnsavedEdits = { draft: FormDraft; base: number };

const PREFIX = 'form-edits:';

/**
 * Edits to sign-up forms that aren't saved yet, by tournament, so another screen doesn't lose them. Session storage has a
 * copy for after a reload. Phones also reload a page by themselves after a look at another app.
 */
const unsaved = new Map<Id<'tournaments'>, UnsavedEdits>();

export function loadUnsavedEdits(id: Id<'tournaments'>): UnsavedEdits | null {
  const edits = unsaved.get(id);
  if (edits) return edits;
  const stored = sessionStorage.getItem(PREFIX + id);
  return stored === null ? null : (JSON.parse(stored) as UnsavedEdits);
}

export function storeUnsavedEdits(id: Id<'tournaments'>, edits: UnsavedEdits | null) {
  // Removed first, so an older copy never stays behind when the new one can't be stored.
  sessionStorage.removeItem(PREFIX + id);
  if (!edits) {
    unsaved.delete(id);
    return;
  }
  unsaved.set(id, edits);
  try {
    sessionStorage.setItem(PREFIX + id, JSON.stringify(edits));
  } catch {
    // Storage is full. Only a reload loses the edits then, and the browser asks first.
  }
}

/** Closing the tab does lose them, so the browser asks first. Lives in the root layout, to work on every screen. */
export function UnsavedEditsWarning() {
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      // After a reload they are only in storage until the next edit.
      const stored = Object.keys(sessionStorage).some((key) => key.startsWith(PREFIX));
      if (unsaved.size > 0 || stored) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  return null;
}
