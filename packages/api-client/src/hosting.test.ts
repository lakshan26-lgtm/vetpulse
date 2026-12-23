import { expect, it } from 'vitest'
import { hostingConfig, siteOrigin } from '../../../scripts/hosting'
const env = {
  TARGET: 'staging',
  DEV_REF: 'a'.repeat(20),
  STAGING_REF: 'b'.repeat(20),
  PRODUCTION_REF: 'c'.repeat(20),
  STAGING_PROJECT: 'stage',
  PRODUCTION_PROJECT: 'prod',
  VERCEL_PROJECT_ID: 'stage',
  VITE_SUPABASE_URL: 'https://' + 'b'.repeat(20) + '.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
}
it('isolates static builds and permits Realtime only for their project', () => {
  const config = hostingConfig(env)
  const json = JSON.stringify(config)
  expect(json).toContain('wss://' + env.STAGING_REF)
  expect(json).not.toContain(env.PRODUCTION_REF)
  expect(json).toContain("frame-ancestors 'none'")
  expect(json).toContain('no-store')
  expect(json).toContain('immutable')
  expect(config.rewrites[0]?.destination).toBe('/index.html')
  expect(() => hostingConfig({ ...env, TARGET: 'production' })).toThrow()
  expect(() => hostingConfig({ ...env, DEV_REF: env.STAGING_REF })).toThrow()
  expect(() =>
    hostingConfig({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: 'private' }),
  ).toThrow()
  expect(() =>
    hostingConfig({ ...env, VITE_SUPABASE_URL: 'https://example.org' }),
  ).toThrow()
  expect(() => siteOrigin('https://example.org/path')).toThrow()
  expect(() => siteOrigin('http://example.org')).toThrow()
  expect(siteOrigin('https://example.org')).toBe('https://example.org')
})
