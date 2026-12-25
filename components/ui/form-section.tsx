import type { ReactNode } from 'react';

/**
 * One group of fields: its heading on the left where there is room, above them
 * where there isn't. Stack several inside `divide-y divide-border`.
 */
export function FormSection({ title, body, children }: { title?: string; body?: string; children: ReactNode }) {
  return (
    // Sized by its container, because the same form also shows inside a dialog.
    <section className="@container py-8 lg:py-10">
      <div className="grid gap-4 @min-[61rem]:grid-cols-[18rem_1fr] @min-[61rem]:gap-12">
        <div className={title ? undefined : 'hidden @min-[61rem]:block'}>
          {title && <h2 className="heading text-2xl">{title}</h2>}
          {body && <p className="mt-1 text-muted-foreground">{body}</p>}
        </div>
        <div className="max-w-2xl min-w-0">{children}</div>
      </div>
    </section>
  );
}
