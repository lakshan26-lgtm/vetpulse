import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'
import { validatePublicConfig, type PublicConfig } from './config'
export type { Database }
export type VetPulseClient = SupabaseClient<Database>

// Each application context owns its client. No session or network work at import.
export function createClientGetter(
  config: PublicConfig,
  allowLocal = false,
  temporary = false,
  transport?: typeof fetch,
) {
  let client: VetPulseClient | undefined
  return (): VetPulseClient => {
    if (!client) {
      const { url, publishableKey } = validatePublicConfig(config, allowLocal)
      client = createClient<Database>(url, publishableKey, {
        ...(transport ? { global: { fetch: transport } } : {}),
        auth: {
          detectSessionInUrl: false,
          ...(temporary
            ? {
                persistSession: false,
                autoRefreshToken: false,
                storageKey: 'vetpulse-link',
              }
            : {}),
        },
      })
    }
    return client
  }
}
export * from './owner'
