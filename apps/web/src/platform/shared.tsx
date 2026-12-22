import { type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import type { UseQueryResult } from '@tanstack/react-query'
import { Badge, Card, Skeleton, State } from '@vetpulse/ui/components/elements'
import { Button } from '@vetpulse/ui/components/button'
import type { Hospital } from '@vetpulse/validation'

export const linkStyle =
  'font-semibold text-primary hover:underline underline-offset-4 wrap-anywhere'
export function HospitalLink({ id, name }: { id: string; name: string }) {
  return (
    <Link className={linkStyle} to={'/platform/hospitals/' + id}>
      {name}
    </Link>
  )
}
export function date(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
export function AccessBadge({ status }: { status: Hospital['access'] }) {
  return (
    <Badge>
      <span
        aria-hidden
        className={
          'size-2 rounded-full ' +
          (status === 'read_only' ? 'bg-secondary' : 'bg-primary')
        }
      />
      {
        {
          trial: 'Active trial',
          subscription: 'Subscribed',
          read_only: 'Read-only',
        }[status]
      }
    </Badge>
  )
}
export function reportData<T>(response: {
  status: number
  error: unknown
  data: T
}) {
  if (response.error) throw new Error(String(response.status))
  return response.data
}
export function Report<T>({
  query,
  children,
}: {
  query: UseQueryResult<T>
  children: (data: T) => ReactNode
}) {
  if (query.isPending)
    return (
      <Card role="status" className="space-y-4">
        <span className="sr-only">Loading report</span>
        <Skeleton className="w-1/3" />
        <Skeleton className="h-36" />
      </Card>
    )
  if (query.isError) {
    if (query.error.message === '403') return <Navigate to="/403" replace />
    if (query.error.message === '401')
      return <Navigate to="/session-expired" replace />
    return (
      <Card>
        <State error title="Could not load this report">
          <Button onClick={() => void query.refetch()}>Try again</Button>
        </State>
      </Card>
    )
  }
  return children(query.data)
}
