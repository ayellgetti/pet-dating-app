import { api, ApiError, Loaded } from '@pet/client';
import { Alert, Page } from '@pet/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Back, Heart, Paw } from '../icons';
import { type Me } from '../session';
import { NeedsVerification, type Match } from './Matches';
import type { Pet } from './petFields';

function Face({ photoId, name }: { photoId: string | undefined; name: string }) {
  const shape = 'h-32 w-32 rounded-full border-4 border-surface shadow-soft';
  return photoId ? (
    <img src={`/api/media/${photoId}`} alt={`Photo of ${name}`} className={`${shape} object-cover`} />
  ) : (
    <span className={`${shape} flex items-center justify-center bg-primary-soft text-primary`}>
      <Paw className="h-14 w-14" />
    </span>
  );
}

/** Shown to the owner whose like completed a match. */
export function Matched({ me }: { me: Me }) {
  const matchId = useParams().matchId!;
  const active = me.status === 'ACTIVE';
  const match = useQuery({ queryKey: ['match', matchId], queryFn: () => api<Match>(`/matches/${encodeURIComponent(matchId)}`), gcTime: 0, enabled: active });
  // Only for the picture of the owner's own pet: the screen works without it.
  const pets = useQuery({ queryKey: ['pets'], queryFn: () => api<Pet[]>('/pets'), enabled: active });

  if (!active) return <NeedsVerification me={me} title="Match" />;
  if (match.error instanceof ApiError && match.error.status === 404) {
    return (
      <Page title="Match closed">
        <Alert tone="info">This match is no longer available.</Alert>
        <Link className="text-center underline" to="/discover">Back to discover</Link>
      </Page>
    );
  }
  return (
    <Loaded query={match} title="Match">
      {({ pet, myPetId }) => {
        const mine = pets.data?.find((p) => p.id === myPetId);
        const back = `/discover?pet=${myPetId}`;
        return (
          <Page
            title="Match"
            heading={
              <div className="flex flex-col items-center gap-8">
                <div className="relative flex min-h-11 w-full items-center justify-center">
                  <Link to={back} aria-label="Back to discover" className="absolute left-0 flex h-11 w-11 items-center justify-center rounded-full hover:bg-primary-soft">
                    <Back />
                  </Link>
                  <p className="text-lg font-bold">Match</p>
                </div>
                <div className="relative flex">
                  <Face photoId={mine?.photos[0]?.id} name={mine?.name ?? 'your pet'} />
                  <span className="-ml-6">
                    <Face photoId={pet.photoIds[0]} name={pet.name} />
                  </span>
                  <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-surface shadow-lift">
                    <Heart className="h-7 w-7" />
                  </span>
                </div>
                <h1 className="text-center text-3xl font-bold text-primary">Congrats, it’s a match!</h1>
              </div>
            }
          >
            <p className="text-center text-muted">
              Start a conversation with {pet.owner.displayName ?? 'the other owner'} about {pet.name}.
            </p>
            <Link className="mt-4 flex min-h-12 items-center justify-center rounded-full bg-primary font-semibold text-surface shadow-lift" to={`/matches/${matchId}`}>
              Send message
            </Link>
            <Link className="flex min-h-12 items-center justify-center rounded-full border border-primary font-semibold text-primary-strong" to={back}>
              Keep looking
            </Link>
            <p className="text-center text-sm text-muted">Social match. Meet in a public place, and never share your home address early on.</p>
          </Page>
        );
      }}
    </Loaded>
  );
}
