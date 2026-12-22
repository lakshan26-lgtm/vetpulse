export const channels = ['EMAIL', 'SMS', 'WHATSAPP', 'PUSH', 'IN_APP'] as const
type Channel = (typeof channels)[number]
type Message = {
  id: string
  channel: Channel
  recipient: string
  subject: string
  body: string
  attachment?: Blob
  attempt: number
}
type Result =
  | { status: 'accepted'; receipt: string; deliveryConfirmed: boolean }
  | { status: 'transient_error' | 'permanent_error' }
export type Provider = {
  send(message: Message, idempotencyKey: string): Promise<Result>
}
type Rpc = (name: string, args?: Record<string, unknown>) => Promise<unknown>

/** A mock result represents acceptance only unless delivery simulation is explicitly enabled. */
export function mockProviders(mode: string): Record<Channel, Provider> {
  const provider: Provider = {
    async send(_message, key) {
      if (mode === 'transient_error' || mode === 'permanent_error')
        return { status: mode }
      return {
        status: 'accepted',
        receipt: 'mock-' + key,
        deliveryConfirmed: mode === 'delivered',
      }
    },
  }
  return {
    EMAIL: provider,
    SMS: provider,
    WHATSAPP: provider,
    PUSH: provider,
    IN_APP: provider,
  }
}
export async function dispatch(rpc: Rpc, providers: Record<Channel, Provider>) {
  const generated = await rpc('generate_notifications')
  const claimed = (await rpc('claim_notifications')) as {
    id: string
    token: string
  }[]
  let sent = 0
  let errors = 0
  for (const claim of claimed) {
    try {
      const payload = (await rpc('prepare_notification', {
        job: claim.id,
        token: claim.token,
      })) as Message | null
      if (!payload) continue
      let result: Result
      try {
        result = await providers[payload.channel].send(payload, claim.id)
      } catch {
        result = { status: 'transient_error' }
      }
      await rpc('finish_notification', {
        job: claim.id,
        token: claim.token,
        result: result.status,
        ...(result.status === 'accepted' ? { receipt: result.receipt } : {}),
      })
      if (result.status === 'accepted') {
        sent++
        if (result.deliveryConfirmed)
          await rpc('confirm_notification_delivery', {
            receipt: result.receipt,
          })
      } else errors++
    } catch {
      errors++
    }
  }
  return { generated, claimed: claimed.length, sent, errors }
}

async function signedEvent(request: Request, secret: string, now = Date.now()) {
  const timestamp = request.headers.get('x-notification-timestamp') ?? ''
  const signature = request.headers.get('x-notification-signature') ?? ''
  if (
    !secret ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(now - Number(timestamp) * 1000) > 300000 ||
    !/^[0-9a-f]{64}$/i.test(signature)
  )
    return null
  const raw = await request.text()
  if (raw.length > 8192) return null
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const bytes = Uint8Array.from(signature.match(/../g)!, (hex) =>
    parseInt(hex, 16),
  )
  if (
    !(await crypto.subtle.verify(
      'HMAC',
      key,
      bytes,
      encoder.encode(timestamp + '.' + raw),
    ))
  )
    return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}
export async function verifiedDelivery(
  request: Request,
  secret: string,
  now = Date.now(),
) {
  const event = await signedEvent(request, secret, now)
  return event?.status === 'delivered' &&
    typeof event.receipt === 'string' &&
    /^mock-[0-9a-f-]{36}$/.test(event.receipt)
    ? event.receipt
    : null
}
export async function receive(
  request: Request,
  secret: string,
  now = Date.now(),
) {
  const e = await signedEvent(request, secret, now)
  const uuid = (v: unknown) =>
    typeof v === 'string' &&
    /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(v)
  if (
    !uuid(e?.clinic) ||
    typeof e.id !== 'string' ||
    !/^[\w.-]{1,128}$/.test(e.id) ||
    typeof e.sender !== 'string' ||
    !e.sender.trim() ||
    e.sender.length > 254 ||
    typeof e.body !== 'string' ||
    !e.body.trim() ||
    e.body.length > 4000 ||
    typeof e.channel !== 'string'
  )
    return null
  const channel = e.channel.toUpperCase()
  if (!['WHATSAPP', 'EMAIL', 'SMS'].includes(channel)) return null
  return {
    clinic: e.clinic,
    id: e.id,
    channel,
    sender: e.sender.trim(),
    body: e.body.trim(),
    verifiedOwner: uuid(e.verifiedOwner) ? e.verifiedOwner : null,
    pet: uuid(e.pet) ? e.pet : null,
  }
}
export async function deliverInbox(
  rpc: Rpc,
  providers: Record<Channel, Provider>,
  download: (path: string) => Promise<Blob>,
) {
  for (let i = 0; i < 10; i++) {
    const job = (await rpc('inbox_claim')) as Message & { path: string | null }
    if (!job) return
    let result: Result
    try {
      if (job.path) {
        const blob = await download(job.path)
        const header = new Uint8Array(await blob.slice(0, 8).arrayBuffer())
        const signature = job.path.endsWith('.pdf')
          ? [37, 80, 68, 70, 45]
          : job.path.endsWith('.jpg')
            ? [255, 216, 255]
            : [137, 80, 78, 71, 13, 10, 26, 10]
        if (blob.size > 5242880 || !signature.every((v, i) => header[i] === v))
          throw Error()
        job.attachment = blob
      }
      result = await providers[job.channel].send(job, job.id)
    } catch {
      result = { status: 'transient_error' }
    }
    await rpc('inbox_finish', {
      job: job.id,
      token: job.attempt,
      result:
        result.status === 'accepted'
          ? result.deliveryConfirmed
            ? 'DELIVERED'
            : 'SENT'
          : 'FAILED',
      receipt: result.status === 'accepted' ? result.receipt : null,
    })
  }
}
