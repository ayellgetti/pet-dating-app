import { SAFETY_CHECKLIST } from '@pet/types';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fail, ok, open, signedIn } from './helpers';

const OTHER = '22222222-2222-4222-8222-222222222222';
const MATCH = '33333333-3333-4333-8333-333333333333';
const PLACE = '44444444-4444-4444-8444-444444444444';
const ID = '55555555-5555-4555-8555-555555555555';
const READ = 'I have read the safety checklist';

const meetup = (changes: Record<string, unknown> = {}) => ({
  id: ID,
  matchId: MATCH,
  status: 'PROPOSED',
  version: 2,
  startsAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  place: { city: 'Pune', locality: 'Baner' },
  placeType: 'DOG_PARK',
  proposedByMe: false,
  awaitingMe: true,
  past: false,
  pet: { petId: '66666666-6666-4666-8666-666666666666', name: 'Bruno' },
  otherOwnerId: OTHER,
  feedbackGiven: false,
  ...changes,
});
const places = ok([{ id: PLACE, city: 'Pune', name: 'Baner', isCityWide: false, source: 'test' }]);
const listed = (...items: unknown[]) => ({ '/api/meetups': ok(items, { nextCursor: null }), '/api/localities': places });

/** A local time a few days ahead, as the datetime-local input holds it. */
const soon = () => {
  const d = new Date(Date.now() + 3 * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T17:30`;
};
const fill = (label: string, value: string) => {
  const input = screen.getByLabelText(label) as HTMLInputElement;
  input.value = value;
};

describe('meetups', () => {
  it('says when there are none', async () => {
    open('/meetups', { ...signedIn(), ...listed() });
    expect(await screen.findByText(/No meetups yet/)).toBeTruthy();
  });

  it('accepts only after the safety checklist is confirmed', async () => {
    const { sent, user } = open('/meetups', {
      ...signedIn(),
      ...listed(meetup()),
      [`PATCH /api/meetups/${ID}/respond`]: ok(meetup({ status: 'CONFIRMED' })),
    });
    expect(await screen.findByText('Waiting for your answer')).toBeTruthy();
    expect(screen.getByText(SAFETY_CHECKLIST.items[0])).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(await screen.findByText('Confirm that you have read the safety checklist.')).toBeTruthy();
    expect(sent).toEqual([]);
    await user.click(screen.getByLabelText(READ));
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(sent[0]?.body).toEqual({ version: 2, accept: true, acknowledgeSafety: true }));
  });

  it('declines without the checklist', async () => {
    const { sent, user } = open('/meetups', {
      ...signedIn(),
      ...listed(meetup()),
      [`PATCH /api/meetups/${ID}/respond`]: ok(meetup({ status: 'DECLINED' })),
    });
    await user.click(await screen.findByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(sent[0]?.body).toEqual({ version: 2, accept: false }));
  });

  it('explains a changed plan and reads it again', async () => {
    let plan = meetup();
    const { user } = open('/meetups', {
      ...signedIn(),
      ...listed(),
      '/api/meetups': () => ok([plan], { nextCursor: null }),
      [`PATCH /api/meetups/${ID}/respond`]: () => {
        plan = meetup({ version: 3, status: 'CANCELLED', awaitingMe: false });
        return fail(409, 'MEETUP_CHANGED', 'This plan has changed.');
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Decline' }));
    expect(await screen.findByText('Cancelled. Do not go.')).toBeTruthy();
  });

  it('shows a cancelled plan as off, with nothing left to do but report', async () => {
    open('/meetups', { ...signedIn(), ...listed(meetup({ status: 'CANCELLED', matchId: null, pet: null, awaitingMe: false })) });
    expect(await screen.findByText('Cancelled. Do not go.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Accept|Cancel meetup|Change time/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Chat about/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Report a safety concern' }).getAttribute('href')).toBe(
      `/report?owner=${OTHER}&category=UNSAFE_MEETUP`,
    );
  });

  it('lets an unverified account cancel, after asking, but not answer', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { sent, user } = open('/meetups', {
      ...signedIn({ status: 'PENDING_VERIFICATION' }),
      ...listed(meetup()),
      [`PATCH /api/meetups/${ID}/cancel`]: ok(meetup({ status: 'CANCELLED' })),
    });
    const cancel = await screen.findByRole('button', { name: 'Cancel meetup' });
    expect(screen.queryByRole('button', { name: /Accept|Change time/ })).toBeNull();
    await user.click(cancel);
    expect(sent).toEqual([]);
    confirm.mockReturnValue(true);
    await user.click(cancel);
    await waitFor(() => expect(sent[0]?.path).toBe(`/api/meetups/${ID}/cancel`));
  });

  it('proposes a plan as an instant, in the owner area, with the checklist confirmed', async () => {
    const { sent, user } = open(`/matches/${MATCH}/meetup`, {
      ...signedIn({ localityId: PLACE }),
      ...listed(),
      [`POST /api/matches/${MATCH}/meetups`]: ok(meetup({ proposedByMe: true, awaitingMe: false })),
    });
    const send = await screen.findByRole('button', { name: 'Propose meetup' });
    expect((screen.getByLabelText('Area') as HTMLSelectElement).value).toBe(PLACE);
    await user.click(send);
    expect(await screen.findByText('Choose a kind of place.')).toBeTruthy();
    expect(sent).toEqual([]);
    const when = soon();
    fill('Date and time', when);
    await user.selectOptions(screen.getByLabelText('Kind of public place'), 'DOG_PARK');
    await user.click(screen.getByLabelText(READ));
    await user.click(send);
    expect(await screen.findByRole('heading', { name: 'Meetups' })).toBeTruthy();
    expect(sent[0]?.body).toEqual({
      startsAt: new Date(when).toISOString(),
      localityId: PLACE,
      placeType: 'DOG_PARK',
      acknowledgeSafety: true,
    });
  });

  it('proposes new terms against the version on screen', async () => {
    const { sent, user } = open('/meetups', {
      ...signedIn(),
      ...listed(meetup({ proposedByMe: true, awaitingMe: false })),
      [`PATCH /api/meetups/${ID}/reschedule`]: ok(meetup()),
    });
    await user.click(await screen.findByRole('button', { name: 'Change time or place' }));
    await screen.findByLabelText('Area');
    fill('Date and time', soon());
    await user.selectOptions(screen.getByLabelText('Area'), PLACE);
    await user.selectOptions(screen.getByLabelText('Kind of public place'), 'PUBLIC_PARK');
    await user.click(screen.getByLabelText(READ));
    await user.click(screen.getByRole('button', { name: 'Propose new plan' }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ version: 2, placeType: 'PUBLIC_PARK' }));
  });

  it('takes private feedback and points an unsafe one to the moderators', async () => {
    const { sent, user } = open('/meetups', {
      ...signedIn(),
      ...listed(meetup({ status: 'CONFIRMED', past: true, awaitingMe: false })),
      [`POST /api/meetups/${ID}/feedback`]: { status: 204 },
    });
    await user.selectOptions(await screen.findByLabelText('What happened?'), 'MET');
    await user.selectOptions(screen.getByLabelText('Did you feel safe?'), 'no');
    await user.click(screen.getByRole('button', { name: 'Send private feedback' }));
    expect(await screen.findByRole('link', { name: 'report it to the moderators' })).toBeTruthy();
    expect(sent[0]?.body).toEqual({ outcome: 'MET', feltSafe: false });
  });

  it('preselects the report category from a meetup', async () => {
    open(`/report?owner=${OTHER}&category=UNSAFE_MEETUP`, signedIn());
    const category = (await screen.findByLabelText('What is this about?')) as HTMLSelectElement;
    expect(category.value).toBe('UNSAFE_MEETUP');
  });

  it.each([
    ['offers to plan one', [], 'Plan a meetup'],
    ['shows the plan coming up', [meetup()], 'View meetup'],
  ])('in a chat %s', async (_name, items, link) => {
    open(`/matches/${MATCH}`, { ...signedIn(), [`/api/meetups?matchId=${MATCH}`]: ok(items, { nextCursor: null }) });
    expect(await screen.findByRole('link', { name: link })).toBeTruthy();
  });
});
