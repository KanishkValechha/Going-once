'use client';

import { useState } from 'react';
import { useAction, useMutation } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Crest } from '@/components/kit/Crest';
import { KitProvider } from '@/components/kit/KitProvider';
import { LogoField } from '@/components/kit/LogoField';
import { Shirt } from '@/components/kit/Shirt';
import { useTournament, useTournamentQuery } from '@/components/shell/TournamentContext';
import { useConfirm } from '@/components/ui/confirm';
import { PATTERNS, type Pattern } from '@/convex/lib/kit';
import { attempt } from '@/helpers/errors';
import { kitFor } from '@/helpers/kit';
import { logoToSend, type PreparedLogo } from '@/helpers/prepareCrest';
import { cn } from '@/lib/utils';

const PATTERN_LABEL: Record<Pattern, string> = {
  sash: 'Sash',
  stripes: 'Stripes',
  hoops: 'Hoops',
  halves: 'Halves',
  chevrons: 'Chevrons',
};

/** The logo, and the one thing to change if the shirt made from it isn't the right one. Both save as you go. */
export function KitSettings() {
  const { id: tournamentId, tournament } = useTournament();
  const saved = useTournamentQuery(api.kit.get);
  const saveLogo = useAction(api.kit.saveLogo);
  const removeLogo = useMutation(api.kit.removeLogo);
  const choosePattern = useMutation(api.kit.choosePattern);
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  if (!saved) return <div className="h-52" />;
  const kit = kitFor(tournament.name, saved);

  async function save(logo: PreparedLogo) {
    const sent = await logoToSend(logo);
    await attempt(() => saveLogo({ tournamentId, ...sent }), 'Could not save the logo. Try again');
  }

  async function remove() {
    const sure = await confirm({ title: 'Remove the logo?', action: 'Remove logo', destructive: true });
    if (sure) await attempt(() => removeLogo({ tournamentId }), 'Could not remove the logo. Try again');
  }

  return (
    <KitProvider kit={kit} className="flex flex-col gap-6">
      <LogoField onPick={save} onRemove={() => void remove()} busy={busy} setBusy={setBusy} />
      <fieldset>
        <legend className="mb-2 font-semibold">Shirt</legend>
        <div className="grid max-w-lg grid-cols-5 gap-2 sm:gap-3">
          {PATTERNS.map((pattern) => (
            <label
              key={pattern}
              className={cn(
                'cursor-pointer rounded-xl p-1 has-focus-visible:outline-3 has-focus-visible:outline-court',
                pattern === kit.pattern && 'ring-3 ring-ink',
              )}
            >
              <input
                type="radio"
                name="pattern"
                aria-label={PATTERN_LABEL[pattern]}
                checked={pattern === kit.pattern}
                onChange={() =>
                  void attempt(() => choosePattern({ tournamentId, pattern }), 'Could not change the shirt. Try again')
                }
                className="sr-only"
              />
              <KitProvider kit={{ ...kit, pattern }}>
                <span className="court flex aspect-4/5 items-center justify-center rounded-lg pt-3">
                  <Shirt collar="w-3/5! [&>span]:hidden" />
                  <Crest size="2.25rem" most={1.3} />
                </span>
              </KitProvider>
            </label>
          ))}
        </div>
      </fieldset>
    </KitProvider>
  );
}
