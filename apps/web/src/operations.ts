// Exclude exception messages, location, user/session state and request contents.
export function recordIncident(
  event: 'browser_error' | 'unhandled_rejection' | 'login_failed',
) {
  console.warn(JSON.stringify({ event, at: new Date().toISOString() }))
}
if (import.meta.env.PROD) {
  window.addEventListener('error', () => recordIncident('browser_error'))
  window.addEventListener('unhandledrejection', () =>
    recordIncident('unhandled_rejection'),
  )
}
