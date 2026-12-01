import { Loaded, api, useForm, words } from '@pet/client';
import { BREEDING_NOTICE, breedingIntentSchema, DISCOVERY_NOTICE, socialIntentSchema, updatePetSchema } from '@pet/types';
import { Alert, Button, Card, Checkbox, Page, SelectField } from '@pet/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EditingNotice } from '../common';
import { Photos } from '../Photos';
import { canEdit, type Me } from '../session';
import { PetFields, readPet, type Pet } from './petFields';

/** After any change, show the server's version of the pet here and in the list. */
function usePetRefresh(petId: string) {
  const client = useQueryClient();
  return (pet?: Pet) => {
    if (pet) client.setQueryData(['pet', petId], pet);
    else void client.invalidateQueries({ queryKey: ['pet', petId] });
    void client.invalidateQueries({ queryKey: ['pets'] });
  };
}

function DetailsForm({ pet, disabled }: { pet: Pet; disabled: boolean }) {
  const form = useForm({
    schema: updatePetSchema,
    read: (data) => ({ ...readPet(data, pet.species), status: data.get('status') }),
    send: (input) => api<Pet>(`/pets/${pet.id}`, input, 'PATCH'),
    onSuccess: usePetRefresh(pet.id),
  });
  return (
    <Card title="Details">
      <form onSubmit={form.onSubmit} noValidate>
        <fieldset disabled={disabled} className="flex flex-col gap-4">
          <SelectField
            label="Visibility"
            name="status"
            defaultValue={pet.status}
            options={{ HIDDEN: 'Hidden: only you', PAUSED: 'Paused: not offered for discovery', ACTIVE: 'Active' }}
            hint="Only active pets appear in discovery."
          />
          <PetFields species={pet.species} pet={pet} errors={form.errors} />
          {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
          {form.done && <Alert tone="success">Pet saved.</Alert>}
          <Button type="submit" loading={form.pending}>
            Save pet
          </Button>
        </fieldset>
      </form>
    </Card>
  );
}

// Social and breeding are separate cards with separate actions, so one is never chosen by way of the other.
function SocialCard({ pet, disabled }: { pet: Pet; disabled: boolean }) {
  const refresh = usePetRefresh(pet.id);
  const path = `/pets/${pet.id}/intents/SOCIAL`;
  const current = pet.intents.find((i) => i.intent === 'SOCIAL');
  const offered = !!current?.discoveryEnabled && current.noticeVersion === DISCOVERY_NOTICE.version;
  const offer = useForm({
    schema: socialIntentSchema,
    read: (data) => ({ discoveryEnabled: true, ...(data.get('acknowledgeDiscoveryNotice') ? { acknowledgeDiscoveryNotice: true } : {}) }),
    send: (input) => api<Pet>(path, input, 'PUT'),
    onSuccess: refresh,
  });
  const turnOff = useMutation({ mutationFn: () => api<Pet>(path, { discoveryEnabled: false }, 'PUT'), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => api<Pet>(path, undefined, 'DELETE'), onSuccess: refresh });
  const failure = offer.failure ?? turnOff.error ?? remove.error;
  return (
    <Card title="Social: playdates and company">
      <p>
        {!current && 'Not chosen.'}
        {offered && pet.status === 'ACTIVE' && `Offered for social discovery. Owners nearby can see ${pet.name}.`}
        {offered && pet.status !== 'ACTIVE' && `Offered, but ${pet.name} appears only when visibility is set to Active.`}
        {current && !offered && current.discoveryEnabled && 'The discovery notice has changed. Confirm it to appear again.'}
        {current && !current.discoveryEnabled && 'Chosen, with discovery turned off.'}
      </p>
      <p className="text-sm text-muted">
        Discovery also needs your location on your profile. <Link className="underline" to="/discover">Discover pets</Link>
      </p>
      {offered ? (
        <Button disabled={disabled} loading={turnOff.isPending} onClick={() => turnOff.mutate()}>
          Turn social discovery off
        </Button>
      ) : (
        <form onSubmit={offer.onSubmit} noValidate>
          <fieldset disabled={disabled} className="flex flex-col gap-3">
            <Alert tone="info">{DISCOVERY_NOTICE.text}</Alert>
            <Checkbox name="acknowledgeDiscoveryNotice" error={offer.errors.acknowledgeDiscoveryNotice}>
              I understand and want to offer {pet.name}
            </Checkbox>
            <Button type="submit" loading={offer.pending}>
              Offer for social discovery
            </Button>
          </fieldset>
        </form>
      )}
      {current && (
        <Button variant="secondary" disabled={disabled} loading={remove.isPending} onClick={() => remove.mutate()}>
          Remove social intent
        </Button>
      )}
      {failure && <Alert tone="error">{failure.message}</Alert>}
    </Card>
  );
}

function BreedingCard({ pet, disabled }: { pet: Pet; disabled: boolean }) {
  const refresh = usePetRefresh(pet.id);
  const path = `/pets/${pet.id}/intents/BREEDING`;
  const current = pet.intents.find((i) => i.intent === 'BREEDING');
  const form = useForm({
    schema: breedingIntentSchema,
    checkboxes: ['acknowledgeNotice'],
    send: (input) => api<Pet>(path, input, 'PUT'),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: () => api<Pet>(path, undefined, 'DELETE'), onSuccess: refresh });
  return (
    <Card title="Breeding: responsible enquiries">
      <Alert tone="info">{BREEDING_NOTICE.text}</Alert>
      {current ? (
        <>
          <p>Interest recorded. Review required. {pet.name} is not visible to anyone for breeding.</p>
          <Button variant="secondary" disabled={disabled} loading={remove.isPending} onClick={() => remove.mutate()}>
            Remove breeding intent
          </Button>
        </>
      ) : (
        <form onSubmit={form.onSubmit} noValidate>
          <fieldset disabled={disabled} className="flex flex-col gap-3">
            <Checkbox name="acknowledgeNotice" error={form.errors.acknowledgeNotice}>
              I have read this notice
            </Checkbox>
            <Button type="submit" variant="secondary" loading={form.pending}>
              Record breeding interest
            </Button>
          </fieldset>
        </form>
      )}
      {(form.failure ?? remove.error) && <Alert tone="error">{(form.failure ?? remove.error)!.message}</Alert>}
    </Card>
  );
}

export function PetDetail({ me }: { me: Me }) {
  const petId = useParams().petId!;
  const client = useQueryClient();
  const navigate = useNavigate();
  const refresh = usePetRefresh(petId);
  const pet = useQuery({ queryKey: ['pet', petId], queryFn: () => api<Pet>(`/pets/${encodeURIComponent(petId)}`) });
  const remove = useMutation({
    mutationFn: () => api(`/pets/${petId}`, undefined, 'DELETE'),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['pets'] });
      navigate('/pets');
      client.removeQueries({ queryKey: ['pet', petId] });
    },
  });
  const disabled = !canEdit(me);

  return (
    <Loaded query={pet} title="Your pet">
      {(data) => (
        <Page title={data.name}>
          <EditingNotice me={me} />
          <p className="text-muted">{words(data.species)}</p>
          <Card title="Photos">
            <Photos photos={data.photos} uploadPath={`/pets/${data.id}/media`} alt={`Photo of ${data.name}`} disabled={disabled} onChange={() => refresh()} />
          </Card>
          {/* Keyed by pet so the inputs start from the right pet's values. */}
          <DetailsForm key={data.id} pet={data} disabled={disabled} />
          <SocialCard pet={data} disabled={disabled} />
          <BreedingCard key={`breeding-${data.id}`} pet={data} disabled={disabled} />
          <Card title="Delete this pet">
            <p>It disappears from your account. Records are kept until retention rules are set.</p>
            <Button
              variant="destructive"
              disabled={disabled}
              loading={remove.isPending}
              onClick={() => window.confirm(`Delete ${data.name}? You cannot undo this.`) && remove.mutate()}
            >
              Delete {data.name}
            </Button>
            {remove.error && <Alert tone="error">{remove.error.message}</Alert>}
          </Card>
        </Page>
      )}
    </Loaded>
  );
}
