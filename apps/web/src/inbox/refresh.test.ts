import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { refreshInbox } from './refresh'

it('refreshes a pending first inbox read when a message arrives', async () => {
  const cache = new QueryClient()
  let finishFirst!: (messages: string[]) => void
  const initial = new Promise<string[]>((resolve) => {
    finishFirst = resolve
  })
  const read = vi.fn().mockReturnValueOnce(initial).mockResolvedValue(['new'])
  const key = ['inbox', 'willow', 'vet', 'unread']
  const observer = new QueryObserver(cache, { queryKey: key, queryFn: read })
  const unsubscribe = observer.subscribe(() => {})
  try {
    expect(read).toHaveBeenCalledTimes(1)
    const updated = refreshInbox(cache, 'willow', 'vet')
    finishFirst([])
    await updated
    expect(cache.getQueryData(key)).toEqual(['new'])
  } finally {
    unsubscribe()
    cache.clear()
  }
})

it('keeps inbox invalidation within the current user and hospital', async () => {
  const cache = new QueryClient()
  const otherClinic = ['inbox', 'cedar', 'vet', 'unread']
  const otherUser = ['inbox', 'willow', 'admin', 'unread']
  const current = ['inbox', 'willow', 'vet', 'threads']
  for (const key of [otherClinic, otherUser, current])
    cache.setQueryData(key, [])
  await refreshInbox(cache, 'willow', 'vet')
  expect(cache.getQueryState(current)?.isInvalidated).toBe(true)
  expect(cache.getQueryState(otherClinic)?.isInvalidated).toBe(false)
  expect(cache.getQueryState(otherUser)?.isInvalidated).toBe(false)
  cache.clear()
})
