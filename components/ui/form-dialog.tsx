'use client';

import * as React from 'react';

import { useConfirm } from '@/components/ui/confirm';
import { Dialog } from '@/components/ui/dialog';

const SetUnsavedContext = React.createContext<((unsaved: boolean) => void) | null>(null);

/**
 * A `<Dialog>` with a form in it. Closing it asks first while an `<UnsavedChanges>` inside says there is
 * something to lose. Use `<DialogClose>` for Cancel, so it asks too. After a save, close it with your own state.
 */
export function FormDialog({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const confirm = useConfirm();
  const [unsaved, setUnsaved] = React.useState(false);

  async function change(next: boolean) {
    if (
      !next &&
      unsaved &&
      !(await confirm({
        title: 'Discard your changes?',
        body: 'What you entered here hasn’t been saved.',
        action: 'Discard changes',
        destructive: true,
      }))
    )
      return;
    onOpenChange(next);
  }

  return (
    <SetUnsavedContext.Provider value={setUnsaved}>
      <Dialog open={open} onOpenChange={(next) => void change(next)}>
        {children}
      </Dialog>
    </SetUnsavedContext.Provider>
  );
}

/** Put this in a form inside a `<FormDialog>`. Leave out a save on its way, which closing doesn't stop. */
export function UnsavedChanges({ when }: { when: boolean }) {
  const setUnsaved = React.useContext(SetUnsavedContext);
  if (!setUnsaved) throw new Error('UnsavedChanges must be used inside <FormDialog>');
  // Before anything else can happen, so a tap right after the last letter already counts it.
  React.useLayoutEffect(() => {
    setUnsaved(when);
    return () => setUnsaved(false);
  }, [setUnsaved, when]);
  return null;
}
