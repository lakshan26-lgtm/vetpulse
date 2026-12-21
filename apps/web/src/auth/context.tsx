import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { configured, getSupabase } from '../supabase'
import { resolveAccess } from './permissions'

function useSession() {
  const cache = useQueryClient()
  const [id, setId] = useState<string | null | undefined>(
    configured ? undefined : null,
  )
  const [selected, setSelected] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)
  const [logoutError, setLogoutError] = useState(false)
  const leaving = useRef(false)
  useEffect(() => {
    if (!configured) return
    const { data } = getSupabase().auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null
      if (event === 'SIGNED_OUT' || !next) {
        cache.clear()
        setSelected(null)
        sessionStorage.removeItem('vetpulse:clinic')
        if (event === 'SIGNED_OUT') setExpired(!leaving.current)
      } else {
        setExpired(false)
        const saved = sessionStorage.getItem('vetpulse:clinic')
        setSelected(
          saved?.startsWith(next + ':') ? saved.slice(next.length + 1) : null,
        )
        if (event !== 'INITIAL_SESSION')
          void cache.invalidateQueries({ queryKey: ['access', next] })
      }
      setId(next)
    })
    return () => data.subscription.unsubscribe()
  }, [cache])
  const query = useQuery({
    queryKey: ['access', id],
    enabled: !!id,
    retry: false,
    refetchInterval: 30000,
    refetchOnWindowFocus: 'always',
    queryFn: async () => {
      const { data, error, status } = await getSupabase().rpc('my_access')
      if (status === 401) return { rows: [], expired: true }
      if (error || !data?.length) throw new Error('Could not verify account')
      return { rows: data, expired: data[0]?.account_state === 'expired' }
    },
  })
  const access = resolveAccess(query.data?.rows ?? [], selected)
  const stale = expired || !!query.data?.expired
  const logout = async () => {
    leaving.current = true
    setLogoutError(false)
    try {
      const { error } = await getSupabase().auth.signOut({ scope: 'local' })
      if (error) throw error
      cache.clear()
      setId(null)
      setExpired(false)
      return true
    } catch {
      setLogoutError(true)
      return false
    } finally {
      leaving.current = false
    }
  }
  return {
    ...access,
    id,
    logout,
    logoutError,
    expired: stale,
    loading: id === undefined || (!!id && query.isLoading),
    failed: !!id && query.isError,
    retry: query.refetch,
    select: (clinicId: string) => {
      if (!access.hospitals.some((row) => row.clinic_id === clinicId)) return
      cache.removeQueries({ predicate: (q) => q.queryKey[0] !== 'access' })
      sessionStorage.setItem('vetpulse:clinic', id + ':' + clinicId)
      setSelected(clinicId)
    },
  }
}
const Context = createContext<ReturnType<typeof useSession> | null>(null)
export function AuthProvider({ children }: { children: ReactNode }) {
  const value = useSession()
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export function useAuth() {
  const auth = useContext(Context)
  if (!auth) throw new Error('AuthProvider required')
  return auth
}
