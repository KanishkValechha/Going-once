'use client';

import { Toaster as Sonner, type ToasterProps } from 'sonner';

/** Toasts drop from the top so they never cover the bottom action bar. */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="top-center"
      offset={{ top: 'var(--below-notice, 24px)' }}
      mobileOffset={{ top: 'var(--below-notice, 16px)' }}
      toastOptions={{
        style: { fontFamily: 'var(--font-body), system-ui, sans-serif', fontSize: '1rem' },
        classNames: {
          toast: 'rounded-lg! border-0! bg-ink! text-white! shadow-float!',
          description: 'text-white/75!',
          actionButton: 'bg-ball! text-ink! font-semibold!',
          success: '[&_[data-icon]]:text-ball!',
          error: 'bg-destructive!',
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
