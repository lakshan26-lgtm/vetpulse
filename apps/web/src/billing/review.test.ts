import { afterEach, expect, it, vi } from 'vitest'
import { review } from '../../../../supabase/functions/review-payment/review'
import { fileSchema } from '@vetpulse/validation'
afterEach(() => vi.unstubAllGlobals())
const url = 'https://example.invalid'
const request = (body: object, aal = 'aal2') =>
  new Request(url, {
    method: 'POST',
    headers: {
      Authorization:
        'Bearer x.' +
        btoa(JSON.stringify({ sub: 'operator', session_id: 'session', aal })) +
        '.x',
    },
    body: JSON.stringify(body),
  })
it('rejects password-only payment reviews before calling the service RPC', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ id: 'operator' }))
  vi.stubGlobal('fetch', fetch)
  const response = await review(
    request({ payment_id: 'id', approve: true }, 'aal1'),
    url,
    'test',
  )
  expect(response.status).toBe(403)
  expect(fetch).toHaveBeenCalledTimes(1)
})
it('requires validated identity before dispatch', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
  vi.stubGlobal('fetch', fetch)
  expect((await review(request({ approve: true }), url, 'test')).status).toBe(
    401,
  )
  expect(fetch).toHaveBeenCalledTimes(1)
})
it('takes reviewer and session from authenticated token and propagates database denial', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: 'operator' }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
  vi.stubGlobal('fetch', fetch)
  const result = await review(
    request({
      approve: true,
      payment_id: 'id',
      reviewer: 'fake',
      session_key: 'fake',
    }),
    url,
    'test',
  )
  expect(result.status).toBe(403)
  expect(JSON.parse(fetch.mock.calls[1]?.[1].body)).toEqual({
    approve: true,
    payment_id: 'id',
    reason: '',
    reviewer: 'operator',
    session_key: 'session',
  })
})
it('rejects empty and unsupported evidence', () => {
  expect(
    fileSchema.safeParse(new File([], 'empty', { type: 'image/png' })).success,
  ).toBe(false)
  expect(
    fileSchema.safeParse(new File(['x'], 'x', { type: 'text/html' })).success,
  ).toBe(false)
  expect(
    fileSchema.safeParse(new File(['x'], 'x', { type: 'application/pdf' }))
      .success,
  ).toBe(true)
})
