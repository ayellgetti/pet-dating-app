import { api, orNull, useForm } from '@pet/client';
import { updateMeSchema } from '@pet/types';
import { Alert, Button, Card, Checkbox, Page, TextAreaField, TextField } from '@pet/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { EditingNotice } from '../common';
import { Back, Camera, Person } from '../icons';
import { ACCEPT, PhotoStatus, REVIEW, usePhotoChanges } from '../Photos';
import { canEdit, type Me } from '../session';
import { LocationField } from './LocationField';

const SETTINGS: [name: keyof Me & string, label: string, group: 'privacy' | 'notify'][] = [
  ['profileVisible', 'Show my profile to other signed-in owners', 'privacy'],
  ['showLocation', 'Show my city and area on my profile', 'privacy'],
  ['notifyMatches', 'Tell me about new matches', 'notify'],
  ['notifyMessages', 'Tell me about new messages', 'notify'],
  ['notifyMeetups', 'Tell me about meetup requests and changes', 'notify'],
  ['marketingEmails', 'Send me product news by email', 'notify'],
];

function useSaveMe() {
  const client = useQueryClient();
  return {
    send: (input: unknown) => api<Me>('/me', input, 'PATCH'),
    onSuccess: (me: Me) => client.setQueryData(['me'], me),
  };
}

/** The picture, changed from the camera button on its edge. */
function AvatarPicker({ me }: { me: Me }) {
  const client = useQueryClient();
  const changes = usePhotoChanges('/me/avatar', () => client.invalidateQueries({ queryKey: ['me'] }));
  const { add, remove, choose } = changes;
  const off = !canEdit(me);
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="relative">
        {me.avatar ? (
          <img src={`/api/media/${me.avatar.id}`} alt="Your profile photo" className="h-32 w-32 rounded-full object-cover ring-4 ring-primary-soft" />
        ) : (
          <span className="flex h-32 w-32 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Person className="h-14 w-14" />
          </span>
        )}
        <label className={`absolute -right-1 bottom-0 flex h-11 w-11 items-center justify-center rounded-full bg-primary text-surface shadow-lift focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-secondary ${off ? 'opacity-60' : 'cursor-pointer'}`}>
          <Camera className="h-5 w-5" />
          <input type="file" aria-label="Change profile photo" accept={ACCEPT} className="sr-only" disabled={off || add.isPending} onChange={(e) => choose(e.target)} />
        </label>
      </div>
      {me.avatar && (
        <>
          <p className="text-sm text-muted">{REVIEW[me.avatar.moderationStatus]}</p>
          <button
            type="button"
            className="min-h-11 px-3 text-sm text-danger underline disabled:opacity-60"
            disabled={off || remove.isPending}
            onClick={() => window.confirm('Remove this photo?') && remove.mutate(me.avatar!.id)}
          >
            Remove photo
          </button>
        </>
      )}
      <PhotoStatus {...changes} />
    </div>
  );
}

/** Flat fields with a line beneath, in place of the pill outline. */
const UNDERLINED =
  '[&_label]:text-muted [&_input]:rounded-none [&_input]:border-0 [&_input]:border-b [&_input]:bg-transparent [&_input]:px-1 [&_select]:rounded-none [&_select]:border-0 [&_select]:border-b [&_select]:bg-transparent [&_select]:px-0 [&_textarea]:rounded-none [&_textarea]:border-0 [&_textarea]:border-b [&_textarea]:bg-transparent [&_textarea]:px-1';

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
          <p className="mt-2 text-sm text-muted">Notifications appear in the app only; nothing is emailed or pushed. Cancelled meetups are always shown. Product news is not sent yet.</p>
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

export function ProfileEdit({ me }: { me: Me }) {
  const details = useForm({
    schema: updateMeSchema,
    read: (data) => ({
      displayName: data.get('displayName'),
      bio: orNull(data, 'bio'),
      // Left out while the list is not on screen, so saving cannot wipe a chosen place.
      ...(data.has('localityId') ? { localityId: orNull(data, 'localityId') } : {}),
    }),
    ...useSaveMe(),
  });
  return (
    <Page
      title="Edit profile"
      heading={
        <div className="flex min-h-11 items-center justify-center">
          <Link to="/profile" aria-label="Back to profile" className="absolute left-0 flex h-11 w-11 items-center justify-center rounded-full hover:bg-primary-soft">
            <Back />
          </Link>
          <h1 className="text-2xl font-bold">Edit profile</h1>
        </div>
      }
      action={
        <button
          type="submit"
          form="profile-form"
          aria-label="Save profile"
          disabled={!canEdit(me) || details.pending}
          className="min-h-11 px-2 font-semibold text-primary-strong disabled:opacity-60"
        >
          Save
        </button>
      }
    >
      <EditingNotice me={me} />
      <AvatarPicker me={me} />
      <form id="profile-form" onSubmit={details.onSubmit} noValidate>
        <fieldset disabled={!canEdit(me)} className={`flex flex-col gap-4 ${UNDERLINED}`}>
          <TextField label="Your name" name="displayName" defaultValue={me.displayName} error={details.errors.displayName} />
          <TextField label="Email" type="email" value={me.email} readOnly hint="Your email cannot be changed here." />
          <LocationField me={me} error={details.errors.localityId} />
          <TextAreaField label="About you (optional)" name="bio" rows={3} defaultValue={me.bio ?? ''} hint="Others may read this. Do not include your address or phone number." error={details.errors.bio} />
          {details.failure && <Alert tone="error">{details.failure.message}</Alert>}
          {details.done && <Alert tone="success">Profile saved.</Alert>}
        </fieldset>
      </form>
      <SettingsForm me={me} />
    </Page>
  );
}
