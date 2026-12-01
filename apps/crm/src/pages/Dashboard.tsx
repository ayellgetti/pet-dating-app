import { api, Loaded, words } from '@pet/client';
import { OVERVIEW_METRICS, OVERVIEW_RANGES, type AdminOverview, type OverviewMetric, type OverviewRange } from '@pet/types';
import { Button, Card, Page } from '@pet/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { waited } from '../session';
import { NOW, TrendChart } from './TrendChart';

const RANGES: Record<OverviewRange, { name: string; before: string }> = {
  '7d': { name: 'Last 7 days', before: 'the 7 days before' },
  '30d': { name: 'Last 30 days', before: 'the 30 days before' },
  '90d': { name: 'Last 90 days', before: 'the 90 days before' },
  '52w': { name: 'Last 52 weeks', before: 'the 52 weeks before' },
};
const LABELS: Record<OverviewMetric, string> = { owners: 'New owners', pets: 'New pets', matches: 'New matches', messages: 'Messages sent' };

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const number = (n: number) => n.toLocaleString('en-IN');

/** How this period compares with the one before it, in words. */
function change(now: number, before: number) {
  if (now === before) return { text: 'Same as before', tone: 'text-muted' };
  // No percentage can be worked out from nothing.
  if (!before) return { text: 'None before', tone: 'text-muted' };
  const percent = Math.round(((now - before) / before) * 100);
  return percent > 0 ? { text: `Up ${percent}%`, tone: 'text-success' } : { text: `Down ${-percent}%`, tone: 'text-danger' };
}

/** A small line of the period. The numbers are in the chart and its table, so this is only for the eye. */
function Sparkline({ values }: { values: number[] }) {
  const top = Math.max(1, ...values);
  const last = Math.max(1, values.length - 1);
  const line = values.map((value, i) => `${i ? 'L' : 'M'}${(i / last) * 100} ${28 - (value / top) * 26}`).join(' ');
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-10 w-full overflow-visible" aria-hidden="true">
      <path d={`${line} L100 30 L0 30 Z`} fill={NOW} fillOpacity="0.08" />
      <path d={line} fill="none" stroke={NOW} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Measure({ metric, data, chosen, onChoose }: { metric: OverviewMetric; data: AdminOverview; chosen: boolean; onChoose: () => void }) {
  const { total, now, before } = data.metrics[metric];
  const { text, tone } = change(sum(now), sum(before));
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onChoose}
      className={`flex flex-col gap-1 p-5 text-left hover:bg-primary-soft/50 ${chosen ? 'bg-primary-soft/60 ring-2 ring-inset ring-primary' : 'bg-surface'}`}
    >
      <span className="font-semibold">{LABELS[metric]}</span>
      <span className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-3xl font-bold">{number(sum(now))}</span>
        <span className={`text-sm font-semibold ${tone}`}>{text}</span>
      </span>
      <Sparkline values={now} />
      <span className="text-sm text-muted">{number(total)} in total</span>
    </button>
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
            <strong>{number(count)}</strong>
          </p>
          <div aria-hidden="true" className="h-1.5 rounded-r bg-primary" style={{ width: `${(count / most) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}

function Funnel({ steps }: { steps: AdminOverview['funnel'] }) {
  const first = steps[0]?.count ?? 0;
  return (
    <Card title="Where owners get to">
      <p className="text-sm text-muted">Each step counts only the owners who reached the one before. Staff are left out.</p>
      <ul className="flex flex-col gap-3">
        {steps.map((step) => (
          <li key={step.key}>
            <p className="flex items-baseline justify-between gap-3">
              <span>{step.label}</span>
              <span className="shrink-0">
                <strong>{number(step.count)}</strong>
                <span className="inline-block w-14 text-right text-sm text-muted">{first ? Math.round((step.count / first) * 100) : 0}%</span>
              </span>
            </p>
            <div aria-hidden="true" className="h-2 rounded-r bg-primary" style={{ width: `${first ? (step.count / first) * 100 : 0}%` }} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Safety({ safety, waiting }: Pick<AdminOverview, 'safety' | 'waiting'>) {
  const reports = change(safety.reports.now, safety.reports.before);
  const nothing = !waiting.reports && !waiting.photos && !waiting.deletionRequests;
  return (
    <Card title="Safety and moderation">
      <h3 className="font-semibold">Waiting for staff</h3>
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
      {nothing && <p className="text-muted">Nothing is waiting.</p>}
      {waiting.oldestNewReport && <p className="text-sm">Oldest new report has waited {waited(waiting.oldestNewReport)}.</p>}
      {waiting.oldestPhoto && <p className="text-sm">Oldest photo has waited {waited(waiting.oldestPhoto)}.</p>}

      <h3 className="mt-2 font-semibold">In this period</h3>
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
        <dt>Reports filed</dt>
        <dd>
          <strong>{number(safety.reports.now)}</strong> <span className={`text-sm font-semibold ${reports.tone}`}>{reports.text}</span>
        </dd>
        <dt>Cases closed</dt>
        <dd className="font-bold">{number(safety.casesClosed)}</dd>
        <dt>Photos approved</dt>
        <dd className="font-bold">{number(safety.photosApproved)}</dd>
        <dt>Photos rejected</dt>
        <dd className="font-bold">{number(safety.photosRejected)}</dd>
      </dl>

      <h3 className="mt-2 font-semibold">Reports by category</h3>
      <Bars rows={safety.categories.map((c) => [words(c.category), c.count])} empty="No reports in this period." />
    </Card>
  );
}

export function Dashboard() {
  const [range, setRange] = useState<OverviewRange>('30d');
  const [metric, setMetric] = useState<OverviewMetric>('owners');
  const query = useQuery({
    queryKey: ['overview', range],
    queryFn: () => api<AdminOverview>(`/admin/overview?range=${range}`),
    // The old numbers stay up, dimmed, while another range loads.
    placeholderData: keepPreviousData,
    gcTime: 0,
  });
  return (
    <Loaded query={query} title="Dashboard">
      {(data) => (
        <Page
          title="Dashboard"
          wide="site"
          action={
            <Button variant="secondary" onClick={() => query.refetch()} loading={query.isRefetching}>
              Refresh
            </Button>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              Compared with {RANGES[range].before}. Days run from midnight UTC, and the last one is today.
            </p>
            <div role="group" aria-label="Range" className="flex rounded-xl border border-line bg-surface p-1">
              {OVERVIEW_RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={r === range}
                  onClick={() => setRange(r)}
                  className="min-h-11 rounded-lg px-3 text-sm aria-pressed:bg-primary-soft aria-pressed:font-semibold aria-pressed:text-primary-strong sm:px-4"
                >
                  {RANGES[r].name}
                </button>
              ))}
            </div>
          </div>

          <div aria-busy={query.isPlaceholderData} className={`flex flex-col gap-4 transition-opacity ${query.isPlaceholderData ? 'opacity-60' : ''}`}>
            {/* The one-pixel gaps over a grey ground draw the dividers, however many columns fit. */}
            <div role="group" aria-label="Measures" className="grid gap-px overflow-hidden rounded-3xl bg-line shadow-soft sm:grid-cols-2 xl:grid-cols-4">
              {OVERVIEW_METRICS.map((m) => (
                <Measure key={m} metric={m} data={data} chosen={m === metric} onChoose={() => setMetric(m)} />
              ))}
            </div>
            <TrendChart overview={data} metric={metric} label={LABELS[metric]} />
            {/* One column on a phone. Wide: the safety panel on the right is as tall as the three on the left. */}
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <div className="lg:col-start-1">
                <Funnel steps={data.funnel} />
              </div>
              <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
                <Safety safety={data.safety} waiting={data.waiting} />
              </div>
              <div className="lg:col-start-1">
                <Card title="Pets by kind">
                  <Bars rows={data.species.map((s) => [words(s.species), s.count])} empty="No pets yet." />
                </Card>
              </div>
              <div className="lg:col-start-1">
                <Card title="Owners by city">
                  <Bars rows={data.cities.map((c) => [c.city, c.count])} empty="Nobody has chosen a place yet." />
                </Card>
              </div>
            </div>
          </div>
        </Page>
      )}
    </Loaded>
  );
}
