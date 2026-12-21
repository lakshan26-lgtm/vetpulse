import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { defineConfig } from '@playwright/test'
const baseURL = 'http://127.0.0.1:4173'
export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL,
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ??
        (!existsSync(chromium.executablePath()) &&
        existsSync('/usr/bin/chromium')
          ? '/usr/bin/chromium'
          : undefined),
    },
  },
  webServer: [
    {
      command:
        'pnpm --filter @vetpulse/web exec vite --host 127.0.0.1 --port 5199 --strictPort',
      url: 'http://127.0.0.1:5199',
      env: {
        VITE_SUPABASE_URL: 'http://127.0.0.1:55505',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_browser_fixture',
      },
    },
    {
      command:
        'pnpm --filter @vetpulse/web exec vite preview --host 127.0.0.1 --port 4173 --strictPort',
      url: baseURL,
    },
  ],
})
