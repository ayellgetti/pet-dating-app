import { apiPage, Loaded } from '@pet/client';
import { Button, Page } from '@pet/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

/** A page holding a cursor-paged list from the API, with its loading, empty and error states. */
export function PagedList<T>({
  title,
  path,
  queryKey,
  empty,
  toolbar,
  children,
}: {
  title: string;
  path: string;
  queryKey: unknown[];
  empty: string;
  toolbar?: ReactNode;
  children: (items: T[]) => ReactNode;
}) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => apiPage<T>(path, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    // Staff data is not kept around after leaving the page.
    gcTime: 0,
  });
  return (
    <Loaded query={query} title={title}>
      {(data) => {
        const items = data.pages.flatMap((p) => p.items);
        return (
          <Page
            title={title}
            wide="site"
            action={
              <Button variant="secondary" onClick={() => query.refetch()} loading={query.isRefetching}>
                Refresh
              </Button>
            }
          >
            {toolbar}
            {items.length ? children(items) : <p>{empty}</p>}
            {query.hasNextPage && (
              <Button variant="secondary" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
                Show more
              </Button>
            )}
          </Page>
        );
      }}
    </Loaded>
  );
}
