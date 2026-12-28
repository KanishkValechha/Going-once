'use client';

import { useMemo, useState } from 'react';
import { useMutation } from 'convex/react';
import { ClipboardList } from 'lucide-react';
import { api } from '@/convex/_generated/api';
import type { PlayerWithImage } from '@/types';
import { useTournament } from '@/components/shell/TournamentContext';
import { useSport } from '@/components/sport/SportProvider';
import { Button } from '@/components/ui/button';
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { FormDialog, UnsavedChanges } from '@/components/ui/form-dialog';
import { SPORTS } from '@/convex/lib/sports';
import { errorMessage } from '@/helpers/errors';

type Entry = { name: string; role?: string };

/** "Name, Role" or "Name<tab>Role" (a spreadsheet paste), one per line. Strips "1." style numbering. */
function parseList(text: string): Entry[] {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const [name = '', ...rest] = line.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '').split(/[,\t]/);
      return { name: name.trim(), role: rest.join(', ').trim() || undefined };
    })
    .filter((e) => e.name);
}

type Result = { added: number; failed: { entry: Entry; reason: string }[] };

export function PasteList({ players }: { players: PlayerWithImage[] }) {
  const { id } = useTournament();
  const create = useMutation(api.players.create);
  const { roles } = SPORTS[useSport()];
  const example = `Arjun Mehta, ${roles[0] ?? 'All-rounder'}\nSam Okafor, ${roles[1] ?? 'Captain'}\nPriya Nair`;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const { fresh, repeated } = useMemo(() => {
    const seen = new Set(players.map((p) => p.name.toLowerCase()));
    const fresh: Entry[] = [];
    let repeated = 0;
    for (const e of parseList(text)) {
      const key = e.name.toLowerCase();
      if (seen.has(key)) repeated++;
      else {
        seen.add(key);
        fresh.push(e);
      }
    }
    return { fresh, repeated };
  }, [text, players]);

  async function addAll() {
    // `fresh` shrinks as the players query catches up, so work from a copy.
    const entries = [...fresh];
    const failed: Result['failed'] = [];
    setProgress({ done: 0, total: entries.length });
    for (const [i, entry] of entries.entries()) {
      try {
        await create({ tournamentId: id, ...entry });
      } catch (e) {
        failed.push({ entry, reason: errorMessage(e, 'Could not be added') });
      }
      setProgress({ done: i + 1, total: entries.length });
    }
    setProgress(null);
    setResult({ added: entries.length - failed.length, failed });
    // Leave only what failed in the box, ready to try again.
    setText(failed.map(({ entry }) => (entry.role ? `${entry.name}, ${entry.role}` : entry.name)).join('\n'));
  }

  function change(next: boolean) {
    if (progress) return;
    setOpen(next);
    if (next) {
      setText('');
      setResult(null);
    }
  }

  const finished = result !== null && result.failed.length === 0;
  return (
    <FormDialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <ClipboardList /> Paste a list
        </Button>
      </DialogTrigger>
      <DialogContent>
        <UnsavedChanges when={!progress && text.trim() !== ''} />
        <DialogHeader>
          <DialogTitle>{finished ? `${result.added} players added` : 'Paste a list of players'}</DialogTitle>
          <DialogDescription>
            {finished
              ? 'They’re in the pool, ready for the auction.'
              : 'One player per line. Add a role after a comma if you want one.'}
          </DialogDescription>
        </DialogHeader>
        {!finished && (
          <>
            {result && (
              <div className="rounded-lg bg-destructive-tint p-3 text-destructive" role="alert">
                <p className="font-semibold">
                  {result.added} added, {result.failed.length} failed
                </p>
                <ul>
                  {result.failed.map(({ entry, reason }) => (
                    <li key={entry.name}>
                      {entry.name}: {reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <textarea
                aria-label="Players, one per line"
                rows={8}
                disabled={!!progress}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={example}
                className="block w-full resize-y rounded-lg border border-input bg-surface p-3 text-base placeholder:text-muted-foreground disabled:border-transparent disabled:bg-surface-2 disabled:text-muted-foreground"
              />
              {!progress && repeated > 0 && (
                <p className="mt-1.5 text-warning">
                  {repeated === 1 ? '1 name is' : `${repeated} names are`} already in the list and will be skipped.
                </p>
              )}
            </div>
          </>
        )}
        <DialogFooter>
          {finished ? (
            <Button onClick={() => change(false)}>Done</Button>
          ) : (
            <>
              <DialogClose asChild>
                <Button variant="secondary" disabled={!!progress}>
                  Cancel
                </Button>
              </DialogClose>
              <Button disabled={!!progress || fresh.length === 0} onClick={() => void addAll()}>
                {progress
                  ? `Adding ${progress.done} of ${progress.total}`
                  : fresh.length === 0
                    ? 'Add players'
                    : `Add ${fresh.length} ${fresh.length === 1 ? 'player' : 'players'}`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  );
}
