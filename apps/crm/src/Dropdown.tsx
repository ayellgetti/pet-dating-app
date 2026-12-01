import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

/** A button in the header that opens a panel under it. Closes on Escape, a click elsewhere, tabbing away, or going to a page. */
export function Dropdown({ label, panel, trigger, children }: { label: string; panel: string; trigger: ReactNode; children: ReactNode }) {
  const id = useId();
  const { key } = useLocation();
  // Remembers which page it was opened on, so any navigation closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === key;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenOn(null);
      button.current?.focus();
    };
    const onPointer = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpenOn(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className="sm:relative"
      onBlur={(event) => {
        // Only when focus lands somewhere else: some browsers report no new focus for a click inside the panel.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpenOn(null);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpenOn(open ? null : key)}
        className="flex min-h-11 min-w-11 items-center justify-center gap-3 rounded-full hover:bg-primary-soft aria-expanded:bg-primary-soft"
      >
        {trigger}
      </button>
      {open && (
        // On a phone it spans the screen under the header; wider, it hangs from its button.
        <section id={id} aria-label={panel} className="absolute inset-x-4 top-full z-30 mt-1 rounded-2xl border border-line bg-surface p-2 shadow-soft sm:inset-x-auto sm:right-0 sm:w-80">
          {children}
        </section>
      )}
    </div>
  );
}
