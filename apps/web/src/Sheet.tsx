import { useEffect, useRef, type ReactNode } from 'react';

/** A modal sheet from the bottom of the screen. The browser keeps the keyboard inside it; Escape closes it. */
export function Sheet({
  label,
  full,
  onClose,
  children,
}: {
  label: string;
  /** Fills the screen, for a whole page of detail. */
  full?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onClose={onClose}
      className={`m-0 mx-auto mt-auto w-full max-w-md overflow-y-auto bg-surface p-0 text-text backdrop:bg-black/50 ${full ? 'h-[100dvh] max-h-[100dvh]' : 'max-h-[90dvh] rounded-t-[2rem]'}`}
    >
      {children}
    </dialog>
  );
}

/** Closes the sheet the control sits in, which also returns focus to where it came from. */
export const closeSheet = (from: HTMLElement) => from.closest('dialog')?.close();
