import { api, words } from '@pet/client';
import type { DistanceBand } from '@pet/types';
import { Alert, Button } from '@pet/ui';
import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Paw } from '../icons';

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

export function PetCard({ pet, actions }: { pet: OtherPet; actions: ReactNode }) {
  const facts = [pet.breed ?? words(pet.species), pet.sex && words(pet.sex), pet.ageBand && words(pet.ageBand), pet.sizeClass && `${words(pet.sizeClass)} size`, pet.activityLevel && `${words(pet.activityLevel)} activity`];
  const place = pet.place && [pet.place.locality, pet.place.city].filter(Boolean).join(', ');
  return (
    <article aria-label={pet.name} className="overflow-hidden rounded-3xl bg-surface shadow-soft">
      <div className="relative aspect-[4/5] bg-gradient-to-br from-primary to-primary-strong text-surface">
        {pet.photoIds[0] ? (
          <img src={`/api/media/${pet.photoIds[0]}`} alt={`Photo of ${pet.name}`} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 pb-16">
            <Paw className="h-20 w-20" />
            <p>No photo yet</p>
          </div>
        )}
        {/* Darkened behind the words, so they can be read over any photo. */}
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-t from-black/85 via-black/60 to-transparent p-5 pt-14">
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
            {pet.name}
            {/* The intent is always stated: a social card is never a breeding suggestion. */}
            <span className="rounded-full bg-surface px-3 py-0.5 text-sm font-semibold text-secondary">Social</span>
          </h2>
          <p>{[pet.distanceBand && DISTANCE[pet.distanceBand], place].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <div className="flex flex-col gap-3 p-5">
        <p className="font-medium">{facts.filter(Boolean).join(' · ')}</p>
        {pet.temperament.length > 0 && (
          <ul aria-label="Temperament" className="flex flex-wrap gap-2">
            {pet.temperament.map((trait) => (
              <li key={trait} className="rounded-full border border-line bg-background px-3 py-1 text-sm">
                {words(trait)}
              </li>
            ))}
          </ul>
        )}
        {pet.sharedTraits.length > 0 && <p className="text-sm">In common with your pet: {pet.sharedTraits.map(words).join(', ')}</p>}
        {pet.bio && <p className="whitespace-pre-line">{pet.bio}</p>}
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
