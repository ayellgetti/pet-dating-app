import { shortId, when } from '../session';
import { PagedList } from './Paged';

type Entry = { id: string; actorId: string | null; action: string; targetType: string; targetId: string; metadata: unknown; createdAt: string };

export function Audit() {
  return (
    <PagedList<Entry> title="Audit log" path="/admin/audit-logs" queryKey={['audit']} empty="Nothing has been recorded yet.">
      {(entries) => (
        // Scrolls sideways on narrow screens; focusable so the keyboard can scroll it too.
        <div className="overflow-x-auto rounded-2xl bg-surface shadow-soft" tabIndex={0} role="region" aria-label="Audit entries">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Recorded actions, newest first</caption>
            <thead>
              <tr>
                {['When', 'Action', 'By', 'On', 'Detail'].map((heading) => (
                  <th key={heading} scope="col" className="p-2">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-t border-border align-top">
                  <td className="whitespace-nowrap p-2">{when(e.createdAt)}</td>
                  <td className="p-2">{e.action}</td>
                  <td className="p-2">{e.actorId ? shortId(e.actorId) : 'Server command'}</td>
                  <td className="whitespace-nowrap p-2">
                    {e.targetType} {shortId(e.targetId)}
                  </td>
                  {/* A minimum width keeps this from wrapping one letter per line; the table scrolls instead. */}
                  <td className="min-w-64 break-words p-2">{e.metadata ? JSON.stringify(e.metadata) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PagedList>
  );
}
