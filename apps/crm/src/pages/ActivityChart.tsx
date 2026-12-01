import { OVERVIEW_PERIODS, type AdminOverview, type OverviewPeriod } from '@pet/types';
import { Card } from '@pet/ui';
import { useState } from 'react';
import { cell } from './Table';

type Point = AdminOverview['series'][number];

/** Checked as a pair for colour-blind readers (docs/07). Words in the legend and tooltip carry the meaning too. */
const SERIES = [
  { key: 'owners', label: 'New owners', one: 'new owner', colour: '#D81B60' },
  { key: 'matches', label: 'New matches', one: 'new match', colour: '#2A78D6' },
] as const;

const PERIOD_NAMES: Record<OverviewPeriod, string> = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

const dateLabel = (start: string, period: OverviewPeriod) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short', ...(period === 'monthly' ? { year: 'numeric' } : { day: 'numeric' }) }).format(new Date(start));

const spoken = (count: number, one: string) => `${count} ${count === 1 ? one : one.endsWith('ch') ? `${one}es` : `${one}s`}`;

/** The top of the axis: four equal whole steps of 1, 2 or 5 (times a power of ten) that cover the largest value. */
function axisTop(max: number) {
  const rough = Math.max(1, max / 4);
  const power = 10 ** Math.floor(Math.log10(rough));
  return 4 * power * [1, 2, 5, 10].find((step) => step * power >= rough)!;
}

export function ActivityChart({ series, period, onPeriod }: { series: Point[]; period: OverviewPeriod; onPeriod: (period: OverviewPeriod) => void }) {
  const [at, setAt] = useState<number | null>(null);
  const last = series.length - 1;
  const active = at === null ? null : Math.min(at, last);
  const top = axisTop(Math.max(0, ...series.flatMap((point) => [point.owners, point.matches])));
  const ticks = [0, 1, 2, 3, 4].map((n) => (top / 4) * n);
  // Positions in percent of the plot, so it fits any width without measuring.
  const x = (index: number) => (last ? (index / last) * 100 : 50);
  const y = (value: number) => 100 - (value / top) * 100;
  const every = Math.max(1, Math.ceil(series.length / 6));
  const point = active === null ? null : series[active]!;
  const move = (to: number) => setAt(Math.max(0, Math.min(last, to)));

  return (
    <Card title="Activity">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">New owners and new matches, by UTC date.</p>
        <div className="flex rounded-xl border border-line p-1">
          {OVERVIEW_PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={p === period}
              onClick={() => onPeriod(p)}
              className="min-h-11 rounded-lg px-4 text-sm aria-pressed:bg-primary-soft aria-pressed:font-semibold aria-pressed:text-primary-strong"
            >
              {PERIOD_NAMES[p]}
            </button>
          ))}
        </div>
      </div>
      <ul aria-label="Legend" className="flex flex-wrap justify-end gap-4 text-sm">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-0.5 w-4 rounded" style={{ background: s.colour }} />
            {s.label}
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-2 pr-2 text-xs text-muted">
        <div aria-hidden="true" className="relative h-56">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(tick)}%` }}>
              {tick.toLocaleString('en-IN')}
            </span>
          ))}
        </div>
        <div
          role="group"
          aria-label="Activity chart. Use the arrow keys to read each point."
          tabIndex={0}
          className="relative h-56 touch-pan-y"
          onFocus={() => setAt(last)}
          onBlur={() => setAt(null)}
          onKeyDown={(event) => {
            const to = { ArrowLeft: (active ?? last) - 1, ArrowRight: (active ?? last) + 1, Home: 0, End: last }[event.key];
            if (to === undefined) return;
            event.preventDefault();
            move(to);
          }}
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            move(Math.round(((event.clientX - box.left) / box.width) * last));
          }}
          onPointerLeave={() => setAt(null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            {ticks.map((tick) => (
              <line key={tick} x1="0" x2="100" y1={y(tick)} y2={y(tick)} className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            {SERIES.map((s) => {
              const line = series.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p[s.key])}`).join(' ');
              return (
                <g key={s.key}>
                  <path d={`${line} L${x(last)} 100 L${x(0)} 100 Z`} fill={s.colour} fillOpacity="0.08" />
                  <path d={line} fill="none" stroke={s.colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
          </svg>
          {point && (
            <div aria-hidden="true" className="pointer-events-none">
              <span className="absolute inset-y-0 w-px bg-border" style={{ left: `${x(active!)}%` }} />
              {SERIES.map((s) => (
                <span
                  key={s.key}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
                  style={{ left: `${x(active!)}%`, top: `${y(point[s.key])}%`, background: s.colour }}
                />
              ))}
              <div
                className="absolute top-0 whitespace-nowrap rounded-xl border border-line bg-surface p-3 text-sm text-text shadow-soft"
                // Opens towards the middle, so it never leaves the card.
                style={x(active!) > 50 ? { right: `calc(${100 - x(active!)}% + 0.75rem)` } : { left: `calc(${x(active!)}% + 0.75rem)` }}
              >
                <p className="text-muted">{dateLabel(point.start, period)}</p>
                {SERIES.map((s) => (
                  <p key={s.key} className="flex items-center gap-2">
                    <span className="h-0.5 w-3 rounded" style={{ background: s.colour }} />
                    <strong>{point[s.key]}</strong> {s.label.toLowerCase()}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
        <span />
        <div aria-hidden="true" className="relative h-6">
          {series.map((p, i) =>
            (last - i) % every ? null : (
              <span
                key={p.start}
                // A phone has room for every other label.
                className={`absolute top-1 whitespace-nowrap ${i === last ? '-translate-x-full' : i === 0 ? '' : '-translate-x-1/2'} ${((last - i) / every) % 2 ? 'hidden sm:block' : ''}`}
                style={{ left: `${x(i)}%` }}
              >
                {dateLabel(p.start, period)}
              </span>
            ),
          )}
        </div>
      </div>
      <p role="status" className="sr-only">
        {point ? `${dateLabel(point.start, period)}: ${SERIES.map((s) => spoken(point[s.key], s.one)).join(', ')}` : ''}
      </p>

      <details>
        <summary className="cursor-pointer py-2 text-sm font-semibold">Show as table</summary>
        <div className="max-h-72 overflow-auto" tabIndex={0} role="region" aria-label="Activity numbers">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                {[period === 'daily' ? 'Date' : period === 'weekly' ? 'Week from' : 'Month', ...SERIES.map((s) => s.label)].map((heading) => (
                  <th key={heading} scope="col" className={cell}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {series.map((p) => (
                <tr key={p.start}>
                  <th scope="row" className={`${cell} font-normal`}>
                    {dateLabel(p.start, period)}
                  </th>
                  {SERIES.map((s) => (
                    <td key={s.key} className={cell}>
                      {p[s.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}
