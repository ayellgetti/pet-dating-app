import { createQueryClient } from '@pet/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, vi } from 'vitest';
import { App } from '../App';
import { type Me } from '../session';

// The test browser has no modal dialogs. These stand in for opening and closing one.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.dispatchEvent(new Event('close'));
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

export const owner: Me = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'asha@example.test',
  status: 'ACTIVE',
  emailVerified: true,
  deletionRequestedAt: null,
  displayName: 'Asha',
  bio: null,
  localityId: null,
  location: null,
  profileVisible: false,
  showLocation: false,
  notifyMatches: true,
  notifyMessages: true,
  notifyMeetups: true,
  marketingEmails: false,
  avatar: null,
  visibleToOthers: false,
  publicPreview: { id: '11111111-1111-4111-8111-111111111111', displayName: 'Asha', bio: null },
};

type Reply = { status: number; body?: unknown };
/** A fixed reply, or one worked out from what was sent. */
type Route = Reply | ((body: Record<string, unknown>) => Reply);
export const ok = (data: unknown, meta?: unknown): Reply => ({ status: 200, body: { data, meta } });
export const fail = (status: number, code: string, message: string): Reply => ({ status, body: { error: { code, message } } });
export const signedIn = (changes: Partial<Me> = {}) => ({ '/api/me': ok({ ...owner, ...changes }) });

/**
 * Renders the app over a fake API, including the session: signing in or out changes what /me answers.
 * Routes are keyed by URL, or by "METHOD URL" where the method matters. Returns the writes made.
 */
export function open(path: string, routes: Record<string, Route> = {}) {
  const sent: { method: string; path: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET';
    if (method !== 'GET') {
      sent.push({ method, path: url, body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body });
    }
    const route =
      routes[`${method} ${url}`] ??
      routes[url] ??
      (url === '/api/me' ? fail(401, 'UNAUTHENTICATED', 'Please sign in.') : fail(404, 'NOT_FOUND', 'Not found.'));
    const reply = typeof route === 'function' ? route(typeof init.body === 'string' ? JSON.parse(init.body) : init.body) : route;
    // Status 0 stands for a request that never reached the server.
    if (reply.status === 0) throw new TypeError('network down');
    if (url === '/api/auth/login' && reply.status === 200) routes['/api/me'] = reply;
    if (url === '/api/auth/logout') delete routes['/api/me'];
    return new Response(reply.status === 204 ? null : JSON.stringify(reply.body), { status: reply.status });
  });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { sent, user: userEvent.setup() };
}
