import type { ClipboardEvent, KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LIMITS } from '@/convex/lib/registration';

/** The choices of a dropdown, one box for each. There is always an empty box at the end for the next one. */
export function ChoiceList({
  id,
  value,
  onChange,
  ...invalid
}: {
  /** Goes on the first box, for its label. */
  'id': string;
  /** One choice per line. */
  'value': string;
  'onChange': (value: string) => void;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}) {
  const choices = value === '' ? [] : value.split('\n');
  const boxes = choices.length < LIMITS.options ? [...choices, ''] : choices;

  /** Swaps one box for another, or for none. */
  function replace(index: number, ...next: [string?]) {
    const changed = [...boxes.slice(0, index), ...next, ...boxes.slice(index + 1)];
    onChange(changed.join('\n').replace(/\n+$/, ''));
  }

  /** A list copied from a chat or a spreadsheet fills a box for each line. */
  function paste(event: ClipboardEvent, index: number) {
    const lines = event.clipboardData.getData('text').split(/[\r\n]+/);
    const pasted = lines.map((line) => line.trim().slice(0, LIMITS.option)).filter(Boolean);
    if (pasted.length < 2) return;
    event.preventDefault();
    const before = boxes.slice(0, index + 1).filter(Boolean);
    const after = boxes.slice(index + 1).filter(Boolean);
    // Only as many as still fit, so none of the choices already here is lost.
    const room = Math.max(0, LIMITS.options - before.length - after.length);
    onChange([...before, ...pasted.slice(0, room), ...after].join('\n'));
  }

  function goToNext(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.currentTarget.closest('ul')?.querySelectorAll('input')[index + 1]?.focus();
  }

  return (
    <>
      <ul className="flex flex-col gap-2">
        {boxes.map((choice, index) => (
          <li key={index} className="relative">
            <Input
              id={index === 0 ? id : undefined}
              aria-label={`Choice ${index + 1}`}
              {...(index === 0 && invalid)}
              value={choice}
              maxLength={LIMITS.option}
              autoComplete="off"
              enterKeyHint="next"
              placeholder={index === 0 ? 'First choice' : 'Add another'}
              onChange={(event) => replace(index, event.target.value)}
              onPaste={(event) => paste(event, index)}
              onKeyDown={(event) => goToNext(event, index)}
              className="pr-12"
            />
            {index < choices.length && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${choice || `choice ${index + 1}`}`}
                onClick={() => replace(index)}
                className="absolute top-0 right-0"
              >
                <X />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {choices.length >= LIMITS.options && (
        <p role="status" className="mt-1.5 text-[0.9375rem] text-muted-foreground">
          The list is full. It can have {LIMITS.options} choices.
        </p>
      )}
    </>
  );
}
