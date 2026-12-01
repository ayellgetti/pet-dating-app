import { z } from 'zod';

// PostgreSQL text cannot hold the zero character.
const text = (max: number) => z.string().trim().max(max).refine((v) => !v.includes('\0'), 'Remove unsupported characters.');
export const requiredText = (max: number) => text(max).pipe(z.string().min(1));
/** Optional free text: null or blank clears it. */
export const clearableText = (max: number) => text(max).nullable().transform((v) => v || null).optional();

/** A real calendar date, not in the future. */
export const pastDate = z.iso.date().refine((v) => {
  const year = Number(v.slice(0, 4));
  return year >= 1900 && new Date(`${v}T00:00:00Z`) <= new Date();
}, 'Enter a real date of birth.');
