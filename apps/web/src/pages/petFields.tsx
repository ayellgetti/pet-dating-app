import { orNull, words } from '@pet/client';
import { SPECIES, TEMPERAMENT_TAGS, type Species } from '@pet/types';
import { Checkbox, SelectField, TextAreaField, TextField } from '@pet/ui';
import type { Media } from '../session';

export type Pet = {
  id: string;
  name: string;
  species: Species;
  breedStatus: string;
  breed: string | null;
  sex: string | null;
  ageBand: string | null;
  dateOfBirth: string | null;
  sizeClass: string | null;
  activityLevel: string | null;
  temperament: string[];
  bio: string | null;
  status: 'ACTIVE' | 'PAUSED' | 'HIDDEN';
  intents: { intent: 'SOCIAL' | 'BREEDING'; discoveryEnabled: boolean; noticeVersion: string | null }[];
  photos: Media[];
};

const choices = (...values: string[]) => Object.fromEntries(values.map((v) => [v, words(v)]));

export const SPECIES_CHOICES = choices(...Object.keys(SPECIES));
const fits = (species: Species, field: 'sizeClass' | 'activityLevel') => (SPECIES[species] as readonly string[]).includes(field);

/** Reads the shared pet inputs. Fields that do not apply to the species are never sent. */
export function readPet(data: FormData, species: Species) {
  return {
    name: data.get('name'),
    breedStatus: data.get('breedStatus'),
    breed: orNull(data, 'breed'),
    sex: orNull(data, 'sex'),
    ageBand: orNull(data, 'ageBand'),
    dateOfBirth: orNull(data, 'dateOfBirth'),
    ...(fits(species, 'sizeClass') ? { sizeClass: orNull(data, 'sizeClass') } : {}),
    ...(fits(species, 'activityLevel') ? { activityLevel: orNull(data, 'activityLevel') } : {}),
    temperament: data.getAll('temperament'),
    bio: orNull(data, 'bio'),
  };
}

export function PetFields({ species, pet, errors }: { species: Species; pet?: Pet; errors: Record<string, string> }) {
  return (
    <>
      <TextField label="Pet's name" name="name" defaultValue={pet?.name} error={errors.name} />
      <SelectField label="Breed" name="breedStatus" defaultValue={pet?.breedStatus ?? 'UNKNOWN'} options={{ KNOWN: 'Known breed', MIXED: 'Mixed', UNKNOWN: 'Not sure', NOT_APPLICABLE: 'Does not apply' }} />
      <TextField label="Breed or type (optional)" name="breed" defaultValue={pet?.breed ?? ''} error={errors.breed} />
      <SelectField label="Sex (optional)" name="sex" empty="Not set" defaultValue={pet?.sex ?? ''} options={choices('FEMALE', 'MALE', 'UNKNOWN')} />
      <SelectField label="Age group (optional)" name="ageBand" empty="Not set" defaultValue={pet?.ageBand ?? ''} options={choices('BABY', 'YOUNG', 'ADULT', 'SENIOR')} />
      <TextField label="Date of birth (optional)" name="dateOfBirth" type="date" defaultValue={pet?.dateOfBirth ?? ''} hint="Only you can see this." error={errors.dateOfBirth} />
      {fits(species, 'sizeClass') && (
        <SelectField label="Size (optional)" name="sizeClass" empty="Not set" defaultValue={pet?.sizeClass ?? ''} options={choices('SMALL', 'MEDIUM', 'LARGE')} />
      )}
      {fits(species, 'activityLevel') && (
        <SelectField label="Activity level (optional)" name="activityLevel" empty="Not set" defaultValue={pet?.activityLevel ?? ''} options={choices('LOW', 'MODERATE', 'HIGH')} />
      )}
      <fieldset aria-invalid={!!errors.temperament}>
        <legend className="font-medium">Temperament (optional, up to 5)</legend>
        <div className="grid grid-cols-2">
          {TEMPERAMENT_TAGS.map((tag) => (
            <Checkbox key={tag} name="temperament" value={tag} defaultChecked={pet?.temperament.includes(tag)}>
              {words(tag)}
            </Checkbox>
          ))}
        </div>
        {errors.temperament && <p className="text-sm font-medium text-danger">{errors.temperament}</p>}
      </fieldset>
      <TextAreaField label="About your pet (optional)" name="bio" defaultValue={pet?.bio ?? ''} error={errors.bio} />
    </>
  );
}
