// Consume credentials before routing so neither the router nor its history keeps them.
// Custom templates use a single-use token hash. Supabase default emails redirect
// with a session after GoTrue has already exchanged the one-time token.
function captureLink() {
  const { pathname, hash } = window.location
  const params = new URLSearchParams(hash.slice(1))
  const type = params.get('type')
  // Existing accounts sign in normally even when Auth uses its default template.
  if (type === 'magiclink') {
    window.history.replaceState(null, '', '/login')
    return
  }
  const path =
    type === 'invite'
      ? '/accept-invitation'
      : type === 'recovery'
        ? '/reset-password'
        : pathname
  if (!['/accept-invitation', '/reset-password'].includes(path)) return
  window.history.replaceState(null, '', path)
  const token = params.get('token_hash')
  if (token) return { path, token }
  const access_token = params.get('access_token')
  const refresh_token = params.get('refresh_token')
  if (
    (type === 'invite' || type === 'recovery') &&
    access_token &&
    refresh_token
  )
    return { path, session: { access_token, refresh_token } }
}
let pending = captureLink()
export function hasLink() {
  return !!pending && pending.path === window.location.pathname
}
export function consumeLink() {
  const link = hasLink() ? pending : undefined
  pending = undefined
  return link
}
