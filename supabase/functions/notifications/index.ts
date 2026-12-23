import { observe } from '../_shared/observe.ts'
import {
  receive,
  deliverInbox,
  dispatch,
  mockProviders,
  verifiedDelivery,
} from './logic.ts'
const url = Deno.env.get('SUPABASE_URL')!
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
async function rpc(name: string, args: Record<string, unknown> = {}) {
  const result = await fetch(url + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: {
      apikey: service,
      authorization: 'Bearer ' + service,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  })
  if (!result.ok) throw new Error('Notification RPC failed')
  const body = await result.text()
  return body ? JSON.parse(body) : null
}
Deno.serve(
  observe('notifications', async (request) => {
    if (request.method !== 'POST') return new Response(null, { status: 405 })
    try {
      if (new URL(request.url).pathname.endsWith('/incoming')) {
        const event = await receive(
          request,
          Deno.env.get('INBOX_WEBHOOK_SECRET') ?? '',
        )
        if (!event) return new Response(null, { status: 401 })
        await rpc('inbox_receive', { event })
        return new Response(null, { status: 204 })
      }
      if (new URL(request.url).pathname.endsWith('/webhook')) {
        const receipt = await verifiedDelivery(
          request,
          Deno.env.get('NOTIFICATION_WEBHOOK_SECRET') ?? '',
        )
        if (!receipt) return new Response(null, { status: 401 })
        await rpc('confirm_notification_delivery', { receipt })
        return new Response(null, { status: 204 })
      }
      const key = Deno.env.get('NOTIFICATION_WORKER_SECRET')
      if (!key || request.headers.get('authorization') !== 'Bearer ' + key)
        return new Response(null, { status: 401 })
      if ((Deno.env.get('NOTIFICATION_PROVIDER') ?? 'mock') !== 'mock')
        return new Response(null, { status: 503 })
      const providers = mockProviders(
        Deno.env.get('NOTIFICATION_MOCK_RESULT') ?? 'accepted',
      )
      const [summary] = await Promise.all([
        dispatch(rpc, providers),
        deliverInbox(rpc, providers, async (path) => {
          const response = await fetch(
            url + '/storage/v1/object/authenticated/inbox-files/' + path,
            {
              headers: { apikey: service, authorization: 'Bearer ' + service },
            },
          )
          if (!response.ok) throw Error()
          return response.blob()
        }),
      ])
      return Response.json(summary)
    } catch {
      return Response.json(
        { error: 'Notification processing failed' },
        { status: 500 },
      )
    }
  }),
)
