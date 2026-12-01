import { api, ApiError, apiPage, useForm, words } from '@pet/client';
import {
  meetupFeedbackSchema,
  MEETUP_MAX_DAYS_AHEAD,
  PLACE_TYPES,
  proposeMeetupSchema,
  rescheduleMeetupSchema,
  respondMeetupSchema,
  SAFETY_CHECKLIST,
  type Place,
} from '@pet/types';
import { Alert, Button, Checkbox, Page, SelectField, TextField } from '@pet/ui';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EditingNotice } from '../common';
import { type Me } from '../session';
import { placeLabel, useLocalities } from './localities';
import { NOTICE_REFRESH_MS, useMarkRead } from './Notifications';

type Meetup = {
  id: string;
  matchId: string | null;
  status: 'PROPOSED' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED';
  version: number;
  startsAt: string;
  place: Place;
  placeType: string;
  proposedByMe: boolean;
  awaitingMe: boolean;
  past: boolean;
  pet: { petId: string; name: string } | null;
  otherOwnerId: string;
  feedbackGiven: boolean;
};

const MESSAGES = {
  startsAt: `Choose a time in the next ${MEETUP_MAX_DAYS_AHEAD} days.`,
  localityId: 'Choose a place from the list.',
  placeType: 'Choose a kind of place.',
  acknowledgeSafety: 'Confirm that you have read the safety checklist.',
  outcome: 'Choose what happened.',
  feltSafe: 'Say whether you felt safe.',
};

const reportLink = (ownerId: string) => `/report?owner=${ownerId}&category=UNSAFE_MEETUP`;

/** Plans change from the other side too, so every action ends by reading them again. */
function useRefreshMeetups() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['meetups'] });
}

/** A refusal because the plan moved on is explained, and the latest version is fetched. */
function useChangedRefresh(error: Error | null) {
  const client = useQueryClient();
  useEffect(() => {
    if (error instanceof ApiError && error.code === 'MEETUP_CHANGED') void client.invalidateQueries({ queryKey: ['meetups'] });
  }, [error, client]);
}

function SafetyCheck({ error }: { error?: string }) {
  return (
    <>
      <fieldset className="rounded-2xl border border-secondary p-4">
        <legend className="font-semibold">Safety checklist</legend>
        <ul className="list-disc space-y-1 pl-5">
          {SAFETY_CHECKLIST.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </fieldset>
      <Checkbox name="acknowledgeSafety" error={error}>
        I have read the safety checklist
      </Checkbox>
    </>
  );
}

/** Proposes a new plan, or new terms for an existing one. */
function PlanForm({ me, matchId, meetup, onDone }: { me: Me; matchId?: string; meetup?: Meetup; onDone: () => void }) {
  const places = useLocalities();
  const form = useForm({
    schema: meetup ? rescheduleMeetupSchema : proposeMeetupSchema,
    messages: MESSAGES,
    read: (data) => {
      const when = data.get('startsAt') as string;
      return {
        // The input gives local time; the API stores an instant.
        startsAt: when ? new Date(when).toISOString() : '',
        localityId: data.get('localityId'),
        placeType: data.get('placeType'),
        ...(data.get('acknowledgeSafety') ? { acknowledgeSafety: true } : {}),
        ...(meetup ? { version: meetup.version } : {}),
      };
    },
    send: (input) =>
      meetup ? api(`/meetups/${meetup.id}/reschedule`, input, 'PATCH') : api(`/matches/${matchId}/meetups`, input),
    onSuccess: onDone,
  });
  useChangedRefresh(form.failure);

  if (places.isPending) return <p role="status">Loading places…</p>;
  if (places.isError) {
    return (
      <>
        <Alert tone="error">We could not load the list of places. {places.error.message}</Alert>
        <Button variant="secondary" onClick={() => places.refetch()} loading={places.isFetching}>
          Load places again
        </Button>
      </>
    );
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
      <TextField label="Date and time" name="startsAt" type="datetime-local" hint="In your own time zone." error={form.errors.startsAt} />
      <SelectField
        label="Area"
        name="localityId"
        empty="Choose an area"
        defaultValue={me.localityId ?? ''}
        options={Object.fromEntries(places.data.map((p) => [p.id, placeLabel(p.city, p.isCityWide ? null : p.name)]))}
        error={form.errors.localityId}
      />
      <SelectField
        label="Kind of public place"
        name="placeType"
        empty="Choose one"
        options={Object.fromEntries(PLACE_TYPES.map((t) => [t, words(t)]))}
        hint="Agree the exact spot in chat. Never meet at a home."
        error={form.errors.placeType}
      />
      <SafetyCheck error={form.errors.acknowledgeSafety} />
      {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
      <Button type="submit" loading={form.pending}>
        {meetup ? 'Propose new plan' : 'Propose meetup'}
      </Button>
    </form>
  );
}

function Answer({ meetup }: { meetup: Meetup }) {
  const refresh = useRefreshMeetups();
  const path = `/meetups/${meetup.id}/respond`;
  const accept = useForm({
    schema: respondMeetupSchema,
    messages: MESSAGES,
    read: (data) => ({ version: meetup.version, accept: true, ...(data.get('acknowledgeSafety') ? { acknowledgeSafety: true } : {}) }),
    send: (input) => api(path, input, 'PATCH'),
    onSuccess: refresh,
  });
  const decline = useMutation({ mutationFn: () => api(path, { version: meetup.version, accept: false }, 'PATCH'), onSuccess: refresh });
  const failure = accept.failure ?? decline.error;
  useChangedRefresh(failure);
  return (
    <form className="flex flex-col gap-3" onSubmit={accept.onSubmit} noValidate>
      <SafetyCheck error={accept.errors.acknowledgeSafety} />
      <Button type="submit" loading={accept.pending} disabled={decline.isPending}>
        Accept
      </Button>
      <Button type="button" variant="secondary" loading={decline.isPending} disabled={accept.pending} onClick={() => decline.mutate()}>
        Decline
      </Button>
      {failure && <Alert tone="error">{failure.message}</Alert>}
    </form>
  );
}

function Feedback({ meetup }: { meetup: Meetup }) {
  const refresh = useRefreshMeetups();
  const [unsafe, setUnsafe] = useState(false);
  const form = useForm({
    schema: meetupFeedbackSchema,
    messages: MESSAGES,
    read: (data) => ({ outcome: data.get('outcome'), ...(data.get('feltSafe') ? { feltSafe: data.get('feltSafe') === 'yes' } : {}) }),
    send: async (input) => {
      await api(`/meetups/${meetup.id}/feedback`, input);
      setUnsafe(!input.feltSafe);
    },
    onSuccess: () => void refresh(),
  });
  if (form.done || meetup.feedbackGiven) {
    return (
      <>
        <p>Thank you. Your feedback is private.</p>
        {unsafe && (
          <Alert tone="info">
            If something was wrong, <Link className="underline" to={reportLink(meetup.otherOwnerId)}>report it to the moderators</Link>. If
            anyone is in danger, contact the local authorities.
          </Alert>
        )}
      </>
    );
  }
  return (
    <form className="flex flex-col gap-3" onSubmit={form.onSubmit} noValidate>
      <SelectField
        label="What happened?"
        name="outcome"
        empty="Choose one"
        options={{ MET: 'We met', OTHER_DID_NOT_SHOW: 'The other owner did not come', DID_NOT_HAPPEN: 'It did not happen' }}
        error={form.errors.outcome}
      />
      <SelectField label="Did you feel safe?" name="feltSafe" empty="Choose one" options={{ yes: 'Yes', no: 'No' }} error={form.errors.feltSafe} />
      {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
      <Button type="submit" variant="secondary" loading={form.pending}>
        Send private feedback
      </Button>
    </form>
  );
}

/** One line saying where a plan stands. The words carry the meaning, not colour. */
function standing({ status, past, proposedByMe }: Meetup) {
  if (status === 'CANCELLED') return 'Cancelled. Do not go.';
  if (status === 'DECLINED') return 'Declined';
  if (status === 'CONFIRMED') return past ? 'Took place or was due' : 'Confirmed by both of you';
  if (past) return 'Expired without an answer';
  return proposedByMe ? 'Waiting for their answer' : 'Waiting for your answer';
}

function MeetupItem({ me, meetup }: { me: Me; meetup: Meetup }) {
  const [changing, setChanging] = useState(false);
  const refresh = useRefreshMeetups();
  const cancel = useMutation({ mutationFn: () => api(`/meetups/${meetup.id}/cancel`, {}, 'PATCH'), onSuccess: refresh });
  useChangedRefresh(cancel.error);
  const open = !meetup.past && (meetup.status === 'PROPOSED' || meetup.status === 'CONFIRMED');
  const canAnswer = me.status === 'ACTIVE' && open && !!meetup.matchId;
  const when = new Date(meetup.startsAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' });

  return (
    <article aria-label={`Meetup on ${when}`} className="flex flex-col gap-3 rounded-2xl bg-surface shadow-soft p-4">
      <h2 className="text-lg font-semibold">{when}</h2>
      <p>
        {words(meetup.placeType)} in {[meetup.place.locality, meetup.place.city].filter(Boolean).join(', ')}
      </p>
      <p className="font-medium">{standing(meetup)}</p>
      {meetup.matchId && meetup.pet && (
        <Link className="underline" to={`/matches/${meetup.matchId}`}>
          Chat about {meetup.pet.name}
        </Link>
      )}
      {canAnswer && meetup.awaitingMe && <Answer key={meetup.version} meetup={meetup} />}
      {canAnswer && (
        <Button variant="secondary" aria-expanded={changing} onClick={() => setChanging(!changing)}>
          {changing ? 'Keep the current plan' : 'Change time or place'}
        </Button>
      )}
      {canAnswer && changing && (
        <PlanForm
          me={me}
          meetup={meetup}
          onDone={() => {
            setChanging(false);
            void refresh();
          }}
        />
      )}
      {open && (
        <Button variant="destructive" loading={cancel.isPending} onClick={() => window.confirm('Cancel this meetup?') && cancel.mutate()}>
          Cancel meetup
        </Button>
      )}
      {cancel.error && <Alert tone="error">{cancel.error.message}</Alert>}
      {meetup.past && meetup.status === 'CONFIRMED' && <Feedback meetup={meetup} />}
      <Link className="py-2 underline" to={reportLink(meetup.otherOwnerId)}>
        Report a safety concern
      </Link>
    </article>
  );
}

export function Meetups({ me }: { me: Me }) {
  useMarkRead(me.status === 'ACTIVE', (n) => n.type.startsWith('MEETUP_'));
  const meetups = useInfiniteQuery({
    queryKey: ['meetups'],
    queryFn: ({ pageParam }) => apiPage<Meetup>('/meetups', pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    gcTime: 0,
  });
  const list = meetups.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Page title="Meetups">
      <EditingNotice me={me} />
      <p>
        <Link className="underline" to="/matches">Back to matches</Link>
      </p>
      {meetups.isPending && <p role="status">Loading…</p>}
      {meetups.isError && (
        <>
          <Alert tone="error">{meetups.error.message}</Alert>
          <Button onClick={() => meetups.refetch()} loading={meetups.isFetching}>
            Try again
          </Button>
        </>
      )}
      {meetups.data && !list.length && <p>No meetups yet. Plan one from a chat with a match.</p>}
      {list.map((meetup) => (
        <MeetupItem key={meetup.id} me={me} meetup={meetup} />
      ))}
      {meetups.hasNextPage && (
        <Button variant="secondary" loading={meetups.isFetchingNextPage} onClick={() => meetups.fetchNextPage()}>
          Show more
        </Button>
      )}
    </Page>
  );
}

export function NewMeetup({ me }: { me: Me }) {
  const matchId = useParams().matchId!;
  const navigate = useNavigate();
  const refresh = useRefreshMeetups();
  return (
    <Page title="Plan a meetup">
      <EditingNotice me={me} />
      <p>
        <Link className="underline" to={`/matches/${matchId}`}>Back to the chat</Link>
      </p>
      <p>The other owner has to accept before it is agreed.</p>
      {me.status === 'ACTIVE' && (
        <PlanForm
          me={me}
          matchId={encodeURIComponent(matchId)}
          onDone={() => {
            void refresh();
            navigate('/meetups');
          }}
        />
      )}
    </Page>
  );
}

/** In a chat: the plan that is coming up, or the way to make one. */
export function ChatMeetup({ matchId }: { matchId: string }) {
  const meetups = useQuery({
    queryKey: ['meetups', matchId],
    queryFn: async () => (await apiPage<Meetup>(`/meetups?matchId=${encodeURIComponent(matchId)}`)).items,
    gcTime: 0,
    refetchInterval: NOTICE_REFRESH_MS,
  });
  if (!meetups.data) return null;
  const next = meetups.data.find((m) => !m.past && (m.status === 'PROPOSED' || m.status === 'CONFIRMED'));
  return (
    <p className="rounded-2xl bg-primary-soft p-3 text-center text-sm">
      {next ? (
        <>
          Meetup {new Date(next.startsAt).toLocaleString()}: {standing(next)}.{' '}
          <Link className="underline" to="/meetups">View meetup</Link>
        </>
      ) : (
        <Link className="underline" to={`/matches/${matchId}/meetup`}>Plan a meetup</Link>
      )}
    </p>
  );
}
