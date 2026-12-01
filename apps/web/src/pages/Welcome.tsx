import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Paw } from '../icons';

/** The opening screen for someone who is not signed in. Illustration only, until there is a licensed photo. */
export function Welcome() {
  useEffect(() => {
    document.title = 'Welcome · PET Dating App';
  }, []);
  return (
    <main className="mx-auto flex min-h-[90dvh] w-full max-w-md flex-col gap-4 bg-gradient-to-br from-primary to-primary-strong px-6 pb-8 pt-10 text-surface sm:my-6 sm:rounded-[2rem]">
      <div className="flex flex-1 items-center justify-center">
        <Paw className="h-48 w-48 opacity-90" />
      </div>
      <h1 className="max-w-[12ch] text-4xl font-bold leading-tight">Find friends for your pet</h1>
      <p>Playdates and company with owners near you.</p>
      <Link to="/login" className="mt-2 flex min-h-12 items-center justify-center rounded-full border-2 border-surface font-semibold">
        Log in
      </Link>
      <Link to="/register" className="flex min-h-12 items-center justify-center rounded-full bg-surface font-semibold text-primary-strong">
        Sign up
      </Link>
    </main>
  );
}
