import { api, ApiError, Loaded, orNull, useForm, words } from '@pet/client';
import { REPORT_STATUSES, REPORT_TRANSITIONS, reportStatusSchema, type ReportStatus } from '@pet/types';
import { Alert, Button, Card, Page, SelectField, TextAreaField, TextField } from '@pet/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { shortId, when } from '../session';
import { PagedList } from './Paged';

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
  targetOwner: { id: string; status: string; displayName?: string; bio?: string | null } | null;
  targetPet: { id: string; name: string; species: string; bio: string | null; deletedAt: string | null } | null;
  actions: { id: string; actorId: string; fromStatus: string; toStatus: string; reason: string; evidenceRef: string | null; createdAt: string }[];
};

const about = (r: Summary) => (r.targetPetId ? 'A pet' : r.targetOwnerId ? 'An owner' : 'The platform');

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
          <SelectField
            label="Show"
            value={status}
            onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}
            empty="All open cases"
            options={Object.fromEntries(REPORT_STATUSES.map((s) => [s, words(s)]))}
          />
        </>
      }
    >
      {(reports) => (
        <ul className="flex flex-col gap-2">
          {reports.map((r) => (
            <li key={r.id}>
              <Link to={`/reports/${r.id}`} className="flex flex-col rounded-lg bg-surface p-4 hover:underline">
                <span className="font-semibold">{words(r.category)}</span>
                <span className="text-muted">
                  {words(r.status)} · About: {about(r)} · {when(r.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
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
        <Page title={words(report.category)} wide>
          <p>
            <Link className="underline" to="/reports">Back to reports</Link>
          </p>
          <p className="text-muted">
            {words(report.status)} · Filed {when(report.createdAt)} by owner {shortId(report.reporterId)}
          </p>
          <Card title="What was reported">
            <p className="whitespace-pre-line">{report.details ?? 'No details were given.'}</p>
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
                    {words(a.fromStatus)} to {words(a.toStatus)}
                  </strong>{' '}
                  by {shortId(a.actorId)}, {when(a.createdAt)}
                  <span className="block whitespace-pre-line">{a.reason}</span>
                  {a.evidenceRef && <span className="block text-muted">Evidence: {a.evidenceRef}</span>}
                </li>
              ))}
            </ol>
          </Card>
          <Card title="Next step">
            {/* Keyed by status, so the form starts clean after each change. */}
            <StatusForm key={report.status} report={report} reload={() => query.refetch()} />
          </Card>
        </Page>
      )}
    </Loaded>
  );
}
