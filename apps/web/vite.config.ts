import { fileURLToPath } from 'node:url'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { validatePublicConfig } from '../../packages/api-client/src/config'

export default defineConfig(({ mode }) => {
  const demo =
    process.env.VERCEL_ENV === 'preview'
      ? process.env.VERCEL_GIT_COMMIT_REF ===
        'fix/vetpulse-release-verification'
      : !process.env.VERCEL && mode === 'demo'
  const envDir = fileURLToPath(new URL('../../', import.meta.url))
  const {
    VITE_SUPABASE_URL: url,
    VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey,
  } = demo
    ? {
        VITE_SUPABASE_URL: 'https://demo.invalid',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_isolated_demo',
      }
    : loadEnv(mode, envDir, 'VITE_SUPABASE_')
  // Permit the standalone design system, but reject partial or private settings before bundling.
  if (url || publishableKey)
    validatePublicConfig({ url, publishableKey }, mode === 'development')
  return {
    envDir,
    envPrefix: [],
    define: {
      'import.meta.env.VETPULSE_DEMO': JSON.stringify(demo),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url || ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
        publishableKey || '',
      ),
    },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    plugins: [react(), tailwindcss()],
  }
})
