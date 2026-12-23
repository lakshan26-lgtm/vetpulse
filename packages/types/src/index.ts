import type { ownerRoutes } from '@vetpulse/validation'
type Routes = typeof ownerRoutes
export type OwnerOperation = keyof Routes
export type OwnerResult<K extends OwnerOperation> =
  Routes[K]['output']['_output']
export type OwnerInput<K extends OwnerOperation> = Routes[K]['input']['_output']
export type OwnerOptions<K extends OwnerOperation> = {
  signal?: AbortSignal
} & (Routes[K]['path'] extends `${string}:id${string}`
  ? { id: string }
  : { id?: never }) &
  (Routes[K]['method'] extends 'GET' ? { key?: never } : { key: string })
