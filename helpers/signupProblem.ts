import type { Doc } from '@/convex/_generated/dataModel';
import { isFull, LIMITS } from '@/convex/lib/registration';

/** The closing time has passed, whatever the switch says. */
export const isExpired = (form: Doc<'registrationForms'>, now: number) =>
  form.closesAt !== undefined && form.closesAt < now;

/** Why nobody can sign up right now, and what to do about it. Null while the form takes players. */
export function signupProblem(form: Doc<'registrationForms'>, isOver: boolean, now: number): string | null {
  if (isOver) return 'This tournament is finished, so the form is closed.';
  if (!form.isOpen) return 'Check the form, then open it to start taking players.';
  if (isExpired(form, now)) return 'The closing time has passed. Change it in the form to take more players.';
  if (form.pendingCount >= LIMITS.pending) {
    return 'Too many sign-ups are waiting. Review some to take more players.';
  }
  return isFull(form) ? 'All spots are taken. Raise the player limit in the form to take more.' : null;
}
