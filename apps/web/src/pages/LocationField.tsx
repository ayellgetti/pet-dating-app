import { api } from '@pet/client';
import { LOCATION_CHANGES_PER_DAY, type Place } from '@pet/types';
import { Alert, Button, SelectField } from '@pet/ui';
import { useQuery } from '@tanstack/react-query';
import type { Me } from '../session';

type Locality = { id: string; city: string; name: string; isCityWide: boolean; source: string };

const label = (city: string, locality: string | null) => (locality ? `${city}: ${locality}` : `${city} (whole city)`);
const currentLabel = (place: Place) => `${label(place.city, place.locality)} (no longer offered)`;

/** Picks one of the places the server offers. The phone's position is never asked for. */
export function LocationField({ me, error }: { me: Me; error?: string }) {
  const places = useQuery({ queryKey: ['localities'], queryFn: () => api<Locality[]>('/localities') });

  if (places.isPending) return <p role="status">Loading places…</p>;
  if (places.isError) {
    return (
      <>
        <Alert tone="error">We could not load the list of places. {places.error.message}</Alert>
        <Button type="button" variant="secondary" onClick={() => places.refetch()} loading={places.isFetching}>
          Load places again
        </Button>
      </>
    );
  }
  if (!places.data.length && !me.location) return <p>No places are available to choose yet.</p>;

  const options = Object.fromEntries(places.data.map((p) => [p.id, label(p.city, p.isCityWide ? null : p.name)]));
  // A place retired after it was chosen stays selectable, so saving other fields does not remove it.
  if (me.localityId && me.location && !options[me.localityId]) options[me.localityId] = currentLabel(me.location);
  return (
    <>
      <SelectField
        label="Where are you? (optional)"
        name="localityId"
        empty="Not set"
        defaultValue={me.localityId ?? ''}
        options={options}
        hint={`Choose the closest area, or a whole city. It will be used for rough distances. You can change it ${LOCATION_CHANGES_PER_DAY} times in 24 hours.`}
        error={error}
      />
      {places.data.some((p) => p.source.startsWith('GeoNames')) && (
        // Attribution required by the data licence.
        <p className="text-sm text-muted">
          Place data from <a className="underline" href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a>, licensed{' '}
          <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.
        </p>
      )}
    </>
  );
}
