import { Loaded, api, useForm, words } from '@pet/client';
import { createPetSchema, type Species } from '@pet/types';
import { Alert, Button, Card, Page, SelectField } from '@pet/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EditingNotice } from '../common';
import { Paw } from '../icons';
import { canEdit, type Me } from '../session';
import { PetFields, readPet, SPECIES_CHOICES, type Pet } from './petFields';

export function Pets({ me }: { me: Me }) {
  const pets = useQuery({ queryKey: ['pets'], queryFn: () => api<Pet[]>('/pets') });
  return (
    <Loaded query={pets} title="My pets">
      {(list) => (
        <Page title="My pets">
          <EditingNotice me={me} />
          {!list.length && <p>You have not added a pet yet.</p>}
          <ul className="flex flex-col gap-3">
            {list.map((pet) => (
              <li key={pet.id}>
                <Link to={`/pets/${pet.id}`} className="flex min-h-20 items-center gap-3 rounded-3xl bg-surface p-4 shadow-soft hover:bg-primary-soft">
                  {pet.photos[0] ? (
                    <img src={`/api/media/${pet.photos[0].id}`} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                      <Paw />
                    </span>
                  )}
                  <span className="flex min-w-0 flex-col">
                    <span className="font-semibold">{pet.name}</span>
                    <span className="text-sm text-muted">
                      {words(pet.species)} · {words(pet.status)}
                      {/* A recorded breeding intent is never shown as if it were approved. */}
                      {pet.intents.map((i) => (i.intent === 'BREEDING' ? ' · Breeding (review required)' : ' · Social'))}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {canEdit(me) && (
            <Link to="/pets/new" className="flex min-h-12 items-center justify-center rounded-full bg-primary font-semibold text-surface shadow-lift">
              Add a pet
            </Link>
          )}
        </Page>
      )}
    </Loaded>
  );
}

export function NewPet({ me }: { me: Me }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [species, setSpecies] = useState<Species>('DOG');
  const form = useForm({
    schema: createPetSchema,
    read: (data) => ({ species, ...readPet(data, species) }),
    send: (input) => api<Pet>('/pets', input),
    onSuccess: async (pet) => {
      await client.invalidateQueries({ queryKey: ['pets'] });
      navigate(`/pets/${pet.id}`);
    },
  });
  return (
    <Page title="Add a pet">
      <EditingNotice me={me} />
      <p>New pets are hidden until you choose otherwise. Domestic pets only.</p>
      <Card title="Details">
        <form onSubmit={form.onSubmit} noValidate>
          <fieldset disabled={!canEdit(me)} className="flex flex-col gap-4">
            <SelectField label="Species" value={species} onChange={(e) => setSpecies(e.target.value as Species)} options={SPECIES_CHOICES} />
            <PetFields species={species} errors={form.errors} />
            {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
            <Button type="submit" loading={form.pending}>
              Add pet
            </Button>
          </fieldset>
        </form>
      </Card>
    </Page>
  );
}
