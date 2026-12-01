import { api, Loaded, words } from '@pet/client';
import type { AdminOverview, OverviewCount, OverviewPeriod } from '@pet/types';
import { Button, Card, Page } from '@pet/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ActivityChart } from './ActivityChart';

/** How this week compares with the one before. */
function change({ last7, previous7 }: OverviewCount) {
  if (last7 === previous7) return { text: 'Same as the week before', tone: 'text-muted' };
  // No percentage can be worked out from nothing.
  if (!previous7) return { text: 'None the week before', tone: 'text-muted' };
  const percent = Math.round(((last7 - previous7) / previous7) * 100);
  return percent > 0 ? { text: `Up ${percent}%`, tone: 'text-success' } : { text: `Down ${-percent}%`, tone: 'text-danger' };
}

function Stat({ label, count }: { label: string; count: OverviewCount }) {
  const id = useId();
  const { text, tone } = change(count);
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1 bg-surface p-5">
      <h2 id={id} className="font-semibold">
        {label}
      </h2>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-3xl font-bold">{count.last7.toLocaleString('en-IN')}</span>
        <span className={`text-sm font-semibold ${tone}`}>{text}</span>
      </p>
      <p className="text-sm text-muted">Last 7 days. {count.total.toLocaleString('en-IN')} in total</p>
    </div>
  );
}

/** Counts by name, each with a bar against the largest. */
function Bars({ rows, empty }: { rows: [name: string, count: number][]; empty: string }) {
  const most = Math.max(1, ...rows.map(([, count]) => count));
  if (!rows.length) return <p className="text-muted">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map(([name, count]) => (
        <li key={name}>
          <p className="flex justify-between gap-3">
            <span>{name}</span>
            <strong>{count.toLocaleString('en-IN')}</strong>
          </p>
          <div aria-hidden="true" className="h-1.5 rounded-r bg-primary" style={{ width: `${(count / most) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}

export function Dashboard() {
  const [period, setPeriod] = useState<OverviewPeriod>('daily');
  const query = useQuery({
    queryKey: ['overview', period],
    queryFn: () => api<AdminOverview>(`/admin/overview?period=${period}`),
    // The old numbers stay up while another period loads.
    placeholderData: keepPreviousData,
    gcTime: 0,
  });
  return (
    <Loaded query={query} title="Dashboard">
      {({ totals, series, species, cities, waiting }) => (
        <Page
          title="Dashboard"
          wide="site"
          action={
            <Button variant="secondary" onClick={() => query.refetch()} loading={query.isRefetching}>
              Refresh
            </Button>
          }
        >
          {/* The one-pixel gaps over a grey ground draw the dividers, however many columns fit. */}
          <div className="grid gap-px overflow-hidden rounded-3xl bg-line shadow-soft sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="New owners" count={totals.owners} />
            <Stat label="New pets" count={totals.pets} />
            <Stat label="New matches" count={totals.matches} />
            <Stat label="Messages sent" count={totals.messages} />
          </div>
          <ActivityChart series={series} period={period} onPeriod={setPeriod} />
          <div className="grid items-start gap-4 lg:grid-cols-3">
            <Card title="Waiting for staff">
              <ul className="divide-y divide-line">
                {(
                  [
                    ['/reports', 'Open reports', waiting.reports],
                    ['/media', 'Photos to review', waiting.photos],
                    ['/deletion-requests', 'Deletion requests', waiting.deletionRequests],
                  ] as const
                ).map(([to, label, count]) => (
                  <li key={to}>
                    <Link to={to} className="flex min-h-12 items-center justify-between gap-3 hover:underline">
                      <span>{label}</span>
                      <strong>{count}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Pets by kind">
              <Bars rows={species.map((s) => [words(s.species), s.count])} empty="No pets yet." />
            </Card>
            <Card title="Owners by city">
              <Bars rows={cities.map((c) => [c.city, c.count])} empty="Nobody has chosen a place yet." />
            </Card>
          </div>
        </Page>
      )}
    </Loaded>
  );
}
