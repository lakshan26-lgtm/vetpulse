import { createClientGetter } from '@vetpulse/api-client'
const config = {
  url: import.meta.env.VITE_SUPABASE_URL,
  publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
}
const local = import.meta.env.MODE === 'development'
export const isDemo = import.meta.env.VETPULSE_DEMO === true
const transport: typeof fetch | undefined = isDemo
  ? async (...args) => (await import('./demo')).demoFetch(...args)
  : undefined
export const configured = Boolean(config.url && config.publishableKey)
export const getSupabase = createClientGetter(config, local, false, transport)
export const createLinkClient = () =>
  createClientGetter(config, local, true, transport)()
