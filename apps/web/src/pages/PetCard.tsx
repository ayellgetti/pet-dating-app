import { api, words } from '@pet/client';
import type { DistanceBand } from '@pet/types';
import { Alert, Button } from '@pet/ui';
import { useMutation } from '@tanstack/react-query';
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Back, Paw } from '../icons';

/** Another owner's pet as the API describes it. */
export type OtherPet = {
  petId: string;
  name: string;
  species: string;
  breed: string | null;
  sex: string | null;
  ageBand: string | null;
  sizeClass: string | null;
  activityLevel: string | null;
  temperament: string[];
  bio: string | null;
  photoIds: string[];
  sharedTraits: string[];
  distanceBand: DistanceBand | null;
  place: { city: string; locality: string | null } | null;
  owner: { id: string; displayName: string | null };
};

export type Reaction = 'like' | 'pass' | 'save';

export const DISTANCE: Record<DistanceBand, string> = {
  SAME_AREA: 'Same area',
  WITHIN_5_KM: 'Within 5 km',
  FROM_5_TO_15_KM: '5 to 15 km away',
  FROM_15_TO_50_KM: '15 to 50 km away',
};

/** Decides on another pet as one of your own. Resolves with the match id when that made a match. */
export function useReaction(myPetId: string, onDone: (pet: OtherPet, action: Reaction, matchId: string | null) => void) {
  return useMutation({
    mutationFn: ({ pet, action }: { pet: OtherPet; action: Reaction }) =>
      api<{ matchId: string | null }>(`/pets/${myPetId}/${action}`, { targetPetId: pet.petId }),
    onSuccess: ({ matchId }, { pet, action }) => onDone(pet, action, matchId),
  });
}

/** Blocking from wherever another owner appears. Asks first. */
export function BlockButton({ ownerId, about, onBlocked }: { ownerId: string; about: string; onBlocked: () => void }) {
  const block = useMutation({ mutationFn: () => api(`/owners/${ownerId}/block`, {}), onSuccess: onBlocked });
  return (
    <>
      <Button
        variant="destructive"
        loading={block.isPending}
        onClick={() => window.confirm(`Block the owner of ${about}? You will no longer see each other.`) && block.mutate()}
      >
        Block owner
      </Button>
      {block.error && <Alert tone="error">{block.error.message}</Alert>}
    </>
  );
}

/** One pet in the discovery grid. Tapping the picture opens the details. */
export function PetTile({ pet, onOpen, actions }: { pet: OtherPet; onOpen: () => void; actions: ReactNode }) {
  const id = useId();
  return (
    <article aria-label={pet.name} className="flex h-full flex-col overflow-hidden rounded-2xl bg-surface shadow-soft">
      <button
        type="button"
        aria-label={`View ${pet.name}`}
        aria-describedby={`${id}-intent ${id}-distance`}
        onClick={onOpen}
        className="relative block aspect-[3/4] w-full bg-gradient-to-br from-primary to-primary-strong text-surface"
      >
        {pet.photoIds[0] ? (
          <img src={`/api/media/${pet.photoIds[0]}`} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center pb-8">
            <Paw className="h-14 w-14" />
          </span>
        )}
        {/* The intent is always stated: a social card is never a breeding suggestion. */}
        <span id={`${id}-intent`} className="absolute left-2 top-2 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-secondary">
          Social
        </span>
        <span className="absolute inset-x-0 bottom-0 flex flex-col items-center bg-gradient-to-t from-black/85 via-black/60 to-transparent px-2 pb-2 pt-10 text-center">
          <span className="w-full truncate font-bold">{pet.name}</span>
          <span id={`${id}-distance`} className="text-xs">
            {pet.distanceBand && DISTANCE[pet.distanceBand]}
          </span>
        </span>
      </button>
      <div className="flex gap-2 p-2">{actions}</div>
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-lg font-bold">{title}</h3>
      {children}
    </div>
  );
}

/** Everything another owner shared about a pet, as a page of its own. */
export function PetProfile({ pet, onBack, decisions, actions }: { pet: OtherPet; onBack: (from: HTMLElement) => void; decisions: ReactNode; actions: ReactNode }) {
  const facts = [pet.breed ?? words(pet.species), pet.sex && words(pet.sex), pet.sizeClass && `${words(pet.sizeClass)} size`, pet.activityLevel && `${words(pet.activityLevel)} activity`];
  const place = pet.place && [pet.place.locality, pet.place.city].filter(Boolean).join(', ');
  const [cover, ...gallery] = pet.photoIds;
  return (
    <article aria-label={pet.name} className="bg-surface">
      <div className="relative h-[45dvh] min-h-64 bg-gradient-to-br from-primary to-primary-strong text-surface">
        {cover ? (
          <img src={`/api/media/${cover}`} alt={`Photo of ${pet.name}`} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2">
            <Paw className="h-20 w-20" />
            <p>No photo yet</p>
          </div>
        )}
        <button
          type="button"
          aria-label="Back to results"
          onClick={(e) => onBack(e.currentTarget)}
          className="absolute left-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-text shadow-soft"
        >
          <Back />
        </button>
      </div>
      {/* The sheet of facts rides up over the picture. */}
      <div className="relative -mt-8 flex flex-col gap-5 rounded-t-[2rem] bg-surface p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="break-words text-2xl font-bold">{[pet.name, pet.ageBand && words(pet.ageBand)].filter(Boolean).join(', ')}</h2>
            <p className="text-muted">{facts.filter(Boolean).join(' · ')}</p>
            {/* The intent is always stated: this is never a breeding suggestion. */}
            <span className="mt-1 inline-block rounded-full border border-secondary px-3 py-0.5 text-sm font-semibold text-secondary">Social</span>
          </div>
          <div className="flex shrink-0 gap-2">{decisions}</div>
        </div>
        <Section title="Location">
          <p className="text-muted">{[pet.distanceBand && DISTANCE[pet.distanceBand], place].filter(Boolean).join(' · ') || 'Not shared'}</p>
        </Section>
        <Section title="About">
          <p className="whitespace-pre-line text-muted">{pet.bio ?? 'No description yet.'}</p>
        </Section>
        {pet.temperament.length > 0 && (
          <Section title="Temperament">
            <ul aria-label="Temperament" className="flex flex-wrap gap-2">
              {pet.temperament.map((trait) => (
                <li key={trait} className="rounded-full border border-border px-4 py-1 text-sm">
                  {words(trait)}
                </li>
              ))}
            </ul>
            {pet.sharedTraits.length > 0 && <p className="text-sm">In common with your pet: {pet.sharedTraits.map(words).join(', ')}</p>}
          </Section>
        )}
        <Section title="Gallery">
          {gallery.length ? (
            <ul aria-label={`More photos of ${pet.name}`} className="grid grid-cols-3 gap-2">
              {gallery.map((photoId, index) => (
                <li key={photoId}>
                  <img src={`/api/media/${photoId}`} alt={`Photo of ${pet.name} ${index + 2}`} className="aspect-[3/4] w-full rounded-2xl object-cover" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No more photos.</p>
          )}
        </Section>
        <p className="text-sm text-muted">
          Owner: {pet.owner.displayName ? <Link className="underline" to={`/owners/${pet.owner.id}`}>{pet.owner.displayName}</Link> : 'name not shown'} ·
          email verified
        </p>
        {actions}
        <Link className="py-2 text-center text-sm text-muted underline" to={`/report?pet=${pet.petId}`}>
          Report {pet.name}
        </Link>
      </div>
    </article>
  );
}
