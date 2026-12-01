import { api, apiPage, Loaded, words } from '@pet/client';
import { DISCOVERY_NOTICE, RADIUS_CHOICES_KM, SPECIES, TEMPERAMENT_TAGS, type Species } from '@pet/types';
import { Alert, Button, Checkbox, Page, SelectField } from '@pet/ui';
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EditingNotice } from '../common';
import { Bookmark, Cross, Heart } from '../icons';
import { type Me } from '../session';
import { BlockButton, PetCard, useReaction, type OtherPet, type Reaction } from './PetCard';
import type { Pet } from './petFields';

/** The same conditions the API applies, so the screen can say what is missing before searching. */
const isOffered = (pet: Pet) =>
  pet.status === 'ACTIVE' && pet.intents.some((i) => i.intent === 'SOCIAL' && i.discoveryEnabled && i.noticeVersion === DISCOVERY_NOTICE.version);

/** Picks which of your pets is browsing, or explains what to set up first. */
function WithSearcher({ me, title, children }: { me: Me; title: string; children: (pet: Pet) => ReactNode }) {
  const [params, setParams] = useSearchParams();
  const pets = useQuery({ queryKey: ['pets'], queryFn: () => api<Pet[]>('/pets'), enabled: me.status === 'ACTIVE' });

  if (me.status !== 'ACTIVE') {
    return (
      <Page title={title}>
        <EditingNotice me={me} />
        <p>Finding other pets needs a verified, active account.</p>
      </Page>
    );
  }
  return (
    <Loaded query={pets} title={title}>
      {(list) => {
        const offered = list.filter(isOffered);
        const pet = offered.find((p) => p.id === params.get('pet')) ?? offered[0];
        return (
          <Page title={title}>
            {!me.localityId && (
              <Alert tone="info">
                <Link className="underline" to="/profile">Choose your location</Link> to see pets near you.
              </Alert>
            )}
            {!pet && (
              <Alert tone="info">
                Set one of <Link className="underline" to="/pets">your pets</Link> to Active and offer it for social discovery first.
              </Alert>
            )}
            {me.localityId && pet && (
              <>
                {offered.length > 1 && (
                  <SelectField label="Browsing as" value={pet.id} onChange={(e) => setParams({ pet: e.target.value })} options={Object.fromEntries(offered.map((p) => [p.id, p.name]))} />
                )}
                <div key={pet.id} className="contents">
                  {children(pet)}
                </div>
              </>
            )}
          </Page>
        );
      }}
    </Loaded>
  );
}

type Filters = { radiusKm: number; ageBands: string[]; sizeClasses: string[]; activityLevels: string[]; temperament: string[] };
const NO_FILTERS: Filters = { radiusKm: 50, ageBands: [], sizeClasses: [], activityLevels: [], temperament: [] };

function Choices({ legend, name, values, chosen }: { legend: string; name: string; values: readonly string[]; chosen: string[] }) {
  return (
    <fieldset>
      <legend className="font-medium">{legend}</legend>
      <div className="grid grid-cols-2">
        {values.map((value) => (
          <Checkbox key={value} name={name} value={value} defaultChecked={chosen.includes(value)}>
            {words(value)}
          </Checkbox>
        ))}
      </div>
    </fieldset>
  );
}

function FilterForm({ species, filters, onApply }: { species: Species; filters: Filters; onApply: (filters: Filters) => void }) {
  const fits = SPECIES[species] as readonly string[];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const all = (name: string) => data.getAll(name) as string[];
    onApply({ radiusKm: Number(data.get('radiusKm')), ageBands: all('ageBands'), sizeClasses: all('sizeClasses'), activityLevels: all('activityLevels'), temperament: all('temperament') });
  }
  return (
    <details className="rounded-2xl bg-surface shadow-soft p-4">
      <summary className="min-h-11 cursor-pointer font-semibold">Filters</summary>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-4">
        <SelectField label="Distance" name="radiusKm" defaultValue={filters.radiusKm} options={Object.fromEntries(RADIUS_CHOICES_KM.map((km) => [km, `Up to ${km} km`]))} />
        <Choices legend="Age group" name="ageBands" values={['BABY', 'YOUNG', 'ADULT', 'SENIOR']} chosen={filters.ageBands} />
        {fits.includes('sizeClass') && <Choices legend="Size" name="sizeClasses" values={['SMALL', 'MEDIUM', 'LARGE']} chosen={filters.sizeClasses} />}
        {fits.includes('activityLevel') && <Choices legend="Activity level" name="activityLevels" values={['LOW', 'MODERATE', 'HIGH']} chosen={filters.activityLevels} />}
        <Choices legend="Temperament (any of)" name="temperament" values={TEMPERAMENT_TAGS} chosen={filters.temperament} />
        <Button type="submit">Apply filters</Button>
      </form>
    </details>
  );
}

type CardPage = { items: OtherPet[]; nextCursor: string | undefined };

const DECISION_ICONS = { pass: Cross, save: Bookmark, like: Heart };

/** A paged list of other pets with the decisions that can be made on them. */
function CardList({
  queryKey,
  load,
  myPetId,
  decisions,
  empty,
}: {
  queryKey: unknown[];
  load: (cursor: string | undefined) => Promise<CardPage>;
  myPetId: string;
  decisions: [Reaction, string][];
  empty: string;
}) {
  const client = useQueryClient();
  const [match, setMatch] = useState<{ id: string; name: string }>();
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    // Other people's details are not kept after leaving the screen.
    gcTime: 0,
  });
  // Cards are removed in place: refetching would move what the owner is looking at.
  const remove = (gone: (pet: OtherPet) => boolean) =>
    client.setQueryData<InfiniteData<CardPage>>(queryKey, (data) =>
      data && { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.filter((p) => !gone(p)) })) },
    );
  const react = useReaction(myPetId, (pet, _action, matchId) => {
    setMatch(matchId ? { id: matchId, name: pet.name } : undefined);
    remove((p) => p.petId === pet.petId);
  });
  const cards = query.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      {match && (
        <div role="status" className="flex flex-col items-center gap-3 rounded-3xl bg-primary-soft p-6 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-surface shadow-lift">
            <Heart className="h-8 w-8" />
          </span>
          <p className="text-2xl font-bold text-primary-strong">It is a match with {match.name}!</p>
          <Link className="flex min-h-12 w-full items-center justify-center rounded-full bg-primary font-semibold text-surface" to={`/matches/${match.id}`}>
            Open the chat
          </Link>
        </div>
      )}
      {react.error && <Alert tone="error">{react.error.message}</Alert>}
      {query.isPending && <p role="status">Looking…</p>}
      {query.isError && (
        <>
          <Alert tone="error">{query.error.message}</Alert>
          <Button onClick={() => query.refetch()} loading={query.isFetching}>
            Try again
          </Button>
        </>
      )}
      {query.data && !cards.length && !query.hasNextPage && <p>{empty}</p>}
      {cards.map((pet) => (
        <PetCard
          key={pet.petId}
          pet={pet}
          actions={
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                {decisions.map(([action, label]) => {
                  const Icon = DECISION_ICONS[action];
                  return (
                    <Button
                      key={action}
                      className="flex-1 px-3"
                      variant={action === 'like' ? 'primary' : 'secondary'}
                      disabled={react.isPending}
                      aria-label={`${label} ${pet.name}`}
                      onClick={() => react.mutate({ pet, action })}
                    >
                      <Icon className="h-5 w-5" />
                      {label}
                    </Button>
                  );
                })}
              </div>
              <BlockButton ownerId={pet.owner.id} about={pet.name} onBlocked={() => remove((p) => p.owner.id === pet.owner.id)} />
            </div>
          }
        />
      ))}
      {query.hasNextPage && (
        <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
          Show more
        </Button>
      )}
    </>
  );
}

function Search({ pet }: { pet: Pet }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  return (
    <>
      <p>
        Pets of the same species near you, nearest first. <Link className="underline" to={`/saved?pet=${pet.id}`}>Saved pets</Link>
      </p>
      <FilterForm species={pet.species} filters={filters} onApply={setFilters} />
      <CardList
        queryKey={['discover', pet.id, filters]}
        load={(cursor) => apiPage<OtherPet>('/discovery/search', cursor, { petId: pet.id, ...filters })}
        myPetId={pet.id}
        decisions={[
          ['pass', 'Pass'],
          ['save', 'Save'],
          ['like', 'Like'],
        ]}
        empty="No more pets match. Try a wider distance or fewer filters, or come back later."
      />
    </>
  );
}

export function Discover({ me }: { me: Me }) {
  return (
    <WithSearcher me={me} title="Discover">
      {(pet) => <Search pet={pet} />}
    </WithSearcher>
  );
}

export function Saved({ me }: { me: Me }) {
  return (
    <WithSearcher me={me} title="Saved pets">
      {(pet) => (
        <>
          <p>
            Saved while browsing as {pet.name}. <Link className="underline" to={`/discover?pet=${pet.id}`}>Back to discover</Link>
          </p>
          <CardList
            queryKey={['saved', pet.id]}
            load={(cursor) => apiPage<OtherPet>(`/pets/${pet.id}/saved`, cursor)}
            myPetId={pet.id}
            decisions={[
              ['pass', 'Pass'],
              ['like', 'Like'],
            ]}
            empty="Nothing saved."
          />
        </>
      )}
    </WithSearcher>
  );
}
