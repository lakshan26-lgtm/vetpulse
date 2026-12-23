export type PublicConfig = { url?: string; publishableKey?: string }

export function validatePublicConfig(
  { url, publishableKey }: PublicConfig,
  allowLocal = false,
) {
  if (!url || !publishableKey)
    throw new Error(
      'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for this mode.',
    )
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey))
    throw new Error('Expected a Supabase publishable key.')
  let endpoint: URL
  try {
    endpoint = new URL(url)
  } catch {
    throw new Error('Expected a valid Supabase origin.')
  }
  if (
    endpoint.origin !== url.replace(/\/$/, '') ||
    !['http:', 'https:'].includes(endpoint.protocol)
  )
    throw new Error(
      'Expected a Supabase origin without credentials, path or query.',
    )
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)
  if (local ? !allowLocal : endpoint.protocol !== 'https:')
    throw new Error(
      'Use HTTPS for hosted projects and loopback only for development.',
    )
  return { url: endpoint.origin, publishableKey }
}
