import { expect, it, vi } from 'vitest'
import {
  dispatch,
  mockProviders,
  verifiedDelivery,
} from '../../../../supabase/functions/notifications/logic'
import { notificationTemplate } from '@vetpulse/validation'
const job = '00000000-0000-4000-8000-000000000003'
it('distinguishes acceptance from a separate simulated delivery event', async () => {
  const rpc = vi.fn(async (name: string): Promise<unknown> =>
    name === 'claim_notifications'
      ? [{ id: job, token: 'lease' }]
      : name === 'prepare_notification'
        ? {
            channel: 'SMS',
            id: job,
            recipient: 'synthetic',
            subject: '',
            body: 'test',
            attempt: 1,
          }
        : null,
  )
  expect((await dispatch(rpc, mockProviders('accepted'))).sent).toBe(1)
  expect(rpc).not.toHaveBeenCalledWith(
    'confirm_notification_delivery',
    expect.anything(),
  )
  await dispatch(rpc, mockProviders('delivered'))
  expect(rpc).toHaveBeenCalledWith('confirm_notification_delivery', {
    receipt: 'mock-' + job,
  })
})
it('does not send when revalidation suppresses the job and records transient failures', async () => {
  const rpc = vi.fn(async (name: string): Promise<unknown> =>
    name === 'claim_notifications'
      ? [{ id: job, token: 'lease' }]
      : name === 'prepare_notification'
        ? null
        : 0,
  )
  expect((await dispatch(rpc, mockProviders('accepted'))).sent).toBe(0)
  expect(rpc).not.toHaveBeenCalledWith('finish_notification', expect.anything())
  rpc.mockImplementation(async (name) =>
    name === 'claim_notifications'
      ? [{ id: job, token: 'lease' }]
      : name === 'prepare_notification'
        ? {
            channel: 'EMAIL',
            id: job,
            recipient: 'synthetic',
            subject: 'Test',
            body: 'test',
            attempt: 1,
          }
        : 0,
  )
  expect((await dispatch(rpc, mockProviders('transient_error'))).errors).toBe(1)
  expect(rpc).toHaveBeenCalledWith('finish_notification', {
    job,
    token: 'lease',
    result: 'transient_error',
  })
})
it('rejects tampered and expired webhook payloads', async () => {
  const now = Date.parse('2030-01-01T00:00Z')
  const timestamp = String(now / 1000)
  const body = JSON.stringify({ status: 'delivered', receipt: 'mock-' + job })
  const secret = 'synthetic-test-secret'
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = Buffer.from(
    await crypto.subtle.sign(
      'HMAC',
      key,
      encoder.encode(timestamp + '.' + body),
    ),
  ).toString('hex')
  const request = (value = body) =>
    new Request('https://example.invalid/webhook', {
      method: 'POST',
      headers: {
        'x-notification-timestamp': timestamp,
        'x-notification-signature': signature,
      },
      body: value,
    })
  await expect(verifiedDelivery(request(), secret, now)).resolves.toBe(
    'mock-' + job,
  )
  await expect(
    verifiedDelivery(request(body + ' '), secret, now),
  ).resolves.toBeNull()
  await expect(
    verifiedDelivery(request(), secret, now + 301000),
  ).resolves.toBeNull()
})
it('validates channel length and unknown template variables', () => {
  const base = {
    channel: 'SMS',
    language: 'en',
    subject: '',
    body: 'Hello {{owner_name}}',
  }
  expect(notificationTemplate.safeParse(base).success).toBe(true)
  expect(
    notificationTemplate.safeParse({ ...base, body: 'Hello {{password}}' })
      .success,
  ).toBe(false)
  expect(
    notificationTemplate.safeParse({ ...base, body: 'a'.repeat(481) }).success,
  ).toBe(false)
})
