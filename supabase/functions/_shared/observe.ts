// Closed event vocabulary. Never serialize requests, URLs, errors or response bodies.
export function observe(
  service: 'api' | 'staff' | 'review-payment' | 'notifications',
  handler: (request: Request) => Promise<Response>,
) {
  return async (request: Request) => {
    const started = performance.now()
    let response: Response
    try {
      response = await handler(request)
    } catch {
      response = Response.json(
        { error: { code: 'internal' }, requestId: crypto.randomUUID() },
        { status: 500, headers: { 'cache-control': 'no-store' } },
      )
    }
    const id = response.headers.get('x-request-id')
    console.info(
      JSON.stringify({
        event: 'edge_response',
        service,
        status: response.status,
        elapsedMs: Math.round(performance.now() - started),
        requestId: id && /^[0-9a-f-]{36}$/i.test(id) ? id : undefined,
      }),
    )
    return response
  }
}
