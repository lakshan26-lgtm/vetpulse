/* global fetch, AbortSignal */
import process from 'node:process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { hostingConfig, releaseTarget, siteOrigin } from './hosting.ts'
const env = process.env
const origin = releaseTarget(env)
siteOrigin(env.SITE_URL)
const dir = 'apps/web/dist/'
const javascript = readdirSync(dir + 'assets')
  .filter((x) => x.endsWith('.js'))
  .map((x) => readFileSync(dir + 'assets/' + x, 'utf8'))
  .join('\n')
if (
  !javascript.includes(origin) ||
  !javascript.includes(env.VITE_SUPABASE_PUBLISHABLE_KEY) ||
  [env.DEV_REF, env.STAGING_REF, env.PRODUCTION_REF].some(
    (ref) => !origin.includes(ref) && javascript.includes(ref),
  )
)
  throw Error('Unexpected bundle target')
const auth = await fetch(origin + '/auth/v1/settings', {
  headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY },
  redirect: 'error',
  signal: AbortSignal.timeout(12000),
})
if (!auth.ok || (await auth.json()).disable_signup !== true)
  throw Error('Verify Auth key and disable public signup')
if (!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA ?? ''))
  throw Error('Missing release revision')
const html = readFileSync(dir + 'index.html', 'utf8')
if (!html.includes('</head>') || html.includes('vetpulse-revision'))
  throw Error('Build a fresh site')
writeFileSync(
  dir + 'index.html',
  html.replace(
    '</head>',
    `<meta name="vetpulse-revision" content="${env.GITHUB_SHA}"></head>`,
  ),
)
writeFileSync(
  dir + 'vercel.json',
  JSON.stringify(hostingConfig(env), null, 2) + '\n',
)
