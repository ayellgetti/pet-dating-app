import { Link } from 'react-router-dom';
import { Back } from './icons';

/** The top of the log-in and sign-up screens: a way back, the screen's name, then the welcome. */
export function AuthHeading({ name, title, text }: { name: string; title: string; text: string }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="relative flex min-h-11 items-center justify-center">
        <Link to="/" aria-label="Back to start" className="absolute left-0 flex h-11 w-11 items-center justify-center rounded-full hover:bg-primary-soft">
          <Back />
        </Link>
        <p className="font-bold">{name}</p>
      </div>
      <div>
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="text-muted">{text}</p>
      </div>
    </div>
  );
}
