'use client';

import Link from 'next/link';
import { ChevronRight, ClipboardList, Shirt, Swords, Users } from 'lucide-react';
import { useTournament } from '@/components/shell/TournamentContext';
import type { Action } from '@/helpers/tournament';

/**
 * Every way to bring a tournament together, in any order. Leaves out the one already `suggested` above, and making a
 * sign-up form when there is one or the tournament is finished.
 */
export function SetupOptions({ suggested, canMakeForm }: { suggested: Action; canMakeForm: boolean }) {
  const { id, progress } = useTournament();
  const base = `/admin/${id}`;
  const options = [
    {
      icon: Users,
      title: 'Add players yourself',
      detail: 'Type the names or paste a list',
      href: `${base}/squads?view=players`,
    },
    { icon: Shirt, title: 'Add teams', detail: 'Just type the names', href: `${base}/squads` },
  ];
  if (canMakeForm) {
    options.unshift({
      icon: ClipboardList,
      title: 'Let players sign up',
      detail: 'Make a form and share it on WhatsApp',
      href: `${base}/squads?view=signups`,
    });
  }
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
          .filter(({ href }) => href !== suggestedHref)
          .map(({ icon: Icon, title, detail, href }) => (
            <li key={href}>
              <Link
                href={href}
                prefetch
                className="flex size-full min-h-18 items-center gap-4 rounded-xl border border-input bg-surface px-4 py-3 transition-colors hover:border-court hover:bg-court-tint"
              >
                <Icon className="size-6 shrink-0 text-court" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg leading-snug font-semibold">{title}</span>
                  <span className="block text-[0.9375rem] text-muted-foreground">{detail}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
      </ul>
    </section>
  );
}
