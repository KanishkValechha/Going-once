import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/** Settings that already have a sensible answer: a one-line summary that opens to change it. */
export function Preset({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    // It can open at the foot of the sheet, so bring the fields out from behind the buttons.
    <details
      className="group rounded-lg border border-input"
      onToggle={(e) => e.currentTarget.open && e.currentTarget.scrollIntoView({ block: 'center' })}
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3 py-2 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-semibold">{title}</span>
          <span className="block text-[0.9375rem] text-muted-foreground">{summary}</span>
        </span>
        <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border p-3">{children}</div>
    </details>
  );
}
