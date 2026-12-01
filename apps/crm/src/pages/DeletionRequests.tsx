import { words } from '@pet/client';
import { Alert } from '@pet/ui';
import { when } from '../session';
import { PagedList } from './Paged';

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
        // Scrolls sideways on narrow screens; focusable so the keyboard can scroll it too.
        <div className="overflow-x-auto rounded-2xl bg-surface shadow-soft" tabIndex={0} role="region" aria-label="Waiting requests">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Accounts waiting to be deleted, longest waiting first</caption>
            <thead>
              <tr>
                {['Asked', 'Waiting', 'Email', 'Account'].map((heading) => (
                  <th key={heading} scope="col" className="p-2">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id} className="border-t border-border align-top">
                  <td className="whitespace-nowrap p-2">{when(r.requestedAt)}</td>
                  <td className="whitespace-nowrap p-2">{waiting(r.requestedAt)}</td>
                  {/* A minimum width keeps this from wrapping one letter per line; the table scrolls instead. */}
                  <td className="min-w-64 break-words p-2">{r.email}</td>
                  <td className="p-2">{words(r.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PagedList>
  );
}
