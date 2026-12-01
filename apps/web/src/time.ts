import { useEffect, useState } from 'react';

/** How long ago, as short as a list needs it. Older than a week reads as a date. */
export function ago(iso: string) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h`;
  if (minutes < 10_080) return `${Math.floor(minutes / 1440)} d`;
  return new Date(iso).toLocaleDateString();
}

/** The same, as it reads under a message. */
export function agoSentence(iso: string) {
  const short = ago(iso);
  if (short === 'now') return 'just now';
  return /^\d+ (min|h|d)$/.test(short) ? `${short} ago` : short;
}

/** Redraws the caller every half minute, so "2 min ago" does not stand still. */
export function useClock() {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, []);
}
