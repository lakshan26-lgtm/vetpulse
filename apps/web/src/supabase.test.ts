import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

it('initializes a single web client from public Vite settings', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://web.example.org')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_web_fixture')
  const { getSupabase } = await import('./supabase')
  expect(getSupabase().auth).toBeDefined()
  expect(getSupabase()).toBe(getSupabase())
})

it('keeps an unconfigured UI usable without falling back to a different project', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', '')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
  const { getSupabase } = await import('./supabase')
  expect(getSupabase).toThrow(/VITE_SUPABASE_URL/)
})
