import { words } from '@pet/client';
import { Alert } from '@pet/ui';
import { when } from '../session';
import { PagedList } from './Paged';
import { cell, Table } from './Table';

type Request = { id: string; email: string; status: string; requestedAt: string };

function waiting(since: string) {
  const days = Math.floor((Date.now() - new Date(since).getTime()) / 86_400_000);
  return days < 1 ? 'Less than a day' : days === 1 ? '1 day' : `${days} days`;
}

export function DeletionRequests() {
  return (
    <PagedList<Request>
      title="Deletion requests"
      path="/admin/deletion-requests"
      queryKey={['deletion-requests']}
      empty="Nobody is waiting to be deleted."
      toolbar={
        <>
          <p>Longest waiting first. Opening this list is recorded.</p>
          <Alert tone="info">
            Nothing is deleted from this screen: how long data must be kept is not decided yet. Track what is done about each request
            outside the app.
          </Alert>
        </>
      }
    >
      {(requests) => (
        <Table label="Waiting requests" caption="Accounts waiting to be deleted, longest waiting first" headings={['Asked', 'Waiting', 'Email', 'Account']}>
          {requests.map((r) => (
            <tr key={r.id} className="align-top">
              <td className={`${cell} whitespace-nowrap`}>{when(r.requestedAt)}</td>
              <td className={`${cell} whitespace-nowrap`}>{waiting(r.requestedAt)}</td>
              {/* A minimum width keeps this from wrapping one letter per line; the table scrolls instead. */}
              <td className={`${cell} min-w-64 break-words`}>{r.email}</td>
              <td className={cell}>{words(r.status)}</td>
            </tr>
          ))}
        </Table>
      )}
    </PagedList>
  );
}
