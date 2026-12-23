import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { test, expect } from 'vitest'
import { migrateFixture } from './test-database'

test('operator-only bootstrap checks identity and stays closed after snapshot restoration', async () => {
  const extensions = { btree_gist }
  const db = new PGlite({ extensions })
  const account = crypto.randomUUID()
  const grant = "select vetpulse_private.bootstrap_super_admin($1,'QA-18')"
  try {
    await migrateFixture(db)
    const checks = await db.exec(
      readFileSync('supabase/ops/health.sql', 'utf8'),
    )
    expect(checks.flatMap((result) => result.rows)).toEqual(
      expect.arrayContaining([
        { unprotected_tables: 0 },
        { missing_or_public_buckets: 0 },
        { invalid_indexes: 0 },
      ]),
    )
    await db.query(
      'insert into auth.users(id,invited_at,last_sign_in_at) values ($1,now(),now())',
      [account],
    )
    await expect(db.query(grant, [account])).rejects.toMatchObject({
      code: '42501',
    })
    await db.exec('update auth.users set email_confirmed_at=now()')
    await expect(db.query(grant, [account])).rejects.toMatchObject({
      code: '42501',
    })
    await db.query(
      "insert into auth.mfa_factors values($1,'verified','totp')",
      [account],
    )
    for (const role of ['anon', 'authenticated', 'service_role']) {
      await db.exec('set role ' + role)
      await expect(db.query(grant, [account])).rejects.toMatchObject({
        code: '42501',
      })
      await db.exec('reset role')
    }
    await db.exec('update profiles set enabled=false')
    await expect(db.query(grant, [account])).rejects.toMatchObject({
      code: '42501',
    })
    await db.exec('update profiles set enabled=true')
    await db.query(grant, [account])
    const backup = await db.dumpDataDir()
    await db.exec('update platform_admins set active=false')
    const restored = new PGlite({ extensions, loadDataDir: backup })
    try {
      const result =
        await restored.query(`select a.user_id,l.approval_ref from platform_admins a
 join vetpulse_private.initial_admin_log l on l.grant_id=a.id and l.account_id=a.user_id
 join audit_logs e on e.target_id=a.id and e.target_table='platform_admins' and e.action='INSERT'
 where a.active and l.db_operator=session_user`)
      expect(result.rows).toEqual([{ user_id: account, approval_ref: 'QA-18' }])
      await expect(restored.query(grant, [account])).rejects.toThrow(
        'bootstrap already closed',
      )
      await restored.exec('set role authenticated')
      await expect(
        restored.query('select * from vetpulse_private.initial_admin_log'),
      ).rejects.toMatchObject({ code: '42501' })
    } finally {
      await restored.close()
    }
  } finally {
    await db.close()
  }
}, 120000)
