import type { ReactNode } from 'react';

export const cell = 'px-4 py-3';

/** A table of records. It scrolls sideways on narrow screens, and is focusable so the keyboard can scroll it too. */
export function Table({ label, caption, headings, children }: { label: string; caption: string; headings: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-surface shadow-soft" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line text-muted">
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col" className={`${cell} font-semibold`}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}
