import { test, expect } from '@playwright/test'
import { createServer } from 'node:http'
import { ownerHandler } from '../supabase/functions/api/handler'

test('owner HTTP contract requires verification and conceals unrelated pets', async ({
  request,
}) => {
  const user = crypto.randomUUID()
  const pet = crypto.randomUUID()
  const token =
    'test.' +
    Buffer.from(JSON.stringify({ sub: user, session_id: user })).toString(
      'base64url',
    ) +
    '.signature'
  const transport: typeof fetch = async (url, options) => {
    if (String(url).endsWith('/user'))
      return Response.json({
        id: user,
        email_confirmed_at: '2026-01-01T00:00:00Z',
      })
    const { actor, target, op } = JSON.parse(String(options?.body))
    if (actor !== user || op !== 'pet' || target !== pet)
      return Response.json({ error: 'not_found' })
    return Response.json({
      data: {
        id: pet,
        clinicId: crypto.randomUUID(),
        name: 'Milo',
        species: 'Cat',
        archived: false,
        updatedAt: new Date().toISOString(),
      },
    })
  }
  const server = createServer(async (req, res) => {
    const reply = await ownerHandler(
      new Request('http://localhost' + req.url, {
        headers: req.headers as Record<string, string>,
      }),
      'https://example.invalid',
      'fixture',
      transport,
    )
    res.writeHead(reply.status, Object.fromEntries(reply.headers))
    res.end(await reply.text())
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    if (!address || typeof address === 'string')
      throw Error('Local fixture missing')
    const base =
      'http://127.0.0.1:' + address.port + '/functions/v1/api/v1/owner/pets/'
    expect((await request.get(base + pet)).status()).toBe(401)
    const headers = { Authorization: 'Bearer ' + token }
    const ok = await request.get(base + pet, { headers })
    expect(ok.status()).toBe(200)
    expect(ok.headers()['cache-control']).toBe('no-store')
    expect((await ok.json()).data.name).toBe('Milo')
    expect(
      (await request.get(base + crypto.randomUUID(), { headers })).status(),
    ).toBe(404)
  } finally {
    server.close()
  }
})
