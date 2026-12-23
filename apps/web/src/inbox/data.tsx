import { useEffect } from 'react'
import { Link } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase, isDemo } from '../supabase'
import { useAuth } from '../auth/context'
import { pages } from '../patients/data'
import { refreshInbox } from './refresh'

export const files = () => getSupabase().storage.from('inbox-files')
export const stamp = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
export function useUnread(tenant?: string) {
  const { id } = useAuth()
  return useQuery({
    queryKey: ['inbox', tenant, id, 'unread'],
    enabled: !!tenant,
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
    queryFn: async () => {
      const db = getSupabase()
      const [incoming, seen] = await Promise.all([
        pages(
          db
            .from('messages')
            .select('id,conversation_id')
            .eq('clinic_id', tenant!)
            .eq('kind', 'INBOUND')
            .order('id'),
        ),
        pages(
          db
            .from('message_read_receipts')
            .select('message_id')
            .eq('clinic_id', tenant!)
            .order('message_id'),
        ),
      ])
      const ids = new Set(seen.map((r) => r.message_id))
      return incoming.filter((m) => !ids.has(m.id))
    },
  })
}
export function useLiveInbox(tenant?: string) {
  const cache = useQueryClient()
  const { id } = useAuth()
  useEffect(() => {
    if (isDemo || !tenant || !id) return
    const db = getSupabase()
    const refresh = () => void refreshInbox(cache, tenant, id)
    const channel = db
      .channel('inbox-' + tenant + '-' + id)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'conversations',
          filter: 'clinic_id=eq.' + tenant,
        },
        refresh,
      )
      .subscribe((state) => {
        if (state === 'SUBSCRIBED') refresh()
      })
    return () => {
      void db.removeChannel(channel)
    }
  }, [tenant, id, cache])
  return useUnread(tenant)
}
export function useThreads(tenant: string) {
  const { id } = useAuth()
  return useQuery({
    queryKey: ['inbox', tenant, id, 'threads'],
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
    queryFn: () =>
      pages(
        getSupabase()
          .from('conversations')
          .select('*')
          .eq('clinic_id', tenant)
          .order('updated_at', { ascending: false })
          .order('id'),
      ),
  })
}
export function ProfileInbox({
  tenant,
  pet,
  record,
}: {
  tenant: string
  pet: boolean
  record: string
}) {
  const threads = useThreads(tenant)
  const history = threads.data?.filter(
    (t) => (pet ? t.pet_id : t.owner_id) === record,
  )
  return (
    <details className="my-4 rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold">
        Conversations · {history?.length ?? '—'}
      </summary>
      <Link
        className="text-primary underline"
        to={'/clinic/messages?new=1&' + (pet ? 'pet' : 'owner') + '=' + record}
      >
        Start conversation
      </Link>
      {threads.isError ? (
        <p role="alert">History unavailable</p>
      ) : (
        history?.map((t) => (
          <Link
            className="block underline"
            key={t.id}
            to={'/clinic/messages?thread=' + t.id}
          >
            {t.channel} · {t.status} · {stamp(t.updated_at)}
          </Link>
        ))
      )}
    </details>
  )
}
