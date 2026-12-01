import {
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

const buttonStyles = {
  primary: 'bg-primary text-surface shadow-lift hover:bg-primary-strong disabled:shadow-none',
  secondary: 'border border-border bg-surface text-text hover:bg-primary-soft',
  destructive: 'border border-danger bg-surface text-danger hover:bg-primary-soft',
};

export function Button({
  variant = 'primary',
  loading = false,
  className = '',
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonStyles; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      aria-busy={loading}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${buttonStyles[variant]} ${className}`}
    >
      {loading ? 'Please wait…' : children}
    </button>
  );
}

/** `hideLabel` keeps the label for screen readers and shows it inside the empty control instead. */
type FieldProps = { label: string; hint?: string; error?: string; hideLabel?: boolean };

/** A labelled control. The hint and error are announced with it. */
function Field({
  label,
  hint,
  error,
  shape = 'rounded-full px-5',
  hideLabel,
  control,
}: FieldProps & { shape?: string; control: (shared: ControlProps) => ReactNode }) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'px-1 text-sm font-semibold'}>
        {label}
      </label>
      {control({
        id,
        'aria-invalid': !!error,
        'aria-describedby': described,
        className: `min-h-12 border bg-surface py-2 disabled:opacity-60 ${shape} ${error ? 'border-danger' : 'border-border'}`,
      })}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
type ControlProps = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined; className: string };

export function TextField({ label, hint, error, hideLabel, ...props }: InputHTMLAttributes<HTMLInputElement> & FieldProps) {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      hideLabel={hideLabel}
      control={(shared) => <input placeholder={hideLabel ? label : undefined} {...props} {...shared} />}
    />
  );
}

/** A password box with a button to look at what was typed. `reveals` names it when a form has two. */
export function PasswordField({
  label,
  hint,
  error,
  hideLabel,
  reveals = 'password',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & FieldProps & { reveals?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      hideLabel={hideLabel}
      control={(shared) => (
        <div className="relative flex">
          <input
            placeholder={hideLabel ? label : undefined}
            {...props}
            {...shared}
            type={shown ? 'text' : 'password'}
            className={`${shared.className} w-full pr-14`}
          />
          <button
            type="button"
            aria-label={`${shown ? 'Hide' : 'Show'} ${reveals}`}
            onClick={() => setShown(!shown)}
            className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
              <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
              <circle cx="12" cy="12" r="2.5" />
              {shown && <path d="M4 20 20 4" />}
            </svg>
          </button>
        </div>
      )}
    />
  );
}

export function TextAreaField({ label, hint, error, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps) {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      shape="rounded-2xl px-4"
      control={(shared) => <textarea rows={4} {...props} {...shared} />}
    />
  );
}

/** `options` maps each value to its label. `empty` adds a first choice that means "not set". */
export function SelectField({
  label,
  hint,
  error,
  options,
  empty,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & FieldProps & { options: Record<string, string>; empty?: string }) {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      control={(shared) => (
        <select {...props} {...shared}>
          {empty !== undefined && <option value="">{empty}</option>}
          {Object.entries(options).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      )}
    />
  );
}

/** A titled block within a page. */
export function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-3xl bg-surface p-5 shadow-soft">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Checkbox({ children, error, ...props }: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode; error?: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-11 items-start gap-3 py-2">
        <input
          {...props}
          type="checkbox"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-1 h-5 w-5 shrink-0 accent-primary"
        />
        <span>{children}</span>
      </label>
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

// The word before the message means the tone never relies on colour alone.
const alertStyles = {
  error: ['border-danger', 'Problem:'],
  success: ['border-success', 'Done:'],
  info: ['border-secondary', 'Note:'],
} as const;

export function Alert({ tone, children }: { tone: keyof typeof alertStyles; children: ReactNode }) {
  const [border, word] = alertStyles[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-2xl border-l-4 bg-surface p-4 shadow-soft ${border}`}>
      <strong>{word}</strong> {children}
    </div>
  );
}

/** A new version waits until the person chooses to reload, so a half-typed form is not lost. */
export function UpdateNotice({ onReload }: { onReload: () => void }) {
  return (
    <div role="status" className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-center gap-3 bg-surface p-4 shadow-lg">
      <span>A new version is ready.</span>
      <Button onClick={onReload}>Reload</Button>
    </div>
  );
}

/** A legal text that is not final, labelled as such. */
export function LegalDraft({ title, version, points }: { title: string; version: string; points: string[] }) {
  return (
    <Page title={title}>
      <Alert tone="info">This is a development draft, not a legal document. Version {version}.</Alert>
      <ul className="list-disc space-y-2 pl-6">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </Page>
  );
}

/** One page: a single main landmark with one heading, which also names the browser tab. */
export function Page({
  title,
  wide,
  heading,
  action,
  children,
}: {
  title: string;
  /** `site` is the widest, for the marketing start page. */
  wide?: boolean | 'site';
  /** Replaces the plain heading. It must contain the page's one `h1`. */
  heading?: ReactNode;
  /** A control in the top right corner, level with the title. */
  action?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    const app = document.querySelector<HTMLMetaElement>('meta[name="application-name"]')?.content ?? 'PET Dating App';
    document.title = `${title} · ${app}`;
  }, [title]);
  return (
    <main className={`mx-auto flex w-full flex-col gap-4 px-4 py-6 ${wide === 'site' ? 'max-w-6xl' : wide ? 'max-w-3xl' : 'max-w-md'}`}>
      {/* Phone-width pages centre their title; wide pages (staff and website) read from the left. */}
      <div className={action ? 'relative flex min-h-11 flex-col justify-center' : 'contents'}>
        {heading ?? <h1 className={`text-2xl font-bold ${wide ? '' : 'text-center'}`}>{title}</h1>}
        {action && <div className="absolute right-0">{action}</div>}
      </div>
      {children}
    </main>
  );
}
