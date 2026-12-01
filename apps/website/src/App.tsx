import { CONSENT_VERSION, LEGAL_DRAFTS } from '@pet/types';
import { LegalDraft, Page } from '@pet/ui';
import { Link, Route, Routes, useParams } from 'react-router-dom';
import { Home } from './Home';
import { Footer, Header, useScrollToSection } from './Layout';

function Safety() {
  return (
    <Page title="Safety and welfare" wide>
      <ul className="list-disc space-y-2 pl-6">
        <li>Accounts are for people aged 18 or older.</li>
        <li>Domestic pets only. Buying, selling, trafficking and fighting are not allowed.</li>
        <li>
          Your profile and area name are hidden unless you turn them on. Once a pet is offered for social discovery, other owners see a
          rough distance range. Never put your address in a profile.
        </li>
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
  useScrollToSection();
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/safety" element={<Safety />} />
          <Route path="/legal/:doc" element={<Legal />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
      <Footer />
    </div>
  );
}
