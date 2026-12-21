import { format, resolveConfig } from 'prettier'
import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
// CLI v3 defaults to the local database. Never redirect a failed command over existing types.
const output = execFileSync(
  'supabase',
  ['gen', 'types', 'typescript', '--schema', 'public'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
)
if (
  !output.includes('export type Database') ||
  (!output.includes('"public":') && !output.includes('public:'))
)
  throw new Error('Missing public database types')
const target = fileURLToPath(
  new URL('../packages/api-client/src/database.types.ts', import.meta.url),
)
const formatted = await format(output, {
  ...(await resolveConfig(target)),
  filepath: target,
})
writeFileSync(target + '.tmp', formatted)
renameSync(target + '.tmp', target)
