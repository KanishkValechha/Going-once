import { ConvexProvider, ConvexReactClient } from 'convex/react';
import { renderToString } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { ConnectionNotice } from './ConnectionNotice';

vi.mock('next/navigation', () => ({ usePathname: () => '/live' }));

test('the server opens no connection of its own for the pages it sends', () => {
  const socket = vi.fn();
  const convex = new ConvexReactClient('http://127.0.0.1:1', {
    webSocketConstructor: socket as unknown as typeof WebSocket,
  });
  const html = renderToString(
    <ConvexProvider client={convex}>
      <ConnectionNotice />
    </ConvexProvider>,
  );
  expect(html).toContain('role="status"');
  expect(socket).not.toHaveBeenCalled();
});
