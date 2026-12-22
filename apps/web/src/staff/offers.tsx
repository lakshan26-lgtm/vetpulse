import { useQuery } from '@tanstack/react-query'
import { Navigate } from 'react-router'
import { AuthenticationLayout } from '@vetpulse/ui/components/layouts'
import { Button } from '@vetpulse/ui/components/button'
import { offers } from '@vetpulse/validation'
import { useAuth } from '../auth/context'
import { getSupabase } from '../supabase'
import { labels, useStaffAction } from './actions'

export function Invitations() {
  const { id, home } = useAuth()
  const accept = useStaffAction()
  const query = useQuery({
    queryKey: ['offers', id],
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      const { data } = await getSupabase()
        .rpc('my_staff_invites')
        .throwOnError()
      return offers.parse(data)
    },
  })
  if (query.isPending || accept.isPending)
    return (
      <AuthenticationLayout>
        <p role="status">Checking hospital access…</p>
      </AuthenticationLayout>
    )
  if (query.isError)
    return (
      <AuthenticationLayout>
        <p role="alert">Could not check hospital invitations.</p>
        <Button onClick={() => void query.refetch()}>Retry</Button>
        <Button variant="outline" onClick={() => window.location.replace(home)}>
          Continue to workspace
        </Button>
      </AuthenticationLayout>
    )
  if (!query.data?.length) return <Navigate to={home} replace />
  return (
    <AuthenticationLayout>
      <h1 className="text-2xl">Hospital invitations</h1>
      {query.data.map((item) => (
        <div key={item.id} className="grid gap-2">
          <h2>
            {item.hospital} · {labels[item.role]}
          </h2>
          <Button
            onClick={() =>
              accept.mutate({
                operation: 'accept',
                tenant: item.tenant,
                fields: { id: item.id },
              })
            }
          >
            Join {item.hospital}
          </Button>
        </div>
      ))}
      {accept.error && <p role="alert">{accept.error.message}</p>}
      <Button variant="outline" onClick={() => window.location.replace(home)}>
        Continue without joining
      </Button>
    </AuthenticationLayout>
  )
}
