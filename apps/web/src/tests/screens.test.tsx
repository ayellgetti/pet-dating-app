import { createQueryClient, setSession } from '@pet/client';
import { BREEDING_NOTICE, DISCOVERY_NOTICE } from '@pet/types';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { fail, ok, open, owner, signedIn } from './helpers';

const petId = '22222222-2222-4222-8222-222222222222';
const otherId = '33333333-3333-4333-8333-333333333333';
const pet = {
  id: petId,
  name: 'Biscuit',
  species: 'DOG',
  breedStatus: 'MIXED',
  breed: null,
  sex: null,
  ageBand: null,
  dateOfBirth: null,
  sizeClass: 'SMALL',
  activityLevel: null,
  temperament: ['CALM'],
  bio: null,
  status: 'HIDDEN',
  intents: [] as { intent: string; discoveryEnabled: boolean; noticeVersion?: string }[],
  photos: [] as { id: string; moderationStatus: string }[],
};
const petRoutes = (changes: Partial<typeof pet> = {}) => ({ ...signedIn(), [`/api/pets/${petId}`]: ok({ ...pet, ...changes }), '/api/pets': ok([pet]) });
const card = (name: RegExp) => within(screen.getByRole('region', { name }));
const confirmWith = (answer: boolean) => vi.spyOn(window, 'confirm').mockReturnValue(answer);

describe('profile', () => {
  const places = [
    { id: otherId, city: 'Pune', name: 'Pune', isCityWide: true, source: 'GeoNames (CC BY 4.0)' },
    { id: petId, city: 'Pune', name: 'Baner', isCityWide: false, source: 'GeoNames (CC BY 4.0)' },
  ];

  test('saving sends trimmed fields and the chosen place, with the data credit shown', async () => {
    const { sent, user } = open('/profile/edit', { ...signedIn({ bio: 'old' }), '/api/localities': ok(places), 'PATCH /api/me': ok(owner) });
    await user.selectOptions(await screen.findByLabelText('Where are you? (optional)'), 'Pune: Baner');
    expect(screen.getByRole('option', { name: 'Pune (whole city)' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'GeoNames' }).getAttribute('href')).toBe('https://www.geonames.org');
    await user.clear(screen.getByLabelText('About you (optional)'));
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Profile saved.')).toBeTruthy();
    expect(sent).toEqual([{ method: 'PATCH', path: '/api/me', body: { displayName: 'Asha', bio: null, localityId: petId } }]);
  });

  test('if places cannot be loaded, saving leaves the chosen one alone', async () => {
    const location = { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', locality: 'Baner' };
    const { sent, user } = open('/profile/edit', { ...signedIn({ localityId: petId, location }), 'PATCH /api/me': ok(owner) });
    expect(await screen.findByText(/We could not load the list of places/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    await screen.findByText('Profile saved.');
    expect(sent[0]?.body).toEqual({ displayName: 'Asha', bio: null });
  });

  test('a retired place stays selected, and an empty list says so', async () => {
    const location = { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', locality: 'Old Area' };
    open('/profile/edit', { ...signedIn({ localityId: petId, location }), '/api/localities': ok([]) });
    const select = (await screen.findByLabelText('Where are you? (optional)')) as HTMLSelectElement;
    expect(select.value).toBe(petId);
    expect(screen.getByRole('option', { name: 'Pune: Old Area (no longer offered)' })).toBeTruthy();
  });

  test('with no places at all the form says so', async () => {
    open('/profile/edit', { ...signedIn(), '/api/localities': ok([]) });
    expect(await screen.findByText('No places are available to choose yet.')).toBeTruthy();
  });

  test('the daily change limit is explained', async () => {
    const message = 'You can change your location 3 times in 24 hours. Try again later.';
    const { user } = open('/profile/edit', { ...signedIn(), '/api/localities': ok(places), 'PATCH /api/me': fail(429, 'LOCATION_CHANGE_LIMIT', message) });
    await user.selectOptions(await screen.findByLabelText('Where are you? (optional)'), 'Pune: Baner');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText(message)).toBeTruthy();
  });

  test('public display and marketing start unticked and are saved only when the owner ticks them', async () => {
    const { sent, user } = open('/profile/edit', { ...signedIn(), 'PATCH /api/me': ok(owner) });
    const visible = (await screen.findByRole('checkbox', { name: /Show my profile/ })) as HTMLInputElement;
    expect(visible.checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: /product news/ }) as HTMLInputElement).checked).toBe(false);
    await user.click(visible);
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    await screen.findByText('Settings saved.');
    expect(sent[0]?.body).toMatchObject({ profileVisible: true, showLocation: false, marketingEmails: false, notifyMatches: true });
  });

  test('an unverified owner sees why editing is off', async () => {
    open('/profile/edit', signedIn({ status: 'PENDING_VERIFICATION', emailVerified: false }));
    expect(await screen.findByText(/Verify your email to make changes/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save profile' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText('Your name').closest('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
    expect((screen.getByLabelText('Change profile photo') as HTMLInputElement).disabled).toBe(true);
  });
  test('the email is shown but cannot be changed here', async () => {
    open('/profile/edit', signedIn());
    const email = (await screen.findByLabelText('Email')) as HTMLInputElement;
    expect([email.value, email.readOnly]).toEqual([owner.email, true]);
    expect(screen.getByRole('link', { name: 'Back to profile' }).getAttribute('href')).toBe('/profile');
  });

  test('a new profile photo is uploaded from the camera button, and shows its review state', async () => {
    const { sent } = open('/profile/edit', {
      ...signedIn({ avatar: { id: otherId, moderationStatus: 'PENDING' } }),
      'POST /api/me/avatar': { status: 201, body: { data: {} } },
    });
    const input = await screen.findByLabelText('Change profile photo');
    expect(screen.getByRole('img', { name: 'Your profile photo' }).getAttribute('src')).toBe(`/api/media/${otherId}`);
    expect(screen.getByText(/Waiting for review/)).toBeTruthy();
    const file = new File(['abc'], 'me.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText(/A moderator will review it/)).toBeTruthy();
    expect(sent[0]?.body).toBe(file);
  });
});

describe('profile view', () => {
  const location = { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', locality: 'Baner' };
  const withPhotos = { ...pet, photos: [{ id: otherId, moderationStatus: 'APPROVED' }] };

  test('shows who you are, what others see, and the way to edit', async () => {
    open('/profile', { ...signedIn({ bio: 'Walks daily.', location }), '/api/pets': ok([]) });
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Edit' }).getAttribute('href')).toBe('/profile/edit');
    expect(screen.getAllByText('Asha').length).toBeGreaterThan(0);
    expect(screen.getByText('Baner, Pune')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'About' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Walks daily.')).toBeTruthy();
    expect(screen.getByText(/Your profile is hidden/)).toBeTruthy();
    expect(screen.queryByLabelText('Your name')).toBeNull();
  });

  test('the gallery shows your pets’ photos, each leading to its pet', async () => {
    const { user } = open('/profile', { ...signedIn(), '/api/pets': ok([withPhotos]) });
    await user.click(await screen.findByRole('button', { name: 'Gallery' }));
    const photo = await screen.findByRole('img', { name: 'Photo of Biscuit' });
    expect(photo.closest('a')!.getAttribute('href')).toBe(`/pets/${petId}`);
  });

  test('an empty gallery says where to add photos', async () => {
    const { user } = open('/profile', { ...signedIn(), '/api/pets': ok([pet]) });
    await user.click(await screen.findByRole('button', { name: 'Gallery' }));
    expect(await screen.findByRole('link', { name: 'your pets' })).toBeTruthy();
  });
});

describe('photos', () => {
  test('a wrong type or an oversized file is refused before sending; a good one is sent as is', async () => {
    const { sent } = open(`/pets/${petId}`, { ...petRoutes(), [`POST /api/pets/${petId}/media`]: { status: 201, body: { data: {} } } });
    const input = await screen.findByLabelText(/Add a photo/);
    const choose = (file: File) => fireEvent.change(input, { target: { files: [file] } });

    choose(new File(['x'], 'a.gif', { type: 'image/gif' }));
    expect(await screen.findByText(/Choose a JPEG, PNG or WebP image/)).toBeTruthy();
    choose(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText(/smaller than 5 MB/)).toBeTruthy();
    expect(sent).toEqual([]);

    const good = new File(['abc'], 'dog.jpg', { type: 'image/jpeg' });
    choose(good);
    expect(await screen.findByText(/A moderator will review it/)).toBeTruthy();
    expect(sent[0]?.body).toBe(good);
  });

  test('review state is shown, and removing asks first', async () => {
    const confirm = confirmWith(false);
    const { sent, user } = open(`/pets/${petId}`, petRoutes({ photos: [{ id: otherId, moderationStatus: 'PENDING' }] }));
    expect(await screen.findByRole('img', { name: 'Photo of Biscuit 1' })).toBeTruthy();
    expect(screen.getByText(/Waiting for review/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Remove photo of biscuit 1' }));
    expect(confirm).toHaveBeenCalled();
    expect(sent).toEqual([]);
  });
});

describe('pets', () => {
  test('an empty list says so', async () => {
    open('/pets', { ...signedIn(), '/api/pets': ok([]) });
    expect(await screen.findByText('You have not added a pet yet.')).toBeTruthy();
  });

  test('fields follow the species, and hidden ones are not sent', async () => {
    const { sent, user } = open('/pets/new', { ...signedIn(), 'POST /api/pets': { status: 201, body: { data: pet } } });
    await user.selectOptions(await screen.findByLabelText('Size (optional)'), 'SMALL');
    await user.selectOptions(screen.getByLabelText('Species'), 'FISH');
    expect(screen.queryByLabelText('Size (optional)')).toBeNull();
    await user.type(screen.getByLabelText("Pet's name"), 'Blue');
    await user.click(screen.getByRole('checkbox', { name: 'Calm' }));
    await user.click(screen.getByRole('button', { name: 'Add pet' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.body).toEqual({
      species: 'FISH',
      name: 'Blue',
      breedStatus: 'UNKNOWN',
      breed: null,
      sex: null,
      ageBand: null,
      dateOfBirth: null,
      temperament: ['CALM'],
      bio: null,
    });
  });

  test('social and breeding are separate, and breeding needs the notice', async () => {
    const { sent, user } = open(`/pets/${petId}`, {
      ...petRoutes(),
      [`PUT /api/pets/${petId}/intents/SOCIAL`]: ok({ ...pet, intents: [{ intent: 'SOCIAL', discoveryEnabled: true, noticeVersion: DISCOVERY_NOTICE.version }] }),
      [`PUT /api/pets/${petId}/intents/BREEDING`]: ok({ ...pet, intents: [{ intent: 'BREEDING', discoveryEnabled: false }] }),
    });
    await screen.findByRole('heading', { name: 'Biscuit' });
    expect(card(/Breeding/).getByText(BREEDING_NOTICE.text, { exact: false })).toBeTruthy();
    await user.click(card(/Breeding/).getByRole('button', { name: 'Record breeding interest' }));
    expect(screen.getByText('Confirm that you have read the notice.')).toBeTruthy();
    expect(sent).toEqual([]);

    await user.click(card(/Social/).getByRole('button', { name: 'Offer for social discovery' }));
    expect(card(/Social/).getByText('Confirm that you have read the notice.')).toBeTruthy();
    expect(sent).toEqual([]);
    expect(card(/Social/).getByText(DISCOVERY_NOTICE.text, { exact: false })).toBeTruthy();
    await user.click(card(/Social/).getByRole('checkbox', { name: /I understand/ }));
    await user.click(card(/Social/).getByRole('button', { name: 'Offer for social discovery' }));
    await card(/Social/).findByRole('button', { name: 'Turn social discovery off' });
    await user.click(card(/Breeding/).getByRole('checkbox', { name: 'I have read this notice' }));
    await user.click(card(/Breeding/).getByRole('button', { name: 'Record breeding interest' }));
    expect(await screen.findByText(/Review required/)).toBeTruthy();
    expect(sent.map((s) => [s.path.split('/').pop(), s.body])).toEqual([
      ['SOCIAL', { discoveryEnabled: true, acknowledgeDiscoveryNotice: true }],
      ['BREEDING', { acknowledgeNotice: true }],
    ]);
  });

  test('an outdated discovery notice asks to be confirmed again', async () => {
    open(`/pets/${petId}`, petRoutes({ intents: [{ intent: 'SOCIAL', discoveryEnabled: true, noticeVersion: 'old' }] }));
    expect(await screen.findByText(/discovery notice has changed/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Offer for social discovery' })).toBeTruthy();
  });

  test('deleting asks first and sends nothing when declined', async () => {
    const confirm = confirmWith(false);
    const { sent, user } = open(`/pets/${petId}`, { ...petRoutes(), [`DELETE /api/pets/${petId}`]: { status: 204 } });
    await user.click(await screen.findByRole('button', { name: 'Delete Biscuit' }));
    expect(sent).toEqual([]);
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Delete Biscuit' }));
    expect(await screen.findByRole('heading', { name: 'My pets' })).toBeTruthy();
    expect(sent.map((s) => s.method)).toEqual(['DELETE']);
  });

  test("someone else's pet reads as not found", async () => {
    open(`/pets/${otherId}`, signedIn());
    expect((await screen.findByRole('alert')).textContent).toContain('Not found.');
  });
});

describe('safety', () => {
  const profile = { id: otherId, displayName: 'Ravi', bio: 'Two cats.' };

  test('an owner profile offers report and block, and blocking asks first', async () => {
    const confirm = confirmWith(false);
    const { sent, user } = open(`/owners/${otherId}`, {
      ...signedIn(),
      [`/api/owners/${otherId}/public`]: ok(profile),
      [`POST /api/owners/${otherId}/block`]: { status: 204 },
    });
    expect(await screen.findByText('Two cats.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Report this owner' }).getAttribute('href')).toBe(`/report?owner=${otherId}`);
    await user.click(screen.getByRole('button', { name: 'Block this owner' }));
    expect(sent).toEqual([]);
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Block this owner' }));
    expect(await screen.findByRole('heading', { name: 'Owner blocked' })).toBeTruthy();
    expect(screen.queryByText('Two cats.')).toBeNull();
  });

  test('a report carries the category and the owner it is about', async () => {
    const { sent, user } = open(`/report?owner=${otherId}`, { ...signedIn(), 'POST /api/reports': { status: 201, body: { data: {} } } });
    await user.click(await screen.findByRole('button', { name: 'Send report' }));
    expect(screen.getByText('Choose what this is about.')).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('What is this about?'), 'HARASSMENT');
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByRole('heading', { name: 'Report sent' })).toBeTruthy();
    expect(sent[0]?.body).toEqual({ category: 'HARASSMENT', details: null, targetOwnerId: otherId });
  });

  test('blocked owners are listed across pages and can be unblocked; hidden names stay hidden', async () => {
    const { sent, user } = open('/safety', {
      ...signedIn(),
      '/api/me/blocks': ok([{ ownerId: otherId, displayName: null }], { nextCursor: otherId }),
      [`/api/me/blocks?cursor=${otherId}`]: ok([{ ownerId: petId, displayName: 'Meera' }], { nextCursor: null }),
      [`DELETE /api/owners/${petId}/block`]: { status: 204 },
    });
    expect(await screen.findByText('Hidden profile 33333333')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    const row = (await screen.findByText('Meera')).closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Unblock' }));
    await waitFor(() => expect(sent).toEqual([{ method: 'DELETE', path: `/api/owners/${petId}/block`, body: undefined }]));
  });

  test('deletion needs the password and a confirmation', async () => {
    const confirm = confirmWith(false);
    const requested = { ...owner, status: 'DELETION_REQUESTED', deletionRequestedAt: '2026-12-01T00:00:00Z' };
    const { sent, user } = open('/safety', { ...signedIn(), '/api/me/blocks': ok([], { nextCursor: null }), 'POST /api/me/deletion-request': ok(requested) });
    await user.click(await screen.findByRole('button', { name: 'Request deletion' }));
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Your password'), 'correct-horse-1');
    await user.click(screen.getByRole('button', { name: 'Request deletion' }));
    expect(sent).toEqual([]);
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Request deletion' }));
    expect(await screen.findByText(/Requested on/)).toBeTruthy();
  });

  test('changing who is signed in drops the previous person’s cached data', () => {
    const client = createQueryClient();
    client.setQueryData(['pets'], [pet]);
    client.setQueryData(['blocks'], []);
    setSession(client, null);
    expect(client.getQueryData(['pets'])).toBeUndefined();
    expect(client.getQueryData(['blocks'])).toBeUndefined();
    expect(client.getQueryData(['me'])).toBeNull();
  });

  test('a session that ends mid-use returns to sign in', async () => {
    const routes: Parameters<typeof open>[1] = { ...signedIn(), 'POST /api/reports': fail(401, 'UNAUTHENTICATED', 'Please sign in.') };
    const { user } = open('/report', routes);
    await user.selectOptions(await screen.findByLabelText('What is this about?'), 'OTHER');
    delete routes['/api/me'];
    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy();
  });
});
