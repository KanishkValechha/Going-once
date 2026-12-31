'use client';

import * as React from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ignoreSecondTap } from '@/helpers/doubleTap';

type ConfirmOptions = {
  title: string;
  body?: string;
  /** Names the action, e.g. "Remove team". Never just "OK". */
  action: string;
  destructive?: boolean;
};

const ConfirmContext = React.createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

/** Hosts the one confirmation dialog that `useConfirm` opens. */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = React.useState<ConfirmOptions | null>(null);
  const [open, setOpen] = React.useState(false);
  const resolver = React.useRef<((ok: boolean) => void) | null>(null);
  const focusedBefore = React.useRef<Element | null>(null);

  const confirm = React.useCallback((next: ConfirmOptions) => {
    resolver.current?.(false);
    focusedBefore.current = document.activeElement;
    setOptions(next);
    setOpen(true);
    ignoreSecondTap();
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  function settle(ok: boolean) {
    resolver.current?.(ok);
    resolver.current = null;
    setOpen(false);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={open} onOpenChange={(o) => !o && settle(false)}>
        <DialogContent
          className="sm:max-w-md"
          // Radix only gives focus back to a <DialogTrigger>, and this has none.
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (focusedBefore.current instanceof HTMLElement) focusedBefore.current.focus();
          }}
          {...(options?.body ? {} : { 'aria-describedby': undefined })}
        >
          <DialogHeader>
            <DialogTitle>{options?.title}</DialogTitle>
            {options?.body && <DialogDescription>{options.body}</DialogDescription>}
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => settle(false)}>
              Cancel
            </Button>
            <Button variant={options?.destructive ? 'destructive' : 'default'} onClick={() => settle(true)}>
              {options?.action}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

/** `if (!(await confirm({ title, body, action }))) return;` */
export function useConfirm() {
  const confirm = React.useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm must be used inside <ConfirmProvider>');
  return confirm;
}
