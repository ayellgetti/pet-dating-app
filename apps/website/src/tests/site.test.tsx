import { LEGAL_DRAFTS } from '@pet/types';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, test } from 'vitest';
import { App, APP_URL } from '../App';

afterEach(cleanup);

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App />
    </MemoryRouter>,
  );

test('the start page links into the app and says what is not available', () => {
  open('/');
  expect(screen.getByRole('heading', { level: 1, name: 'Find friends for your pet' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe(`${APP_URL}/register`);
  expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe(`${APP_URL}/login`);
  expect(screen.getByRole('region', { name: 'Not available yet' }).textContent).toContain('breeding');
  expect(screen.getByRole('region', { name: /Breeding/ }).textContent).toContain('no pet is shown to anyone for breeding');
});

test.each(Object.entries(LEGAL_DRAFTS))('the %s page is labelled as a draft', (doc, { title, points }) => {
  open(`/legal/${doc}`);
  expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('development draft, not a legal document');
  expect(screen.getAllByRole('listitem')).toHaveLength(points.length);
});

test.each(['/legal/refunds', '/nowhere'])('%s is not found', (path) => {
  open(path);
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
});
