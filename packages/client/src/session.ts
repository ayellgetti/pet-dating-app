import { MutationCache, QueryCache, QueryClient, useQuery } from '@tanstack/react-query';
import { api, ApiError } from './api';

/** The signed-in account, or null when signed out. The server decides; nothing is stored in the browser. */
export function useSessionUser<T>() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () =>
      api<T>('/me').catch((error) => {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }),
    retry: false,
  });
}

/**
 * Records who is signed in (null for nobody) and drops everything cached for whoever came before.
 * The session query is updated, not removed, so the pages watching it hear about the change.
 */
export function setSession(client: QueryClient, me: unknown) {
  client.setQueryData(['me'], me);
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' });
}

export function createQueryClient() {
  const onError = (error: Error) => {
    if (!(error instanceof ApiError)) return;
    // A session that ends while the app is open (expiry, password reset) goes back to sign in.
    if (error.code === 'UNAUTHENTICATED') setSession(client, null);
    // Access was refused: roles may have changed, so ask who we are again.
    if (error.code === 'FORBIDDEN') void client.invalidateQueries({ queryKey: ['me'] });
  };
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: { queries: { retry: false } },
  });
  return client;
}
