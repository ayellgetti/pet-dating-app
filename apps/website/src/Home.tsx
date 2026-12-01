import { SAFETY_CHECKLIST } from '@pet/types';
import { Page } from '@pet/ui';
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { APP_URL } from './url';

const appButton = 'min-h-12 rounded-full px-6 py-3 text-center font-semibold';

/** `id` makes the section a menu destination. */
function Section({ id, title, className = '', children }: { id?: string; title: string; className?: string; children: ReactNode }) {
  const heading = useId();
  return (
    <section id={id} tabIndex={id ? -1 : undefined} aria-labelledby={heading} className={`flex scroll-mt-24 flex-col gap-4 ${className}`}>
      <h2 id={heading} className="text-2xl font-bold lg:text-3xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A collar tag standing in for a profile. Drawn here, not a photo or a screen of the app, and says it is an example. */
function ExampleTag() {
  return (
    <figure aria-label="Example pet profile" className="flex shrink-0 flex-col items-center self-center">
      <span aria-hidden="true" className="-mb-3 h-10 w-10 rounded-full border-4 border-accent" />
      <div className="flex h-60 w-60 -rotate-3 flex-col items-center justify-center gap-1 rounded-full border-8 border-primary-soft bg-surface text-center text-text shadow-soft">
        <p className="text-4xl font-bold text-primary">Bruno</p>
        <p className="font-semibold">Adult dog</p>
        <p className="text-sm text-muted">Playful and gentle</p>
        <p className="text-sm text-muted">Within 5 km</p>
        <p className="mt-2 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-surface">Social</p>
      </div>
      <figcaption className="mt-3 text-sm">Example profile, not a real pet</figcaption>
    </figure>
  );
}

const STEPS: [title: string, text: string][] = [
  ['Make your account', 'For adults only: you must be 18 or older.'],
  ['Introduce your pet', 'Add photos, age and temperament. A moderator checks each photo before other owners see it.'],
  ['Choose your area', 'Pick it from a list, then offer your pet for social discovery.'],
  ['Say yes to each other', 'Like or pass pets nearby. A chat opens when both owners like.'],
  ['Meet face to face', 'Agree a time at a park, open ground, pet-friendly café or pet store. It is always a public place.'],
];

const QUESTIONS: [question: string, answer: string][] = [
  ['Is it ready to use?', 'Not yet. It is still being built, and its legal pages are drafts.'],
  ['Does it cost anything?', 'There is nothing to pay today. No paid plan is built and no ads are shown.'],
  [
    'Can other owners see where I live?',
    'We do not collect your address. You choose an area from a list, and others see a rough distance range, with the area name only if you show it. Someone persistent could still work out your area from those ranges.',
  ],
  ['Can I find a breeding partner?', 'No. Breeding discovery is closed until veterinary and legal review.'],
  ['Is this a veterinary service?', "No. Ask a vet about your pet's health."],
];

export function Home() {
  return (
    <Page
      title="Find friends for your pet"
      wide="site"
      heading={
        <div className="flex flex-col gap-8 rounded-[2rem] bg-gradient-to-br from-primary to-primary-strong px-6 py-10 text-surface md:flex-row md:items-center md:justify-between md:px-10 lg:px-20 lg:py-20">
          <div className="flex flex-col gap-4 lg:gap-6">
            <h1 className="max-w-[12ch] text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">Find friends for your pet</h1>
            <p className="max-w-[38ch] text-lg lg:text-xl">
              Walks, playdates and good company, arranged between pet owners in India. PET Dating App is being built. It is not
              finished.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <a className={`${appButton} bg-surface text-primary-strong`} href={`${APP_URL}/register`}>
                Sign up
              </a>
              <a className={`${appButton} border-2 border-surface`} href={`${APP_URL}/login`}>
                Log in
              </a>
            </div>
          </div>
          <ExampleTag />
        </div>
      }
    >
      <div className="flex flex-col gap-12 py-6 lg:gap-20 lg:py-12">
        <Section id="how-it-works" title="From sign-up to first meetup">
          {/* The dashed line is the walk from one step to the next: downwards on a phone, across on a wide screen. */}
          <ol className="ml-4 border-l-4 border-dashed border-primary/30 lg:ml-0 lg:mt-4 lg:grid lg:grid-cols-5 lg:gap-6 lg:border-l-0 lg:border-t-4">
            {STEPS.map(([title, text], index) => (
              <li key={title} className="relative pb-6 pl-9 last:pb-0 lg:pb-0 lg:pl-0 lg:pt-8">
                <span aria-hidden="true" className="absolute -left-[1.125rem] top-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary font-bold text-surface lg:-top-[1.125rem] lg:left-0">
                  {index + 1}
                </span>
                <h3 className="text-lg font-semibold leading-8">{title}</h3>
                <p className="max-w-prose text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="pets" title="Which pets">
          <ul className="flex flex-wrap gap-2">
            {['Dogs', 'Cats', 'Rabbits', 'Birds', 'Other domestic pets'].map((kind) => (
              <li key={kind} className="rounded-full bg-primary-soft px-4 py-2 font-semibold text-primary-strong">
                {kind}
              </li>
            ))}
          </ul>
          <p className="max-w-prose">
            Your pet is shown pets of the same kind as yours. Only domestic animals you are legally allowed to keep belong here.
          </p>
        </Section>

        <div className="grid gap-4 sm:grid-cols-2 lg:gap-6">
          <Section title="Social: playdates and company" className="rounded-3xl bg-surface p-6 shadow-soft">
            <p>For friendship, exercise and getting used to other animals. A social match is not a suggestion to breed.</p>
          </Section>
          <Section title="Breeding: closed for now" className="rounded-3xl border-2 border-dashed border-border p-6">
            <p>
              Waiting for veterinary and legal review. You can record interest, but no pet is shown to anyone for breeding. A match
              would never be veterinary or legal clearance.
            </p>
          </Section>
        </div>

        <div className="grid gap-12 lg:grid-cols-2 lg:gap-6">
          <Section title="Safety comes first">
            <ul className="list-disc space-y-2 pl-6">
              <li>Your profile and area name stay hidden until you turn them on.</li>
              <li>You can block any owner, and report a person or a welfare concern.</li>
              <li>No buying, selling, trafficking or fighting animals.</li>
            </ul>
            <Link className="flex min-h-11 items-center self-start font-semibold text-primary-strong underline" to="/safety">
              Read all safety rules
            </Link>
          </Section>

          <Section title="Before you meet" className="rounded-3xl bg-primary-soft p-6">
            <ul className="list-disc space-y-2 pl-6">
              {SAFETY_CHECKLIST.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="text-sm text-muted">The app shows this checklist when you plan a meetup. The wording is a draft.</p>
          </Section>
        </div>

        <Section id="questions" title="Common questions" className="lg:grid lg:grid-cols-[1fr_2fr] lg:items-start lg:gap-6">
          <div className="divide-y divide-line rounded-3xl bg-surface px-5 shadow-soft">
            {QUESTIONS.map(([question, answer]) => (
              <details key={question}>
                <summary className="cursor-pointer py-4 font-semibold">{question}</summary>
                <p className="max-w-prose pb-4 text-muted">{answer}</p>
              </details>
            ))}
          </div>
        </Section>

        <a className={`${appButton} self-center bg-primary text-surface shadow-lift hover:bg-primary-strong`} href={`${APP_URL}/register`}>
          Create your account
        </a>
      </div>
    </Page>
  );
}
