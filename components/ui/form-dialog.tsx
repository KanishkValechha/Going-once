'use client';

import type { ReactNode } from 'react';

import { useConfirm } from '@/components/ui/confirm';
import { Dialog } from '@/components/ui/dialog';

/** Read from the page on closing, because most forms keep their state inside the dialog, where it starts over each time. */
const hasUnsaved = () => document.querySelector('[role="dialog"][data-state="open"] [data-unsaved="true"]') !== null;

/**
 * A `<Dialog>` with a form in it. Closing it asks first while something inside has `data-unsaved={true}`. Leave out
 * a save on its way, which closing doesn't stop. Use `<DialogClose>` for Cancel, so it asks too. After a save, close
 * it with your own state.
 */
export function FormDialog({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const confirm = useConfirm();

  async function change(next: boolean) {
    if (
      !next &&
      hasUnsaved() &&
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
    <Dialog open={open} onOpenChange={(next) => void change(next)}>
      {children}
    </Dialog>
  );
}
