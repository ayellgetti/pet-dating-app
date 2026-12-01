import { api, orNull, useForm } from '@pet/client';
import { updateMeSchema } from '@pet/types';
import { Alert, Button, Card, Checkbox, Page, TextAreaField, TextField } from '@pet/ui';
import { useQueryClient } from '@tanstack/react-query';
import { EditingNotice } from '../common';
import { Photos } from '../Photos';
import { canEdit, type Me, type PublicProfile } from '../session';
import { ProfileCard } from './ProfileCard';

const SETTINGS: [name: keyof Me & string, label: string, group: 'privacy' | 'notify'][] = [
  ['profileVisible', 'Show my profile to other signed-in owners', 'privacy'],
  ['showLocation', 'Show my country, region and area on my profile', 'privacy'],
  ['notifyMatches', 'Tell me about new matches', 'notify'],
  ['notifyMessages', 'Tell me about new messages', 'notify'],
  ['notifyMeetups', 'Tell me about meetup requests', 'notify'],
  ['marketingEmails', 'Send me product news by email', 'notify'],
];

function useSaveMe() {
  const client = useQueryClient();
  return {
    send: (input: unknown) => api<Me>('/me', input, 'PATCH'),
    onSuccess: (me: Me) => client.setQueryData(['me'], me),
  };
}

function DetailsForm({ me }: { me: Me }) {
  const form = useForm({
    schema: updateMeSchema,
    read: (data) => ({
      displayName: data.get('displayName'),
      bio: orNull(data, 'bio'),
      countryCode: orNull(data, 'countryCode'),
      region: orNull(data, 'region'),
      cityOrArea: orNull(data, 'cityOrArea'),
    }),
    ...useSaveMe(),
  });
  return (
    <Card title="About you">
      <form onSubmit={form.onSubmit} noValidate>
        <fieldset disabled={!canEdit(me)} className="flex flex-col gap-4">
          <TextField label="Your name" name="displayName" defaultValue={me.displayName} error={form.errors.displayName} />
          <TextAreaField label="About you (optional)" name="bio" defaultValue={me.bio ?? ''} hint="Others may read this. Do not include your address or phone number." error={form.errors.bio} />
          <TextField label="Country code (optional)" name="countryCode" defaultValue={me.countryCode ?? ''} maxLength={2} hint="Two letters, such as IN." error={form.errors.countryCode} />
          <TextField label="Region or state (optional)" name="region" defaultValue={me.region ?? ''} error={form.errors.region} />
          <TextField label="City or area (optional)" name="cityOrArea" defaultValue={me.cityOrArea ?? ''} hint="An area, never a street address." error={form.errors.cityOrArea} />
          {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
          {form.done && <Alert tone="success">Profile saved.</Alert>}
          <Button type="submit" loading={form.pending}>
            Save profile
          </Button>
        </fieldset>
      </form>
    </Card>
  );
}

function SettingsForm({ me }: { me: Me }) {
  const form = useForm({ schema: updateMeSchema, checkboxes: SETTINGS.map(([name]) => name), ...useSaveMe() });
  const boxes = (group: 'privacy' | 'notify') =>
    SETTINGS.filter((s) => s[2] === group).map(([name, label]) => (
      <Checkbox key={name} name={name} defaultChecked={me[name] === true}>
        {label}
      </Checkbox>
    ));
  return (
    <Card title="Privacy and notifications">
      <form onSubmit={form.onSubmit}>
        <fieldset disabled={!canEdit(me)} className="flex flex-col gap-2">
          {boxes('privacy')}
          <p className="mt-2 text-sm text-muted">Notification choices are saved for later. Nothing sends notifications yet.</p>
          {boxes('notify')}
          {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
          {form.done && <Alert tone="success">Settings saved.</Alert>}
          <Button type="submit" loading={form.pending}>
            Save settings
          </Button>
        </fieldset>
      </form>
    </Card>
  );
}

export function Profile({ me }: { me: Me }) {
  const client = useQueryClient();
  const preview: PublicProfile = me.publicPreview;
  return (
    <Page title="Your profile">
      <EditingNotice me={me} />
      <Card title="Profile photo">
        <Photos
          photos={me.avatar ? [me.avatar] : []}
          uploadPath="/me/avatar"
          alt="Your profile photo"
          disabled={!canEdit(me)}
          onChange={() => client.invalidateQueries({ queryKey: ['me'] })}
        />
      </Card>
      <DetailsForm me={me} />
      <SettingsForm me={me} />
      <Card title="What others see">
        {!me.visibleToOthers && <p>Your profile is hidden. This is how it would look if shown.</p>}
        <ProfileCard profile={preview} />
      </Card>
    </Page>
  );
}
