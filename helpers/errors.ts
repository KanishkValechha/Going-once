import { ConvexError } from 'convex/values';
import { toast } from 'sonner';

/**
 * The message to show for a failed call. The backend throws ConvexError for
 * anything meant for people; every other server error is redacted in
 * production, so it gets the fallback.
 */
export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof ConvexError && typeof e.data === 'string') return e.data;
  if (e instanceof Error && e.message && !e.message.startsWith('[CONVEX')) return e.message;
  return fallback;
}

/** Run a mutation, showing any failure as a toast. Resolves to whether it worked. */
export async function attempt(run: () => Promise<unknown>, fallback: string): Promise<boolean> {
  try {
    await run();
    return true;
  } catch (e) {
    const message = errorMessage(e, fallback);
    // Four seconds is the usual time, too short to read a message of two or three sentences.
    toast.error(message, { duration: Math.max(4000, message.length * 60) });
    return false;
  }
}
