import { api, apiPage, Loaded, words } from '@pet/client';
import { DISCOVERY_NOTICE, RADIUS_CHOICES_KM, SPECIES, TEMPERAMENT_TAGS, type Species } from '@pet/types';
import { Alert, Button, Page, SelectField } from '@pet/ui';
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useContext, useId, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { EditingNotice } from '../common';
import { HeaderSlot } from '../header';
import { Bookmark, Cross, Filter, Heart } from '../icons';
import { type Me } from '../session';
import { closeSheet, Sheet } from '../Sheet';
import { placeLabel } from './localities';
import { BlockButton, PetProfile, PetTile, useReaction, type OtherPet, type Reaction } from './PetCard';
import type { Pet } from './petFields';

/** The same conditions the API applies, so the screen can say what is missing before searching. */
const isOffered = (pet: Pet) =>
  pet.status === 'ACTIVE' && pet.intents.some((i) => i.intent === 'SOCIAL' && i.discoveryEnabled && i.noticeVersion === DISCOVERY_NOTICE.version);

/** Picks which of your pets is browsing, or explains what to set up first. */
function WithSearcher({
  me,
  title,
  corner,
  children,
}: {
  me: Me;
  title: string;
  /** A button for the app header, once there is something to search. */
  corner?: (pet: Pet) => ReactNode;
  children: (pet: Pet) => ReactNode;
}) {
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
            {me.localityId && pet && corner?.(pet)}
            {!me.localityId && (
              <Alert tone="info">
                <Link className="underline" to="/profile/edit">Choose your location</Link> to see pets near you.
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

/** Choices shown as pills. Underneath they are ordinary checkboxes, so keyboards and screen readers work. */
function Pills({ legend, name, values, chosen }: { legend: string; name: string; values: readonly string[]; chosen: string[] }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => (
          <label key={value} className="cursor-pointer">
            <input type="checkbox" name={name} value={value} defaultChecked={chosen.includes(value)} className="peer sr-only" />
            <span className="flex min-h-11 items-center rounded-full border border-border px-5 text-sm font-medium peer-checked:border-primary peer-checked:bg-primary peer-checked:text-surface peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-secondary">
              {words(value)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A slider over the few distances the search accepts. */
function Distance({ initial }: { initial: number }) {
  const id = useId();
  const [step, setStep] = useState(Math.max(0, RADIUS_CHOICES_KM.findIndex((km) => km === initial)));
  const label = `Up to ${RADIUS_CHOICES_KM[step]} km`;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between">
        <label htmlFor={id} className="font-semibold">
          Distance
        </label>
        <output htmlFor={id} className="text-sm text-muted">
          {label}
        </output>
      </div>
      <input
        id={id}
        type="range"
        name="distance"
        min={0}
        max={RADIUS_CHOICES_KM.length - 1}
        step={1}
        value={step}
        onChange={(e) => setStep(Number(e.target.value))}
        aria-valuetext={label}
        className="h-11 w-full accent-primary"
      />
    </div>
  );
}

/** The filter screen, as a sheet over the cards. Nothing changes until "Apply filters". */
function FilterSheet({
  species,
  filters,
  place,
  onApply,
  onClose,
}: {
  species: Species;
  filters: Filters;
  place: string | null;
  onApply: (filters: Filters) => void;
  onClose: () => void;
}) {
  // What the form starts from. "Clear" replaces it, and the new key rebuilds the fields.
  const [start, setStart] = useState({ values: filters, key: 0 });
  const fits = SPECIES[species] as readonly string[];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const all = (name: string) => data.getAll(name) as string[];
    onApply({
      radiusKm: RADIUS_CHOICES_KM[Number(data.get('distance'))]!,
      ageBands: all('ageBands'),
      sizeClasses: all('sizeClasses'),
      activityLevels: all('activityLevels'),
      temperament: all('temperament'),
    });
    closeSheet(event.currentTarget);
  }

  return (
    <Sheet label="Filters" onClose={onClose}>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
        <button type="button" aria-label="Close filters" onClick={(e) => closeSheet(e.currentTarget)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-primary-soft">
          <Cross />
        </button>
        <h2 className="text-lg font-bold">Filters</h2>
        <button type="button" onClick={() => setStart(({ key }) => ({ values: NO_FILTERS, key: key + 1 }))} className="min-h-11 px-2 text-sm font-semibold text-primary-strong">
          Clear
        </button>
      </div>
      <form key={start.key} onSubmit={submit} className="flex flex-col gap-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <p>
            <span className="block font-semibold">Location</span>
            <span className="text-sm text-muted">{place ?? 'Your chosen area'}</span>
          </p>
          <Link className="flex min-h-11 items-center text-sm font-semibold text-primary-strong underline" to="/profile/edit">
            Change location
          </Link>
        </div>
        <Distance initial={start.values.radiusKm} />
        <Pills legend="Age group" name="ageBands" values={['BABY', 'YOUNG', 'ADULT', 'SENIOR']} chosen={start.values.ageBands} />
        {fits.includes('sizeClass') && <Pills legend="Size" name="sizeClasses" values={['SMALL', 'MEDIUM', 'LARGE']} chosen={start.values.sizeClasses} />}
        {fits.includes('activityLevel') && <Pills legend="Activity level" name="activityLevels" values={['LOW', 'MODERATE', 'HIGH']} chosen={start.values.activityLevels} />}
        <Pills legend="Temperament (any of)" name="temperament" values={TEMPERAMENT_TAGS} chosen={start.values.temperament} />
        {/* Stays in reach however long the list of choices is. */}
        <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-line bg-surface p-4">
          <Button type="submit" className="w-full">
            Apply filters
          </Button>
        </div>
      </form>
    </Sheet>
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
  const navigate = useNavigate();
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
    remove((p) => p.petId === pet.petId);
    if (matchId) navigate(`/matches/${matchId}/matched`);
  });
  const cards = query.data?.pages.flatMap((p) => p.items) ?? [];
  const [openId, setOpenId] = useState<string>();
  // Gone once a decision or a block removes the pet from the list.
  const opened = cards.find((p) => p.petId === openId);
  const refusal = react.error && <Alert tone="error">{react.error.message}</Alert>;
  const choice = (pet: OtherPet, action: Reaction, label: string, size: string) => {
    const Icon = DECISION_ICONS[action];
    return (
      <Button
        key={action}
        className={size}
        variant={action === 'like' ? 'primary' : 'secondary'}
        disabled={react.isPending}
        aria-label={`${label} ${pet.name}`}
        onClick={() => react.mutate({ pet, action })}
      >
        <Icon className="h-6 w-6" />
      </Button>
    );
  };

  return (
    <>
      {!opened && refusal}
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
      <ul className="grid grid-cols-2 gap-3 empty:hidden">
        {cards.map((pet) => (
          <li key={pet.petId}>
            <PetTile
              pet={pet}
              onOpen={() => {
                react.reset();
                setOpenId(pet.petId);
              }}
              // Like and pass stay in view on the tile; the rest is in the details.
              actions={decisions.filter(([action]) => action !== 'save').map(([action, label]) => choice(pet, action, label, 'min-h-11 flex-1 !px-0'))}
            />
          </li>
        ))}
      </ul>
      {opened && (
        <Sheet
          key={opened.petId}
          label={opened.name}
          full
          onClose={() => {
            react.reset();
            setOpenId(undefined);
          }}
        >
          <PetProfile
            pet={opened}
            onBack={closeSheet}
            // Pass and like sit beside the name, round, with like in pink.
            decisions={decisions.filter(([action]) => action !== 'save').map(([action, label]) => choice(opened, action, label, action === 'like' ? 'h-12 w-12 !px-0' : 'h-12 w-12 !border-line !px-0 !text-primary shadow-soft'))}
            actions={
              <div className="flex flex-col gap-2">
                {refusal}
                {decisions.some(([action]) => action === 'save') && (
                  <Button variant="secondary" disabled={react.isPending} aria-label={`Save ${opened.name}`} onClick={() => react.mutate({ pet: opened, action: 'save' })}>
                    <Bookmark className="h-5 w-5" />
                    Save for later
                  </Button>
                )}
                <BlockButton ownerId={opened.owner.id} about={opened.name} onBlocked={() => remove((p) => p.owner.id === opened.owner.id)} />
              </div>
            }
          />
        </Sheet>
      )}
      {query.hasNextPage && (
        <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
          Show more
        </Button>
      )}
    </>
  );
}

/** How many filters are narrowing the search. */
const countOf = ({ radiusKm, ageBands, sizeClasses, activityLevels, temperament }: Filters) =>
  (radiusKm === NO_FILTERS.radiusKm ? 0 : 1) + ageBands.length + sizeClasses.length + activityLevels.length + temperament.length;

function FilterButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="relative flex h-11 w-11 items-center justify-center rounded-full text-text hover:bg-primary-soft"
    >
      <Filter />
      <span className="sr-only">{count ? `Filters (${count})` : 'Filters'}</span>
      {count > 0 && (
        <span aria-hidden="true" className="absolute right-0 top-0 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-bold text-surface">
          {count}
        </span>
      )}
    </button>
  );
}

function Search({ pet, filters }: { pet: Pet; filters: Filters }) {
  return (
    <>
      <p className="text-center text-muted">
        Pets of the same species near you, nearest first. <Link className="underline" to={`/saved?pet=${pet.id}`}>Saved pets</Link>
      </p>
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
  // Filters belong to the pet they were chosen for: another species has other choices.
  const [chosen, setChosen] = useState<{ petId: string; filters: Filters }>();
  const [filtering, setFiltering] = useState(false);
  const headerSlot = useContext(HeaderSlot);
  const filtersFor = (pet: Pet) => (chosen?.petId === pet.id ? chosen.filters : NO_FILTERS);
  return (
    <WithSearcher
      me={me}
      title="Discover"
      corner={(pet) => headerSlot && createPortal(<FilterButton count={countOf(filtersFor(pet))} onClick={() => setFiltering(true)} />, headerSlot)}
    >
      {(pet) => (
        <>
          <Search pet={pet} filters={filtersFor(pet)} />
          {filtering && (
            <FilterSheet
              species={pet.species}
              filters={filtersFor(pet)}
              place={me.location ? placeLabel(me.location.city, me.location.locality) : null}
              onApply={(filters) => setChosen({ petId: pet.id, filters })}
              onClose={() => setFiltering(false)}
            />
          )}
        </>
      )}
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
