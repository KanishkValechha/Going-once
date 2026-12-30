import * as React from 'react';
import { CircleAlert } from 'lucide-react';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** What a control needs so that its <FieldError> is read out with it. Spread it on the control with this `id`. */
export function invalidProps(id: string, error: React.ReactNode) {
  return error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {};
}

/** What to fix, for the control with this `id`. Has no `role="alert"`, or it would be read twice when the control gets focus. */
export function FieldError({ id, className, children }: { id: string; className?: string; children: React.ReactNode }) {
  return (
    <p id={`${id}-error`} className={cn('mt-1.5 flex min-w-0 gap-1.5 font-semibold text-destructive', className)}>
      <CircleAlert aria-hidden className="mt-0.75 size-4.5 shrink-0" />
      <span className="min-w-0 wrap-break-word">{children}</span>
    </p>
  );
}

/**
 * Label, control and an optional hint underneath. An `error` goes right under
 * the control, so the control stays put when it is fixed. It needs `htmlFor`,
 * and `invalidProps` on the control.
 */
export function Field({
  label,
  htmlFor,
  error,
  hint,
  className,
  children,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  error?: React.ReactNode;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div data-slot="field" className={cn('min-w-0', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {htmlFor && error && <FieldError id={htmlFor}>{error}</FieldError>}
      {hint && <p className="mt-1.5 text-[0.9375rem] wrap-break-word text-muted-foreground">{hint}</p>}
    </div>
  );
}
