import { describe, expect, it } from 'vitest'
import { SupabaseClient } from '@supabase/supabase-js'
import { createClientGetter } from './index'

const url = 'https://project.supabase.co'
const publishableKey = 'sb_publishable_test_fixture'
describe('public Supabase client', () => {
  it('creates a typed SDK instance once per application context', () => {
    const get = createClientGetter({ url, publishableKey })
    expect(get()).toBeInstanceOf(SupabaseClient)
    expect(get()).toBe(get())
  })
  it('permits the local stack during development', () => {
    const get = createClientGetter(
      { url: 'http://127.0.0.1:54321', publishableKey },
      true,
    )
    expect(get()).toBeInstanceOf(SupabaseClient)
  })
  it('defers configuration errors until first use', () => {
    const get = createClientGetter({})
    expect(get).toThrow(/VITE_SUPABASE_URL/)
  })
  it.each([
    'http://project.supabase.co',
    'http://localhost:54321',
    'https://user@project.supabase.co',
    'https://project.supabase.co?test',
    'invalid',
  ])('rejects invalid hosted origin %s', (bad) => {
    expect(createClientGetter({ url: bad, publishableKey })).toThrow()
  })
  it.each([
    '',
    'sb_secret_test_fixture',
    'not-a-publishable-key',
    'sb_publishable_',
  ])('rejects non-public or missing keys without echoing values', (key) => {
    const get = createClientGetter({ url, publishableKey: key })
    expect(get).toThrow(
      key
        ? 'Expected a Supabase publishable key.'
        : 'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for this mode.',
    )
  })
})
