import { createClientGetter } from '@vetpulse/api-client'
const config = {
  url: import.meta.env.VITE_SUPABASE_URL,
  publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
}
const local = import.meta.env.MODE === 'development'
export const configured = Boolean(config.url && config.publishableKey)
export const getSupabase = createClientGetter(config, local)
export const createLinkClient = () => createClientGetter(config, local, true)()
