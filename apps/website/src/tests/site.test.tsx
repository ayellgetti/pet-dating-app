import { LEGAL_DRAFTS, SAFETY_CHECKLIST } from '@pet/types';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../App';
import { APP_URL } from '../url';

// jsdom does not scroll.
window.scrollTo = vi.fn();
Element.prototype.scrollIntoView = vi.fn();
afterEach(cleanup);

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App />
    </MemoryRouter>,
  );

const section = (name: string | RegExp) => screen.getByRole('region', { name });

test('the start page links into the app and says it is not finished', () => {
  open('/');
  expect(screen.getByRole('heading', { level: 1, name: 'Find friends for your pet' })).toBeTruthy();
  const main = within(screen.getByRole('main'));
  expect(main.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe(`${APP_URL}/register`);
  expect(main.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe(`${APP_URL}/login`);
  expect(main.getByRole('link', { name: 'Create your account' }).getAttribute('href')).toBe(`${APP_URL}/register`);
  expect(screen.getByRole('main').textContent).toContain('It is not finished');
});

test('the picture of a pet profile says it is an example', () => {
  open('/');
  expect(screen.getByRole('figure', { name: /example/i }).textContent).toContain('Example');
});

test('the steps to a first meetup are a numbered list', () => {
  open('/');
  const steps = within(section('From sign-up to first meetup')).getAllByRole('listitem');
  expect(steps).toHaveLength(5);
  expect(steps.at(-1)!.textContent).toContain('public place');
});

test('social and breeding are kept apart, and breeding is closed', () => {
  open('/');
  expect(section('Social: playdates and company').textContent).toContain('not a suggestion to breed');
  expect(section('Breeding: closed for now').textContent).toContain('no pet is shown to anyone for breeding');
});

test('claims about pets, safety and location match what is built', () => {
  open('/');
  expect(section('Which pets').textContent).toContain('same kind as yours');
  expect(within(section('Safety comes first')).getByRole('link', { name: 'Read all safety rules' }).getAttribute('href')).toBe('/safety');
  // The distance ranges are not a promise that nobody can work out an area.
  expect(section('Common questions').textContent).toContain('could still work out your area');
});

const menu = () => within(screen.getByRole('navigation', { name: 'Main' }));
const menuButton = () => screen.getByRole('button', { name: 'Menu' });

test('the menu leads to each part of the site and into the app', () => {
  open('/');
  const links = menu()
    .getAllByRole('link')
    .map((link) => [link.textContent, link.getAttribute('href')]);
  expect(links).toEqual([
    ['How it works', '/#how-it-works'],
    ['Pets', '/#pets'],
    ['Safety', '/safety'],
    ['Questions', '/#questions'],
    ['Log in', `${APP_URL}/login`],
    ['Sign up', `${APP_URL}/register`],
  ]);
  // Every section the menu and footer point at must exist.
  for (const link of screen.getAllByRole('link')) {
    const target = link.getAttribute('href')!.match(/^\/#(.+)$/)?.[1];
    if (target) expect(document.getElementById(target), target).toBeTruthy();
  }
});

test('the phone menu opens, and closes on Escape or after a choice', () => {
  open('/');
  expect(menuButton().getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(menuButton());
  expect(menuButton().getAttribute('aria-expanded')).toBe('true');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(menuButton().getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(menuButton());
  fireEvent.click(menuButton());
  fireEvent.click(menu().getByRole('link', { name: 'Pets' }));
  expect(menuButton().getAttribute('aria-expanded')).toBe('false');
});

test('a menu choice from another page opens that section and moves focus to it', () => {
  open('/safety');
  fireEvent.click(menu().getByRole('link', { name: 'How it works' }));
  expect(document.activeElement).toBe(section('From sign-up to first meetup'));
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
});

test('the meetup checklist is the one the app shows', () => {
  open('/');
  const items = within(section('Before you meet')).getAllByRole('listitem');
  expect(items.map((item) => item.textContent)).toEqual([...SAFETY_CHECKLIST.items]);
});

test('the footer repeats the way around, with the drafts', () => {
  open('/safety');
  const footer = within(screen.getByRole('contentinfo'));
  expect(footer.getByRole('link', { name: 'Questions' }).getAttribute('href')).toBe('/#questions');
  expect(footer.getByRole('link', { name: LEGAL_DRAFTS.privacy!.title }).getAttribute('href')).toBe('/legal/privacy');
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
