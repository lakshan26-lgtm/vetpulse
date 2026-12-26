const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
export async function staff(request: Request, url: string, key: string) {
  const reply = (status: number, code: string) =>
    Response.json({ code }, { status, headers })
  if (request.method === 'OPTIONS') return reply(200, 'ok')
  if (request.method !== 'POST') return reply(405, 'invalid')
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return reply(401, 'unauthorized')
  try {
    const auth = await fetch(url + '/auth/v1/user', {
      headers: { authorization, apikey: key },
    })
    if (!auth.ok) return reply(401, 'unauthorized')
    const { id } = await auth.json()
    const payload = authorization.split('.')[1]
    if (!payload) return reply(401, 'unauthorized')
    const claims = JSON.parse(
      atob(payload.replaceAll('-', '+').replaceAll('_', '/')),
    )
    if (!id || claims.sub !== id || !claims.session_id)
      return reply(401, 'unauthorized')
    const { tenant, operation, fields } = await request.json()
    if (operation === 'invite_administrator') {
      if (claims.aal !== 'aal2') return reply(403, 'denied')
      if (typeof fields?.email !== 'string') return reply(400, 'invalid')
      const approved = await fetch(
        url + '/rest/v1/rpc/request_administrator_invite',
        {
          method: 'POST',
          headers: {
            apikey: key,
            authorization,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ recipient: fields.email }),
        },
      )
      if (!approved.ok) {
        const error = await approved.json()
        return error.code === 'P0001'
          ? reply(429, 'limit')
          : reply(403, 'denied')
      }
      const email = await approved.json()
      if (typeof email !== 'string' || !email) return reply(403, 'denied')
      const delivery = await fetch(url + '/auth/v1/invite', {
        method: 'POST',
        headers: {
          apikey: key,
          authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      })
      if (delivery.status === 429) return reply(429, 'limit')
      if (!delivery.ok) return reply(502, 'delivery')
      return reply(200, 'ok')
    }
    if (
      typeof tenant !== 'string' ||
      typeof operation !== 'string' ||
      !fields ||
      typeof fields !== 'object'
    )
      return reply(400, 'invalid')
    const post = (path: string, body: unknown) =>
      fetch(url + path, {
        method: 'POST',
        headers: {
          apikey: key,
          authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })
    const result = await post('/rest/v1/rpc/manage_staff', {
      tenant,
      operation,
      actor: id,
      session_key: claims.session_id,
      payload: fields,
    })
    if (!result.ok) {
      const error = await result.json()
      if (error.message === 'last_admin') return reply(409, 'last_admin')
      if (error.code === '23505') return reply(409, 'duplicate')
      return reply(403, 'denied')
    }
    if (operation === 'invite' || operation === 'resend') {
      const { email, registered } = await result.json()
      try {
        const delivery = registered
          ? await post('/auth/v1/otp', { email, create_user: false })
          : await post('/auth/v1/invite', { email })
        if (!delivery.ok) return reply(502, 'delivery')
      } catch {
        return reply(502, 'delivery')
      }
    }
    return reply(200, 'ok')
  } catch {
    return reply(400, 'invalid')
  }
}
