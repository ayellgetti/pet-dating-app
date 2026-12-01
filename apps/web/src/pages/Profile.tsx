import { api } from '@pet/client';
import { Alert, Button, Card, Page } from '@pet/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EditingNotice } from '../common';
import { Person } from '../icons';
import { type Me } from '../session';
import type { Pet } from './petFields';
import { ProfileCard } from './ProfileCard';

const PHOTO_STATE = { PENDING: 'Waiting for review', REJECTED: 'Rejected', APPROVED: null } as const;

/** The owner's own photos of their pets, newest pets last. */
function Gallery() {
  const pets = useQuery({ queryKey: ['pets'], queryFn: () => api<Pet[]>('/pets') });
  if (pets.isPending) return <p role="status">Loading…</p>;
  if (pets.isError) {
    return (
      <>
        <Alert tone="error">{pets.error.message}</Alert>
        <Button onClick={() => pets.refetch()} loading={pets.isFetching}>
          Try again
        </Button>
      </>
    );
  }
  const photos = pets.data.flatMap((pet) => pet.photos.map((photo) => ({ ...photo, pet })));
  if (!photos.length) {
    return (
      <p className="text-center">
        No photos yet. Add them on the pages of <Link className="underline" to="/pets">your pets</Link>.
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-3 gap-2">
      {photos.map(({ id, moderationStatus, pet }) => (
        <li key={id}>
          <Link to={`/pets/${pet.id}`} className="relative block">
            <img src={`/api/media/${id}`} alt={`Photo of ${pet.name}`} className="aspect-[3/4] w-full rounded-2xl object-cover" />
            {PHOTO_STATE[moderationStatus] && (
              <span className="absolute inset-x-1 bottom-1 rounded-full bg-surface px-1 text-center text-xs font-semibold">{PHOTO_STATE[moderationStatus]}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Profile({ me }: { me: Me }) {
  const [section, setSection] = useState<'About' | 'Gallery'>('About');
  const place = me.location && [me.location.locality, me.location.city].filter(Boolean).join(', ');
  return (
    <Page
      title="Profile"
      action={
        <Link to="/profile/edit" className="flex min-h-11 items-center px-2 font-semibold text-primary-strong">
          Edit
        </Link>
      }
    >
      <EditingNotice me={me} />
      <div className="flex flex-col items-center gap-1 text-center">
        {me.avatar ? (
          <img src={`/api/media/${me.avatar.id}`} alt="Your profile photo" className="h-28 w-28 rounded-full object-cover ring-4 ring-primary-soft" />
        ) : (
          <span className="flex h-28 w-28 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Person className="h-12 w-12" />
          </span>
        )}
        <p className="mt-2 text-xl font-bold">{me.displayName}</p>
        {place && <p className="text-muted">{place}</p>}
      </div>
      <div role="group" aria-label="Profile sections" className="flex justify-center gap-6 border-b border-line">
        {(['About', 'Gallery'] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={section === name}
            onClick={() => setSection(name)}
            className={`-mb-px min-h-11 border-b-2 px-3 font-semibold ${section === name ? 'border-primary text-text' : 'border-transparent text-muted'}`}
          >
            {name}
          </button>
        ))}
      </div>
      {section === 'Gallery' ? (
        <Gallery />
      ) : (
        <>
          <p className="whitespace-pre-line text-center">{me.bio ?? 'You have not written anything about yourself yet.'}</p>
          <Card title="What others see">
            {!me.visibleToOthers && <p>Your profile is hidden. This is how it would look if shown.</p>}
            <ProfileCard profile={me.publicPreview} />
          </Card>
        </>
      )}
    </Page>
  );
}
