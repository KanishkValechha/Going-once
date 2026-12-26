import { ConvexError } from 'convex/values';
import { toast } from 'sonner';

/**
 * The message to show for a failure. Text in a ConvexError is written for
 * people. Anything else is technical, whether it comes from the server or the
 * browser, so it goes to the console and people get the fallback.
 */
export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof ConvexError && typeof e.data === 'string') return e.data;
  console.error(e);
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
