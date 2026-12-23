import { test, expect, vi } from 'vitest'
import { recordIncident } from './operations'
import { observe } from '../../../supabase/functions/_shared/observe'
test('operational logs drop exception, patient, query and credential fields', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    const request = new Request(
      'https://example.invalid/patient?name=Sensitive',
      { headers: { authorization: 'Bearer Sensitive' } },
    )
    const handler = observe('staff', async () => {
      throw Error('Sensitive')
    })
    const result = await handler(request)
    expect(result.status).toBe(500)
    expect(await result.text()).not.toContain('Sensitive')
    await observe(
      'api',
      async () =>
        new Response('Sensitive', { headers: { 'x-request-id': 'Sensitive' } }),
    )(request)
    recordIncident('login_failed')
    expect(log).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(log.mock.calls)).not.toMatch(
      /Sensitive|patient|Bearer/,
    )
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toEqual({
      event: 'login_failed',
      at: expect.any(String),
    })
  } finally {
    vi.restoreAllMocks()
  }
})
