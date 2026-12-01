import { CONSENT_VERSION, LEGAL_DRAFTS } from '@pet/types';
import { Card, LegalDraft, Page } from '@pet/ui';
import { Link, NavLink, Route, Routes, useParams } from 'react-router-dom';

/** Where the owner app lives. Set VITE_APP_URL for any other environment. */
export const APP_URL: string = import.meta.env.VITE_APP_URL ?? 'http://localhost:5173';

const appButton = 'min-h-12 rounded-full px-6 py-3 text-center font-semibold';

function Home() {
  return (
    <Page
      title="Find friends for your pet"
      wide
      heading={
        <div className="flex flex-col gap-4 rounded-[2rem] bg-gradient-to-br from-primary to-primary-strong px-6 py-12 text-surface">
          <h1 className="max-w-[14ch] text-4xl font-bold leading-tight sm:text-5xl">Find friends for your pet</h1>
          <p className="max-w-prose text-lg">
            PET Dating App is being built for adult pet owners in India who want to meet other owners of domestic pets. It is not
            finished.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <a className={`${appButton} border-2 border-surface`} href={`${APP_URL}/login`}>
              Log in
            </a>
            <a className={`${appButton} bg-surface text-primary-strong`} href={`${APP_URL}/register`}>
              Sign up
            </a>
          </div>
        </div>
      }
    >
      <Card title="What works today">
        <ul className="list-disc space-y-1 pl-6">
          <li>An account for adults, with a profile you can keep private</li>
          <li>Profiles and photos for your pets, with photos reviewed by a moderator</li>
          <li>Recording what each pet is looking for</li>
          <li>Finding social pets nearby, matching and chatting</li>
          <li>Planning meetups in public places</li>
          <li>Blocking and reporting</li>
        </ul>
      </Card>
      <Card title="Not available yet">
        <p>Anything to do with finding pets for breeding.</p>
      </Card>
      <Card title="Social: playdates and company">
        <p>For friendship, exercise and getting used to other animals. It is not a suggestion to breed.</p>
      </Card>
      <Card title="Breeding: responsible enquiries">
        <p>
          Closed until veterinary and legal review. You can record interest, but no pet is shown to anyone for breeding. A match
          would never be veterinary or legal clearance.
        </p>
      </Card>
    </Page>
  );
}

function Safety() {
  return (
    <Page title="Safety and welfare" wide>
      <ul className="list-disc space-y-2 pl-6">
        <li>Accounts are for people aged 18 or older.</li>
        <li>Domestic pets only. Buying, selling, trafficking and fighting are not allowed.</li>
        <li>Your profile and location are hidden unless you turn them on. Never put your address in a profile.</li>
        <li>You can block any owner and report a person, a welfare concern or a problem with the app.</li>
        <li>Meetups are agreed by both owners and set in public places.</li>
        <li>This is not a veterinary service. Ask a vet about your pet's health.</li>
        <li>If an animal or a person is in immediate danger, contact the local authorities.</li>
      </ul>
    </Page>
  );
}

function NotFound() {
  return (
    <Page title="Page not found">
      <p>
        <Link className="underline" to="/">Go to the start page</Link>
      </p>
    </Page>
  );
}

function Legal() {
  const draft = LEGAL_DRAFTS[useParams().doc ?? ''];
  return draft ? <LegalDraft {...draft} version={CONSENT_VERSION} /> : <NotFound />;
}

export function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-border bg-surface px-4 py-3">
        <Link to="/" className="text-lg font-bold text-primary">
          PET Dating App
        </Link>
        <nav aria-label="Main" className="ml-auto flex gap-2">
          {[
            ['/', 'About'],
            ['/safety', 'Safety'],
          ].map(([to, label]) => (
            <NavLink key={to} to={to!} end className={({ isActive }) => `flex min-h-11 items-center px-2 ${isActive ? 'font-bold underline' : ''}`}>
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <div className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/safety" element={<Safety />} />
          <Route path="/legal/:doc" element={<Legal />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
      <footer className="flex flex-wrap justify-center gap-x-4 border-t border-border px-4 py-3 text-sm">
        {Object.entries(LEGAL_DRAFTS).map(([doc, { title }]) => (
          <Link key={doc} className="py-2 underline" to={`/legal/${doc}`}>
            {title}
          </Link>
        ))}
      </footer>
    </div>
  );
}
