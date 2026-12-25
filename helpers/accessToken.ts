const RETRY_MS = 2000;

/** The server sends a page that needs a session to sign in once that session has ended. Throws without a connection. */
async function isSessionOver(): Promise<boolean> {
  const response = await fetch(window.location.href, { method: 'HEAD', redirect: 'manual', cache: 'no-store' });
  return response.type === 'opaqueredirect';
}

/**
 * Asks for the access token until the server answers. Convex takes a failure as signed out, and the page is then
 * swapped for the sign-in screen along with anything typed on it. That is right for a session that has ended, but a
 * phone waking up often has no connection for a moment.
 */
export async function askForToken(ask: () => Promise<string | undefined>): Promise<string | null> {
  for (;;) {
    try {
      return (await ask()) ?? null;
    } catch (error) {
      // `fetch` throws a TypeError in every browser when it can't get through, and also when it is sent to sign in.
      if (!(error instanceof TypeError)) throw error;
      if (await isSessionOver().catch(() => false)) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
}
