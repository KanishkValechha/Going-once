'use client';

import { useState, type ReactNode } from 'react';
import { Check, Copy, Ellipsis } from 'lucide-react';
import { BrandIcon } from '@/components/share/BrandIcon';
import { QrCode } from '@/components/share/QrCode';
import { SharePictureDialog } from '@/components/share/SharePicture';
import { useCopy } from '@/components/share/useCopy';
import { Button } from '@/components/ui/button';
import { messageOf, shareLinks, type Shareable } from '@/helpers/share';
import { cn } from '@/lib/utils';

/**
 * Every way to send something, the likeliest first: WhatsApp, then the link by
 * itself, then the other apps in one row.
 */
export function ShareOptions({
  share,
  qr = 'always',
  children,
}: {
  share: Shareable;
  /** `wide` leaves the QR code out on phones, for a page the person already has open on one. */
  qr?: 'always' | 'wide';
  /** One more button under the first two. */
  children?: ReactNode;
}) {
  const [picture, setPicture] = useState(false);
  const { copied, copy } = useCopy(share.url);
  const links = shareLinks(share);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <QrCode
          url={share.url}
          label={`QR code for the ${share.title} live link`}
          className={cn('mx-auto size-44 sm:mx-0 short:size-36 tv:size-72', qr === 'wide' && 'max-sm:hidden')}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className={cn('text-muted-foreground max-sm:text-center', qr === 'wide' && 'max-sm:hidden')}>
            Scan it, or send it to a group.
          </p>
          <Button asChild className="bg-whatsapp text-ink hover:bg-whatsapp-deep max-sm:h-13 max-sm:text-lg">
            <a href={links.whatsapp} target="_blank" rel="noreferrer">
              <BrandIcon name="whatsapp" className="size-[1.35em]" /> Send on WhatsApp
            </a>
          </Button>
          <Button variant="secondary" onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy link'}
          </Button>
          {children}
        </div>
      </div>
      <ul aria-label="Other apps" className="flex justify-between gap-1 sm:justify-around">
        <App label="Instagram" onClick={() => setPicture(true)} className="bg-instagram text-white">
          <BrandIcon name="instagram" />
        </App>
        <App label="Facebook" href={links.facebook} className="bg-[#0866ff] text-white">
          <BrandIcon name="facebook" />
        </App>
        <App label="Telegram" href={links.telegram} className="bg-[#1c8fd0] text-white">
          <BrandIcon name="telegram" />
        </App>
        <App label="X" href={links.x} className="bg-black text-white">
          <BrandIcon name="x" className="size-5!" />
        </App>
        {canShare && (
          <App
            label="More"
            className="bg-surface-2 text-foreground"
            onClick={() =>
              // Closing the share sheet rejects too, and needs no message.
              void navigator.share({ title: share.title, text: messageOf(share), url: share.url }).catch(() => {})
            }
          >
            <Ellipsis />
          </App>
        )}
      </ul>
      {picture && <SharePictureDialog share={share} onClose={() => setPicture(false)} />}
    </div>
  );
}

/** One app: its logo on its own colour, with its name underneath. */
function App({
  label,
  href,
  onClick,
  className,
  children,
}: {
  label: string;
  href?: string;
  onClick?: () => void;
  className: string;
  children: ReactNode;
}) {
  const body = (
    <>
      <span className={cn('flex size-12 items-center justify-center rounded-xl [&>svg]:size-6', className)}>
        {children}
      </span>
      {label}
    </>
  );
  const tile =
    'flex w-full flex-col items-center gap-1.5 rounded-xl py-1.5 text-[0.8125rem] font-semibold transition-colors hover:bg-court-tint';
  return (
    <li className="min-w-0 flex-1 sm:max-w-20">
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className={tile}>
          {body}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={tile}>
          {body}
        </button>
      )}
    </li>
  );
}
