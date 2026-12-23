import {
  ownerRoutes,
  ownerId,
  ownerError,
} from '../../../packages/validation/src/owner.ts'

const status = {
  invalid_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  method_not_allowed: 405,
  conflict: 409,
  rate_limited: 429,
  unavailable: 503,
  internal: 500,
}
async function readJson(request: Request) {
  const reader = request.body?.getReader()
  if (
    !reader ||
    request.headers.get('content-type')?.split(';')[0]?.trim() !==
      'application/json'
  )
    throw Error()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0,
    body = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > 32768) {
      await reader.cancel()
      throw Error()
    }
    body += decoder.decode(value, { stream: true })
  }
  return JSON.parse(body + decoder.decode())
}

export async function ownerHandler(
  request: Request,
  origin: string,
  secret: string,
  send: typeof fetch = fetch,
) {
  const requestId = crypto.randomUUID()
  const headers = {
    'cache-control': 'no-store',
    'x-request-id': requestId,
    'access-control-allow-origin': '*',
    'access-control-allow-headers':
      'authorization, apikey, content-type, idempotency-key',
    'access-control-allow-methods': 'GET, PATCH, POST, DELETE, OPTIONS',
  }
  const fail = (code: keyof typeof status) =>
    Response.json(
      { error: { code }, requestId },
      { status: status[code], headers },
    )
  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers })
  const url = new URL(request.url)
  const prefix = /^\/(?:functions\/v1\/)?api\/v1\/owner\/(.+)$/.exec(
    url.pathname,
  )
  if (!prefix) return fail('not_found')
  const candidates = Object.entries(ownerRoutes).filter(([, r]) =>
    new RegExp('^' + r.path.replace(':id', '[^/]+') + '$').test(prefix[1]!),
  )
  if (!candidates.length) return fail('not_found')
  const entry = candidates.find(([, r]) => r.method === request.method)
  if (!entry) return fail('method_not_allowed')
  const [op, route] = entry
  const target = route.path.includes(':id') ? prefix[1]!.split('/')[1] : null
  const write = request.method !== 'GET'
  const key = write ? request.headers.get('idempotency-key') : null
  if (
    (target !== null && !ownerId.safeParse(target).success) ||
    (write && (!ownerId.safeParse(key).success || url.search))
  )
    return fail('invalid_request')
  const authorization = request.headers.get('authorization')
  if (!authorization || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/i.test(authorization))
    return fail('unauthorized')
  try {
    const auth = await send(origin + '/auth/v1/user', {
      headers: { apikey: secret, authorization },
    })
    if (!auth.ok)
      return fail(
        auth.status === 429
          ? 'rate_limited'
          : auth.status >= 500
            ? 'unavailable'
            : 'unauthorized',
      )
    const account = await auth.json()
    if (!account.email_confirmed_at || !ownerId.safeParse(account.id).success)
      return fail('forbidden')
    // Decode only after Auth validates the exact bearer token. PostgreSQL checks
    // that this session still belongs to the returned user.
    const encoded = authorization
      .split('.')[1]!
      .replace(/-/g, '+')
      .replace(/_/g, '/')
    const claims = JSON.parse(atob(encoded))
    if (
      claims.sub !== account.id ||
      !ownerId.safeParse(claims.session_id).success
    )
      return fail('unauthorized')
    const params = Object.fromEntries(url.searchParams)
    if (Object.keys(params).length !== url.searchParams.size)
      return fail('invalid_request')
    let raw: unknown
    try {
      raw = write
        ? await readJson(request)
        : {
            ...params,
            ...('limit' in params ? { limit: Number(params.limit) } : {}),
          }
    } catch {
      return fail('invalid_request')
    }
    const parsed = route.input.safeParse(raw)
    if (!parsed.success) return fail('invalid_request')
    const rpc = await send(origin + '/rest/v1/rpc/owner_api_v1', {
      method: 'POST',
      headers: {
        apikey: secret,
        ...(secret.startsWith('sb_secret_')
          ? {}
          : { authorization: 'Bearer ' + secret }),
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        actor: account.id,
        session_ref: claims.session_id,
        op,
        target,
        q: parsed.data,
        request_key: key,
      }),
    })
    if (!rpc.ok) return fail('unavailable')
    const result = await rpc.json()
    if (result.error) {
      const error = ownerError.safeParse({
        requestId,
        error: { code: result.error },
      })
      return fail(error.success ? error.data.error.code : 'internal')
    }
    const data = route.output.safeParse(result.data)
    if (!data.success) return fail('internal')
    return Response.json(
      { requestId, data: data.data },
      { headers, status: route.method === 'POST' ? 201 : 200 },
    )
  } catch {
    return fail('unavailable')
  }
}
