const RETRY_MS = 2000;
/** How often to ask a server that can be reached but never answers this one request, such as when an extension blocks it. */
const MAX_BLOCKED = 5;

/** The server sends a page that needs a session to sign in once that session has ended. False without a connection. */
export async function isSessionOver(): Promise<boolean> {
  return (await reach()) === 'opaqueredirect';
}

/** What the server says to this page, or null if it can't be reached. */
async function reach(): Promise<ResponseType | null> {
  try {
    return (await fetch(window.location.href, { method: 'HEAD', redirect: 'manual', cache: 'no-store' })).type;
  } catch {
    return null;
  }
}

/**
 * Asks for the access token until the server answers. Convex takes a failure as signed out, and the page is then
 * swapped for the sign-in screen along with anything typed on it. That is right for a session that has ended, but a
 * phone waking up often has no connection for a moment.
 */
export async function askForToken(ask: () => Promise<string | undefined>): Promise<string | null> {
  for (let blocked = 0; ; ) {
    try {
      return (await ask()) ?? null;
    } catch (error) {
      // `fetch` throws a TypeError in every browser when it can't get through, and also when it is sent to sign in.
      if (!(error instanceof TypeError)) throw error;
      const answer = await reach();
      if (answer === 'opaqueredirect') throw error;
      if (answer && ++blocked === MAX_BLOCKED) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
}
