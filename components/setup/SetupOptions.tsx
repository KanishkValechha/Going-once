'use client';

import Link from 'next/link';
import { ChevronRight, QrCode, Shirt, Swords, Users, type LucideIcon } from 'lucide-react';
import { useTournament } from '@/components/shell/TournamentContext';
import type { Action } from '@/helpers/tournament';

type Option = { icon: LucideIcon; title: string; detail: string; href?: string };

/**
 * Every way to bring a tournament together, in any order. Leaves out the one already `suggested` above, so the same
 * thing isn't offered twice.
 */
export function SetupOptions({ suggested, onShowQr }: { suggested: Action; onShowQr: () => void }) {
  const { id, progress } = useTournament();
  const base = `/admin/${id}`;
  const options: Option[] = [
    { icon: QrCode, title: 'Let players sign up', detail: 'With a QR code or a link on WhatsApp' },
    {
      icon: Users,
      title: 'Add players yourself',
      detail: 'Type the names or paste a list',
      href: `${base}/squads?view=players`,
    },
    { icon: Shirt, title: 'Add teams', detail: 'Just type the names', href: `${base}/squads` },
  ];
  if (progress.teamCount >= 2) {
    options.push({
      icon: Swords,
      title: 'Go straight to matches',
      detail: 'If you don’t need an auction',
      href: `${base}/matches`,
    });
  }
  const suggestedHref = typeof suggested === 'object' && 'href' in suggested ? suggested.href : undefined;

  return (
    <section>
      <h2 className="heading mb-4 text-2xl">You can also</h2>
      <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {options
          .filter((option) => (option.href ? option.href !== suggestedHref : suggested !== 'signups'))
          .map((option) => (
            <li key={option.title}>
              <OptionCard {...option} onShowQr={onShowQr} />
            </li>
          ))}
      </ul>
    </section>
  );
}

function OptionCard({ icon: Icon, title, detail, href, onShowQr }: Option & { onShowQr: () => void }) {
  const className =
    'flex size-full min-h-18 items-center gap-4 rounded-xl border border-input bg-surface px-4 py-3 text-left transition-colors hover:border-court hover:bg-court-tint';
  const body = (
    <>
      <Icon className="size-6 shrink-0 text-court" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-snug font-semibold">{title}</span>
        <span className="block text-[0.9375rem] text-muted-foreground">{detail}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </>
  );
  if (!href) {
    return (
      <button type="button" onClick={onShowQr} className={className}>
        {body}
      </button>
    );
  }
  return (
    <Link href={href} prefetch className={className}>
      {body}
    </Link>
  );
}
