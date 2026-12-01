import { shortId, when } from '../session';
import { PagedList } from './Paged';
import { cell, Table } from './Table';

type Entry = { id: string; actorId: string | null; action: string; targetType: string; targetId: string; metadata: unknown; createdAt: string };

export function Audit() {
  return (
    <PagedList<Entry> title="Audit log" path="/admin/audit-logs" queryKey={['audit']} empty="Nothing has been recorded yet.">
      {(entries) => (
        <Table label="Audit entries" caption="Recorded actions, newest first" headings={['When', 'Action', 'By', 'On', 'Detail']}>
          {entries.map((e) => (
            <tr key={e.id} className="align-top">
              <td className={`${cell} whitespace-nowrap`}>{when(e.createdAt)}</td>
              <td className={cell}>{e.action}</td>
              <td className={cell}>{e.actorId ? shortId(e.actorId) : 'Server command'}</td>
              <td className={`${cell} whitespace-nowrap`}>
                {e.targetType} {shortId(e.targetId)}
              </td>
              {/* A minimum width keeps this from wrapping one letter per line; the table scrolls instead. */}
              <td className={`${cell} min-w-64 break-words`}>{e.metadata ? JSON.stringify(e.metadata) : ''}</td>
            </tr>
          ))}
        </Table>
      )}
    </PagedList>
  );
}
