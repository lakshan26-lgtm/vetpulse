/* global fetch, AbortSignal */
import process from 'node:process'
import console from 'node:console'
import { releaseTarget, siteOrigin } from './hosting.ts'
const env = process.env
const site = siteOrigin(env.SITE_URL)
const project = releaseTarget(env)
const headers = env.PROTECTION_BYPASS
  ? { 'x-vercel-protection-bypass': env.PROTECTION_BYPASS }
  : {}
async function probe(path) {
  const response = await fetch(site + path, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error('Availability check failed')
  return response
}
const root = await probe('/')
const html = await root.text()
const revision =
  env.OPERATION === 'deploy' ? env.GITHUB_SHA : env.EXPECTED_SITE_SHA
if (
  !/^[a-f0-9]{40}$/.test(revision ?? '') ||
  !html.includes(`name="vetpulse-revision" content="${revision}"`)
)
  throw Error('Unexpected deployment revision')
const login = await probe('/login')
if (
  (await login.text()) !== html ||
  !html.includes('id="root"') ||
  !login.headers.get('content-security-policy')?.includes(project) ||
  !login.headers.has('strict-transport-security') ||
  !login.headers.get('cache-control')?.includes('no-store')
)
  throw Error('SPA or security header verification failed')
const entry = html.match(/src="(\/assets\/[\w.-]+\.js)"/)?.[1]
if (
  !entry ||
  !(await probe(entry)).headers.get('content-type')?.includes('javascript')
)
  throw Error('Missing JavaScript')
const api = await fetch(project + '/functions/v1/api/v1/owner/profile', {
  headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY },
  redirect: 'error',
  signal: AbortSignal.timeout(15000),
})
if (api.status !== 401 || (await api.json()).error?.code !== 'unauthorized')
  throw Error('Owner API denial check failed')
console.log(JSON.stringify({ event: 'smoke_passed', environment: env.TARGET }))
