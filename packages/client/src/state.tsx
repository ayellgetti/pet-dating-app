import { Alert, Button, Page } from '@pet/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import { useSyncExternalStore, type ReactNode } from 'react';

/** "SMALL_MAMMAL" reads as "Small mammal". */
export const words = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replaceAll('_', ' ');

/** The loading, error and loaded states of a page that needs data first. */
export function Loaded<T>({ query, title, children }: { query: UseQueryResult<T>; title: string; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  return (
    <Page title={title}>
      {query.isError ? (
        <>
          <Alert tone="error">{query.error.message}</Alert>
          <Button onClick={() => query.refetch()} loading={query.isFetching}>
            Try again
          </Button>
        </>
      ) : (
        <p role="status">Loading…</p>
      )}
    </Page>
  );
}

export function useOnline() {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener('online', notify);
      window.addEventListener('offline', notify);
      return () => {
        window.removeEventListener('online', notify);
        window.removeEventListener('offline', notify);
      };
    },
    () => navigator.onLine,
  );
}
