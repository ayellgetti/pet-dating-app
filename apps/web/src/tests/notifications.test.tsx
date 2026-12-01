import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ok, open, signedIn } from './helpers';

const MATCH = '33333333-3333-4333-8333-333333333333';
const notice = (id: string, type: string, changes: Record<string, unknown> = {}) => ({
  id,
  type,
  matchId: MATCH,
  petName: 'Bruno',
  petPhotoId: null,
  readAt: null,
  createdAt: '2026-12-01T09:00:00Z',
  ...changes,
});
const all = [
  notice('n1', 'MESSAGE_RECEIVED'),
  notice('n2', 'MEETUP_PROPOSED'),
  notice('n3', 'MEETUP_CANCELLED', { matchId: null, petName: null }),
  notice('n4', 'MATCH_CREATED', { readAt: '2026-12-01T09:00:00Z' }),
];
const routes = () => ({
  ...signedIn(),
  '/api/notifications': ok(all, { nextCursor: null }),
  '/api/meetups': ok([], { nextCursor: null }),
  '/api/matches': ok(
    [{ matchId: MATCH, createdAt: '2026-12-01T00:00:00Z', pet: { petId: 'p', name: 'Bruno', photoIds: [], distanceBand: null, owner: { id: 'o', displayName: 'Meera' } } }],
    { nextCursor: null },
  ),
  ...Object.fromEntries(all.map((n) => [`POST /api/notifications/${n.id}/read`, { status: 204 }])),
});
const marked = (sent: { path: string }[]) => sent.map((s) => s.path.split('/')[3]).sort();

describe('notifications', () => {
  it('counts the unread ones in the header and reads nothing just by listing them', async () => {
    const { sent, user } = open('/', routes());
    await user.click(await screen.findByRole('link', { name: /Notifications\s*\(3 new\)/ }));
    const proposed = await screen.findByRole('link', { name: /Bruno Meetup proposed/ });
    expect(proposed.getAttribute('href')).toBe('/meetups');
    expect(screen.getByRole('link', { name: /Bruno New message/ }).getAttribute('href')).toBe(`/matches/${MATCH}`);
    expect(screen.getByRole('link', { name: /Meetup cancelled\. Do not go\./ }).getAttribute('href')).toBe('/meetups');
    // Unread is said in words for screen readers, not only shown by weight and a dot.
    expect(proposed.textContent).toContain('Unread');
    expect(screen.getByRole('link', { name: /Bruno New match/ }).textContent).not.toContain('Unread');
    expect(sent).toEqual([]);
  });

  it('show the other pet’s picture and how long ago', async () => {
    const recent = notice('n9', 'MESSAGE_RECEIVED', { petPhotoId: 'photo-1', createdAt: new Date(Date.now() - 3 * 3_600_000 - 1000).toISOString() });
    open('/notifications', { ...signedIn(), '/api/notifications': ok([recent], { nextCursor: null }) });
    const row = await screen.findByRole('link', { name: /Bruno New message/ });
    expect(row.querySelector('img')!.getAttribute('src')).toBe('/api/media/photo-1');
    expect(row.textContent).toContain('3 h');
  });

  it('are read for meetups by opening meetups', async () => {
    const { sent } = open('/meetups', routes());
    await waitFor(() => expect(marked(sent)).toEqual(['n2', 'n3']));
  });

  it('bring the meetups list up to date when they are read', async () => {
    let reads = 0;
    open('/meetups', {
      ...routes(),
      '/api/meetups': () => {
        reads += 1;
        return ok([], { nextCursor: null });
      },
    });
    await waitFor(() => expect(reads).toBeGreaterThan(1));
  });

  it('are read for a chat by opening it, leaving the meetup ones', async () => {
    const { sent } = open(`/matches/${MATCH}`, routes());
    await waitFor(() => expect(marked(sent)).toEqual(['n1']));
  });

  it('mark a match that has a new message', async () => {
    open('/matches', routes());
    expect(await screen.findByText('New message')).toBeTruthy();
    expect(screen.queryByText('New match')).toBeNull();
  });

  it('are not asked for by an unverified account', async () => {
    open('/notifications', signedIn({ status: 'PENDING_VERIFICATION' }));
    expect(await screen.findByText('Notifications need a verified, active account.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Notifications' })).toBeNull();
  });

  it('says when there are none', async () => {
    open('/notifications', { ...signedIn(), '/api/notifications': ok([], { nextCursor: null }) });
    expect(await screen.findByText('Nothing yet.')).toBeTruthy();
  });
});
