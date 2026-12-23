import console from 'node:console'
import { performance } from 'node:perf_hooks'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { migrateFixture } from '../packages/api-client/src/test-database.ts'

const extensions = { btree_gist }
const db = new PGlite({ extensions })
const clinic = "'10000000-0000-4000-8000-000000000001'"
const admin = "'00000000-0000-4000-8000-000000000002'"
const vet = "'00000000-0000-4000-8000-000000000003'"
const owner = "'00000000-0000-4000-8000-000000000007'"
const login = (user) =>
  "select set_config('request.jwt.claims',jsonb_build_object('sub'," +
  user +
  "::uuid,'session_id'," +
  user +
  '::uuid)::text,false);'
try {
  const policy = '20261223000300_read_policies.sql'
  await migrateFixture(db, policy)
  await db.exec(readFileSync('supabase/local/seed.sql', 'utf8'))
  await db.exec(`
insert into auth.sessions(id,user_id) select id,id from profiles;
update auth.users set email_confirmed_at=now() where id=${owner};
update profiles set is_owner=true where id=${owner};
${login(admin)}
begin;
insert into pet_owners(clinic_id,first_name,last_name)
 select ${clinic},'Synthetic',n::text from generate_series(1,2000)n;
insert into pets(clinic_id,name,species,primary_owner_id) select clinic_id,'Pet '||last_name,'Cat',id from pet_owners;
insert into pet_owner_links(clinic_id,pet_id,owner_id)select clinic_id,id,primary_owner_id from pets;
commit;
select verify_owner_link(clinic_id,${owner},id,'synthetic') from pet_owner_links limit 30;
insert into appointments(clinic_id,pet_id,owner_id,vet_id,type_id,starts_at,ends_at,reason,priority,status,created_by)
 select clinic_id,id,primary_owner_id,${vet},(select id from appointment_types where clinic_id=${clinic} limit 1),
 current_date+n*interval '30 minutes',current_date+(n+1)*interval '30 minutes','Synthetic','Routine','SCHEDULED',${admin}
 from (select *,row_number() over(order by id) n from pets limit 500) p;
insert into notification_queue(clinic_id,rule,channel,scheduled_at,available_at,mock_test)
 select ${clinic},'MOCK_TEST','EMAIL',now(),now(),true from generate_series(1,500);
analyze pets;analyze appointments;analyze pet_owner_links;
`)
  const snapshot = await db.dumpDataDir()
  const restored = new PGlite({ extensions, loadDataDir: snapshot })
  try {
    const counts = (
      await restored.query(
        'select (select count(*) from pets) pets,(select count(*) from appointments) visits,(select count(*) from notification_queue) jobs',
      )
    ).rows[0]
    assert.deepEqual(counts, { pets: 2000, visits: 500, jobs: 500 })
    console.log('Restored', counts)
  } finally {
    await restored.close()
  }
  const pet = (await db.query('select pet_id from appointments limit 1'))
    .rows[0].pet_id
  async function measure(name, sql) {
    const times = []
    for (let i = 0; i <= 10; i++) {
      const start = performance.now()
      const result = await db.query(sql)
      if (i) times.push(performance.now() - start)
      if (name === 'patient page') assert.equal(result.rows.length, 500)
      if (name === 'calendar') assert.equal(result.rows.length, 335)
      if (name === 'owner RPC')
        assert.equal(result.rows[0].owner_api_v1.data.items.length, 25)
    }
    times.sort((a, b) => a - b)
    console.log(
      name,
      'median ms',
      ((times[4] + times[5]) / 2).toFixed(2),
      'max ms',
      times[9].toFixed(2),
    )
  }
  await db.exec('set role authenticated')
  for (const stage of ['before', 'after']) {
    console.log(stage)
    if (stage === 'after') {
      await db.exec('reset role')
      await db.exec(readFileSync('supabase/migrations/' + policy, 'utf8'))
      await db.exec('set role authenticated')
    }
    await measure('dashboard', `select clinic_dashboard(${clinic})`)
    await measure(
      'patient page',
      `select id,name,species,created_at from pets where clinic_id=${clinic} order by id limit 500`,
    )
    await measure(
      'calendar',
      `select * from calendar_entries(${clinic},current_date,current_date+6)`,
    )
  }
  await measure(
    'patient report',
    `select * from report_metrics(${clinic},'patients',current_date-30,current_date)`,
  )
  await db.exec(login(vet))
  await measure('history', `select * from patient_history(${clinic},'${pet}')`)
  await db.exec('reset role;set role service_role')
  await measure(
    'owner RPC',
    `select owner_api_v1(${owner},${owner},'pets',null,'{}',null)`,
  )
  const start = performance.now()
  const jobs = await db.query('select * from claim_notifications()')
  assert.ok(jobs.rows.length)
  console.log(
    'claim',
    jobs.rows.length,
    'jobs ms',
    (performance.now() - start).toFixed(2),
  )
} finally {
  await db.close()
}
