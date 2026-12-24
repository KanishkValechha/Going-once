import { ConvexError } from 'convex/values';

/** The message meant for the user. Only `ConvexError` messages survive in production. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ConvexError && typeof error.data === 'string' ? error.data : fallback;
}
