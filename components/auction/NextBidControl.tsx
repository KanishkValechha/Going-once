'use client';

import type { MouseEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { NextBid } from './useNextBid';

/** After a mouse click, give focus back so Space makes the call instead of pressing this again. */
const clickThenBlur = (action: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
  if (e.detail > 0) e.currentTarget.blur();
  action();
};

/** "Next bid" stepper. Type in the box for a jump bid. */
export function NextBidControl({ bid }: { bid: NextBid }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="leading-tight">
          <label htmlFor="next-bid" className="font-semibold">
            Next bid
          </label>
          {/* Beside the box, not under it, so the team tiles don't shift mid-lot. */}
          {bid.problem && (
            <p id="next-bid-error" className="text-[0.9375rem] text-destructive">
              {bid.problem}
            </p>
          )}
        </div>
        {!bid.isAuto && (
          <Button variant="link" size="sm" onClick={clickThenBlur(bid.reset)}>
            Reset
          </Button>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <Button
          variant="secondary"
          size="icon"
          aria-label="Lower next bid"
          disabled={!bid.canLower}
          onClick={clickThenBlur(bid.lower)}
        >
          <Minus />
        </Button>
        <Input
          id="next-bid"
          inputMode="numeric"
          autoComplete="off"
          value={bid.text}
          aria-invalid={!!bid.problem}
          aria-describedby={bid.problem ? 'next-bid-error' : undefined}
          // The dot and minus stay, or 40.5 would turn into a bid of 405.
          onChange={(e) => bid.setText(e.target.value.replace(/[^\d.-]/g, ''))}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') bid.reset();
            if (e.key === 'Escape' || e.key === 'Enter') e.currentTarget.blur();
          }}
          className="figure w-28 text-center text-2xl"
        />
        <Button variant="secondary" size="icon" aria-label="Raise next bid" onClick={clickThenBlur(bid.raise)}>
          <Plus />
        </Button>
      </div>
    </div>
  );
}
