import { api, ApiError, Loaded, orNull, useForm, words } from '@pet/client';
import {
  REPORT_STATUSES,
  REPORT_TRANSITIONS,
  reportStatusSchema,
  suspensionSchema,
  type ReportSnapshot,
  type ReportStatus,
} from '@pet/types';
import { Alert, Button, Card, Page, SelectField, TextAreaField, TextField } from '@pet/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { shortId, when } from '../session';
import { PagedList } from './Paged';
import { cell, Table } from './Table';

type Summary = {
  id: string;
  category: string;
  status: ReportStatus;
  createdAt: string;
  reporterId: string;
  targetOwnerId: string | null;
  targetPetId: string | null;
};
type Report = Summary & {
  details: string | null;
  snapshot: ReportSnapshot | null;
  targetOwner: { id: string; status: string; displayName?: string; bio?: string | null } | null;
  targetPet: { id: string; name: string; species: string; bio: string | null; deletedAt: string | null } | null;
  actions: {
    id: string;
    actorId: string;
    fromStatus: string;
    toStatus: string;
    accountAction: 'SUSPENDED' | 'RESTORED' | null;
    reason: string;
    evidenceRef: string | null;
    createdAt: string;
  }[];
};

const about = (r: Summary) => (r.targetPetId ? 'A pet' : r.targetOwnerId ? 'An owner' : 'The platform');

/** New cases stand out and finished ones fade. The word carries the meaning. */
const statusTone: Partial<Record<ReportStatus, string>> = {
  NEW: 'bg-primary-soft text-primary-strong',
  NO_VIOLATION: 'bg-line text-muted',
  CLOSED: 'bg-line text-muted',
};

export function Reports() {
  // Kept in the address, so going back from a case returns to the same list.
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  return (
    <PagedList<Summary>
      title="Reports"
      path={status ? `/admin/reports?status=${encodeURIComponent(status)}` : '/admin/reports'}
      queryKey={['reports', status]}
      empty="No reports here."
      toolbar={
        <>
          <p>Oldest first. Reports you filed, or are named in, are left out.</p>
          <div className="w-full max-w-xs">
            <SelectField
              label="Show"
              value={status}
              onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}
              empty="All open cases"
              options={Object.fromEntries(REPORT_STATUSES.map((s) => [s, words(s)]))}
            />
          </div>
        </>
      }
    >
      {(reports) => (
        <Table label="Report queue" caption="Reports, oldest first" headings={['Reason', 'Status', 'About', 'Filed', 'Reporter']}>
          {reports.map((r) => (
            <tr key={r.id}>
              <td className={`${cell} whitespace-nowrap`}>
                <Link to={`/reports/${r.id}`} className="flex min-h-11 items-center font-semibold text-primary-strong underline">
                  {words(r.category)}
                </Link>
              </td>
              <td className={cell}>
                <span className={`whitespace-nowrap rounded-full px-3 py-1 font-semibold ${statusTone[r.status] ?? 'border border-border'}`}>
                  {words(r.status)}
                </span>
              </td>
              <td className={`${cell} whitespace-nowrap`}>{about(r)}</td>
              <td className={`${cell} whitespace-nowrap`}>{when(r.createdAt)}</td>
              <td className={cell}>{shortId(r.reporterId)}</td>
            </tr>
          ))}
        </Table>
      )}
    </PagedList>
  );
}

function StatusForm({ report, reload }: { report: Report; reload: () => unknown }) {
  const client = useQueryClient();
  const next = REPORT_TRANSITIONS[report.status];
  const form = useForm({
    schema: reportStatusSchema,
    read: (data) => ({ status: data.get('status'), reason: data.get('reason'), evidenceRef: orNull(data, 'evidenceRef') }),
    messages: { reason: 'Give a reason for this change.', evidenceRef: 'Keep this under 200 characters.' },
    send: (input) => api(`/admin/reports/${report.id}/status`, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['reports'] });
      void client.invalidateQueries({ queryKey: ['notifications'] });
      reload();
    },
  });
  if (!next.length) return <p>This case is closed.</p>;
  const stale = form.failure instanceof ApiError && form.failure.status === 409;
  return (
    <form className="flex flex-col gap-3" onSubmit={form.onSubmit} noValidate>
      <SelectField label="New status" name="status" options={Object.fromEntries(next.map((s) => [s, words(s)]))} />
      <TextAreaField label="Reason" name="reason" error={form.errors.reason} />
      <TextField label="Evidence reference (optional)" name="evidenceRef" error={form.errors.evidenceRef} />
      {next.includes('ACTIONED') && (
        <p className="text-sm text-muted">“Actioned” records the outcome only. It does not warn, restrict or suspend anyone.</p>
      )}
      {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
      {stale && (
        <Button type="button" variant="secondary" onClick={reload}>
          Reload case
        </Button>
      )}
      <Button type="submit" loading={form.pending}>
        Change status
      </Button>
    </form>
  );
}

/** The text as the reporter would have seen it. Anything below it can have been edited since. */
function AsFiled({ snapshot }: { snapshot: ReportSnapshot | null }) {
  if (!snapshot) return <p className="text-muted">No copy of the text was saved with this report.</p>;
  const { owner, pet } = snapshot;
  return (
    <section aria-label="As it read when reported">
      <h3 className="font-semibold">As it read when reported</h3>
      <p>
        <strong>Owner:</strong> {owner.displayName}
        {owner.bio && <span className="block whitespace-pre-line">{owner.bio}</span>}
      </p>
      {pet && (
        <p>
          <strong>Pet:</strong> {[pet.name, pet.breed].filter(Boolean).join(', ')}
          {pet.bio && <span className="block whitespace-pre-line">{pet.bio}</span>}
        </p>
      )}
      <p className="text-sm text-muted">Photos are not copied. The owner can change or remove them.</p>
    </section>
  );
}

/** Suspends or restores the reported owner. The API decides who may; a refusal is shown as it comes. */
function AccountForm({ report, reload }: { report: Report; reload: () => unknown }) {
  const owner = report.targetOwner!;
  const suspended = owner.status === 'SUSPENDED';
  const name = owner.displayName ?? 'this owner';
  const form = useForm({
    schema: suspensionSchema,
    read: (data) => ({ suspended: !suspended, reason: data.get('reason'), evidenceRef: orNull(data, 'evidenceRef') }),
    messages: { reason: 'Give a reason for this.', evidenceRef: 'Keep this under 200 characters.' },
    // Runs once the form is otherwise valid, so nobody confirms something that cannot be sent.
    check: (): Record<string, string> => {
      const question = suspended
        ? `Restore ${name}? They will be able to sign in again.`
        : `Suspend ${name}? They are signed out, cannot sign in, and their upcoming meetups are cancelled.`;
      return window.confirm(question) ? {} : { confirm: 'Not confirmed.' };
    },
    send: (input) => api(`/admin/reports/${report.id}/suspension`, input),
    onSuccess: reload,
  });
  if (owner.status === 'DELETED') return <p>This account has been deleted.</p>;
  if (!suspended && (report.status === 'NO_VIOLATION' || report.status === 'CLOSED')) {
    return <p>An account cannot be suspended from a case that is closed or found no violation.</p>;
  }
  const stale = form.failure instanceof ApiError && form.failure.status === 409;
  return (
    <form className="flex flex-col gap-3" onSubmit={form.onSubmit} noValidate>
      <p>
        {suspended
          ? 'Restoring does not bring back cancelled meetups.'
          : 'Suspension lasts until someone restores the account. The owner is not told by email.'}
      </p>
      <TextAreaField label={suspended ? 'Reason for restoring' : 'Reason for suspending'} name="reason" error={form.errors.reason} />
      <TextField label="Account evidence reference (optional)" name="evidenceRef" error={form.errors.evidenceRef} />
      {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
      {stale && (
        <Button type="button" variant="secondary" onClick={reload}>
          Reload case
        </Button>
      )}
      <Button type="submit" variant={suspended ? 'primary' : 'destructive'} loading={form.pending}>
        {suspended ? 'Restore account' : 'Suspend account'}
      </Button>
    </form>
  );
}

export function ReportDetail() {
  const id = useParams().reportId!;
  const query = useQuery({
    queryKey: ['report', id],
    queryFn: () => api<Report>(`/admin/reports/${encodeURIComponent(id)}`),
    // Every fetch is written to the audit log, so fetch when a person opens the case and not in the background.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return (
    <Loaded query={query} title="Report">
      {(report) => (
        <Page title={words(report.category)} wide="site">
          <p>
            <Link className="underline" to="/reports">Back to reports</Link>
          </p>
          <p className="text-muted">
            {words(report.status)} · Filed {when(report.createdAt)} by owner {shortId(report.reporterId)}
          </p>
          {/* On a wide screen the evidence is on the left and what to do about it on the right. */}
          <div className="grid items-start gap-4 lg:grid-cols-3">
            <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
              <Card title="What was reported">
                <p className="whitespace-pre-line">{report.details ?? 'No details were given.'}</p>
                {report.targetOwner && (
                  <>
                    <AsFiled snapshot={report.snapshot} />
                    <h3 className="font-semibold">As it is now</h3>
                  </>
                )}
                {report.targetOwner && (
                  <p>
                    <strong>Owner:</strong> {report.targetOwner.displayName ?? 'Unknown'} ({shortId(report.targetOwner.id)}), account{' '}
                    {words(report.targetOwner.status).toLowerCase()}
                    {report.targetOwner.bio && <span className="block whitespace-pre-line">{report.targetOwner.bio}</span>}
                  </p>
                )}
                {report.targetPet && (
                  <p>
                    <strong>Pet:</strong> {report.targetPet.name}, {words(report.targetPet.species).toLowerCase()}
                    {report.targetPet.deletedAt && ' (deleted by the owner)'}
                    {report.targetPet.bio && <span className="block whitespace-pre-line">{report.targetPet.bio}</span>}
                  </p>
                )}
                {!report.targetOwner && !report.targetPet && <p>This is about the platform.</p>}
              </Card>
              <Card title="History">
                {!report.actions.length && <p>No changes yet.</p>}
                <ol className="flex flex-col gap-2">
                  {report.actions.map((a) => (
                    <li key={a.id}>
                      <strong>
                        {a.accountAction ? `Account ${words(a.accountAction).toLowerCase()}` : `${words(a.fromStatus)} to ${words(a.toStatus)}`}
                      </strong>{' '}
                      by {shortId(a.actorId)}, {when(a.createdAt)}
                      <span className="block whitespace-pre-line">{a.reason}</span>
                      {a.evidenceRef && <span className="block text-muted">Evidence: {a.evidenceRef}</span>}
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              {report.targetOwner && (
                <Card title="Account">
                  <p role="status">
                    {report.targetOwner.displayName ?? 'This owner'}: account {words(report.targetOwner.status).toLowerCase()}.
                  </p>
                  {/* Keyed by status, so the form starts clean after each change. */}
                  <AccountForm key={report.targetOwner.status} report={report} reload={() => query.refetch()} />
                </Card>
              )}
              <Card title="Next step">
                {/* Keyed by status, so the form starts clean after each change. */}
                <StatusForm key={report.status} report={report} reload={() => query.refetch()} />
              </Card>
            </div>
          </div>
        </Page>
      )}
    </Loaded>
  );
}
