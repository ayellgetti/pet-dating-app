import { Paw } from './icons';

/** The welcome panel above sign-in and sign-up. Illustration only, until there are licensed pet photos. */
export function Hero() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-b-[2.5rem] bg-gradient-to-br from-primary to-primary-strong px-6 py-8 text-center text-surface">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-surface text-primary">
        <Paw className="h-9 w-9" />
      </span>
      <p className="text-2xl font-bold leading-snug">Find friends for your pet</p>
      <p>Playdates and company with owners near you.</p>
    </div>
  );
}
