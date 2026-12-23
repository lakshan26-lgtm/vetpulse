type Settings = Record<string, string | undefined>
export function releaseTarget(env: Settings) {
  const {
    TARGET,
    DEV_REF,
    STAGING_REF,
    PRODUCTION_REF,
    STAGING_PROJECT,
    PRODUCTION_PROJECT,
    VERCEL_PROJECT_ID,
    VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY,
  } = env
  if (TARGET !== 'staging' && TARGET !== 'production')
    throw Error('Unknown environment')
  const refs = [DEV_REF, STAGING_REF, PRODUCTION_REF]
  if (
    refs.some((ref) => !ref || !/^[a-z0-9]{20}$/.test(ref)) ||
    new Set(refs).size !== 3
  )
    throw Error('Three distinct project references required')
  if (
    !STAGING_PROJECT ||
    !PRODUCTION_PROJECT ||
    STAGING_PROJECT === PRODUCTION_PROJECT ||
    VERCEL_PROJECT_ID !==
      (TARGET === 'staging' ? STAGING_PROJECT : PRODUCTION_PROJECT)
  )
    throw Error('Hosting target mismatch')
  const origin =
    'https://' +
    (TARGET === 'staging' ? STAGING_REF : PRODUCTION_REF) +
    '.supabase.co'
  if (
    VITE_SUPABASE_URL !== origin ||
    !VITE_SUPABASE_PUBLISHABLE_KEY?.match(/^sb_publishable_[A-Za-z0-9_-]+$/)
  )
    throw Error('Public configuration mismatch')
  return origin
}
export function hostingConfig(env: Settings) {
  const origin = releaseTarget(env)
  const csp = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob: " + origin,
    "connect-src 'self' " + origin + ' ' + origin.replace('https:', 'wss:'),
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    'upgrade-insecure-requests',
  ].join('; ')
  return {
    framework: null,
    buildCommand: '',
    installCommand: '',
    outputDirectory: '.',
    rewrites: [{ source: '/((?!assets/).*)', destination: '/index.html' }],
    headers: [
      {
        source: '/(.*)',
        headers: Object.entries({
          'Content-Security-Policy': csp,
          'Strict-Transport-Security': 'max-age=31536000',
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'DENY',
          'Referrer-Policy': 'no-referrer',
          'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
        }).map(([key, value]) => ({ key, value })),
      },
      {
        source: '/((?!assets/).*)',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
      {
        source: '/assets/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ],
  }
}
export function siteOrigin(value?: string) {
  if (
    !value ||
    !/^https:\/\/[a-z0-9.-]+\.[a-z]+$/.test(value) ||
    new URL(value).origin !== value
  )
    throw Error('Expected approved HTTPS site origin')
  return value
}
