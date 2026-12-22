import { afterEach, expect, it, vi } from 'vitest'
import { staff } from '../../../../supabase/functions/staff/handler'
import { staffSchema } from '@vetpulse/validation'
afterEach(() => vi.unstubAllGlobals())
const url = 'https://example.invalid'
function call() {
  return staff(
    new Request(url, {
      method: 'POST',
      headers: {
        Authorization:
          'Bearer a.' +
          btoa(JSON.stringify({ sub: 'real', session_id: 'session' })) +
          '.b',
      },
      body: JSON.stringify({
        actor: 'fake',
        tenant: 'a',
        operation: 'invite',
        fields: { email: 'ignored@example.invalid' },
      }),
    }),
    url,
    'test',
  )
}
it.each([true, false])(
  'uses server-bound email and identity, registered %s',
  async (registered) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ id: 'real' }))
      .mockResolvedValueOnce(
        Response.json({ email: 'recipient@example.invalid', registered }),
      )
      .mockResolvedValueOnce(Response.json({}))
    vi.stubGlobal('fetch', fetch)
    expect((await call()).status).toBe(200)
    expect(JSON.parse(fetch.mock.calls[1]?.[1].body)).toMatchObject({
      actor: 'real',
      session_key: 'session',
    })
    expect(fetch.mock.calls[2]?.[0]).toBe(
      url + '/auth/v1/' + (registered ? 'otp' : 'invite'),
    )
    expect(JSON.parse(fetch.mock.calls[2]?.[1].body)).toEqual(
      registered
        ? { email: 'recipient@example.invalid', create_user: false }
        : { email: 'recipient@example.invalid' },
    )
  },
)
it('does not send when the database denies access', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: 'real' }))
    .mockResolvedValueOnce(Response.json({}, { status: 403 }))
  vi.stubGlobal('fetch', fetch)
  expect((await call()).status).toBe(403)
  expect(fetch).toHaveBeenCalledTimes(2)
})
it('rejects unsupported roles', () => {
  expect(
    staffSchema.safeParse({
      first: 'Test',
      last: 'User',
      role: 'SUPER_ADMIN',
      telephone: '',
      registration: '',
      specialization: '',
      email: 'test@example.org',
    }).success,
  ).toBe(false)
})
