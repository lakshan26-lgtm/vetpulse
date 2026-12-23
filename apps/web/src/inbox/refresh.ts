import type { QueryClient } from '@tanstack/react-query'

export async function refreshInbox(
  cache: QueryClient,
  tenant: string,
  user: string,
) {
  const queryKey = ['inbox', tenant, user]
  // Invalidation reuses a first fetch without cached data. That read may
  // predate the event, so discard it before requesting the current snapshot.
  await cache.cancelQueries({
    queryKey,
    fetchStatus: 'fetching',
    predicate: (query) => query.state.data === undefined,
  })
  await cache.invalidateQueries({ queryKey })
}
