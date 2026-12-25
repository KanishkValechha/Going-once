'use client';

import type { ComponentProps } from 'react';
import { Share2 } from 'lucide-react';
import { ShareOptions } from '@/components/share/ShareOptions';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { Shareable } from '@/helpers/share';

/**
 * Opens the share menu, with the message it will send at the top. At most one
 * to a screen: it shares whatever that screen is about.
 */
export function ShareButton({
  share,
  label,
  ...props
}: { share: Shareable; /** Defaults to what is being shared. */ label?: string } & Pick<
  ComponentProps<typeof Button>,
  'variant' | 'className'
>) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button aria-label={label && share.action} {...props}>
          <Share2 /> {label ?? share.action}
        </Button>
      </DialogTrigger>
      <DialogContent className="tv:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{share.action}</DialogTitle>
          <DialogDescription className="sr-only">The message, then the ways to send it.</DialogDescription>
        </DialogHeader>
        <ShareMessage share={share} />
        <ShareOptions share={share} qr="wide" />
      </DialogContent>
    </Dialog>
  );
}

/** What the other person gets, so nobody has to send it to find out. The link is cut short, because its code is long and means nothing. */
export function ShareMessage({ share }: { share: Shareable }) {
  return (
    <div
      // It scrolls when the table is long, so the keyboard has to reach it.
      tabIndex={0}
      role="group"
      aria-label="Message"
      className="max-h-[min(15rem,34dvh)] shrink-0 overflow-y-auto rounded-xl bg-surface-2 px-4 py-3 leading-snug"
    >
      <p className="font-bold">{share.title}</p>
      <p>{share.headline}</p>
      {share.lines.length > 0 && <p className="mt-2.5 whitespace-pre-line tabular-nums">{share.lines.join('\n')}</p>}
      <p className="mt-2.5">
        {share.invite} <span className="wrap-anywhere text-court">{share.url.replace(/^https?:\/\/|\?.*$/g, '')}</span>
      </p>
    </div>
  );
}
