import { type AdminOverview, type OverviewMetric } from '@pet/types';
import { Card } from '@pet/ui';
import { useState } from 'react';
import { cell } from './Table';

/** This period in the brand pink, the period before in neutral grey and dashed, so the two differ without colour too. */
export const NOW = '#D81B60';
const BEFORE = '#8C8C9A';
const DAY = 86_400_000;

/** What a count of each measure is called. */
export const NOUNS: Record<OverviewMetric, { one: string; many: string }> = {
  owners: { one: 'new owner', many: 'new owners' },
  pets: { one: 'new pet', many: 'new pets' },
  matches: { one: 'new match', many: 'new matches' },
  messages: { one: 'message', many: 'messages' },
};

const format = (day: Date, weeks: boolean) => `${weeks ? 'Week from ' : ''}${new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(day)}`;

/** The top of the axis: four equal whole steps of 1, 2 or 5 (times a power of ten) that cover the largest value. */
function axisTop(max: number) {
  const rough = Math.max(1, max / 4);
  const power = 10 ** Math.floor(Math.log10(rough));
  return 4 * power * [1, 2, 5, 10].find((step) => step * power >= rough)!;
}

export function TrendChart({ overview, metric, label }: { overview: AdminOverview; metric: OverviewMetric; label: string }) {
  const { starts, step } = overview;
  const { now, before } = overview.metrics[metric];
  const [at, setAt] = useState<number | null>(null);
  const last = starts.length - 1;
  const active = at === null ? null : Math.min(at, last);
  const weeks = step > 1;
  const length = starts.length * step * DAY;
  const day = (index: number, earlier = false) => new Date(new Date(starts[index]!).getTime() - (earlier ? length : 0));
  const top = axisTop(Math.max(0, ...now, ...before));
  const ticks = [0, 1, 2, 3, 4].map((n) => (top / 4) * n);
  // Positions in percent of the plot, so it fits any width without measuring.
  const x = (index: number) => (last ? (index / last) * 100 : 50);
  const y = (value: number) => 100 - (value / top) * 100;
  const every = Math.max(1, Math.ceil(starts.length / 6));
  const move = (to: number) => setAt(Math.max(0, Math.min(last, to)));
  const line = (values: number[]) => values.map((value, i) => `${i ? 'L' : 'M'}${x(i)} ${y(value)}`).join(' ');
  const noun = (count: number) => `${count} ${count === 1 ? NOUNS[metric].one : NOUNS[metric].many}`;

  return (
    <Card title={`${label} over time`}>
      <ul aria-label="Legend" className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-0.5 w-5 rounded" style={{ background: NOW }} />
          This period
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="w-5 border-t-2 border-dashed" style={{ borderColor: BEFORE }} />
          Period before
        </li>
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
          aria-label={`${label} chart. Use the arrow keys to read each point.`}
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
            <path d={line(before)} fill="none" stroke={BEFORE} strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <path d={`${line(now)} L${x(last)} 100 L${x(0)} 100 Z`} fill={NOW} fillOpacity="0.08" />
            <path d={line(now)} fill="none" stroke={NOW} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {active !== null && (
            <div aria-hidden="true" className="pointer-events-none">
              <span className="absolute inset-y-0 w-px bg-border" style={{ left: `${x(active)}%` }} />
              {([[now, NOW], [before, BEFORE]] as const).map(([values, colour]) => (
                <span
                  key={colour}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
                  style={{ left: `${x(active)}%`, top: `${y(values[active]!)}%`, background: colour }}
                />
              ))}
              <div
                className="absolute top-0 whitespace-nowrap rounded-xl border border-line bg-surface p-3 text-sm text-text shadow-soft"
                // Opens towards the middle, so it never leaves the card.
                style={x(active) > 50 ? { right: `calc(${100 - x(active)}% + 0.75rem)` } : { left: `calc(${x(active)}% + 0.75rem)` }}
              >
                <p className="flex items-center gap-2">
                  <span className="h-0.5 w-3 rounded" style={{ background: NOW }} />
                  <strong>{now[active]}</strong> <span className="text-muted">{format(day(active), weeks)}</span>
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-3 border-t-2 border-dashed" style={{ borderColor: BEFORE }} />
                  <strong>{before[active]}</strong> <span className="text-muted">{format(day(active, true), weeks)}</span>
                </p>
              </div>
            </div>
          )}
        </div>
        <span />
        <div aria-hidden="true" className="relative h-6">
          {starts.map((start, i) =>
            (last - i) % every ? null : (
              <span
                key={start}
                // A phone has room for every other label.
                className={`absolute top-1 whitespace-nowrap ${i === last ? '-translate-x-full' : i === 0 ? '' : '-translate-x-1/2'} ${((last - i) / every) % 2 ? 'hidden sm:block' : ''}`}
                style={{ left: `${x(i)}%` }}
              >
                {format(day(i), false)}
              </span>
            ),
          )}
        </div>
      </div>
      <p role="status" className="sr-only">
        {active === null ? '' : `${format(day(active), weeks)}: ${noun(now[active]!)}, ${before[active]} in the period before`}
      </p>

      <details>
        <summary className="cursor-pointer py-2 text-sm font-semibold">Show as table</summary>
        <div className="max-h-72 overflow-auto" tabIndex={0} role="region" aria-label="Chart numbers">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                {[weeks ? 'Week from' : 'Date', 'This period', 'Period before'].map((heading) => (
                  <th key={heading} scope="col" className={cell}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {starts.map((start, i) => (
                <tr key={start}>
                  <th scope="row" className={`${cell} font-normal`}>
                    {format(day(i), false)}
                  </th>
                  <td className={cell}>{now[i]}</td>
                  <td className={cell}>{before[i]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}
