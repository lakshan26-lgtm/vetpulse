/* global Response */
import console from 'node:console'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import process from 'node:process'
import { join } from 'node:path'

// This file runs in its own node:test process, with no external requests.
test('static delivery refuses signup, stale revisions and public owner access', async (t) => {
  const output = t.mock.method(console, 'log', () => {})
  const start = process.cwd()
  const temp = mkdtempSync(join(tmpdir(), 'vetpulse-delivery-'))
  const original = globalThis.fetch
  try {
    process.chdir(temp)
    const dir = 'apps/web/dist/'
    mkdirSync(dir + 'assets', { recursive: true })
    const origin = 'https://' + 'b'.repeat(20) + '.supabase.co'
    Object.assign(process.env, {
      DEV_REF: 'a'.repeat(20),
      STAGING_REF: 'b'.repeat(20),
      PRODUCTION_REF: 'c'.repeat(20),
      SITE_URL: 'https://stage.example.org',
      TARGET: 'staging',
      STAGING_PROJECT: 'stage',
      PRODUCTION_PROJECT: 'prod',
      VERCEL_PROJECT_ID: 'stage',
      GITHUB_SHA: 'd'.repeat(40),
      VITE_SUPABASE_URL: origin,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
      OPERATION: 'deploy',
      PROTECTION_BYPASS: 'test',
    })
    writeFileSync(
      dir + 'index.html',
      '<head></head><div id="root"></div><script src="/assets/app.js"></script>',
    )
    writeFileSync(dir + 'assets/app.js', origin + ' sb_publishable_fixture')
    let disabled = false
    let publicAccess = false
    globalThis.fetch = async (url, init) => {
      assert.equal(init.redirect, 'error')
      if (url.startsWith(origin + '/')) {
        assert.ok(!init.headers['x-vercel-protection-bypass'])
        if (url.endsWith('/settings'))
          return Response.json({ disable_signup: disabled })
        return Response.json(
          { error: { code: 'unauthorized' } },
          { status: publicAccess ? 200 : 401 },
        )
      }
      assert.equal(init.headers['x-vercel-protection-bypass'], 'test')
      if (url.endsWith('.js'))
        return new Response('', {
          headers: { 'content-type': 'application/javascript' },
        })
      const config = JSON.parse(readFileSync(dir + 'vercel.json', 'utf8'))
      return new Response(readFileSync(dir + 'index.html'), {
        headers: Object.fromEntries(
          config.headers
            .slice(0, 2)
            .flatMap((group) => group.headers.map((h) => [h.key, h.value])),
        ),
      })
    }
    await assert.rejects(
      import('./prepare-site.mjs?signup'),
      /disable public signup/,
    )
    disabled = true
    await import('./prepare-site.mjs')
    await import('./smoke-site.mjs')
    assert.equal(output.mock.callCount(), 1)
    publicAccess = true
    await assert.rejects(import('./smoke-site.mjs?public'), /denial check/)
    process.env.GITHUB_SHA = 'a'.repeat(40)
    await assert.rejects(import('./smoke-site.mjs?stale'), /revision/)
  } finally {
    globalThis.fetch = original
    process.chdir(start)
    rmSync(temp, { recursive: true, force: true })
  }
})
