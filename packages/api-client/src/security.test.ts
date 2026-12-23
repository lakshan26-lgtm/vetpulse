import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { readFileSync } from 'node:fs'
import { test, expect } from 'vitest'
import { migrateFixture } from './test-database'

// Reuse the disposable psql suite. Only its literal set and single-row gset
// directives are supported here. Keep the original SQL assertions intact.
test('two-hospital PostgreSQL policy and workflow regression', async () => {
  const db = new PGlite({ extensions: { btree_gist } })
  try {
    await migrateFixture(db)
    await db.exec(readFileSync('supabase/local/seed.sql', 'utf8'))
    const vars = new Map<string, string>()
    const suite = readFileSync('supabase/tests/security.sql', 'utf8').replace(
      /^\\set (\w+) ('[^']*')\s*$/gm,
      (_, key, value) => {
        vars.set(key, value)
        return ''
      },
    )
    const chunks = suite.split('\\gset')
    let passed = 0
    for (const [i, block] of chunks.entries()) {
      const sql = block.replace(/:'(\w+)'/g, (_, name) => {
        if (!vars.has(name)) throw Error('missing ' + name)
        return vars.get(name)!
      })
      try {
        // Start a fresh PostgreSQL statement clock when changing roles, just as
        // psql does after approval starts a subscription using clock_timestamp().
        const results = []
        for (const part of sql.split(/(?=^(?:set local role |reset role;))/m)) {
          if (part.trim())
            results.push(
              ...(await db.exec(part, {
                onNotice: (n) => {
                  if (n.message?.startsWith('PASS ')) passed++
                },
              })),
            )
        }
        if (i === chunks.length - 1) break
        const rows = results.at(-1)!.rows
        expect(rows).toHaveLength(1)
        for (const [key, value] of Object.entries(rows[0]!)) {
          const text =
            value instanceof Date
              ? value.toISOString().slice(0, 10)
              : typeof value === 'object'
                ? JSON.stringify(value)
                : String(value)
          vars.set(key, "'" + text.replaceAll("'", "''") + "'")
        }
      } catch (error) {
        throw Error(
          'SQL block ' + i + ' after ' + passed + ' checks: ' + String(error),
        )
      }
    }
    console.log('PostgreSQL PASS notices', passed)
    expect(passed).toBeGreaterThan(100)
  } finally {
    await db.close()
  }
}, 120000)
