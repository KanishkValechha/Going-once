'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { XIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

function DialogOverlay({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        'fixed inset-0 z-50 bg-ink/55 duration-200',
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        className,
      )}
      {...props}
    />
  );
}

/**
 * A tap inside a confirmation (or on a toast or the connection notice) counts as "outside" the dialog
 * under it once the confirmation has closed, which happens on touch screens.
 * Without this, answering the question would close both.
 */
function keepOpenUnderOthers(e: { detail: { originalEvent: Event }; preventDefault: () => void }) {
  const target = e.detail.originalEvent.target;
  const others = '[role="dialog"], [data-sonner-toaster], [data-connection-notice]';
  if (target instanceof Element && target.closest(others)) e.preventDefault();
}

/** Radix hears Escape before the field does, so the field can't stop it. It says `data-own-escape` instead. */
function leaveEscapeToField(e: KeyboardEvent) {
  if (e.target instanceof Element && e.target.closest('[data-own-escape]')) e.preventDefault();
}

/**
 * A sheet that slides up from the bottom on phones and a centred dialog from
 * `sm` up. Put actions in <DialogFooter>, which sticks to the bottom edge so
 * the main button is always under the thumb.
 */
function DialogContent({ className, children, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        onInteractOutside={keepOpenUnderOthers}
        onEscapeKeyDown={leaveEscapeToField}
        className={cn(
          'fixed z-50 flex flex-col gap-5 overflow-y-auto overscroll-contain bg-popover p-5 shadow-float duration-200',
          'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-3xl pb-[max(1.25rem,env(safe-area-inset-bottom))]',
          'sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[88dvh] sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:p-6',
          'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          'max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=open]:slide-in-from-bottom sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95',
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-2 hover:text-foreground">
          <XIcon className="size-5" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="dialog-header" className={cn('flex flex-col gap-1.5 pr-10 text-left', className)} {...props} />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        'sticky -bottom-[max(1.25rem,env(safe-area-inset-bottom))] -mx-5 -mb-[max(1.25rem,env(safe-area-inset-bottom))] flex gap-2 border-t border-border bg-popover px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] *:flex-1 sm:static sm:m-0 sm:justify-end sm:border-0 sm:p-0 sm:*:flex-none',
        className,
      )}
      {...props}
    />
  );
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn('heading text-xl', className)} {...props} />;
}

function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-muted-foreground', className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
