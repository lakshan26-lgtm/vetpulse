import { ownerRoutes, ownerId, ownerError } from '@vetpulse/validation'
import type {
  OwnerOperation,
  OwnerOptions,
  OwnerInput,
  OwnerResult,
} from '@vetpulse/types'
import { validatePublicConfig, type PublicConfig } from './config'
import type { SupabaseClient } from '@supabase/supabase-js'

// Supply a separate nonpersisting Auth client for one-time links.
type Auth = SupabaseClient['auth']
export function ownerAuth(
  auth: Pick<
    Auth,
    'getSession' | 'signInWithPassword' | 'signOut' | 'resetPasswordForEmail'
  >,
) {
  return {
    signIn: (email: string, password: string) =>
      auth.signInWithPassword({ email, password }),
    recover: (email: string, redirectTo: string) =>
      auth.resetPasswordForEmail(email, { redirectTo }),
    signOut: () => auth.signOut({ scope: 'local' }),
    token: async () => {
      const { data, error } = await auth.getSession()
      if (error) throw new OwnerApiError('session_unavailable')
      return data.session?.access_token ?? null
    },
  }
}
export async function finishOwnerLink(
  auth: Pick<Auth, 'verifyOtp' | 'updateUser' | 'signOut'>,
  type: 'invite' | 'recovery',
  hash: string,
  password: string,
) {
  if (!hash || !['invite', 'recovery'].includes(type))
    throw new OwnerApiError('invalid_request', 400)
  const verified = await auth.verifyOtp({ type, token_hash: hash })
  if (verified.error || !verified.data.session)
    throw new OwnerApiError('unauthorized', 401)
  try {
    const result = await auth.updateUser({ password })
    if (result.error) throw new OwnerApiError('invalid_request', 400)
  } finally {
    await auth.signOut({ scope: 'local' })
  }
}

export class OwnerApiError extends Error {
  constructor(
    readonly code: string,
    readonly status = 0,
    readonly requestId?: string,
  ) {
    super(code)
  }
}
export function ownerClient(
  config: PublicConfig,
  session: () => Promise<string | null>,
  transport: typeof fetch = fetch,
  local = false,
) {
  const { url, publishableKey } = validatePublicConfig(config, local)
  async function call<K extends OwnerOperation>(
    operation: K,
    input: OwnerInput<K>,
    options: OwnerOptions<K>,
  ): Promise<OwnerResult<K>> {
    const route = ownerRoutes[operation],
      write = route.method !== 'GET'
    const data = route.input.safeParse(input)
    if (
      !data.success ||
      (route.path.includes(':id') && !ownerId.safeParse(options.id).success) ||
      (write && !ownerId.safeParse(options.key).success)
    )
      throw new OwnerApiError('invalid_request', 400)
    const path = route.path.replace(':id', options.id ?? '')
    const params = write
      ? ''
      : Object.entries(data.data)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => k + '=' + encodeURIComponent(String(v)))
          .join('&')
    const headers: Record<string, string> = { apikey: publishableKey }
    if (write) {
      headers['content-type'] = 'application/json'
      headers['idempotency-key'] = options.key!
    }
    let token
    try {
      token = await session()
    } catch {
      throw new OwnerApiError('session_unavailable')
    }
    if (!token) throw new OwnerApiError('unauthorized', 401)
    headers.authorization = 'Bearer ' + token
    for (let attempt = 0; ; attempt++) {
      if (options.signal?.aborted) throw new OwnerApiError('cancelled')
      let r
      try {
        r = await transport(
          url +
            '/functions/v1/api/v1/owner/' +
            path +
            (params ? '?' + params : ''),
          {
            method: route.method,
            headers,
            signal: options.signal,
            body: write ? JSON.stringify(data.data) : undefined,
          },
        )
      } catch {
        if (options.signal?.aborted) throw new OwnerApiError('cancelled')
        if (!attempt) continue
        throw new OwnerApiError('network')
      }
      if (!attempt && [502, 503, 504].includes(r.status)) continue
      const result = await r.json().catch(() => null)
      if (options.signal?.aborted) throw new OwnerApiError('cancelled')
      if (!r.ok) {
        const e = ownerError.safeParse(result)
        throw new OwnerApiError(
          e.success ? e.data.error.code : 'invalid_response',
          r.status,
          e.data?.requestId,
        )
      }
      const parsed = route.output.safeParse(result?.data)
      if (!parsed.success || !ownerId.safeParse(result?.requestId).success)
        throw new OwnerApiError('invalid_response', r.status)
      return parsed.data as OwnerResult<K>
    }
  }
  return { call }
}
export async function* ownerPages<T>(
  load: (cursor?: string) => Promise<{ items: T[]; nextCursor: string | null }>,
) {
  let cursor: string | undefined
  do {
    const page = await load(cursor)
    yield page.items
    if (page.nextCursor === cursor) throw new OwnerApiError('invalid_response')
    cursor = page.nextCursor ?? undefined
  } while (cursor)
}
