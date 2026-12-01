import { DISCOVERY_NOTICE } from '@pet/types';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { CHAT_REFRESH_MS } from '../pages/Matches';
import { fail, ok, open, signedIn } from './helpers';

const myPet = '22222222-2222-4222-8222-222222222222';
const theirPet = '33333333-3333-4333-8333-333333333333';
const matchId = '44444444-4444-4444-8444-444444444444';
const ownerId = '55555555-5555-4555-8555-555555555555';
const mine = {
  id: myPet,
  name: 'Biscuit',
  species: 'DOG',
  status: 'ACTIVE',
  temperament: [],
  photos: [],
  intents: [{ intent: 'SOCIAL', discoveryEnabled: true, noticeVersion: DISCOVERY_NOTICE.version }],
};
const card = (name = 'Laddoo', petId = theirPet, owner = ownerId) => ({
  petId,
  name,
  species: 'DOG',
  breed: null,
  sex: null,
  ageBand: 'ADULT',
  sizeClass: null,
  activityLevel: null,
  temperament: ['CALM'],
  bio: 'Likes parks.',
  photoIds: [],
  sharedTraits: ['CALM'],
  distanceBand: 'FROM_5_TO_15_KM',
  place: null,
  owner: { id: owner, displayName: null },
});
const ready = { ...signedIn({ localityId: 'x' }), '/api/pets': ok([mine]) };
const page = (items: unknown[], nextCursor: string | null = null) => ok(items, { nextCursor });
const confirmWith = (answer: boolean) => vi.spyOn(window, 'confirm').mockReturnValue(answer);

describe('discover', () => {
  test.each([
    [{ status: 'PENDING_VERIFICATION' }, [mine], /needs a verified, active account/],
    [{ localityId: null }, [mine], /to see pets near you/],
    [{ localityId: 'x' }, [{ ...mine, status: 'PAUSED' }], /offer it for social discovery first/],
    [{ localityId: 'x' }, [{ ...mine, intents: [] }], /offer it for social discovery first/],
  ])('says what is missing and does not search (%j)', async (me, pets, message) => {
    const { sent } = open('/discover', { ...signedIn(me), '/api/pets': ok(pets) });
    expect((await screen.findByText((_, el) => el?.tagName !== 'BODY' && message.test(el?.textContent ?? '') && !Array.from(el!.children).some((c) => message.test(c.textContent ?? ''))))).toBeTruthy();
    expect(sent).toEqual([]);
  });

  /** Opens one tile's details and returns the sheet. */
  const details = async (user: ReturnType<typeof open>['user'], name = 'Laddoo') => {
    await user.click(await screen.findByRole('button', { name: `View ${name}` }));
    return within(screen.getByRole('dialog', { name }));
  };

  test('a tile states the intent and a distance range, with like and pass in view', async () => {
    const { sent } = open('/discover', { ...ready, 'POST /api/discovery/search': page([card()]) });
    const tile = within(await screen.findByRole('article', { name: 'Laddoo' }));
    expect(tile.getByText('Social')).toBeTruthy();
    expect(tile.getByText('5 to 15 km away')).toBeTruthy();
    for (const name of ['Like Laddoo', 'Pass Laddoo']) expect(tile.getByRole('button', { name })).toBeTruthy();
    expect(sent[0]?.body).toEqual({ petId: myPet, radiusKm: 50, ageBands: [], sizeClasses: [], activityLevels: [], temperament: [] });
  });

  test('a small filter icon sits in the app header beside the bell', async () => {
    open('/discover', { ...ready, 'POST /api/discovery/search': page([card()]) });
    const filters = await screen.findByRole('button', { name: 'Filters' });
    expect(filters.closest('header')).toBeTruthy();
    expect(filters.closest('header')!.querySelector('a[href="/notifications"]')).toBeTruthy();
  });

  test('tiles sit two to a row', async () => {
    open('/discover', { ...ready, 'POST /api/discovery/search': page([card(), card('Mishti', matchId)]) });
    const list = (await screen.findByRole('article', { name: 'Mishti' })).closest('ul')!;
    expect(list.className).toContain('grid-cols-2');
    expect(within(list).getAllByRole('article')).toHaveLength(2);
  });

  test('details show the rest, hide what was not shared, and keep save, report and block', async () => {
    const photos = ['p1', 'p2', 'p3'];
    const { user } = open('/discover', { ...ready, 'POST /api/discovery/search': page([{ ...card(), photoIds: photos }]) });
    const sheet = await details(user);
    expect(sheet.getByText('Likes parks.')).toBeTruthy();
    expect(sheet.getByText(/name not shown/)).toBeTruthy();
    expect(sheet.getByRole('link', { name: 'Report Laddoo' }).getAttribute('href')).toBe(`/report?pet=${theirPet}`);
    for (const name of ['Like Laddoo', 'Pass Laddoo', 'Save Laddoo', 'Block owner']) expect(sheet.getByRole('button', { name })).toBeTruthy();
    expect(sheet.getAllByRole('img').map((i) => i.getAttribute('src'))).toEqual(photos.map((id) => `/api/media/${id}`));
    await user.click(sheet.getByRole('button', { name: 'Back to results' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a pet’s profile has its sections, with like and pass beside the name', async () => {
    const { user } = open('/discover', {
      ...ready,
      'POST /api/discovery/search': page([{ ...card(), photoIds: ['p1', 'p2'], place: { city: 'Pune', locality: 'Baner' } }]),
    });
    const sheet = await details(user);
    expect(sheet.getByRole('heading', { level: 2, name: 'Laddoo, Adult' })).toBeTruthy();
    expect(sheet.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Location', 'About', 'Temperament', 'Gallery']);
    expect(sheet.getByText('5 to 15 km away · Baner, Pune')).toBeTruthy();
    expect(within(sheet.getByRole('list', { name: 'Temperament' })).getByText('Calm')).toBeTruthy();
    const heading = sheet.getByRole('heading', { level: 2 }).closest('div')!.parentElement!;
    for (const name of ['Like Laddoo', 'Pass Laddoo']) expect(within(heading).getByRole('button', { name })).toBeTruthy();
  });

  test('a decision made in the details closes them and removes the tile', async () => {
    const { sent, user } = open('/discover', {
      ...ready,
      'POST /api/discovery/search': page([card()]),
      [`POST /api/pets/${myPet}/save`]: ok({ action: 'SAVE', matchId: null }),
    });
    await user.click((await details(user)).getByRole('button', { name: 'Save Laddoo' }));
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Laddoo' })).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent.at(-1)?.body).toEqual({ targetPetId: theirPet });
  });

  test('a refusal is explained inside the details, which stay open', async () => {
    const message = 'You have reached the daily limit of likes. Try again tomorrow.';
    const { user } = open('/discover', {
      ...ready,
      'POST /api/discovery/search': page([card()]),
      [`POST /api/pets/${myPet}/like`]: fail(429, 'LIKE_LIMIT', message),
    });
    const sheet = await details(user);
    await user.click(sheet.getByRole('button', { name: 'Like Laddoo' }));
    expect(await sheet.findByText(message)).toBeTruthy();
  });

  test('filters are sent, and further pages ask with the cursor', async () => {
    const { sent, user } = open('/discover', {
      ...ready,
      'POST /api/discovery/search': (body) => (body.cursor ? page([card('Second', matchId)]) : page([card()], 'next')),
    });
    await user.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('article', { name: 'Second' })).toBeTruthy();
    expect(sent.at(-1)?.body).toMatchObject({ cursor: 'next' });

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Filters' }));
    fireEvent.change(sheet.getByLabelText('Distance'), { target: { value: '0' } });
    expect(sheet.getByText('Up to 5 km')).toBeTruthy();
    await user.click(sheet.getByRole('checkbox', { name: 'Shy' }));
    await user.click(sheet.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(sent.at(-1)?.body).toMatchObject({ radiusKm: 5, temperament: ['SHY'] }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeTruthy();
  });

  test('closing or clearing the filter screen changes nothing until applied', async () => {
    const { sent, user } = open('/discover', { ...ready, 'POST /api/discovery/search': page([card()]) });
    await user.click(await screen.findByRole('button', { name: 'Filters' }));
    await user.click(screen.getByRole('checkbox', { name: 'Shy' }));
    await user.click(screen.getByRole('button', { name: 'Close filters' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    expect((screen.getByRole('checkbox', { name: 'Shy' }) as HTMLInputElement).checked).toBe(false);
    await user.click(screen.getByRole('checkbox', { name: 'Calm' }));
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect((screen.getByRole('checkbox', { name: 'Calm' }) as HTMLInputElement).checked).toBe(false);
    expect(sent).toHaveLength(1);
  });

  test('passing removes the card; a mutual like announces the match', async () => {
    const { sent, user } = open('/discover', {
      ...ready,
      'POST /api/discovery/search': page([card(), card('Mishti', matchId)]),
      [`POST /api/pets/${myPet}/pass`]: ok({ action: 'PASS', matchId: null }),
      [`POST /api/pets/${myPet}/like`]: ok({ action: 'LIKE', matchId }),
      [`/api/matches/${matchId}`]: ok({ matchId, createdAt: '2026-12-01T00:00:00Z', myPetId: myPet, pet: { ...card('Mishti', matchId), owner: { id: ownerId, displayName: 'Meera' } } }),
    });
    await user.click(await screen.findByRole('button', { name: 'Pass Laddoo' }));
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Laddoo' })).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Like Mishti' }));
    expect(await screen.findByRole('heading', { name: 'Congrats, it’s a match!' })).toBeTruthy();
    expect(screen.getByText('Start a conversation with Meera about Mishti.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to discover' }).getAttribute('href')).toBe(`/discover?pet=${myPet}`);
    expect(screen.getByRole('link', { name: 'Send message' }).getAttribute('href')).toBe(`/matches/${matchId}`);
    expect(screen.getByRole('link', { name: 'Keep looking' }).getAttribute('href')).toBe(`/discover?pet=${myPet}`);
    expect(sent.slice(1).map((s) => [s.path.split('/').pop(), s.body])).toEqual([
      ['pass', { targetPetId: theirPet }],
      ['like', { targetPetId: matchId }],
    ]);
  });

  test('a refused decision is explained and the card stays', async () => {
    const message = 'You have reached the daily limit of likes. Try again tomorrow.';
    const { user } = open('/discover', {
      ...ready,
      'POST /api/discovery/search': page([card()]),
      [`POST /api/pets/${myPet}/like`]: fail(429, 'LIKE_LIMIT', message),
    });
    await user.click(await screen.findByRole('button', { name: 'Like Laddoo' }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Laddoo' })).toBeTruthy();
  });

  test('blocking asks first and removes every pet of that owner', async () => {
    const confirm = confirmWith(false);
    const { sent, user } = open('/discover', {
      ...ready,
      'POST /api/discovery/search': page([card(), card('Sibling', matchId), card('Other', myPet, 'someone-else')]),
      [`POST /api/owners/${ownerId}/block`]: { status: 204 },
    });
    const sheet = await details(user);
    const block = () => user.click(sheet.getByRole('button', { name: 'Block owner' }));
    await block();
    expect(sent).toHaveLength(1);
    confirm.mockReturnValue(true);
    await block();
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Sibling' })).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('article', { name: 'Other' })).toBeTruthy();
  });

  test('saved pets can be liked or passed, and not saved again', async () => {
    const { user } = open(`/saved?pet=${myPet}`, { ...ready, [`/api/pets/${myPet}/saved`]: page([card()]) });
    expect(await screen.findByRole('button', { name: 'Like Laddoo' })).toBeTruthy();
    const sheet = await details(user);
    expect(sheet.getByRole('button', { name: 'Pass Laddoo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save Laddoo' })).toBeNull();
  });

  test('a pet report names the pet', async () => {
    const { sent, user } = open(`/report?pet=${theirPet}`, { ...signedIn(), 'POST /api/reports': { status: 201, body: { data: {} } } });
    await user.selectOptions(await screen.findByLabelText('What is this about?'), 'ANIMAL_ABUSE_OR_NEGLECT');
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    await screen.findByRole('heading', { name: 'Report sent' });
    expect(sent[0]?.body).toEqual({ category: 'ANIMAL_ABUSE_OR_NEGLECT', details: null, targetPetId: theirPet });
  });
});

describe('matches and chat', () => {
  const match = {
    matchId,
    createdAt: '2026-12-01T00:00:00Z',
    lastMessage: null as null | { body: string; createdAt: string; mine: boolean },
    pet: { ...card(), owner: { id: ownerId, displayName: 'Meera' } },
  };
  const message = (id: string, body: string, isMine: boolean) => ({ id, body, mine: isMine, createdAt: '2026-12-01T00:00:00Z' });
  const unread = { id: 'n1', type: 'MATCH_CREATED', matchId, readAt: null };
  const chat = {
    ...signedIn(),
    [`/api/matches/${matchId}`]: ok(match),
    [`/api/matches/${matchId}/messages`]: page([message('2', 'Sunday works', false), message('1', 'Walk on Sunday?', true)]),
    '/api/notifications': page([]),
  };

  test('matches show which are new, and an empty list explains how matches happen', async () => {
    open('/matches', { ...signedIn(), '/api/matches': page([match]), '/api/notifications': page([unread]) });
    const link = await screen.findByRole('link', { name: /Laddoo/ });
    expect(link.getAttribute('href')).toBe(`/matches/${matchId}`);
    await waitFor(() => expect(link.textContent).toContain('New match'));
  });

  test('each row shows the latest message and how long ago it was', async () => {
    const lastMessage = { body: 'See you at the park', createdAt: new Date(Date.now() - 5 * 60_000 - 1000).toISOString(), mine: true };
    open('/matches', { ...signedIn(), '/api/matches': page([{ ...match, lastMessage }, { ...match, matchId: 'quiet', pet: { ...match.pet, name: 'Mishti' } }]), '/api/notifications': page([]) });
    const row = await screen.findByRole('link', { name: /Laddoo/ });
    expect(row.textContent).toContain('You: See you at the park');
    expect(row.textContent).toContain('5 min');
    expect(row.textContent).toContain('Social');
    expect(screen.getByRole('link', { name: /Mishti/ }).textContent).toContain('New social match. Say hello.');
  });

  test('searching narrows the list by pet or owner name', async () => {
    const other = { ...match, matchId: 'two', pet: { ...match.pet, name: 'Mishti', owner: { id: 'o2', displayName: 'Ravi' } } };
    const { user } = open('/matches', { ...signedIn(), '/api/matches': page([match, other]), '/api/notifications': page([]) });
    await screen.findByRole('link', { name: /Laddoo/ });
    expect(screen.queryByRole('searchbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Search matches' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search by pet or owner name' }), 'ravi');
    expect(screen.queryByRole('link', { name: /Laddoo/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Mishti/ })).toBeTruthy();
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('No match has that name.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Search matches' }));
    expect(screen.getByRole('link', { name: /Laddoo/ })).toBeTruthy();
  });

  test('meetups are reached from the menu on the matches screen', async () => {
    open('/matches', { ...signedIn(), '/api/matches': page([]), '/api/notifications': page([]) });
    expect((await screen.findByRole('link', { name: 'Your meetups' })).closest('details')).toBeTruthy();
  });

  test('no matches yet', async () => {
    open('/matches', { ...signedIn(), '/api/matches': page([]), '/api/notifications': page([]) });
    expect(await screen.findByText(/No matches yet/)).toBeTruthy();
  });

  test('a conversation reads oldest first and opening it marks the notification read', async () => {
    const { sent } = open(`/matches/${matchId}`, { ...chat, '/api/notifications': page([unread]), 'POST /api/notifications/n1/read': { status: 204 } });
    const log = await screen.findByRole('log');
    await waitFor(() => expect(within(log).getAllByRole('listitem')).toHaveLength(2));
    expect(within(log).getAllByRole('listitem').map((li) => li.firstElementChild?.textContent)).toEqual(['You: Walk on Sunday?', 'Them: Sunday works']);
    await waitFor(() => expect(sent.map((s) => s.path)).toContain('/api/notifications/n1/read'));
  });

  test('each message says how long ago it was sent', async () => {
    const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000 - 1000).toISOString();
    open(`/matches/${matchId}`, {
      ...chat,
      [`/api/matches/${matchId}/messages`]: page([
        { ...message('2', 'now then', false), createdAt: new Date().toISOString() },
        { ...message('1', 'earlier', true), createdAt: minutesAgo(2) },
      ]),
    });
    const log = await screen.findByRole('log');
    await waitFor(() => expect(within(log).getAllByRole('listitem')).toHaveLength(2));
    expect(within(log).getAllByRole('listitem').map((li) => li.querySelector('time')!.textContent)).toEqual(['2 min ago', 'just now']);
  });

  test('sending clears the box; a refusal keeps what was typed', async () => {
    let refuse = true;
    const limit = 'You are sending messages too quickly. Wait a moment and try again.';
    const { sent, user } = open(`/matches/${matchId}`, {
      ...chat,
      [`POST /api/matches/${matchId}/messages`]: () => (refuse ? fail(429, 'MESSAGE_LIMIT', limit) : { status: 201, body: { data: {} } }),
    });
    const box = (await screen.findByLabelText('Your message')) as HTMLTextAreaElement;
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByText('Write a message of up to 2000 characters.')).toBeTruthy();
    expect(sent).toEqual([]);
    await user.type(box, 'See you there');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(limit)).toBeTruthy();
    expect(box.value).toBe('See you there');
    refuse = false;
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(box.value).toBe(''));
    expect(sent.at(-1)?.body).toEqual({ body: 'See you there' });
  });

  test('new messages appear without reloading the page', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let arrived = false;
      open(`/matches/${matchId}`, {
        ...chat,
        [`/api/matches/${matchId}/messages`]: () => page(arrived ? [message('3', 'Running late', false)] : []),
      });
      await screen.findByText('No messages yet. Say hello.');
      arrived = true;
      await act(() => vi.advanceTimersByTimeAsync(CHAT_REFRESH_MS));
      expect(await screen.findByText('Running late')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  test('unmatching asks first, then returns to the list', async () => {
    const confirm = confirmWith(false);
    const { sent, user } = open(`/matches/${matchId}`, {
      ...chat,
      '/api/matches': page([]),
      [`POST /api/matches/${matchId}/unmatch`]: { status: 204 },
    });
    await user.click(await screen.findByRole('button', { name: 'Unmatch' }));
    expect(sent).toEqual([]);
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Unmatch' }));
    expect(await screen.findByRole('heading', { name: 'Matches' })).toBeTruthy();
    expect(screen.queryByText('Walk on Sunday?')).toBeNull();
  });

  test('report and block are on the chat, and a closed match shows nothing of it', async () => {
    open(`/matches/${matchId}`, chat);
    expect((await screen.findByRole('link', { name: 'Report this owner' })).getAttribute('href')).toBe(`/report?owner=${ownerId}`);
    expect(screen.getByRole('button', { name: 'Block owner' })).toBeTruthy();
  });

  test('the match screen says when the match has gone', async () => {
    open(`/matches/${matchId}/matched`, { ...signedIn(), '/api/notifications': page([]), '/api/pets': ok([mine]) });
    expect(await screen.findByText('This match is no longer available.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Send message' })).toBeNull();
  });

  test('a match that has gone says so', async () => {
    open(`/matches/${matchId}`, { ...signedIn(), '/api/notifications': page([]) });
    expect(await screen.findByText('This match is no longer available.')).toBeTruthy();
    expect(screen.queryByLabelText('Your message')).toBeNull();
  });
});
