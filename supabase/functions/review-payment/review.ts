const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
export async function review(request: Request, url: string, key: string) {
  const reply = (status: number) =>
    Response.json({ ok: status === 200 }, { status, headers })
  if (request.method === 'OPTIONS') return reply(200)
  if (request.method !== 'POST') return reply(405)
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return reply(401)
  try {
    const auth = await fetch(url + '/auth/v1/user', {
      headers: { authorization, apikey: key },
    })
    if (!auth.ok) return reply(401)
    const { id } = await auth.json()
    const payload = authorization.split('.')[1]
    if (!payload) return reply(401)
    const claims = JSON.parse(
      atob(payload.replaceAll('-', '+').replaceAll('_', '/')),
    )
    if (!id || claims.sub !== id || !claims.session_id) return reply(401)
    if (claims.aal !== 'aal2') return reply(403)
    const { payment_id, approve, reason } = await request.json()
    if (
      typeof payment_id !== 'string' ||
      typeof approve !== 'boolean' ||
      (!approve && (typeof reason !== 'string' || !reason.trim()))
    )
      return reply(400)
    const result = await fetch(url + '/rest/v1/rpc/review_payment', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + key,
        apikey: key,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        payment_id,
        approve,
        reason: approve ? '' : reason,
        reviewer: id,
        session_key: claims.session_id,
      }),
    })
    return reply(result.ok ? 200 : 403)
  } catch {
    return reply(400)
  }
}
