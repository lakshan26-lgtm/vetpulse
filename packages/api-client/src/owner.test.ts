import { describe, expect, it, vi } from 'vitest'
import { ownerHandler } from '../../../supabase/functions/api/handler'
import { ownerClient, ownerPages, finishOwnerLink } from './owner'
import { ownerRoutes } from '@vetpulse/validation'
import { readFileSync } from 'node:fs'

const id = crypto.randomUUID()
const token =
  'a.' +
  btoa(JSON.stringify({ sub: id, session_id: id })).replaceAll('=', '') +
  '.b'
const config = {
  url: 'https://api.example.org',
  publishableKey: 'sb_publishable_test',
}
const data = { displayName: 'Pat', updatedAt: '2026-10-10T10:00:00Z' }
function setup(output: unknown = data, confirmed = true) {
  const backend = vi.fn<typeof fetch>(async (url) =>
    Response.json(
      String(url).includes('/auth/')
        ? { id, email_confirmed_at: confirmed ? data.updatedAt : null }
        : { data: output },
    ),
  )
  const transport: typeof fetch = async (url, init) =>
    ownerHandler(new Request(url, init), config.url, 'private', backend)
  return {
    backend,
    transport,
    client: ownerClient(config, async () => token, transport),
  }
}
describe('owner contracts without a browser', () => {
  it.each(['invite', 'recovery'] as const)(
    'requires a verified %s session before changing passwords',
    async (type) => {
      const auth = { verifyOtp: vi.fn(), updateUser: vi.fn(), signOut: vi.fn() }
      auth.verifyOtp.mockResolvedValueOnce({ data: { session: null } })
      await expect(
        finishOwnerLink(auth, type, 'hash', 'password'),
      ).rejects.toMatchObject({ status: 401 })
      expect(auth.updateUser).not.toHaveBeenCalled()
      auth.verifyOtp.mockResolvedValueOnce({ data: { session: {} } })
      auth.updateUser.mockResolvedValueOnce({ error: null })
      await finishOwnerLink(auth, type, 'hash', 'password')
      expect(auth.verifyOtp).toHaveBeenCalledWith({ type, token_hash: 'hash' })
      expect(auth.signOut).toHaveBeenCalledOnce()
    },
  )
  it('forwards verified identity, validates the projection and rejects extra data', async () => {
    const { client, backend } = setup()
    expect(await client.call('profile', {}, {})).toEqual(data)
    expect(JSON.parse(String(backend.mock.calls[1]?.[1]?.body))).toMatchObject({
      actor: id,
      session_ref: id,
      op: 'profile',
    })
    await expect(
      setup({ ...data, notes: 'secret' }).client.call('profile', {}, {}),
    ).rejects.toMatchObject({ status: 500, code: 'internal' })
    await expect(
      setup(data, false).client.call('profile', {}, {}),
    ).rejects.toMatchObject({ status: 403 })
  })
  it('rejects unauthenticated, invalid versions, methods and bad input', async () => {
    const { transport, backend } = setup()
    const base = config.url + '/api/v1/owner/'
    expect((await transport(base + 'pets')).status).toBe(401)
    expect((await transport(base.replace('v1', 'v2') + 'pets')).status).toBe(
      404,
    )
    expect((await transport(base + 'pets', { method: 'PATCH' })).status).toBe(
      405,
    )
    const headers = {
      authorization: 'Bearer ' + token,
      'content-type': 'application/json',
      'idempotency-key': id,
    }
    for (const q of [
      'limit=101',
      'limit=2&limit=1',
      'cursor=no',
      'role=VET',
      'clinicId=1',
    ])
      expect((await transport(base + 'pets?' + q, { headers })).status).toBe(
        400,
      )
    expect(
      (
        await transport(base + 'profile', {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ ...data, role: 'SUPER_ADMIN' }),
        })
      ).status,
    ).toBe(400)
    expect(
      backend.mock.calls.every(([url]) => String(url).endsWith('/user')),
    ).toBe(true)
  })
  it('preserves the write key across a single retry and supports cancellation', async () => {
    const { transport } = setup()
    const flaky = vi.fn<typeof fetch>(transport).mockRejectedValueOnce(Error())
    const client = ownerClient(config, async () => token, flaky)
    expect(await client.call('updateProfile', data, { key: id })).toEqual(data)
    expect(
      flaky.mock.calls.map(([, init]) =>
        new Headers(init?.headers).get('idempotency-key'),
      ),
    ).toEqual([id, id])
    await expect(
      client.call('profile', {}, { signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({ code: 'cancelled' })
    await expect(
      client.call('updateProfile', data, { key: 'bad' }),
    ).rejects.toMatchObject({ code: 'invalid_request' })
  })
  it('iterates pages', async () => {
    const pages = []
    for await (const page of ownerPages(async (cursor) => ({
      items: [cursor ?? 'first'],
      nextCursor: cursor ? null : 'last',
    })))
      pages.push(page)
    expect(pages).toEqual([['first'], ['last']])
  })
  it('documents every method and path', () => {
    const doc = JSON.parse(readFileSync('docs/openapi.yaml', 'utf8'))
    for (const [op, route] of Object.entries(ownerRoutes))
      expect(
        doc.paths['/api/v1/owner/' + route.path.replace(':id', '{id}')][
          route.method.toLowerCase()
        ].operationId,
      ).toBe(op)
  })
})
