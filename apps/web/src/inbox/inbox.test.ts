import { createHmac } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import {
  receive,
  deliverInbox,
  mockProviders,
} from '../../../../supabase/functions/notifications/logic'
it('only normalizes fresh signed provider input and ignores arbitrary owner claims', async () => {
  const body = JSON.stringify({
    clinic: crypto.randomUUID(),
    id: 'msg-1',
    channel: 'sms',
    body: ' Hello ',
    sender: '123',
    owner: crypto.randomUUID(),
  })
  const signature = createHmac('sha256', 'fixture')
    .update('1700000000.' + body)
    .digest('hex')
  const request = (value = body) =>
    new Request('https://example.invalid/incoming', {
      method: 'POST',
      headers: {
        'x-notification-signature': signature,
        'x-notification-timestamp': '1700000000',
      },
      body: value,
    })
  expect(await receive(request(), 'fixture', 1700000000000)).toMatchObject({
    channel: 'SMS',
    body: 'Hello',
    verifiedOwner: null,
  })
  expect(
    await receive(request(body + ' '), 'fixture', 1700000000000),
  ).toBeNull()
  expect(await receive(request(), 'fixture', 1700000310000)).toBeNull()
})
it.each([
  ['%PDF-1', 'DELIVERED'],
  ['fake', 'FAILED'],
])('validates attachment bytes for %s', async (bytes, result) => {
  const rpc = vi.fn().mockResolvedValueOnce({
    id: 'job',
    channel: 'EMAIL',
    attempt: 2,
    path: 'test.pdf',
  })
  await deliverInbox(
    rpc,
    mockProviders('delivered'),
    async () => new Blob([bytes]),
  )
  expect(rpc).toHaveBeenCalledWith(
    'inbox_finish',
    expect.objectContaining({ job: 'job', token: 2, result }),
  )
})
