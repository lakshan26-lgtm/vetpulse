import process from 'node:process'
import { Buffer } from 'node:buffer'
import console from 'node:console'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Inspect tracked and pending source plus emitted files. Never print matched text.
const files = execFileSync(
  process.env.GIT_EXECUTABLE ?? 'git',
  ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
  { encoding: 'utf8' },
)
  .split('\0')
  .filter(Boolean)
const dist = 'apps/web/dist'
const outputs = readdirSync(dist, { recursive: true })
  .map((file) => join(dist, file))
  .filter((file) => statSync(file).isFile())
if (!outputs.some((file) => file.endsWith('.js')))
  throw Error('Build web assets first')
function sensitive(text) {
  if (
    /sb_secret_[a-zA-Z0-9_-]{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:sk_live_|AKIA)[A-Za-z0-9]{16,}/.test(
      text,
    )
  )
    return true
  for (const [, payload] of text.matchAll(/eyJ[\w-]+\.([\w-]+)\.[\w-]{20,}/g)) {
    try {
      if (
        JSON.parse(Buffer.from(payload, 'base64url').toString()).role ===
        'service_role'
      )
        return true
    } catch {
      continue
    }
  }
  return false
}
for (const path of [...files, ...outputs]) {
  const data = readFileSync(path, 'utf8')
  if (
    sensitive(data) ||
    (outputs.includes(path) &&
      /SUPABASE_SERVICE_ROLE_KEY|NOTIFICATION_WORKER_SECRET|WEBHOOK_SECRET/.test(
        data,
      ))
  )
    throw Error('Review potential credential in ' + path)
}
console.log(
  'Checked',
  files.length,
  'repository files and',
  outputs.length,
  'built assets',
)
