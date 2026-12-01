import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError } from './api';

const MESSAGES: Record<string, string> = {
  email: 'Enter a valid email address.',
  password: 'Use at least 10 characters.',
  displayName: 'Enter your name, up to 60 characters.',
  dateOfBirth: 'Enter a real date of birth, not in the future.',
  acceptTerms: 'You need to accept the terms to continue.',
  acceptPrivacy: 'You need to accept the privacy notice to continue.',
  acceptCommunityRules: 'You need to accept the community rules to continue.',
  name: "Enter your pet's name, up to 60 characters.",
  species: 'Choose a species.',
  breed: 'Keep this under 80 characters.',
  bio: 'Keep this under 500 characters.',
  countryCode: 'Use a two-letter country code, such as IN.',
  region: 'Keep this under 80 characters.',
  cityOrArea: 'Keep this under 80 characters.',
  temperament: 'Choose up to 5 traits.',
  category: 'Choose what this is about.',
  details: 'Keep this under 2000 characters.',
  acknowledgeNotice: 'Confirm that you have read the notice.',
};

type Schema<T> = {
  safeParse(value: unknown): { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[] }[] } };
};

/**
 * Checks the form with the API's own schema, sends it, and maps problems back to fields.
 * Inputs are uncontrolled, so what was typed survives an error.
 */
export function useForm<Input, Result>(options: {
  schema: Schema<Input>;
  send: (input: Input) => Promise<Result>;
  onSuccess?: (result: Result) => void;
  checkboxes?: string[];
  /** Builds the value to check, when plain field names and strings are not enough. */
  read?: (data: FormData) => unknown;
  /** Extra rules the schema does not cover. */
  check?: (input: Input) => Record<string, string>;
  messages?: Record<string, string>;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({ mutationFn: options.send, onSuccess: options.onSuccess });
  const toErrors = (fields: string[]) =>
    Object.fromEntries(fields.map((f) => [f, options.messages?.[f] ?? MESSAGES[f] ?? 'Check this field.']));

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const raw: Record<string, unknown> = Object.fromEntries(data);
    for (const name of options.checkboxes ?? []) raw[name] = data.get(name) === 'on';

    const result = options.schema.safeParse(options.read ? options.read(data) : raw);
    const problems = result.success ? (options.check?.(result.data) ?? {}) : toErrors(result.error.issues.map((i) => String(i.path[0])));
    setErrors(problems);
    mutation.reset();
    if (result.success && !Object.keys(problems).length) return mutation.mutate(result.data);
    // After the errors render, move to the first field that needs attention.
    setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }

  const serverFields = mutation.error instanceof ApiError ? mutation.error.fields.map((f) => f.path) : [];
  return {
    onSubmit,
    errors: { ...toErrors(serverFields), ...errors },
    failure: mutation.error,
    pending: mutation.isPending,
    done: mutation.isSuccess,
  };
}

/** Empty inputs mean "not set", which the API writes as null. */
export const orNull = (data: FormData, name: string) => (data.get(name) as string | null)?.trim() || null;
