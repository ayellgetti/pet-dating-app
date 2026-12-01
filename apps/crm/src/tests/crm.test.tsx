import { createQueryClient } from '@pet/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../App';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Reply = { status: number; body?: unknown };
const ok = (data: unknown, meta: unknown = { nextCursor: null }): Reply => ({ status: 200, body: { data, meta } });
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { error: { code, message } } });
const staff = (roles: string[]) => ok({ id: 'aaaaaaaa-1', email: 'mod@example.test', displayName: 'Mod', status: 'ACTIVE', roles });
const moderator = { '/api/me': staff(['MODERATOR']) };

const NOTICES = '/api/admin/notifications';
/** What was requested, apart from the header's notifications. */
const pageCalls = (calls: { url: string }[]) => calls.map((c) => c.url).filter((url) => url !== NOTICES);

/** Renders the app over a fake API. Returns every request made, in order. */
function open(path: string, routes: Record<string, Reply>) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url, ...(init.body ? { body: JSON.parse(init.body as string) } : {}) });
    const quiet = url === NOTICES ? ok({ waiting: { reports: 0, photos: 0, deletionRequests: null }, items: [] }) : undefined;
    const reply = routes[`${method} ${url}`] ?? routes[url] ?? quiet ?? fail(401, 'UNAUTHENTICATED', 'Please sign in.');
    return new Response(reply.status === 204 ? null : JSON.stringify(reply.body), { status: reply.status });
  });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const writes = () => calls.filter((c) => c.method !== 'GET');
  return { calls, writes, user: userEvent.setup() };
}

const reportId = 'bbbbbbbb-2222-4222-8222-222222222222';
const summary = {
  id: reportId,
  category: 'HARASSMENT',
  status: 'NEW',
  createdAt: '2026-12-01T00:00:00Z',
  reporterId: 'cccccccc-3',
  targetOwnerId: 'dddddddd-4',
  targetPetId: null,
};
const detail = {
  ...summary,
  details: 'Sent rude messages.',
  targetOwner: { id: 'dddddddd-4', status: 'ACTIVE', displayName: 'Ravi', bio: null },
  targetPet: null,
  actions: [],
};

describe('access', () => {
  test('a signed-out visitor is sent to sign in', async () => {
    open('/reports', {});
    expect(await screen.findByRole('heading', { name: 'Staff sign in' })).toBeTruthy();
  });

  test.each([[[]], [['SUPPORT']]])('an account with roles %j sees no queue and nothing is requested', async (roles) => {
    const { calls } = open('/reports', { '/api/me': staff(roles) });
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(calls.map((c) => c.url)).toEqual(['/api/me']);
  });

  test('the audit log is for administrators', async () => {
    open('/audit', moderator);
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Audit log' })).toBeNull();
  });

  test('a role removed mid-session takes the screens away', async () => {
    const routes: Record<string, Reply> = { ...moderator, '/api/admin/reports': ok([]) };
    const { user } = open('/reports', routes);
    await screen.findByText('No reports here.');
    routes['/api/me'] = staff([]);
    routes['/api/admin/reports'] = fail(403, 'FORBIDDEN', 'You do not have access to this.');
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeTruthy();
  });
});

describe('layout', () => {
  const queue = { '/api/admin/reports': ok([]) };
  const menu = () => within(screen.getByRole('navigation', { name: 'Main' }));
  const menuButton = () => screen.getByRole('button', { name: 'Menu' });
  const links = (group: string) =>
    within(menu().getByRole('list', { name: group }))
      .getAllByRole('link')
      .map((link) => link.textContent);

  test('an administrator sees grouped screens and who is signed in', async () => {
    open('/reports', { ...queue, '/api/me': staff(['ADMIN']) });
    await screen.findByText('No reports here.');
    expect(links('Manage')).toEqual(['Dashboard', 'Reports', 'Photos']);
    expect(links('Administration')).toEqual(['Deletion requests', 'Audit log']);
    expect(menu().getByRole('link', { name: 'Reports' }).getAttribute('aria-current')).toBe('page');
    const account = screen.getByRole('button', { name: /Account menu/ });
    expect(account.textContent).toContain('Mod');
    expect(account.textContent).toContain('Administrator');
  });

  test('a moderator has no dashboard and no administration group', async () => {
    open('/', { ...queue, ...moderator });
    // A moderator's start page is the queue.
    await screen.findByText('No reports here.');
    expect(links('Manage')).toEqual(['Reports', 'Photos']);
    expect(menu().queryByRole('list', { name: 'Administration' })).toBeNull();
    expect(screen.getByRole('button', { name: /Account menu/ }).textContent).toContain('Moderator');
  });

  test('the phone menu opens, and closes on Escape or after a choice', async () => {
    open('/reports', { ...queue, ...moderator, '/api/admin/media': ok([]) });
    await screen.findByText('No reports here.');
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(menuButton());
    expect(menuButton().getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(menuButton());
    fireEvent.click(menu().getByRole('link', { name: 'Photos' }));
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
  });

  test('breadcrumbs show where you are', async () => {
    open(`/reports/${reportId}`, { ...moderator, [`/api/admin/reports/${reportId}`]: ok(detail) });
    await screen.findByText('Sent rude messages.');
    const crumbs = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(crumbs.getByRole('link', { name: 'Reports' }).getAttribute('href')).toBe('/reports');
    expect(crumbs.getByText('Case').getAttribute('aria-current')).toBe('page');
  });

  test('the side menu can be narrowed, keeps its names, and remembers', async () => {
    localStorage.clear();
    const { user } = open('/reports', { ...queue, ...moderator });
    await user.click(await screen.findByRole('button', { name: 'Narrow the menu' }));
    expect(screen.getByRole('button', { name: 'Widen the menu' })).toBeTruthy();
    expect(menu().getByRole('link', { name: 'Photos' })).toBeTruthy();
    cleanup();
    open('/reports', { ...queue, ...moderator });
    expect(await screen.findByRole('button', { name: 'Widen the menu' })).toBeTruthy();
    localStorage.clear();
  });

  test('the sign-in screen has no menu', async () => {
    open('/login', {});
    await screen.findByRole('heading', { name: 'Staff sign in' });
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
  });

  test('the report queue is a table', async () => {
    open('/reports', { ...moderator, '/api/admin/reports': ok([summary]) });
    const row = (await screen.findByRole('link', { name: 'Harassment' })).closest('tr')!;
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Reason', 'Status', 'About', 'Filed', 'Reporter']);
    expect(row.textContent).toContain('New');
    expect(row.textContent).toContain('An owner');
    expect(row.textContent).toContain('cccccccc');
  });
});

describe('reports', () => {
  test('the queue lists cases, filters by status, and loads further pages', async () => {
    const { calls, user } = open('/reports', {
      ...moderator,
      '/api/admin/reports': ok([summary], { nextCursor: reportId }),
      [`/api/admin/reports?cursor=${reportId}`]: ok([{ ...summary, id: 'e', category: 'SPAM_OR_SOLICITATION' }]),
      '/api/admin/reports?status=CLOSED': ok([]),
    });
    expect(await screen.findByRole('link', { name: /Harassment/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('link', { name: /Spam or solicitation/ })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText('Show'), 'CLOSED');
    expect(await screen.findByText('No reports here.')).toBeTruthy();
    expect(calls.some((c) => c.url === '/api/admin/reports?status=CLOSED')).toBe(true);
  });

  test('only allowed next statuses are offered, a reason is required, and the change is sent', async () => {
    const routes: Record<string, Reply> = {
      ...moderator,
      [`/api/admin/reports/${reportId}`]: ok(detail),
      [`POST /api/admin/reports/${reportId}/status`]: ok({}),
    };
    const { writes, user } = open(`/reports/${reportId}`, routes);
    expect(await screen.findByText('Sent rude messages.')).toBeTruthy();
    const select = screen.getByLabelText('New status') as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(['TRIAGED']);
    await user.click(screen.getByRole('button', { name: 'Change status' }));
    expect(screen.getByText('Give a reason for this change.')).toBeTruthy();
    expect(writes()).toEqual([]);

    routes[`/api/admin/reports/${reportId}`] = ok({ ...detail, status: 'TRIAGED' });
    await user.type(screen.getByLabelText('Reason'), 'Looks credible');
    await user.click(screen.getByRole('button', { name: 'Change status' }));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Under review' })).toBeTruthy());
    expect(writes()[0]?.body).toEqual({ status: 'TRIAGED', reason: 'Looks credible', evidenceRef: null });
  });

  test('a case changed by someone else can be reloaded', async () => {
    const { calls, user } = open(`/reports/${reportId}`, {
      ...moderator,
      [`/api/admin/reports/${reportId}`]: ok(detail),
      [`POST /api/admin/reports/${reportId}/status`]: fail(409, 'STATUS_CONFLICT', 'Reload and try again.'),
    });
    await user.type(await screen.findByLabelText('Reason'), 'x');
    await user.click(screen.getByRole('button', { name: 'Change status' }));
    const views = () => calls.filter((c) => c.method === 'GET' && c.url.endsWith(reportId)).length;
    expect(views()).toBe(1);
    await user.click(await screen.findByRole('button', { name: 'Reload case' }));
    await waitFor(() => expect(views()).toBe(2));
  });
});

describe('deletion requests', () => {
  const admin = { '/api/me': staff(['ADMIN']) };
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000 - 60_000).toISOString();
  const request = (id: string, email: string, days: number, status = 'DELETION_REQUESTED') => ({ id, email, status, requestedAt: ago(days) });

  test('an administrator sees who is waiting, for how long, and that nothing is deleted here', async () => {
    const { writes, user } = open('/reports', {
      ...admin,
      '/api/admin/reports': ok([]),
      '/api/admin/deletion-requests': ok([request('1', 'ten@example.test', 10, 'SUSPENDED'), request('2', 'one@example.test', 1), request('3', 'new@example.test', 0)]),
    });
    await user.click(await screen.findByRole('link', { name: 'Deletion requests' }));
    const row = async (email: string) => (await screen.findByText(email)).closest('tr')!.textContent;
    expect(await row('ten@example.test')).toContain('10 days');
    expect(await row('ten@example.test')).toContain('Suspended');
    expect(await row('one@example.test')).toContain('1 day');
    expect(await row('new@example.test')).toContain('Less than a day');
    expect(screen.getByText(/Nothing is deleted from this screen/)).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  test('says when nobody is waiting', async () => {
    open('/deletion-requests', { ...admin, '/api/admin/deletion-requests': ok([]) });
    expect(await screen.findByText('Nobody is waiting to be deleted.')).toBeTruthy();
  });

  test('is for administrators: a moderator sees no link and nothing is requested', async () => {
    const { calls } = open('/deletion-requests', moderator);
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Deletion requests' })).toBeNull();
    expect(pageCalls(calls)).toEqual(['/api/me']);
  });
});

describe('evidence', () => {
  const path = `/api/admin/reports/${reportId}`;

  test('the case shows what was filed beside what is there now', async () => {
    const snapshot = { owner: { displayName: 'Ravi', bio: 'abusive words' }, pet: { name: 'Rex', breed: 'Mix', bio: 'puppies for sale' } };
    open(`/reports/${reportId}`, { ...moderator, [path]: ok({ ...detail, snapshot }) });
    const filed = await screen.findByRole('region', { name: 'As it read when reported' });
    expect(filed.textContent).toContain('abusive words');
    expect(filed.textContent).toContain('Rex, Mix');
    expect(filed.textContent).toContain('puppies for sale');
    expect(screen.getByRole('heading', { name: 'As it is now' })).toBeTruthy();
  });

  test('an older report says no copy was saved', async () => {
    open(`/reports/${reportId}`, { ...moderator, [path]: ok({ ...detail, snapshot: null }) });
    expect(await screen.findByText('No copy of the text was saved with this report.')).toBeTruthy();
  });
});

describe('account suspension', () => {
  const path = `/api/admin/reports/${reportId}`;

  test('needs a reason and a confirmation, then shows the account suspended and can restore it', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    const routes: Record<string, Reply> = { ...moderator, [path]: ok(detail), [`POST ${path}/suspension`]: ok({}) };
    const { writes, user } = open(`/reports/${reportId}`, routes);
    const suspend = await screen.findByRole('button', { name: 'Suspend account' });
    await user.click(suspend);
    expect(screen.getByText('Give a reason for this.')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Reason for suspending'), 'Threats');
    await user.click(suspend);
    expect(writes()).toEqual([]);

    confirm.mockReturnValue(true);
    const entry = { id: 'a', actorId: 'aaaaaaaa-1', fromStatus: 'NEW', toStatus: 'NEW', evidenceRef: null, createdAt: summary.createdAt };
    routes[path] = ok({
      ...detail,
      targetOwner: { ...detail.targetOwner, status: 'SUSPENDED' },
      actions: [{ ...entry, accountAction: 'SUSPENDED', reason: 'Threats' }],
    });
    await user.click(suspend);
    expect(await screen.findByRole('button', { name: 'Restore account' })).toBeTruthy();
    expect(screen.getByText('Account suspended')).toBeTruthy();
    expect(writes()[0]?.body).toEqual({ suspended: true, reason: 'Threats', evidenceRef: null });

    await user.type(screen.getByLabelText('Reason for restoring'), 'Appeal');
    await user.click(screen.getByRole('button', { name: 'Restore account' }));
    await waitFor(() => expect(writes()[1]?.body).toEqual({ suspended: false, reason: 'Appeal', evidenceRef: null }));
  });

  test('a refusal is shown', async () => {
    vi.stubGlobal('confirm', () => true);
    const { user } = open(`/reports/${reportId}`, {
      ...moderator,
      [path]: ok(detail),
      [`POST ${path}/suspension`]: fail(403, 'FORBIDDEN', 'Only an administrator can suspend or restore a staff account.'),
    });
    await user.type(await screen.findByLabelText('Reason for suspending'), 'x');
    await user.click(screen.getByRole('button', { name: 'Suspend account' }));
    expect(await screen.findByText(/Only an administrator/)).toBeTruthy();
  });

  test('is not offered on a closed case, nor without an owner', async () => {
    open(`/reports/${reportId}`, { ...moderator, [path]: ok({ ...detail, status: 'CLOSED' }) });
    expect(await screen.findByText(/cannot be suspended from a case/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Suspend account' })).toBeNull();
    cleanup();
    open(`/reports/${reportId}`, { ...moderator, [path]: ok({ ...detail, targetOwnerId: null, targetOwner: null }) });
    expect(await screen.findByText('This is about the platform.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Account' })).toBeNull();
  });
});

describe('photo review', () => {
  const item = { id: 'ffffffff-6', ownerId: 'dddddddd-4', petId: null, kind: 'AVATAR', createdAt: '2026-12-01T00:00:00Z' };
  const routes = (decision: Reply) => ({ ...moderator, '/api/admin/media': ok([item]), [`POST /api/admin/media/${item.id}/decision`]: decision });

  test('no photo is loaded until a moderator asks to see it', async () => {
    const { user } = open('/media', routes(ok({})));
    await screen.findByRole('button', { name: 'Review' });
    expect(screen.queryByRole('img')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Review' }));
    expect(screen.getByRole('img').getAttribute('src')).toBe(`/api/admin/media/${item.id}/file`);
  });

  test('rejecting needs a reason; approving does not', async () => {
    const { writes, user } = open('/media', routes(ok({})));
    await user.click(await screen.findByRole('button', { name: 'Review' }));
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(screen.getByText('Say why it is rejected.')).toBeTruthy();
    expect(writes()).toEqual([]);
    await user.type(screen.getByLabelText('Reason for rejecting'), 'Not a pet');
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    expect(await screen.findByText('Photo rejected.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Photo approved.')).toBeTruthy();
    expect(writes().map((c) => c.body)).toEqual([{ decision: 'REJECTED', reason: 'Not a pet' }, { decision: 'APPROVED' }]);
  });

  test('a photo that changed while waiting is reported', async () => {
    const { user } = open('/media', routes(fail(404, 'NOT_FOUND', 'Not found.')));
    await user.click(await screen.findByRole('button', { name: 'Review' }));
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('button', { name: 'Reload the queue' })).toBeTruthy();
  });
});

test('administrators read the audit log, including server commands', async () => {
  open('/audit', {
    '/api/me': staff(['ADMIN']),
    '/api/admin/audit-logs': ok([
      { id: '1', actorId: null, action: 'role.grant', targetType: 'user', targetId: 'dddddddd-4', metadata: { role: 'ADMIN' }, createdAt: '2026-12-01T00:00:00Z' },
    ]),
  });
  expect(await screen.findByRole('cell', { name: 'role.grant' })).toBeTruthy();
  expect(screen.getByRole('cell', { name: 'Server command' })).toBeTruthy();
});

describe('dashboard', () => {
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000 - 60_000).toISOString();
  const overview = (range: string, owners: [number[], number[]]) => ({
    range,
    step: 1,
    starts: ['2026-11-30', '2026-12-01'],
    metrics: {
      owners: { total: 40, now: owners[0], before: owners[1] },
      pets: { total: 35, now: [1, 2], before: [3, 3] },
      matches: { total: 9, now: [2, 0], before: [0, 0] },
      messages: { total: 120, now: [0, 0], before: [0, 0] },
    },
    funnel: [
      { key: 'signedUp', label: 'Signed up', count: 40 },
      { key: 'verified', label: 'Verified their email', count: 30 },
      { key: 'pet', label: 'Added a pet', count: 10 },
    ],
    species: [{ species: 'DOG', count: 30 }, { species: 'CAT', count: 5 }],
    cities: [{ city: 'Mumbai', count: 25 }],
    safety: {
      reports: { now: 5, before: 4 },
      casesClosed: 2,
      photosApproved: 7,
      photosRejected: 1,
      categories: [{ category: 'HARASSMENT', count: 3 }, { category: 'OTHER', count: 2 }],
    },
    waiting: { reports: 3, photos: 1, deletionRequests: 0, oldestNewReport: ago(2), oldestPhoto: ago(1) },
  });
  const routes = {
    '/api/me': staff(['ADMIN']),
    '/api/admin/overview?range=30d': ok(overview('30d', [[2, 4], [1, 1]])),
    '/api/admin/overview?range=7d': ok(overview('7d', [[1, 0], [0, 0]])),
  };
  const measure = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

  test('is where an administrator starts, comparing each measure with the same length of time before', async () => {
    open('/', routes);
    await screen.findByRole('button', { name: /^New owners/ });
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy();
    expect(measure('New owners').textContent).toContain('6');
    expect(measure('New owners').textContent).toContain('Up 200%');
    expect(measure('New owners').textContent).toContain('40 in total');
    expect(measure('New pets').textContent).toContain('Down 50%');
    // No percentage can be worked out from nothing.
    expect(measure('New matches').textContent).toContain('None before');
    expect(measure('Messages sent').textContent).toContain('Same as before');
  });

  test('the range changes every number, and the chosen one is marked', async () => {
    const { calls, user } = open('/dashboard', routes);
    await screen.findByRole('button', { name: /^New owners/ });
    expect(screen.getByRole('button', { name: 'Last 30 days' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Last 7 days' }));
    await waitFor(() => expect(measure('New owners').textContent).toContain('1'));
    expect(measure('New owners').textContent).toContain('None before');
    expect(screen.getByRole('button', { name: 'Last 7 days' }).getAttribute('aria-pressed')).toBe('true');
    expect(calls.some((c) => c.url === '/api/admin/overview?range=7d')).toBe(true);
  });

  test('a measure is drawn against the period before, and another can be chosen', async () => {
    const { user } = open('/dashboard', routes);
    const chart = within(await screen.findByRole('region', { name: 'New owners over time' }));
    expect(measure('New owners').getAttribute('aria-pressed')).toBe('true');
    expect(chart.getByRole('list', { name: 'Legend' }).textContent).toMatch(/This period.*Period before/);
    const rows = () => chart.getAllByRole('row').slice(1).map((row) => row.textContent);
    expect(rows()).toEqual(['30 Nov21', '1 Dec41']);
    await user.click(measure('New matches'));
    const matches = within(screen.getByRole('region', { name: 'New matches over time' }));
    expect(matches.getAllByRole('row').slice(1).map((row) => row.textContent)).toEqual(['30 Nov20', '1 Dec00']);
    expect(measure('New owners').getAttribute('aria-pressed')).toBe('false');
  });

  test('arrow keys read the chart point by point', async () => {
    open('/dashboard', routes);
    const plot = await screen.findByRole('group', { name: /Use the arrow keys/ });
    fireEvent.focus(plot);
    const readout = () => screen.getByRole('status').textContent;
    expect(readout()).toBe('1 Dec: 4 new owners, 1 in the period before');
    fireEvent.keyDown(plot, { key: 'ArrowLeft' });
    expect(readout()).toBe('30 Nov: 2 new owners, 1 in the period before');
  });

  test('shows how far owners get, as a share of those who signed up', async () => {
    open('/dashboard', routes);
    const funnel = within(await screen.findByRole('region', { name: 'Where owners get to' }));
    const rows = funnel.getAllByRole('listitem').map((row) => row.textContent);
    expect(rows).toEqual(['Signed up40100%', 'Verified their email3075%', 'Added a pet1025%']);
  });

  test('shows what waits, for how long, and what staff did', async () => {
    open('/dashboard', routes);
    const safety = within(await screen.findByRole('region', { name: 'Safety and moderation' }));
    expect(safety.getByRole('link', { name: /Open reports/ }).getAttribute('href')).toBe('/reports');
    expect(safety.getByRole('link', { name: /Open reports/ }).textContent).toContain('3');
    expect(safety.getByText('Oldest new report has waited 2 days.')).toBeTruthy();
    expect(safety.getByText('Oldest photo has waited 1 day.')).toBeTruthy();
    expect(safety.getByText('Photos approved').nextSibling?.textContent).toBe('7');
    expect(safety.getByText('Cases closed').nextSibling?.textContent).toBe('2');
    expect(safety.getByText(/Reports filed/).parentElement?.textContent).toContain('Up 25%');
    expect(safety.getByText('Harassment').nextSibling?.textContent).toBe('3');
  });

  test('says so when there is nothing to show', async () => {
    const quiet = { ...overview('30d', [[0, 0], [0, 0]]), species: [], cities: [], funnel: [{ key: 'signedUp', label: 'Signed up', count: 0 }], safety: { reports: { now: 0, before: 0 }, casesClosed: 0, photosApproved: 0, photosRejected: 0, categories: [] }, waiting: { reports: 0, photos: 0, deletionRequests: 0, oldestNewReport: null, oldestPhoto: null } };
    open('/dashboard', { ...routes, '/api/admin/overview?range=30d': ok(quiet) });
    expect(await screen.findByText('Nothing is waiting.')).toBeTruthy();
    expect(screen.getByText('No pets yet.')).toBeTruthy();
    expect(screen.getByText('No reports in this period.')).toBeTruthy();
  });

  test('is for administrators: a moderator sees no access and nothing is requested', async () => {
    const { calls } = open('/dashboard', moderator);
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeTruthy();
    expect(pageCalls(calls)).toEqual(['/api/me']);
  });
});

describe('header drop-downs', () => {
  const queue = { ...moderator, '/api/admin/reports': ok([]) };
  const notices = ok({
    waiting: { reports: 2, photos: 1, deletionRequests: 1 },
    items: [
      { kind: 'REPORT', id: reportId, detail: 'HARASSMENT', createdAt: '2026-12-01T10:00:00Z' },
      { kind: 'PHOTO', id: 'p', detail: 'AVATAR', createdAt: '2026-12-01T09:00:00Z' },
      { kind: 'DELETION_REQUEST', id: 'd', detail: null, createdAt: '2026-12-01T08:00:00Z' },
    ],
  });
  const bell = () => screen.getByRole('button', { name: /^Notifications/ });
  const account = () => screen.getByRole('button', { name: /Account menu/ });

  test('the bell says how much waits, and lists the newest with links', async () => {
    const { user } = open('/reports', { ...queue, [NOTICES]: notices });
    await screen.findByRole('button', { name: 'Notifications, 4 waiting' });
    expect(bell().getAttribute('aria-expanded')).toBe('false');
    await user.click(bell());
    const panel = within(screen.getByRole('region', { name: 'Notifications' }));
    expect(panel.getByRole('link', { name: /New report: Harassment/ }).getAttribute('href')).toBe(`/reports/${reportId}`);
    expect(panel.getByRole('link', { name: /Profile photo to review/ }).getAttribute('href')).toBe('/media');
    expect(panel.getByRole('link', { name: /Account asked to be deleted/ }).getAttribute('href')).toBe('/deletion-requests');
    expect(panel.getByRole('link', { name: 'All reports' })).toBeTruthy();
  });

  test('with nothing waiting it says so, and offers a moderator no deletion list', async () => {
    const { user } = open('/reports', queue);
    await user.click(await screen.findByRole('button', { name: 'Notifications, nothing waiting' }));
    expect(await screen.findByText('Nothing is waiting.')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Notifications' })).queryByRole('link', { name: 'Deletion requests' })).toBeNull();
  });

  test('a drop-down closes on Escape, on a click elsewhere, when the other opens, and after a choice', async () => {
    const { user } = open('/reports', queue);
    await screen.findByText('No reports here.');
    await user.click(bell());
    await user.keyboard('{Escape}');
    expect(bell().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(bell());
    await user.click(bell());
    await user.click(screen.getByRole('heading', { level: 1 }));
    expect(bell().getAttribute('aria-expanded')).toBe('false');
    await user.click(bell());
    await user.click(account());
    expect(bell().getAttribute('aria-expanded')).toBe('false');
    expect(account().getAttribute('aria-expanded')).toBe('true');
    await user.click(screen.getByRole('link', { name: 'Profile' }));
    expect(account().getAttribute('aria-expanded')).toBe('false');
    expect(await screen.findByRole('heading', { level: 1, name: 'Your profile' })).toBeTruthy();
  });

  test('the account drop-down holds profile, change password and sign out', async () => {
    const { writes, user } = open('/reports', { ...queue, 'POST /api/auth/logout': { status: 204 } });
    await screen.findByText('No reports here.');
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    await user.click(account());
    const panel = within(screen.getByRole('region', { name: 'Account' }));
    expect(panel.getByText('mod@example.test')).toBeTruthy();
    expect(panel.getByRole('link', { name: 'Profile' }).getAttribute('href')).toBe('/profile');
    expect(panel.getByRole('link', { name: 'Change password' }).getAttribute('href')).toBe('/password');
    await user.click(panel.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Staff sign in' })).toBeTruthy();
    expect(writes().map((c) => c.url)).toEqual(['/api/auth/logout']);
  });
});

describe('your profile', () => {
  const renamed = { id: 'aaaaaaaa-1', email: 'mod@example.test', displayName: 'Meena', status: 'ACTIVE', roles: ['MODERATOR'] };

  test('shows who you are, and saves a new name that the header then shows', async () => {
    const { writes, user } = open('/profile', { ...moderator, 'PATCH /api/me': ok(renamed) });
    const name = (await screen.findByLabelText('Your name')) as HTMLInputElement;
    expect(name.value).toBe('Mod');
    expect(screen.getByRole('main').textContent).toContain('mod@example.test');
    await user.clear(name);
    await user.click(screen.getByRole('button', { name: 'Save name' }));
    expect(screen.getByText('Enter your name, up to 60 characters.')).toBeTruthy();
    expect(writes()).toEqual([]);
    await user.type(name, 'Meena');
    await user.click(screen.getByRole('button', { name: 'Save name' }));
    expect(await screen.findByText('Your name is saved.')).toBeTruthy();
    expect(writes()[0]).toMatchObject({ method: 'PATCH', body: { displayName: 'Meena' } });
    expect(screen.getByRole('button', { name: /Account menu/ }).textContent).toContain('Meena');
  });
});

describe('change password', () => {
  const type = async (user: ReturnType<typeof userEvent.setup>, repeated: string) => {
    await user.type(await screen.findByLabelText('Current password'), 'the-old-password');
    await user.type(screen.getByLabelText('New password'), 'the-new-password');
    await user.type(screen.getByLabelText('Repeat new password'), repeated);
    await user.click(screen.getByRole('button', { name: 'Change password' }));
  };

  test('checks the repeat, sends both passwords, and empties the form', async () => {
    const { writes, user } = open('/password', { ...moderator, 'POST /api/me/password': ok({}) });
    await type(user, 'something-else');
    expect(screen.getByText('The two passwords are not the same.')).toBeTruthy();
    expect(writes()).toEqual([]);
    await user.clear(screen.getByLabelText('Repeat new password'));
    await user.type(screen.getByLabelText('Repeat new password'), 'the-new-password');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText(/Your password is changed/)).toBeTruthy();
    expect(writes()[0]?.body).toEqual({ currentPassword: 'the-old-password', newPassword: 'the-new-password' });
    expect((screen.getByLabelText('Current password') as HTMLInputElement).value).toBe('');
  });

  test('shows why the server refused', async () => {
    const { user } = open('/password', { ...moderator, 'POST /api/me/password': fail(403, 'INVALID_PASSWORD', 'The current password is incorrect.') });
    await type(user, 'the-new-password');
    expect(await screen.findByText('The current password is incorrect.')).toBeTruthy();
  });
});
