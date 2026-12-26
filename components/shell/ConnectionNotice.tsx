'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { useConvex, useConvexConnectionState } from 'convex/react';
import { Wifi, WifiOff } from 'lucide-react';
import { createConnectionWatch, isUp, type Trouble } from '@/helpers/connection';

/** The pages with live data. The landing page and a wrong link have none, so opening them needs no connection. */
const LIVE = /^\/(admin|internal|live|register)(\/|$)/;

const TITLE: Record<Trouble, string> = {
  unreached: 'Can’t connect.',
  lost: 'Connection lost.',
  slow: 'Slow connection.',
};

/** What it means for whoever is looking. Nobody can tell if a change arrived, so this never says that it did or didn't. */
function meaning(trouble: Trouble, path: string, isWaiting: boolean): string {
  if (isWaiting) {
    const what = path === '/register' ? 'registration isn’t' : 'latest changes aren’t';
    return `Your ${what} confirmed yet. Keep this page open.`;
  }
  if (trouble === 'unreached') return 'Check your wifi or mobile data.';
  if (/^\/admin\/[^/]+\/auction$/.test(path)) return 'Bids and calls won’t go through. Wait until it’s back.';
  return 'What you see may be out of date.';
}

const onNetwork = (notify: () => void) => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};
const onVisibility = (notify: () => void) => {
  document.addEventListener('visibilitychange', notify);
  return () => document.removeEventListener('visibilitychange', notify);
};

/** Marks where the notice ends, however many lines it takes, so toasts and anything else at the top start below it. */
function markEnd(notice: HTMLElement | null) {
  if (!notice) return;
  const { style } = document.documentElement;
  const size = new ResizeObserver(() =>
    style.setProperty('--below-notice', `calc(env(safe-area-inset-top) + 0.875rem + ${notice.offsetHeight}px)`),
  );
  size.observe(notice);
  return () => {
    size.disconnect();
    style.removeProperty('--below-notice');
  };
}

/**
 * Tells everyone when the connection has really gone, on every screen with live data. It sits over the page header,
 * above any dialog, so it never covers a bid or a score button. Mounted once, in `ConvexClientProvider`.
 */
export function ConnectionNotice() {
  const isLive = LIVE.test(usePathname());
  // Going back from a live page to the landing page, changes can still be waiting.
  const [hasBeenLive, setHasBeenLive] = useState(isLive);
  if (isLive && !hasBeenLive) setHasBeenLive(true);
  // Asking Convex about its connection opens one. The server would open one for every page it sends and never close it.
  const isBrowser = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  return (
    // Always here, so screen readers notice the words arriving. `aria-live` also keeps it readable behind a dialog.
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-2 top-[calc(env(safe-area-inset-top)+0.375rem)] z-60 flex justify-center"
    >
      {isBrowser && hasBeenLive && <Notice />}
    </div>
  );
}

function Notice() {
  const convex = useConvex();
  const state = useConvexConnectionState();
  const path = usePathname();
  const isOnline = useSyncExternalStore(
    onNetwork,
    () => navigator.onLine,
    () => true,
  );
  const isVisible = useSyncExternalStore(
    onVisibility,
    () => document.visibilityState === 'visible',
    () => true,
  );
  const [watch] = useState(createConnectionWatch);
  const trouble = useSyncExternalStore(watch.subscribe, watch.current, () => null);

  const up = isOnline && state.isWebSocketConnected;
  const { inflightMutations, inflightActions } = state;
  // Not `hasEverConnected`, which can stay false for someone who is signed in.
  const hasBeenUp = state.connectionCount > 0;
  const hasFailed = !isOnline || state.connectionRetries > 0;
  useEffect(() => {
    // Not actions: a sign-up with photos takes a while, and its button already says so.
    watch.update({ up, hasBeenUp, hasFailed, waiting: inflightMutations }, isVisible);
  }, [watch, up, hasBeenUp, hasFailed, inflightMutations, isVisible]);

  // Convex asks before you leave with a change on its way, but not with one it hasn't been able to send.
  useEffect(() => {
    function ask(e: BeforeUnloadEvent) {
      const now = convex.connectionState();
      if (isUp(now) || !now.hasInflightRequests) return;
      e.preventDefault();
      e.returnValue = true; // For browsers from before 2024.
    }
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [convex]);

  if (!trouble || !LIVE.test(path)) return null;
  const isWaiting = path === '/register' ? inflightActions > 0 : inflightMutations > 0;
  const Icon = trouble === 'slow' ? Wifi : WifiOff;
  return (
    <p
      ref={markEnd}
      data-connection-notice
      className="pointer-events-auto flex items-center gap-2.5 rounded-lg bg-warning-tint px-3 py-2 text-[0.9375rem] leading-tight text-warning shadow-float tv:px-5 tv:py-3 tv:text-2xl"
    >
      <Icon className="size-5 shrink-0 tv:size-7" aria-hidden />
      <span className="text-balance">
        <strong>{TITLE[trouble]}</strong> {meaning(trouble, path, isWaiting)}
      </span>
    </p>
  );
}
